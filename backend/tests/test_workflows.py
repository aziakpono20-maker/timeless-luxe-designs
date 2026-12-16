
import hashlib
import hmac
import json
from unittest.mock import Mock, patch

import pytest
import requests
from django.contrib.auth import get_user_model
from django.core.exceptions import ValidationError as DjangoValidationError
from django.test import override_settings
from rest_framework.exceptions import ValidationError as DRFValidationError

from apps.catalog.models import Category, Product, ProductVariant
from apps.consultations.models import ConsultationRequest
from apps.consultations.services import transition
from apps.inventory.models import StockLevel
from apps.inventory.services import reserve_stock
from apps.orders.models import Order
from apps.payments.models import PaystackTransaction
from apps.payments.services import (
    apply_verified_event,
    initialize_payment,
    valid_signature,
    verify_payment,
)
from apps.procurement.models import ProcurementItem, ProcurementOrder, Supplier

pytestmark = pytest.mark.django_db


def product_variant():
    c = Category.objects.create(name="Chair", slug="chair")
    p = Product.objects.create(
        category=c,
        name="Chair",
        slug="chair-product",
        description="desc",
        fulfilment_type="IN_STOCK",
        is_active=True,
    )
    return ProductVariant.objects.create(product=p, sku="C-1", price_ngn=1000)


def test_stock_reservation_rejects_oversell():
    v = product_variant()
    s = StockLevel.objects.create(variant=v, on_hand=2)
    reserve_stock(v, 2)
    s.refresh_from_db()

    with pytest.raises(DjangoValidationError):
        reserve_stock(v, 1)

    assert s.reserved == 2


def test_supplier_cost_not_in_public_product_serializer():
    from apps.core.serializers import ProductSerializer

    v = product_variant()
    supplier = Supplier.objects.create(name="Private supplier")
    po = ProcurementOrder.objects.create(supplier=supplier)
    ProcurementItem.objects.create(
        order=po,
        variant=v,
        quantity=2,
        unit_cost_ngn=987654,
    )

    payload = ProductSerializer(v.product).data

    assert "unit_cost_ngn" not in json.dumps(payload)
    assert "supplier" not in payload


def test_consultation_state_machine():
    user = get_user_model().objects.create_user(
        email="client@example.com",
        password="safe-pass-123",
    )
    req = ConsultationRequest.objects.create(
        customer=user,
        consultation_type="FREE",
        project_brief="PLACEHOLDER",
    )

    with pytest.raises(DjangoValidationError):
        transition(req.pk, "CONFIRMED")

    transition(req.pk, "PENDING_REVIEW")
    transition(req.pk, "CONFIRMED")

    req.refresh_from_db()
    assert req.status == "CONFIRMED"


def test_paystack_signature():
    raw = b'{"event":"charge.success"}'
    secret = "test-secret"
    sig = hmac.new(secret.encode(), raw, hashlib.sha512).hexdigest()

    with override_settings(PAYSTACK_SECRET_KEY=secret):
        assert valid_signature(raw, sig)
        assert not valid_signature(raw, "wrong")


def test_webhook_idempotency():
    user = get_user_model().objects.create_user(
        email="buyer@example.com",
        password="safe-pass-123",
    )
    order = Order.objects.create(
        user=user,
        fulfilment="PICKUP",
        subtotal_ngn=1000,
        total_ngn=1000,
    )
    tx = PaystackTransaction.objects.create(
        order=order,
        reference="ref-1",
        amount_kobo=100000,
    )
    event = {
        "event": "charge.success",
        "data": {
            "reference": "ref-1",
            "status": "success",
            "amount": 100000,
            "currency": "NGN",
            "id": 42,
        },
    }

    assert apply_verified_event(event)
    assert apply_verified_event(event)

    tx.refresh_from_db()
    order.refresh_from_db()

    assert tx.status == "SUCCESS"
    assert order.status == "PAID"


def test_customers_cannot_read_another_customers_orders(client):
    from rest_framework.test import APIClient

    u1 = get_user_model().objects.create_user(
        email="one@example.com",
        password="safe-pass-123",
    )
    u2 = get_user_model().objects.create_user(
        email="two@example.com",
        password="safe-pass-123",
    )
    Order.objects.create(
        user=u2,
        fulfilment="PICKUP",
        subtotal_ngn=500,
        total_ngn=500,
    )

    api = APIClient()
    api.force_authenticate(u1)

    response = api.get("/api/v1/orders/")

    assert response.status_code == 200
    assert response.data["count"] == 0


