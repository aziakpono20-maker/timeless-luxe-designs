import json
from django.core.exceptions import ValidationError as DjangoValidationError
from django.db import transaction
from rest_framework import filters, generics, permissions, status, viewsets
from rest_framework.decorators import api_view, permission_classes
from rest_framework.exceptions import ValidationError
from rest_framework.response import Response
from rest_framework.throttling import AnonRateThrottle
from apps.accounts.models import Address
from apps.catalog.models import Category, Product
from apps.consultations.models import ConsultationRequest
from apps.consultations.services import transition
from apps.enquiries.models import Enquiry
from apps.inventory.services import reserve_stock
from apps.orders.models import Cart, Order, OrderEvent, OrderItem
from apps.payments.services import apply_verified_event, initialize_payment, valid_signature
from apps.portfolio.models import Project
from .permissions import ConsultationManagerPermission
from .serializers import AddressSerializer, CategorySerializer, ConsultationSerializer, EnquirySerializer, OrderSerializer, ProductSerializer, ProjectSerializer

class EnquiryThrottle(AnonRateThrottle):
    scope = "enquiry"

class ConsultationThrottle(AnonRateThrottle):
    scope = "consultation"

class ProductViewSet(viewsets.ReadOnlyModelViewSet):
    queryset = Product.objects.filter(is_active=True).select_related("category").prefetch_related("variants", "images")
    serializer_class = ProductSerializer
    lookup_field = "slug"
    search_fields = ["name", "description"]
    ordering_fields = ["name", "created_at"]
    filterset_fields = ["category__slug", "fulfilment_type"]

    def get_queryset(self):
        qs = super().get_queryset()
        low = self.request.query_params.get("min_price")
        high = self.request.query_params.get("max_price")
        if low:
            qs = qs.filter(variants__price_ngn__gte=low)
        if high:
            qs = qs.filter(variants__price_ngn__lte=high)
        return qs.distinct()

class CategoryViewSet(viewsets.ReadOnlyModelViewSet):
    queryset = Category.objects.filter(is_active=True)
    serializer_class = CategorySerializer
    lookup_field = "slug"

class ProjectViewSet(viewsets.ReadOnlyModelViewSet):
    queryset = Project.objects.filter(is_published=True).prefetch_related("gallery")
    serializer_class = ProjectSerializer
    lookup_field = "slug"

class AddressViewSet(viewsets.ModelViewSet):
    serializer_class = AddressSerializer
    permission_classes = [permissions.IsAuthenticated]

    def get_queryset(self):
        return Address.objects.filter(user=self.request.user)

    def perform_create(self, serializer):
        serializer.save(user=self.request.user)

class MyOrders(generics.ListAPIView):
    serializer_class = OrderSerializer
    permission_classes = [permissions.IsAuthenticated]

    def get_queryset(self):
        return Order.objects.filter(user=self.request.user).prefetch_related("items")

class MyConsultations(generics.ListAPIView):
    serializer_class = ConsultationSerializer
    permission_classes = [permissions.IsAuthenticated]

    def get_queryset(self):
        return ConsultationRequest.objects.filter(customer=self.request.user)

class CreateConsultation(generics.CreateAPIView):
    serializer_class = ConsultationSerializer
    permission_classes = [permissions.IsAuthenticated]
    throttle_classes = [ConsultationThrottle]

    def perform_create(self, serializer):
        serializer.save(customer=self.request.user)

class CreateEnquiry(generics.CreateAPIView):
    serializer_class = EnquirySerializer
    queryset = Enquiry.objects.all()
    permission_classes = [permissions.AllowAny]
    throttle_classes = [EnquiryThrottle]

@api_view(["GET"])
@permission_classes([permissions.IsAuthenticated])
def me(request):
    return Response({"id": request.user.id, "email": request.user.email, "staff_role": request.user.staff_role})

@api_view(["POST"])
@permission_classes([permissions.IsAuthenticated])
def checkout(request):
    cart = Cart.objects.filter(user=request.user).first()
    if not cart or not cart.items.exists():
        raise ValidationError("Your cart is empty")
    fulfilment = request.data.get("fulfilment")
    address = request.data.get("delivery_address", {})
    if fulfilment not in ["DELIVERY", "PICKUP"]:
        raise ValidationError("Choose delivery or pickup")
    if fulfilment == "DELIVERY" and not address:
        raise ValidationError("Delivery address is required")
    with transaction.atomic():
        items = list(cart.items.select_related("variant__product"))
        subtotal = sum(i.variant.price_ngn * i.quantity for i in items)
        from django.conf import settings
        if fulfilment == "DELIVERY" and settings.DELIVERY_FEE_NGN is None:
            raise ValidationError("Delivery pricing has not been configured. Please contact the team or choose pickup.")
        fee = settings.DELIVERY_FEE_NGN if fulfilment == "DELIVERY" else 0
        order = Order.objects.create(user=request.user, fulfilment=fulfilment, subtotal_ngn=subtotal, delivery_fee_ngn=fee, total_ngn=subtotal + fee, delivery_address=address)
        for item in items:
            if item.variant.product.fulfilment_type == "IN_STOCK":
                try:
                    reserve_stock(item.variant, item.quantity)
                except DjangoValidationError as exc:
                    raise ValidationError(str(exc))
            OrderItem.objects.create(order=order, variant=item.variant, product_name=item.variant.product.name, sku=item.variant.sku, unit_price_ngn=item.variant.price_ngn, quantity=item.quantity)
        OrderEvent.objects.create(order=order, status="PENDING_PAYMENT", note="Order created; awaiting verified payment")
        cart.items.all().delete()
    return Response(OrderSerializer(order).data, status=status.HTTP_201_CREATED)

@api_view(["POST"])
@permission_classes([permissions.IsAuthenticated])
def pay_initialize(request):
    order = Order.objects.filter(pk=request.data.get("order_id"), user=request.user, status="PENDING_PAYMENT").first()
    if not order:
        raise ValidationError("Pending order not found")
    return Response(initialize_payment(order))

@api_view(["POST"])
@permission_classes([permissions.AllowAny])
def paystack_webhook(request):
    signature = request.headers.get("x-paystack-signature", "")
    if not valid_signature(request.body, signature):
        return Response({"detail": "Invalid signature"}, status=400)
    try:
        event = json.loads(request.body)
    except ValueError:
        return Response({"detail": "Invalid JSON"}, status=400)
    apply_verified_event(event)
    return Response({"received": True})

@api_view(["POST"])
@permission_classes([ConsultationManagerPermission])
def consultation_transition(request, pk):
    obj = transition(pk, request.data.get("status"), request.user, request.data.get("note", ""), request.data.get("proposed_slot"))
    return Response(ConsultationSerializer(obj).data)
