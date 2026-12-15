import hashlib
import hmac
import json

import pytest
from django.contrib.auth import get_user_model
from django.core.exceptions import ValidationError
from django.test import override_settings

from apps.catalog.models import Category, Product, ProductVariant
from apps.consultations.models import ConsultationRequest
from apps.consultations.services import transition
from apps.inventory.models import StockLevel
from apps.inventory.services import reserve_stock
from apps.orders.models import Order
from apps.payments.models import PaystackTransaction
from apps.payments.services import apply_verified_event, valid_signature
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
    with pytest.raises(ValidationError):
        reserve_stock(v, 1)
    assert s.reserved == 2


def test_supplier_cost_not_in_public_product_serializer():
    from apps.core.serializers import ProductSerializer

    v = product_variant()
    supplier = Supplier.objects.create(name="Private supplier")
    po = ProcurementOrder.objects.create(supplier=supplier)
    ProcurementItem.objects.create(order=po, variant=v, quantity=2, unit_cost_ngn=987654)
    payload = ProductSerializer(v.product).data
    assert "unit_cost_ngn" not in json.dumps(payload) and "supplier" not in payload


def test_consultation_state_machine():
    user = get_user_model().objects.create_user(
        email="client@example.com", password="safe-pass-123"
    )
    req = ConsultationRequest.objects.create(
        customer=user, consultation_type="FREE", project_brief="PLACEHOLDER"
    )
    with pytest.raises(ValidationError):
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
    user = get_user_model().objects.create_user(email="buyer@example.com", password="safe-pass-123")
    order = Order.objects.create(user=user, fulfilment="PICKUP", subtotal_ngn=1000, total_ngn=1000)
    tx = PaystackTransaction.objects.create(order=order, reference="ref-1", amount_kobo=100000)
    event = {
        "event": "charge.success",
        "data": {"reference": "ref-1", "status": "success", "amount": 100000, "id": 42},
    }
    assert apply_verified_event(event)
    assert apply_verified_event(event)
    tx.refresh_from_db()
    order.refresh_from_db()
    assert tx.status == "SUCCESS" and order.status == "PAID"


def test_customers_cannot_read_another_customers_orders(client):
    from rest_framework.test import APIClient

    u1 = get_user_model().objects.create_user(email="one@example.com", password="safe-pass-123")
    u2 = get_user_model().objects.create_user(email="two@example.com", password="safe-pass-123")
    Order.objects.create(user=u2, fulfilment="PICKUP", subtotal_ngn=500, total_ngn=500)
    api = APIClient()
    api.force_authenticate(u1)
    response = api.get("/api/v1/orders/")
    assert response.status_code == 200 and response.data["count"] == 0


def test_stock_reservation_handles_missing_stock_record():
    variant = product_variant()

    with pytest.raises(ValidationError, match="Stock availability"):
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