def test_stock_reservation_handles_missing_stock_record():
    variant = product_variant()

    with pytest.raises(
        DjangoValidationError,
        match="Stock availability",
    ):
        reserve_stock(variant, 1)


def test_customer_can_add_update_and_remove_cart_item():
    from rest_framework.test import APIClient

    from apps.orders.models import CartItem

    user = get_user_model().objects.create_user(
        email="cart-customer@example.com",
        password="safe-pass-123",
    )
    variant = product_variant()
    StockLevel.objects.create(variant=variant, on_hand=10)

    api = APIClient()
    api.force_authenticate(user)

    response = api.post(
        "/api/v1/cart/items/",
        {"variant_id": variant.id, "quantity": 2},
        format="json",
    )

    assert response.status_code == 200
    assert response.data["subtotal_ngn"] == 2000

    item_id = response.data["items"][0]["id"]

    response = api.patch(
        f"/api/v1/cart/items/{item_id}/",
        {"quantity": 3},
        format="json",
    )

    assert response.status_code == 200
    assert response.data["subtotal_ngn"] == 3000

    response = api.delete(f"/api/v1/cart/items/{item_id}/")

    assert response.status_code == 200
    assert response.data["items"] == []
    assert response.data["subtotal_ngn"] == 0
    assert CartItem.objects.filter(cart__user=user).count() == 0


def test_cart_rejects_in_stock_variant_without_stock_record():
    from rest_framework.test import APIClient

    user = get_user_model().objects.create_user(
        email="no-stock@example.com",
        password="safe-pass-123",
    )
    variant = product_variant()

    api = APIClient()
    api.force_authenticate(user)

    response = api.post(
        "/api/v1/cart/items/",
        {"variant_id": variant.id, "quantity": 1},
        format="json",
    )

    assert response.status_code == 400
    assert "quantity" in response.data


def test_guest_cart_merge_combines_existing_cart_quantity():
    from rest_framework.test import APIClient

    from apps.orders.models import Cart, CartItem

    user = get_user_model().objects.create_user(
        email="merge-customer@example.com",
        password="safe-pass-123",
    )
    variant = product_variant()
    StockLevel.objects.create(variant=variant, on_hand=10)

    cart = Cart.objects.create(user=user)
    CartItem.objects.create(
        cart=cart,
        variant=variant,
        quantity=1,
    )

    api = APIClient()
    api.force_authenticate(user)

    response = api.post(
        "/api/v1/cart/merge/",
        {"items": [{"variant_id": variant.id, "quantity": 2}]},
        format="json",
    )

    assert response.status_code == 200
    assert response.data["items"][0]["quantity"] == 3
    assert response.data["subtotal_ngn"] == 3000


def create_catalogue_staff(email, role):
    user = get_user_model().objects.create_user(
        email=email,
        password="safe-pass-123",
    )
    user.is_staff = True
    user.staff_role = role
    user.save(update_fields=["is_staff", "staff_role"])
    return user


def test_sales_staff_can_view_but_cannot_edit_products():
    from rest_framework.test import APIClient

    variant = product_variant()
    staff = create_catalogue_staff("sales@example.com", "SALES")

    api = APIClient()
    api.force_authenticate(staff)

    response = api.get("/api/v1/admin/catalog/products/")
    assert response.status_code == 200

    response = api.patch(
        f"/api/v1/admin/catalog/products/{variant.product.id}/",
        {"description": "Changed by sales"},
        format="json",
    )
    assert response.status_code == 403


def test_content_staff_can_edit_description_and_publish():
    from rest_framework.test import APIClient

    variant = product_variant()
    staff = create_catalogue_staff("content@example.com", "CONTENT")

    api = APIClient()
    api.force_authenticate(staff)

    response = api.patch(
        f"/api/v1/admin/catalog/products/{variant.product.id}/",
        {"description": "Updated product description"},
        format="json",
    )
    assert response.status_code == 200

    variant.product.refresh_from_db()
    assert variant.product.description == "Updated product description"

    response = api.patch(
        f"/api/v1/admin/catalog/products/{variant.product.id}/",
        {"is_active": True},
        format="json",
    )
    assert response.status_code == 200

    variant.product.refresh_from_db()
    assert variant.product.is_active is True


