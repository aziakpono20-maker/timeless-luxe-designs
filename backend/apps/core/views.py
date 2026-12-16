

import json

from django.conf import settings
from django.contrib.auth import authenticate, login, logout
from django.contrib.auth.password_validation import validate_password
from django.core.exceptions import ValidationError as DjangoValidationError
from django.core.validators import validate_email
from django.db import IntegrityError, transaction
from django.db.models import Min, Q
from django.http import JsonResponse
from django.middleware.csrf import get_token
from django.views.decorators.csrf import csrf_protect, ensure_csrf_cookie
from django.views.decorators.http import require_GET, require_POST
from rest_framework import generics, permissions, status, viewsets
from rest_framework.decorators import api_view, permission_classes
from rest_framework.exceptions import NotFound, ValidationError
from rest_framework.response import Response
from rest_framework.throttling import AnonRateThrottle

from apps.accounts.models import Address, Profile, User
from apps.catalog.models import Category, Product, ProductVariant
from apps.consultations.models import ConsultationRequest
from apps.consultations.services import transition
from apps.enquiries.models import Enquiry
from apps.inventory.models import StockLevel
from apps.inventory.services import release_reserved_stock, reserve_stock
from apps.orders.models import Cart, CartItem, Order, OrderEvent, OrderItem
from apps.payments.models import PaystackTransaction
from apps.payments.services import (
    apply_verified_event,
    initialize_payment,
    valid_signature,
    verify_payment,
)
from apps.portfolio.models import Project

from .permissions import ConsultationManagerPermission
from .serializers import (
    AddressSerializer,
    CartReadSerializer,
    CategorySerializer,
    ConsultationSerializer,
    CustomerProfileSerializer,
    EnquirySerializer,
    OrderSerializer,
    ProductSerializer,
    ProjectSerializer,
)


class EnquiryThrottle(AnonRateThrottle):
    scope = "enquiry"


class ConsultationThrottle(AnonRateThrottle):
    scope = "consultation"


class ProductViewSet(viewsets.ReadOnlyModelViewSet):
    queryset = (
        Product.objects.filter(is_active=True)
        .select_related("category")
        .prefetch_related("variants", "images")
        .annotate(
            lowest_price_ngn=Min(
                "variants__price_ngn",
                filter=Q(variants__is_active=True),
            )
        )
    )
    serializer_class = ProductSerializer
    lookup_field = "slug"
    search_fields = ["name", "description"]
    ordering_fields = ["name", "created_at", "lowest_price_ngn"]
    ordering = ["-created_at"]
    filterset_fields = ["category__slug", "fulfilment_type"]

    def get_queryset(self):
        qs = super().get_queryset()

        low = self.request.query_params.get("min_price")
        high = self.request.query_params.get("max_price")

        if low:
            try:
                amount = int(low)
                if amount >= 0:
                    qs = qs.filter(lowest_price_ngn__gte=amount)
            except (TypeError, ValueError):
                pass

        if high:
            try:
                amount = int(high)
                if amount >= 0:
                    qs = qs.filter(lowest_price_ngn__lte=amount)
            except (TypeError, ValueError):
                pass

        return qs


class CategoryViewSet(viewsets.ReadOnlyModelViewSet):
    queryset = Category.objects.filter(is_active=True)
    serializer_class = CategorySerializer
    lookup_field = "slug"


class ProjectViewSet(viewsets.ReadOnlyModelViewSet):
    queryset = (
        Project.objects.filter(is_published=True)
        .prefetch_related("gallery")
    )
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
        return (
            Order.objects.filter(user=self.request.user)
            .prefetch_related("items")
            .order_by("-created_at", "-id")
        )


class MyConsultations(generics.ListAPIView):
    serializer_class = ConsultationSerializer
    permission_classes = [permissions.IsAuthenticated]

    def get_queryset(self):
        return ConsultationRequest.objects.filter(
            customer=self.request.user
        )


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


# --------------------------------------------------
# CSRF AND SESSION AUTHENTICATION
# --------------------------------------------------


