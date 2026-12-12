import hashlib,hmac,json,pytest
from django.core.exceptions import ValidationError
from django.test import override_settings
from django.contrib.auth import get_user_model
from apps.catalog.models import Category,Product,ProductVariant
from apps.inventory.models import StockLevel
from apps.inventory.services import reserve_stock
from apps.procurement.models import Supplier,ProcurementOrder,ProcurementItem
from apps.consultations.models import ConsultationRequest
from apps.consultations.services import transition
from apps.orders.models import Order
from apps.payments.models import PaystackTransaction
from apps.payments.services import valid_signature,apply_verified_event
pytestmark=pytest.mark.django_db
def product_variant():
 c=Category.objects.create(name="Chair",slug="chair"); p=Product.objects.create(category=c,name="Chair",slug="chair-product",description="desc",fulfilment_type="IN_STOCK",is_active=True); return ProductVariant.objects.create(product=p,sku="C-1",price_ngn=1000)
def test_stock_reservation_rejects_oversell():
 v=product_variant(); s=StockLevel.objects.create(variant=v,on_hand=2)
 reserve_stock(v,2); s.refresh_from_db()
 with pytest.raises(ValidationError): reserve_stock(v,1)
 assert s.reserved==2
def test_supplier_cost_not_in_public_product_serializer():
 from apps.core.serializers import ProductSerializer
 v=product_variant(); supplier=Supplier.objects.create(name="Private supplier"); po=ProcurementOrder.objects.create(supplier=supplier); ProcurementItem.objects.create(order=po,variant=v,quantity=2,unit_cost_ngn=987654)
 payload=ProductSerializer(v.product).data
 assert "unit_cost_ngn" not in json.dumps(payload) and "supplier" not in payload
def test_consultation_state_machine():
 user=get_user_model().objects.create_user(email="client@example.com",password="safe-pass-123"); req=ConsultationRequest.objects.create(customer=user,consultation_type="FREE",project_brief="PLACEHOLDER")
 with pytest.raises(ValidationError): transition(req.pk,"CONFIRMED")
 transition(req.pk,"PENDING_REVIEW"); transition(req.pk,"CONFIRMED"); req.refresh_from_db(); assert req.status=="CONFIRMED"
def test_paystack_signature():
 raw=b'{"event":"charge.success"}'; secret="test-secret"; sig=hmac.new(secret.encode(),raw,hashlib.sha512).hexdigest()
 with override_settings(PAYSTACK_SECRET_KEY=secret):
  assert valid_signature(raw,sig); assert not valid_signature(raw,"wrong")
def test_webhook_idempotency():
 user=get_user_model().objects.create_user(email="buyer@example.com",password="safe-pass-123"); order=Order.objects.create(user=user,fulfilment="PICKUP",subtotal_ngn=1000,total_ngn=1000); tx=PaystackTransaction.objects.create(order=order,reference="ref-1",amount_kobo=100000)
 event={"event":"charge.success","data":{"reference":"ref-1","status":"success","amount":100000,"id":42}}
 assert apply_verified_event(event); assert apply_verified_event(event); tx.refresh_from_db(); order.refresh_from_db(); assert tx.status=="SUCCESS" and order.status=="PAID"
def test_customers_cannot_read_another_customers_orders(client):
 from rest_framework.test import APIClient
 u1=get_user_model().objects.create_user(email="one@example.com",password="safe-pass-123"); u2=get_user_model().objects.create_user(email="two@example.com",password="safe-pass-123"); Order.objects.create(user=u2,fulfilment="PICKUP",subtotal_ngn=500,total_ngn=500)
 api=APIClient(); api.force_authenticate(u1); response=api.get("/api/v1/orders/"); assert response.status_code==200 and response.data["count"]==0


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