def test_content_staff_cannot_change_product_placeholder_status():
    from rest_framework.test import APIClient

    variant = product_variant()
    staff = create_catalogue_staff("content-limits@example.com", "CONTENT")

    api = APIClient()
    api.force_authenticate(staff)

    response = api.patch(
        f"/api/v1/admin/catalog/products/{variant.product.id}/",
        {"is_placeholder": True},
        format="json",
    )
    assert response.status_code == 403


def test_procurement_staff_can_change_variant_price():
    from rest_framework.test import APIClient

    variant = product_variant()
    staff = create_catalogue_staff(
        "procurement@example.com",
        "PROCUREMENT",
    )

    api = APIClient()
    api.force_authenticate(staff)

    response = api.patch(
        f"/api/v1/admin/catalog/variants/{variant.id}/",
        {"price_ngn": 2500},
        format="json",
    )
    assert response.status_code == 200

    variant.refresh_from_db()
    assert variant.price_ngn == 2500


def test_procurement_staff_cannot_publish_products():
    from rest_framework.test import APIClient

    variant = product_variant()
    staff = create_catalogue_staff(
        "procurement-publish@example.com",
        "PROCUREMENT",
    )

    api = APIClient()
    api.force_authenticate(staff)

    response = api.patch(
        f"/api/v1/admin/catalog/products/{variant.product.id}/",
        {"is_active": True},
        format="json",
    )
    assert response.status_code == 403


def test_customer_cannot_access_admin_catalogue():
    from rest_framework.test import APIClient

    user = get_user_model().objects.create_user(
        email="ordinary-customer@example.com",
        password="safe-pass-123",
    )

    api = APIClient()
    api.force_authenticate(user)

    response = api.get("/api/v1/admin/catalog/products/")
    assert response.status_code == 403


def test_owner_can_publish_products():
    from rest_framework.test import APIClient

    variant = product_variant()
    staff = create_catalogue_staff("owner@example.com", "OWNER")

    api = APIClient()
    api.force_authenticate(staff)

    response = api.patch(
        f"/api/v1/admin/catalog/products/{variant.product.id}/",
        {"is_active": True, "is_placeholder": True},
        format="json",
    )
    assert response.status_code == 200

    variant.product.refresh_from_db()
    assert variant.product.is_active is True
    assert variant.product.is_placeholder is True


def test_procurement_staff_cannot_move_variant_to_another_product():
    from rest_framework.test import APIClient

    variant = product_variant()

    other_category = Category.objects.create(
        name="Table",
        slug="table",
    )
    other_product = Product.objects.create(
        category=other_category,
        name="Table",
        slug="table-product",
        description="Another product",
        fulfilment_type="IN_STOCK",
        is_active=True,
    )

    staff = create_catalogue_staff(
        "procurement-move@example.com",
        "PROCUREMENT",
    )

    api = APIClient()
    api.force_authenticate(staff)

    response = api.patch(
        f"/api/v1/admin/catalog/variants/{variant.id}/",
        {"product": other_product.id},
        format="json",
    )

    assert response.status_code == 400

    variant.refresh_from_db()
    assert variant.product_id != other_product.id


def test_content_staff_cannot_move_image_to_another_product():
    from rest_framework.test import APIClient

    from apps.catalog.models import ProductImage

    variant = product_variant()

    other_category = Category.objects.create(
        name="Table",
        slug="table",
    )
    other_product = Product.objects.create(
        category=other_category,
        name="Table",
        slug="table-product",
        description="Another product",
        fulfilment_type="IN_STOCK",
        is_active=True,
    )

    product_image = ProductImage.objects.create(
        product=variant.product,
        image="products/test-image.jpg",
        alt_text="Test image",
    )

    staff = create_catalogue_staff(
        "content-move@example.com",
        "CONTENT",
    )

    api = APIClient()
    api.force_authenticate(staff)

    response = api.patch(
        f"/api/v1/admin/catalog/images/{product_image.id}/",
        {"product": other_product.id},
        format="json",
    )

    assert response.status_code == 400

    product_image.refresh_from_db()
    assert product_image.product_id != other_product.id