@require_POST
@csrf_protect
def customer_register(request):
    try:
        data = json.loads(request.body)
    except (json.JSONDecodeError, UnicodeDecodeError):
        return JsonResponse({"detail": "Invalid request."}, status=400)

    if not isinstance(data, dict):
        return JsonResponse({"detail": "Invalid request."}, status=400)

    first_name = data.get("first_name", "")
    last_name = data.get("last_name", "")
    email = data.get("email", "")
    phone = data.get("phone", "")
    password = data.get("password", "")
    password_confirm = data.get("password_confirm", "")

    fields = {
        "first_name": first_name,
        "last_name": last_name,
        "email": email,
        "phone": phone,
        "password": password,
        "password_confirm": password_confirm,
    }

    if not all(isinstance(value, str) for value in fields.values()):
        return JsonResponse(
            {"detail": "Please provide valid registration details."},
            status=400,
        )

    first_name = first_name.strip()
    last_name = last_name.strip()
    email = email.strip().lower()
    phone = phone.strip()

    if not first_name or not last_name or not email or not password:
        return JsonResponse(
            {
                "detail": (
                    "First name, last name, email and password are required."
                )
            },
            status=400,
        )

    if len(first_name) > 150 or len(last_name) > 150:
        return JsonResponse(
            {"detail": "Names must not exceed 150 characters."},
            status=400,
        )

    if len(email) > 254:
        return JsonResponse(
            {"detail": "Please enter a valid email address."},
            status=400,
        )

    if len(phone) > 30:
        return JsonResponse(
            {"detail": "Phone number must not exceed 30 characters."},
            status=400,
        )

    if password != password_confirm:
        return JsonResponse(
            {"detail": "The passwords do not match."},
            status=400,
        )

    try:
        validate_email(email)
    except DjangoValidationError:
        return JsonResponse(
            {"detail": "Please enter a valid email address."},
            status=400,
        )

    if User.objects.filter(email__iexact=email).exists():
        return JsonResponse(
            {"detail": "An account with this email address already exists."},
            status=400,
        )

    user = User(
        email=email,
        first_name=first_name,
        last_name=last_name,
        is_staff=False,
        is_superuser=False,
        staff_role="",
    )

    try:
        validate_password(password, user=user)
    except DjangoValidationError as exc:
        return JsonResponse(
            {"detail": " ".join(exc.messages)},
            status=400,
        )

    try:
        with transaction.atomic():
            user = User.objects.create_user(
                email=email,
                password=password,
                first_name=first_name,
                last_name=last_name,
                is_staff=False,
                is_superuser=False,
                staff_role="",
            )
            Profile.objects.create(user=user, phone=phone)
    except IntegrityError:
        return JsonResponse(
            {"detail": "An account with this email address already exists."},
            status=400,
        )

    login(request, user, backend="django.contrib.auth.backends.ModelBackend")

    return JsonResponse(
        {
            "authenticated": True,
            "email": user.email,
        },
        status=201,
    )


@require_GET
@ensure_csrf_cookie
def csrf_token(request):
    return JsonResponse({
        "csrfToken": get_token(request),
    })


@require_POST
@csrf_protect
def session_login(request):
    try:
        data = json.loads(request.body)
    except (json.JSONDecodeError, UnicodeDecodeError):
        return JsonResponse(
            {"detail": "Invalid request."},
            status=400,
        )

    if not isinstance(data, dict):
        return JsonResponse(
            {"detail": "Invalid request."},
            status=400,
        )

    email = data.get("email", "")
    password = data.get("password", "")

    if not isinstance(email, str) or not isinstance(password, str):
        return JsonResponse(
            {"detail": "Invalid email or password."},
            status=400,
        )

    email = email.strip().lower()

    if not email or not password:
        return JsonResponse(
            {"detail": "Email and password are required."},
            status=400,
        )

    user = authenticate(
        request,
        username=email,
        password=password,
    )

    if user is None:
        return JsonResponse(
            {"detail": "Invalid email or password."},
            status=400,
        )

    if not user.is_active:
        return JsonResponse(
            {"detail": "This account is inactive."},
            status=403,
        )

    login(request, user)

    return JsonResponse({
        "authenticated": True,
        "email": user.email,
    })


