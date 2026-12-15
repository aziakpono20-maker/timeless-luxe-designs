import hashlib
import hmac
import uuid

import requests
from django.conf import settings
from django.db import transaction
from django.utils import timezone
from rest_framework.exceptions import ValidationError

from apps.orders.models import Order, OrderEvent

from .models import PaystackTransaction


def initialize_payment(order):
    reference = f"TL-{uuid.uuid4().hex}"
    amount = order.total_ngn * 100

    response = requests.post(
        f"{settings.PAYSTACK_BASE_URL}/transaction/initialize",
        headers={
            "Authorization": f"Bearer {settings.PAYSTACK_SECRET_KEY}",
        },
        json={
            "email": order.user.email,
            "amount": amount,
            "reference": reference,
        },
        timeout=20,
    )
    response.raise_for_status()
    payload = response.json()

    if not payload.get("status"):
        raise ValidationError("Payment provider initialization failed")

    PaystackTransaction.objects.create(
        order=order,
        reference=reference,
        amount_kobo=amount,
    )

    return {
        "reference": reference,
        "authorization_url": payload["data"]["authorization_url"],
    }


def valid_signature(raw_body, signature):
    expected = hmac.new(
        settings.PAYSTACK_SECRET_KEY.encode(),
        raw_body,
        hashlib.sha512,
    ).hexdigest()

    return bool(signature) and hmac.compare_digest(expected, signature)


@transaction.atomic
def apply_verified_event(event):
    data = event.get("data", {})
    ref = data.get("reference")

    tx = (
        PaystackTransaction.objects.select_for_update()
        .filter(reference=ref)
        .first()
    )

    if not tx:
        return False

    if tx.status == "SUCCESS":
        return True

    if (
        event.get("event") != "charge.success"
        or data.get("status") != "success"
        or int(data.get("amount", -1)) != tx.amount_kobo
    ):
        return False

    tx.status = "SUCCESS"
    tx.provider_id = str(data.get("id", ""))
    tx.verified_at = timezone.now()
    tx.raw_event = {
        "event": "charge.success",
        "reference": ref,
    }
    tx.save()

    order = Order.objects.select_for_update().get(pk=tx.order_id)

    if order.status == "PENDING_PAYMENT":
        order.status = "PAID"
        order.save(update_fields=["status"])
        OrderEvent.objects.create(
            order=order,
            status="PAID",
            note="Paystack payment verified",
        )

    return True