def test_consuming_reserved_stock_reduces_on_hand_and_reserved():
    from apps.inventory.services import consume_reserved_stock

    variant = product_variant()
    stock = StockLevel.objects.create(
        variant=variant,
        on_hand=5,
        reserved=3,
    )

    consume_reserved_stock(variant, 2)

    stock.refresh_from_db()
    assert stock.on_hand == 3
    assert stock.reserved == 1


def test_releasing_reserved_stock_preserves_on_hand():
    from apps.inventory.services import release_reserved_stock

    variant = product_variant()
    stock = StockLevel.objects.create(
        variant=variant,
        on_hand=5,
        reserved=3,
    )

    release_reserved_stock(variant, 2)

    stock.refresh_from_db()
    assert stock.on_hand == 5
    assert stock.reserved == 1


def test_stock_cannot_be_consumed_or_released_beyond_reservation():
    from apps.inventory.services import (
        consume_reserved_stock,
        release_reserved_stock,
    )

    variant = product_variant()
    stock = StockLevel.objects.create(
        variant=variant,
        on_hand=5,
        reserved=1,
    )

    with pytest.raises(DjangoValidationError):
        consume_reserved_stock(variant, 2)

    with pytest.raises(DjangoValidationError):
        release_reserved_stock(variant, 2)

    stock.refresh_from_db()
    assert stock.on_hand == 5
    assert stock.reserved == 1


def test_successful_payment_consumes_reserved_stock():
    from apps.orders.models import OrderItem

    user = get_user_model().objects.create_user(
        email="stock-buyer@example.com",
        password="safe-pass-123",
    )
    variant = product_variant()
    stock = StockLevel.objects.create(
        variant=variant,
        on_hand=5,
        reserved=2,
    )
    order = Order.objects.create(
        user=user,
        fulfilment="PICKUP",
        subtotal_ngn=2000,
        total_ngn=2000,
    )
    OrderItem.objects.create(
        order=order,
        variant=variant,
        product_name=variant.product.name,
        sku=variant.sku,
        unit_price_ngn=1000,
        quantity=2,
    )
    tx = PaystackTransaction.objects.create(
        order=order,
        reference="stock-payment-1",
        amount_kobo=200000,
    )

    event = {
        "event": "charge.success",
        "data": {
            "reference": tx.reference,
            "status": "success",
            "amount": 200000,
            "currency": "NGN",
            "id": 101,
        },
    }

    assert apply_verified_event(event)

    stock.refresh_from_db()
    order.refresh_from_db()

    assert stock.on_hand == 3
    assert stock.reserved == 0
    assert order.status == "PAID"
    assert order.stock_consumed_at is not None


def test_duplicate_webhook_does_not_consume_stock_twice():
    from apps.orders.models import OrderItem

    user = get_user_model().objects.create_user(
        email="duplicate-buyer@example.com",
        password="safe-pass-123",
    )
    variant = product_variant()
    stock = StockLevel.objects.create(
        variant=variant,
        on_hand=5,
        reserved=2,
    )
    order = Order.objects.create(
        user=user,
        fulfilment="PICKUP",
        subtotal_ngn=2000,
        total_ngn=2000,
    )
    OrderItem.objects.create(
        order=order,
        variant=variant,
        product_name=variant.product.name,
        sku=variant.sku,
        unit_price_ngn=1000,
        quantity=2,
    )
    tx = PaystackTransaction.objects.create(
        order=order,
        reference="duplicate-payment-1",
        amount_kobo=200000,
    )

    event = {
        "event": "charge.success",
        "data": {
            "reference": tx.reference,
            "status": "success",
            "amount": 200000,
            "currency": "NGN",
            "id": 102,
        },
    }

    assert apply_verified_event(event)
    assert apply_verified_event(event)

    stock.refresh_from_db()

    assert stock.on_hand == 3
    assert stock.reserved == 0