@require_POST
@csrf_protect
def session_logout(request):
    logout(request)

    return JsonResponse({
        "authenticated": False,
    })


# --------------------------------------------------
# CUSTOMER PROFILE
# --------------------------------------------------


@api_view(["GET", "PATCH"])
@permission_classes([permissions.IsAuthenticated])
def customer_profile(request):
    Profile.objects.get_or_create(user=request.user)

    if request.method == "GET":
        serializer = CustomerProfileSerializer(request.user)
        return Response(serializer.data)

    serializer = CustomerProfileSerializer(
        request.user,
        data=request.data,
        partial=True,
    )
    serializer.is_valid(raise_exception=True)
    serializer.save()

    return Response(
        CustomerProfileSerializer(request.user).data
    )


# --------------------------------------------------
# CURRENT USER AND ADMINISTRATOR STATUS
# --------------------------------------------------


@api_view(["GET"])
@permission_classes([permissions.IsAuthenticated])
def me(request):
    user = request.user

    return Response({
        "id": user.id,
        "email": user.email,
        "staff_role": user.staff_role,
        "is_staff": user.is_staff,
        "is_superuser": user.is_superuser,
        "is_admin": bool(
            user.is_active
            and user.is_staff
            and (
                user.is_superuser
                or user.staff_role in {
                    "OWNER",
                    "MANAGER",
                    "SALES",
                    "PROCUREMENT",
                    "CONTENT",
                }
            )
        ),
    })


# --------------------------------------------------
# CHECKOUT AND ORDERS
# --------------------------------------------------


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
        items = list(
            cart.items.select_related("variant__product")
        )

        subtotal = sum(
            item.variant.price_ngn * item.quantity
            for item in items
        )

        if (
            fulfilment == "DELIVERY"
            and settings.DELIVERY_FEE_NGN is None
        ):
            raise ValidationError(
                "Delivery pricing has not been configured. "
                "Please contact the team or choose pickup."
            )

        fee = (
            settings.DELIVERY_FEE_NGN
            if fulfilment == "DELIVERY"
            else 0
        )

        order = Order.objects.create(
            user=request.user,
            fulfilment=fulfilment,
            subtotal_ngn=subtotal,
            delivery_fee_ngn=fee,
            total_ngn=subtotal + fee,
            delivery_address=address,
        )

        for item in items:
            if item.variant.product.fulfilment_type == "IN_STOCK":
                try:
                    reserve_stock(
                        item.variant,
                        item.quantity,
                    )
                except DjangoValidationError as exc:
                    raise ValidationError(str(exc))

            OrderItem.objects.create(
                order=order,
                variant=item.variant,
                product_name=item.variant.product.name,
                sku=item.variant.sku,
                unit_price_ngn=item.variant.price_ngn,
                quantity=item.quantity,
            )

        OrderEvent.objects.create(
            order=order,
            status="PENDING_PAYMENT",
            note="Order created; awaiting verified payment",
        )

        cart.items.all().delete()

    return Response(
        OrderSerializer(order).data,
        status=status.HTTP_201_CREATED,
    )


