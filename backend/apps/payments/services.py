import hashlib
import hmac
import uuid
from urllib.parse import quote

import requests
from django.conf import settings
from django.core.exceptions import ValidationError as DjangoValidationError
from django.db import transaction
from django.utils import timezone
from rest_framework.exceptions import ValidationError

from apps.inventory.services import consume_reserved_stock
from apps.orders.models import Order, OrderEvent

from .models import PaystackTransaction


def valid_signature(raw_body, signature):
    expected = hmac.new(
        settings.PAYSTACK_SECRET_KEY.encode(),
        raw_body,
        hashlib.sha512,
    ).hexdigest()

    return bool(signature) and hmac.compare_digest(expected, signature)


def initialize_payment(order):
    with transaction.atomic():
        locked_order = Order.objects.select_for_update().select_related("user").get(pk=order.pk)

        if locked_order.status != "PENDING_PAYMENT":
            raise ValidationError("This order is not awaiting payment.")

        amount = locked_order.total_ngn * 100

        existing = (
            PaystackTransaction.objects.select_for_update()
            .filter(order=locked_order)
            .order_by("-created_at", "-id")
            .first()
        )

        if existing:
            if existing.amount_kobo != amount:
                raise ValidationError("The order amount has changed. Please contact support.")

            if existing.status in {"SUCCESS", "LATE_SUCCESS"}:
                raise ValidationError("This order already has a recorded payment.")

            if existing.status == "INITIALIZED" and existing.authorization_url:
                return {
                    "reference": existing.reference,
                    "authorization_url": existing.authorization_url,
                }

            if existing.status in {"INITIALIZING", "INIT_UNKNOWN"}:
                raise ValidationError(
                    "A payment attempt is still being processed. "
                    "Verify its status before trying again."
                )

        reference = f"TL-{uuid.uuid4().hex}"

        payment = PaystackTransaction.objects.create(
            order=locked_order,
            reference=reference,
            amount_kobo=amount,
            status="INITIALIZING",
        )

    try:
        response = requests.post(
            f"{settings.PAYSTACK_BASE_URL}/transaction/initialize",
            headers={
                "Authorization": f"Bearer {settings.PAYSTACK_SECRET_KEY}",
            },
            json={
                "email": locked_order.user.email,
                "amount": amount,
                "reference": reference,
                "currency": "NGN",
                "callback_url": settings.PAYSTACK_CALLBACK_URL,
            },
            timeout=20,
        )
        response.raise_for_status()
        payload = response.json()

    except (requests.RequestException, ValueError) as exc:
        PaystackTransaction.objects.filter(pk=payment.pk).update(status="INIT_UNKNOWN")
        raise ValidationError(
            "Payment initialization could not be confirmed. "
            "The transaction must be verified before another attempt."
        ) from exc

    if not isinstance(payload, dict) or not payload.get("status"):
        PaystackTransaction.objects.filter(pk=payment.pk).update(status="INIT_FAILED")
        raise ValidationError("Payment provider initialization failed.")

    data = payload.get("data")

    if not isinstance(data, dict):
        PaystackTransaction.objects.filter(pk=payment.pk).update(status="INIT_UNKNOWN")
        raise ValidationError(
            "Payment initialization could not be confirmed. Verify the transaction before retrying."
        )

    authorization_url = data.get("authorization_url")

    if not authorization_url:
        PaystackTransaction.objects.filter(pk=payment.pk).update(status="INIT_UNKNOWN")
        raise ValidationError(
            "Payment initialization could not be confirmed. Verify the transaction before retrying."
        )

    PaystackTransaction.objects.filter(pk=payment.pk).update(
        authorization_url=authorization_url,
        status="INITIALIZED",
    )

    return {
        "reference": reference,
        "authorization_url": authorization_url,
    }


def record_payment_review(tx, order, data):
    tx.status = "LATE_SUCCESS"
    tx.provider_id = str(data.get("id", ""))
    tx.verified_at = timezone.now()
    tx.raw_event = {
        "event": "charge.success",
        "reference": tx.reference,
        "amount": data.get("amount"),
        "currency": data.get("currency"),
        "reconciliation_required": True,
    }
    tx.save(
        update_fields=[
            "status",
            "provider_id",
            "verified_at",
            "raw_event",
        ]
    )

    OrderEvent.objects.create(
        order=order,
        status="PAYMENT_REVIEW",
        note=(
            "Paystack confirmed a successful payment, but the order "
            "could not be fulfilled automatically. Manual reconciliation required."
        ),
    )