def test_wrong_payment_amount_does_not_consume_stock():
    from apps.orders.models import OrderItem

    user = get_user_model().objects.create_user(
        email="wrong-amount@example.com",
        password="safe-pass-123",
    )
    variant = product_variant()
    stock = StockLevel.objects.create(
        variant=variant,
        on_hand=5,
        reserved=2,
    )
    order = Order.objects.create(
        user=user,
        fulfilment="PICKUP",
        subtotal_ngn=2000,
        total_ngn=2000,
    )
    OrderItem.objects.create(
        order=order,
        variant=variant,
        product_name=variant.product.name,
        sku=variant.sku,
        unit_price_ngn=1000,
        quantity=2,
    )
    tx = PaystackTransaction.objects.create(
        order=order,
        reference="wrong-amount-payment",
        amount_kobo=200000,
    )

    event = {
        "event": "charge.success",
        "data": {
            "reference": tx.reference,
            "status": "success",
            "amount": 100000,
            "currency": "NGN",
            "id": 103,
        },
    }

    assert not apply_verified_event(event)

    stock.refresh_from_db()
    order.refresh_from_db()

    assert stock.on_hand == 5
    assert stock.reserved == 2
    assert order.status == "PENDING_PAYMENT"
    assert order.stock_consumed_at is None


def test_cancelled_order_records_late_payment_for_review():
    from apps.orders.models import OrderEvent, OrderItem

    user = get_user_model().objects.create_user(
        email="cancelled-buyer@example.com",
        password="safe-pass-123",
    )
    variant = product_variant()
    stock = StockLevel.objects.create(
        variant=variant,
        on_hand=5,
        reserved=2,
    )
    order = Order.objects.create(
        user=user,
        fulfilment="PICKUP",
        subtotal_ngn=2000,
        total_ngn=2000,
        status="CANCELLED",
    )
    OrderItem.objects.create(
        order=order,
        variant=variant,
        product_name=variant.product.name,
        sku=variant.sku,
        unit_price_ngn=1000,
        quantity=2,
    )
    tx = PaystackTransaction.objects.create(
        order=order,
        reference="cancelled-payment-1",
        amount_kobo=200000,
    )

    event = {
        "event": "charge.success",
        "data": {
            "reference": tx.reference,
            "status": "success",
            "amount": 200000,
            "currency": "NGN",
            "id": 104,
        },
    }

    assert apply_verified_event(event)

    stock.refresh_from_db()
    order.refresh_from_db()
    tx.refresh_from_db()

    assert tx.status == "LATE_SUCCESS"
    assert order.status == "CANCELLED"
    assert order.stock_consumed_at is None

    # A late payment must not consume or release reserved stock.
    assert stock.on_hand == 5
    assert stock.reserved == 2

    assert OrderEvent.objects.filter(
        order=order,
        status="PAYMENT_REVIEW",
    ).exists()


def create_cancellable_order(user, variant, quantity=2):
    from apps.orders.models import OrderItem

    stock = StockLevel.objects.create(
        variant=variant,
        on_hand=5,
        reserved=quantity,
    )

    order = Order.objects.create(
        user=user,
        fulfilment="PICKUP",
        subtotal_ngn=quantity * variant.price_ngn,
        total_ngn=quantity * variant.price_ngn,
    )

    OrderItem.objects.create(
        order=order,
        variant=variant,
        product_name=variant.product.name,
        sku=variant.sku,
        unit_price_ngn=variant.price_ngn,
        quantity=quantity,
    )

    return order, stock


def test_customer_can_cancel_pending_order_and_release_reserved_stock():
    from rest_framework.test import APIClient

    from apps.orders.models import OrderEvent

    user = get_user_model().objects.create_user(
        email="cancel-owner@example.com",
        password="safe-pass-123",
    )
    variant = product_variant()
    order, stock = create_cancellable_order(user, variant)

    api = APIClient()
    api.force_authenticate(user)

    response = api.post(f"/api/v1/orders/{order.pk}/cancel/")

    order.refresh_from_db()
    stock.refresh_from_db()

    assert response.status_code == 200
    assert order.status == "CANCELLED"
    assert stock.on_hand == 5
    assert stock.reserved == 0
    assert OrderEvent.objects.filter(
        order=order,
        status="CANCELLED",
    ).exists()


def test_customer_cannot_cancel_another_customers_order():
    from rest_framework.test import APIClient

    owner = get_user_model().objects.create_user(
        email="real-owner@example.com",
        password="safe-pass-123",
    )
    other_user = get_user_model().objects.create_user(
        email="other-customer@example.com",
        password="safe-pass-123",
    )

    variant = product_variant()
    order, stock = create_cancellable_order(owner, variant)

    api = APIClient()
    api.force_authenticate(other_user)

    response = api.post(f"/api/v1/orders/{order.pk}/cancel/")

    order.refresh_from_db()
    stock.refresh_from_db()

    assert response.status_code == 404
    assert order.status == "PENDING_PAYMENT"
    assert stock.reserved == 2
    assert stock.on_hand == 5