@api_view(["POST"])
@permission_classes([permissions.IsAuthenticated])
@transaction.atomic
def cancel_order(request, order_id):
    order = (
        Order.objects.select_for_update()
        .filter(
            pk=order_id,
            user=request.user,
        )
        .first()
    )

    if order is None:
        return Response(
            {"detail": "Order not found."},
            status=status.HTTP_404_NOT_FOUND,
        )

    if order.status != "PENDING_PAYMENT":
        return Response(
            {"detail": "Only unpaid pending orders can be cancelled."},
            status=status.HTTP_400_BAD_REQUEST,
        )

    if order.stock_consumed_at is not None:
        return Response(
            {"detail": "Stock has already been consumed for this order."},
            status=status.HTTP_400_BAD_REQUEST,
        )

    items = order.items.select_related(
        "variant__product"
    ).all()

    try:
        for item in items:
            if item.variant.product.fulfilment_type == "IN_STOCK":
                release_reserved_stock(
                    item.variant,
                    item.quantity,
                )
    except DjangoValidationError as exc:
        raise ValidationError(exc.messages)

    order.status = "CANCELLED"
    order.save(update_fields=["status"])

    OrderEvent.objects.create(
        order=order,
        status="CANCELLED",
        note=(
            "Customer cancelled unpaid order; "
            "reserved stock released."
        ),
    )

    return Response(
        OrderSerializer(order).data,
        status=status.HTTP_200_OK,
    )


# --------------------------------------------------
# PAYMENTS
# --------------------------------------------------



# --------------------------------------------------
# PAYMENTS
# --------------------------------------------------


@api_view(["POST"])
@permission_classes([permissions.IsAuthenticated])
def pay_initialize(request):
    order = Order.objects.filter(
        pk=request.data.get("order_id"),
        user=request.user,
        status="PENDING_PAYMENT",
    ).first()

    if not order:
        raise ValidationError("Pending order not found")

    return Response(initialize_payment(order))


@api_view(["POST"])
@permission_classes([permissions.IsAuthenticated])
def pay_verify(request):
    reference = request.data.get("reference")

    if not isinstance(reference, str) or not reference.strip():
        raise ValidationError({
            "reference": "A payment reference is required."
        })

    payment = (
        PaystackTransaction.objects.select_related("order")
        .filter(
            reference=reference.strip(),
            order__user=request.user,
        )
        .first()
    )

    if payment is None:
        raise NotFound("Payment transaction not found.")

    return Response(verify_payment(payment))


@api_view(["POST"])
@permission_classes([permissions.AllowAny])
def paystack_webhook(request):
    signature = request.headers.get(
        "x-paystack-signature",
        "",
    )

    if not valid_signature(request.body, signature):
        return Response(
            {"detail": "Invalid signature"},
            status=status.HTTP_400_BAD_REQUEST,
        )

    try:
        event = json.loads(request.body)
    except (ValueError, UnicodeDecodeError):
        return Response(
            {"detail": "Invalid JSON"},
            status=status.HTTP_400_BAD_REQUEST,
        )

    if not isinstance(event, dict):
        return Response(
            {"detail": "Invalid event"},
            status=status.HTTP_400_BAD_REQUEST,
        )

    apply_verified_event(event)

    return Response({
        "received": True,
    })


# --------------------------------------------------
# CONSULTATION MANAGEMENT
# --------------------------------------------------


@api_view(["POST"])
@permission_classes([ConsultationManagerPermission])
def consultation_transition(request, pk):
    obj = transition(
        pk,
        request.data.get("status"),
        request.user,
        request.data.get("note", ""),
        request.data.get("proposed_slot"),
    )

    return Response(
        ConsultationSerializer(obj).data
    )


# --------------------------------------------------
# CUSTOMER SHOPPING CART
# --------------------------------------------------


def get_customer_cart(user):
    cart, _ = Cart.objects.get_or_create(user=user)
    return cart


def validate_cart_variant(variant_id, quantity):
    if (
        isinstance(quantity, bool)
        or not isinstance(quantity, int)
        or quantity < 1
    ):
        raise ValidationError({
            "quantity": "Quantity must be a positive whole number."
        })

    try:
        variant = ProductVariant.objects.select_related("product").get(
            pk=variant_id,
            is_active=True,
            product__is_active=True,
        )
    except ProductVariant.DoesNotExist:
        raise ValidationError({
            "variant_id": "This product option is no longer available."
        })

    if variant.product.fulfilment_type == "IN_STOCK":
        stock = StockLevel.objects.filter(variant=variant).first()
        available = stock.available if stock else 0

        if quantity > available:
            raise ValidationError({
                "quantity": (
                    f"Only {available} of this item are currently available."
                )
            })

    return variant