@transaction.atomic
def apply_verified_event(event):
    if not isinstance(event, dict):
        return False

    data = event.get("data", {})

    if not isinstance(data, dict):
        return False

    reference = data.get("reference")

    if not reference:
        return False

    tx = PaystackTransaction.objects.select_for_update().filter(reference=reference).first()

    if not tx:
        return False

    if tx.status in {"SUCCESS", "LATE_SUCCESS"}:
        return True

    if event.get("event") != "charge.success" or data.get("status") != "success":
        return False

    try:
        paid_amount = int(data.get("amount", -1))
    except (TypeError, ValueError):
        return False

    if isinstance(data.get("amount"), bool):
        return False

    if paid_amount != tx.amount_kobo:
        return False

    if data.get("currency") != "NGN":
        return False

    order = Order.objects.select_for_update().get(pk=tx.order_id)

    if order.status != "PENDING_PAYMENT" or order.stock_consumed_at is not None:
        record_payment_review(tx, order, data)
        return True

    order_items = order.items.select_related("variant__product").all()

    try:
        # A nested atomic block creates a savepoint. If any item cannot
        # consume its reservation, all stock changes in this block roll back.
        with transaction.atomic():
            for item in order_items:
                if item.variant.product.fulfilment_type == "IN_STOCK":
                    consume_reserved_stock(item.variant, item.quantity)

    except DjangoValidationError:
        record_payment_review(tx, order, data)
        return True

    order.stock_consumed_at = timezone.now()
    order.status = "PAID"
    order.save(
        update_fields=[
            "stock_consumed_at",
            "status",
        ]
    )

    tx.status = "SUCCESS"
    tx.provider_id = str(data.get("id", ""))
    tx.verified_at = timezone.now()
    tx.raw_event = {
        "event": "charge.success",
        "reference": reference,
        "amount": paid_amount,
        "currency": "NGN",
    }
    tx.save(
        update_fields=[
            "status",
            "provider_id",
            "verified_at",
            "raw_event",
        ]
    )

    OrderEvent.objects.create(
        order=order,
        status="PAID",
        note="Paystack payment verified; reserved stock consumed.",
    )

    return True


def verify_payment(payment):
    payment.refresh_from_db()

    if payment.status in {"SUCCESS", "LATE_SUCCESS"}:
        return {
            "reference": payment.reference,
            "payment_status": payment.status,
            "order_status": payment.order.status,
        }

    if not settings.PAYSTACK_SECRET_KEY:
        raise ValidationError("Payment verification is not configured.")

    try:
        response = requests.get(
            (
                f"{settings.PAYSTACK_BASE_URL}/transaction/verify/"
                f"{quote(payment.reference, safe='')}"
            ),
            headers={
                "Authorization": f"Bearer {settings.PAYSTACK_SECRET_KEY}",
            },
            timeout=20,
        )
        response.raise_for_status()
        payload = response.json()

    except (requests.RequestException, ValueError) as exc:
        raise ValidationError(
            "Paystack could not confirm the transaction. Please try again."
        ) from exc

    if not isinstance(payload, dict) or payload.get("status") is not True:
        raise ValidationError("Paystack could not verify this transaction.")

    data = payload.get("data")

    if not isinstance(data, dict):
        raise ValidationError("Paystack returned an invalid verification response.")

    if data.get("reference") != payment.reference:
        raise ValidationError("The verified payment reference does not match.")

    try:
        verified_amount = int(data.get("amount", -1))
    except (TypeError, ValueError) as exc:
        raise ValidationError("Paystack returned an invalid payment amount.") from exc

    if isinstance(data.get("amount"), bool):
        raise ValidationError("Paystack returned an invalid payment amount.")

    if verified_amount != payment.amount_kobo:
        raise ValidationError("The verified payment amount does not match the order.")

    if data.get("currency") != "NGN":
        raise ValidationError("The verified payment currency does not match the order.")

    provider_status = data.get("status")

    if provider_status == "success":
        accepted = apply_verified_event(
            {
                "event": "charge.success",
                "data": data,
            }
        )

        if not accepted:
            raise ValidationError(
                "Payment verification did not pass the order checks. Please contact support."
            )

    elif provider_status in {"failed", "abandoned"}:
        PaystackTransaction.objects.filter(
            pk=payment.pk,
        ).exclude(
            status__in=["SUCCESS", "LATE_SUCCESS"],
        ).update(
            status="FAILED",
            verified_at=timezone.now(),
            raw_event={
                "event": "transaction.verify",
                "reference": payment.reference,
                "status": provider_status,
            },
        )

    elif provider_status in {"pending", "ongoing", "processing", "queued"}:
        PaystackTransaction.objects.filter(
            pk=payment.pk,
        ).exclude(
            status__in=["SUCCESS", "LATE_SUCCESS"],
        ).update(
            status="PENDING",
            verified_at=timezone.now(),
            raw_event={
                "event": "transaction.verify",
                "reference": payment.reference,
                "status": provider_status,
            },
        )

    elif provider_status == "reversed":
        PaystackTransaction.objects.filter(
            pk=payment.pk,
        ).exclude(
            status__in=["SUCCESS", "LATE_SUCCESS"],
        ).update(
            status="REVERSED",
            verified_at=timezone.now(),
            raw_event={
                "event": "transaction.verify",
                "reference": payment.reference,
                "status": provider_status,
            },
        )

    else:
        raise ValidationError("Paystack returned an unrecognized payment status.")

    payment.refresh_from_db()
    payment.order.refresh_from_db()

    return {
        "reference": payment.reference,
        "payment_status": payment.status,
        "order_status": payment.order.status,
    }