def test_customer_cannot_cancel_paid_order():
    from rest_framework.test import APIClient

    user = get_user_model().objects.create_user(
        email="paid-customer@example.com",
        password="safe-pass-123",
    )
    variant = product_variant()
    order, stock = create_cancellable_order(user, variant)
    order.status = "PAID"
    order.save(update_fields=["status"])

    api = APIClient()
    api.force_authenticate(user)

    response = api.post(f"/api/v1/orders/{order.pk}/cancel/")

    order.refresh_from_db()
    stock.refresh_from_db()

    assert response.status_code == 400
    assert order.status == "PAID"
    assert stock.reserved == 2
    assert stock.on_hand == 5


def test_repeated_cancellation_does_not_release_stock_twice():
    from rest_framework.test import APIClient

    user = get_user_model().objects.create_user(
        email="repeat-cancel@example.com",
        password="safe-pass-123",
    )
    variant = product_variant()
    order, stock = create_cancellable_order(user, variant)

    api = APIClient()
    api.force_authenticate(user)

    first_response = api.post(
        f"/api/v1/orders/{order.pk}/cancel/"
    )
    second_response = api.post(
        f"/api/v1/orders/{order.pk}/cancel/"
    )

    stock.refresh_from_db()
    order.refresh_from_db()

    assert first_response.status_code == 200
    assert second_response.status_code == 400
    assert order.status == "CANCELLED"
    assert stock.reserved == 0
    assert stock.on_hand == 5


def test_payment_initialization_creates_transaction():
    user = get_user_model().objects.create_user(
        email="initialize-buyer@example.com",
        password="safe-pass-123",
    )
    order = Order.objects.create(
        user=user,
        fulfilment="PICKUP",
        subtotal_ngn=2000,
        total_ngn=2000,
    )

    response = Mock()
    response.json.return_value = {
        "status": True,
        "data": {
            "authorization_url": "https://checkout.paystack.com/test",
        },
    }

    with (
        override_settings(
            PAYSTACK_SECRET_KEY="test-secret",
            PAYSTACK_BASE_URL="https://api.paystack.co",
        ),
        patch(
            "apps.payments.services.requests.post",
            return_value=response,
        ) as post,
    ):
        result = initialize_payment(order)

    tx = PaystackTransaction.objects.get(order=order)

    assert tx.status == "INITIALIZED"
    assert tx.amount_kobo == 200000
    assert tx.authorization_url == "https://checkout.paystack.com/test"
    assert result["reference"] == tx.reference
    assert post.call_count == 1


def test_payment_initialization_reuses_existing_authorization_url():
    user = get_user_model().objects.create_user(
        email="reuse-buyer@example.com",
        password="safe-pass-123",
    )
    order = Order.objects.create(
        user=user,
        fulfilment="PICKUP",
        subtotal_ngn=2000,
        total_ngn=2000,
    )
    tx = PaystackTransaction.objects.create(
        order=order,
        reference="existing-payment",
        amount_kobo=200000,
        status="INITIALIZED",
        authorization_url="https://checkout.paystack.com/existing",
    )

    with patch("apps.payments.services.requests.post") as post:
        result = initialize_payment(order)

    assert result == {
        "reference": tx.reference,
        "authorization_url": tx.authorization_url,
    }
    assert PaystackTransaction.objects.filter(order=order).count() == 1
    post.assert_not_called()


def test_payment_initialization_timeout_persists_unknown_status():
    user = get_user_model().objects.create_user(
        email="timeout-buyer@example.com",
        password="safe-pass-123",
    )
    order = Order.objects.create(
        user=user,
        fulfilment="PICKUP",
        subtotal_ngn=2000,
        total_ngn=2000,
    )

    with (
        override_settings(
            PAYSTACK_SECRET_KEY="test-secret",
            PAYSTACK_BASE_URL="https://api.paystack.co",
        ),
        patch(
            "apps.payments.services.requests.post",
            side_effect=requests.Timeout("Provider timeout"),
        ),
        pytest.raises(DRFValidationError),
    ):
        initialize_payment(order)

    tx = PaystackTransaction.objects.get(order=order)
    assert tx.status == "INIT_UNKNOWN"