@api_view(["GET"])
@permission_classes([permissions.IsAuthenticated])
def cart_detail(request):
    cart = get_customer_cart(request.user)
    cart = Cart.objects.prefetch_related(
        "items__variant__product__images",
        "items__variant__stock",
    ).get(pk=cart.pk)

    return Response(CartReadSerializer(cart).data)


@api_view(["POST"])
@permission_classes([permissions.IsAuthenticated])
def cart_add_item(request):
    variant_id = request.data.get("variant_id")
    quantity = request.data.get("quantity", 1)

    if isinstance(variant_id, bool) or not str(variant_id).isdigit():
        raise ValidationError({
            "variant_id": "A valid variant ID is required."
        })

    with transaction.atomic():
        variant = validate_cart_variant(int(variant_id), quantity)
        cart = get_customer_cart(request.user)

        item = CartItem.objects.filter(
            cart=cart,
            variant=variant,
        ).first()

        new_quantity = quantity + (item.quantity if item else 0)

        # Validate the combined quantity, not just the newly added amount.
        validate_cart_variant(variant.id, new_quantity)

        if item:
            item.quantity = new_quantity
            item.save(update_fields=["quantity"])
        else:
            item = CartItem.objects.create(
                cart=cart,
                variant=variant,
                quantity=quantity,
            )

    cart = Cart.objects.prefetch_related(
        "items__variant__product__images",
        "items__variant__stock",
    ).get(pk=cart.pk)

    return Response(
        CartReadSerializer(cart).data,
        status=status.HTTP_200_OK,
    )


@api_view(["PATCH", "DELETE"])
@permission_classes([permissions.IsAuthenticated])
def cart_item_detail(request, item_id):
    cart = get_customer_cart(request.user)

    item = CartItem.objects.filter(
        pk=item_id,
        cart=cart,
    ).select_related("variant__product").first()

    if not item:
        raise ValidationError("Cart item not found.")

    if request.method == "DELETE":
        item.delete()
    else:
        quantity = request.data.get("quantity")

        validate_cart_variant(item.variant_id, quantity)

        item.quantity = quantity
        item.save(update_fields=["quantity"])

    cart = Cart.objects.prefetch_related(
        "items__variant__product__images",
        "items__variant__stock",
    ).get(pk=cart.pk)

    return Response(CartReadSerializer(cart).data)


@api_view(["POST"])
@permission_classes([permissions.IsAuthenticated])
def cart_merge(request):
    guest_items = request.data.get("items")

    if not isinstance(guest_items, list):
        raise ValidationError({
            "items": "A list of guest cart items is required."
        })

    if len(guest_items) > 100:
        raise ValidationError({
            "items": "Too many cart items to merge."
        })

    with transaction.atomic():
        cart = get_customer_cart(request.user)

        for guest_item in guest_items:
            if not isinstance(guest_item, dict):
                raise ValidationError({
                    "items": "Each cart item must be an object."
                })

            variant_id = guest_item.get("variant_id")
            quantity = guest_item.get("quantity", 1)

            if (
                isinstance(variant_id, bool)
                or not str(variant_id).isdigit()
            ):
                raise ValidationError({
                    "variant_id": "A valid variant ID is required."
                })

            variant = validate_cart_variant(int(variant_id), quantity)

            existing = CartItem.objects.filter(
                cart=cart,
                variant=variant,
            ).first()

            combined_quantity = (
                quantity + (existing.quantity if existing else 0)
            )
            validate_cart_variant(variant.id, combined_quantity)

            if existing:
                existing.quantity = combined_quantity
                existing.save(update_fields=["quantity"])
            else:
                CartItem.objects.create(
                    cart=cart,
                    variant=variant,
                    quantity=quantity,
                )

    cart = Cart.objects.prefetch_related(
        "items__variant__product__images",
        "items__variant__stock",
    ).get(pk=cart.pk)

    return Response(CartReadSerializer(cart).data)