def test_payment_initialization_rejects_definitive_provider_failure():
    user = get_user_model().objects.create_user(
        email="failed-buyer@example.com",
        password="safe-pass-123",
    )
    order = Order.objects.create(
        user=user,
        fulfilment="PICKUP",
        subtotal_ngn=2000,
        total_ngn=2000,
    )

    response = Mock()
    response.json.return_value = {
        "status": False,
        "message": "Rejected",
    }

    with (
        override_settings(
            PAYSTACK_SECRET_KEY="test-secret",
            PAYSTACK_BASE_URL="https://api.paystack.co",
        ),
        patch(
            "apps.payments.services.requests.post",
            return_value=response,
        ),
        pytest.raises(DRFValidationError),
    ):
        initialize_payment(order)

    tx = PaystackTransaction.objects.get(order=order)
    assert tx.status == "INIT_FAILED"

def create_payment_for_verification(email="verify-buyer@example.com"):
    user = get_user_model().objects.create_user(
        email=email,
        password="safe-pass-123",
    )
    order = Order.objects.create(
        user=user,
        fulfilment="PICKUP",
        subtotal_ngn=2000,
        total_ngn=2000,
    )
    payment = PaystackTransaction.objects.create(
        order=order,
        reference=f"verify-{email}",
        amount_kobo=200000,
        status="INITIALIZED",
    )
    return user, order, payment


def mock_paystack_verification(data):
    response = Mock()
    response.json.return_value = {
        "status": True,
        "data": data,
    }
    return response


def test_payment_verification_success_consumes_reserved_stock():
    from apps.orders.models import OrderItem

    user, order, payment = create_payment_for_verification()
    variant = product_variant()

    stock = StockLevel.objects.create(
        variant=variant,
        on_hand=5,
        reserved=2,
    )

    OrderItem.objects.create(
        order=order,
        variant=variant,
        product_name=variant.product.name,
        sku=variant.sku,
        unit_price_ngn=1000,
        quantity=2,
    )

    response = mock_paystack_verification({
        "reference": payment.reference,
        "status": "success",
        "amount": 200000,
        "currency": "NGN",
        "id": 501,
    })

    with (
        override_settings(
            PAYSTACK_SECRET_KEY="test-secret",
            PAYSTACK_BASE_URL="https://api.paystack.co",
        ),
        patch(
            "apps.payments.services.requests.get",
            return_value=response,
        ) as get,
    ):
        result = verify_payment(payment)

    payment.refresh_from_db()
    order.refresh_from_db()
    stock.refresh_from_db()

    assert result["payment_status"] == "SUCCESS"
    assert result["order_status"] == "PAID"
    assert payment.status == "SUCCESS"
    assert order.status == "PAID"
    assert stock.on_hand == 3
    assert stock.reserved == 0
    assert payment.provider_id == "501"

    get.assert_called_once()


@pytest.mark.parametrize(
    ("provider_status", "expected_status"),
    [
        ("pending", "PENDING"),
        ("ongoing", "PENDING"),
        ("processing", "PENDING"),
        ("queued", "PENDING"),
        ("failed", "FAILED"),
        ("abandoned", "FAILED"),
        ("reversed", "REVERSED"),
    ],
)
def test_payment_verification_records_provider_status(
    provider_status,
    expected_status,
):
    user, order, payment = create_payment_for_verification(
        email=f"{provider_status}@example.com",
    )

    response = mock_paystack_verification({
        "reference": payment.reference,
        "status": provider_status,
        "amount": 200000,
        "currency": "NGN",
    })

    with (
        override_settings(
            PAYSTACK_SECRET_KEY="test-secret",
            PAYSTACK_BASE_URL="https://api.paystack.co",
        ),
        patch(
            "apps.payments.services.requests.get",
            return_value=response,
        ),
    ):
        result = verify_payment(payment)

    payment.refresh_from_db()

    assert result["payment_status"] == expected_status
    assert payment.status == expected_status


def test_payment_verification_rejects_wrong_reference():
    user, order, payment = create_payment_for_verification(
        email="wrong-reference@example.com",
    )

    response = mock_paystack_verification({
        "reference": "different-reference",
        "status": "success",
        "amount": 200000,
        "currency": "NGN",
    })

    with (
        override_settings(
            PAYSTACK_SECRET_KEY="test-secret",
            PAYSTACK_BASE_URL="https://api.paystack.co",
        ),
        patch(
            "apps.payments.services.requests.get",
            return_value=response,
        ),
        pytest.raises(DRFValidationError),
    ):
        verify_payment(payment)

    payment.refresh_from_db()
    assert payment.status == "INITIALIZED"


@pytest.mark.parametrize(
    ("amount", "currency"),
    [
        (100000, "NGN"),
        (200000, "USD"),
        (True, "NGN"),
    ],
)
def test_payment_verification_rejects_wrong_amount_or_currency(
    amount,
    currency,
):
    user, order, payment = create_payment_for_verification(
        email=f"invalid-{amount}-{currency}@example.com",
    )

    response = mock_paystack_verification({
        "reference": payment.reference,
        "status": "success",
        "amount": amount,
        "currency": currency,
    })

    with (
        override_settings(
            PAYSTACK_SECRET_KEY="test-secret",
            PAYSTACK_BASE_URL="https://api.paystack.co",
        ),
        patch(
            "apps.payments.services.requests.get",
            return_value=response,
        ),
        pytest.raises(DRFValidationError),
    ):
        verify_payment(payment)

    payment.refresh_from_db()
    assert payment.status == "INITIALIZED"


def test_payment_verification_provider_timeout():
    user, order, payment = create_payment_for_verification(
        email="verify-timeout@example.com",
    )

    with (
        override_settings(
            PAYSTACK_SECRET_KEY="test-secret",
            PAYSTACK_BASE_URL="https://api.paystack.co",
        ),
        patch(
            "apps.payments.services.requests.get",
            side_effect=requests.Timeout("Provider timeout"),
        ),
        pytest.raises(DRFValidationError),
    ):
        verify_payment(payment)

    payment.refresh_from_db()
    assert payment.status == "INITIALIZED"


def test_payment_verification_reuses_already_successful_payment():
    user, order, payment = create_payment_for_verification(
        email="already-paid@example.com",
    )

    payment.status = "SUCCESS"
    payment.save(update_fields=["status"])

    order.status = "PAID"
    order.save(update_fields=["status"])

    with patch("apps.payments.services.requests.get") as get:
        result = verify_payment(payment)

    assert result["payment_status"] == "SUCCESS"
    assert result["order_status"] == "PAID"
    get.assert_not_called()

def test_customer_can_verify_own_payment():
    from rest_framework.test import APIClient

    user, order, payment = create_payment_for_verification(
        email="payment-owner@example.com",
    )

    response = mock_paystack_verification({
        "reference": payment.reference,
        "status": "pending",
        "amount": 200000,
        "currency": "NGN",
    })

    api = APIClient()
    api.force_authenticate(user)

    with (
        override_settings(
            PAYSTACK_SECRET_KEY="test-secret",
            PAYSTACK_BASE_URL="https://api.paystack.co",
        ),
        patch(
            "apps.payments.services.requests.get",
            return_value=response,
        ),
    ):
        result = api.post(
            "/api/v1/payments/verify/",
            {"reference": payment.reference},
            format="json",
        )

    assert result.status_code == 200
    assert result.data["payment_status"] == "PENDING"


def test_customer_cannot_verify_another_customers_payment():
    from rest_framework.test import APIClient

    owner, order, payment = create_payment_for_verification(
        email="real-payment-owner@example.com",
    )

    other_user = get_user_model().objects.create_user(
        email="other-payment-customer@example.com",
        password="safe-pass-123",
    )

    api = APIClient()
    api.force_authenticate(other_user)

    with patch("apps.payments.services.requests.get") as get:
        response = api.post(
            "/api/v1/payments/verify/",
            {"reference": payment.reference},
            format="json",
        )

    assert response.status_code == 404
    get.assert_not_called()


def test_unauthenticated_customer_cannot_verify_payment():
    from rest_framework.test import APIClient

    user, order, payment = create_payment_for_verification(
        email="unauthenticated-payment@example.com",
    )

    api = APIClient()

    with patch("apps.payments.services.requests.get") as get:
        response = api.post(
            "/api/v1/payments/verify/",
            {"reference": payment.reference},
            format="json",
        )

    assert response.status_code == 403
    get.assert_not_called()
