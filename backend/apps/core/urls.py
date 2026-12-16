from django.urls import include, path
from rest_framework.routers import DefaultRouter

from .admin_catalog_views import (
    AdminCategoryViewSet,
    AdminProductImageViewSet,
    AdminProductVariantViewSet,
    AdminProductViewSet,
)
from .views import (
    AddressViewSet,
    CategoryViewSet,
    CreateConsultation,
    CreateEnquiry,
    MyConsultations,
    MyOrders,
    ProductViewSet,
    ProjectViewSet,
    cancel_order,
    cart_add_item,
    cart_detail,
    cart_item_detail,
    cart_merge,
    checkout,
    consultation_transition,
    csrf_token,
    customer_profile,
    customer_register,
    me,
    pay_initialize,
    pay_verify,
    paystack_webhook,
    session_login,
    session_logout,
)

router = DefaultRouter()

# --------------------------------------------------
# PUBLIC STOREFRONT APIs
# --------------------------------------------------

router.register("catalog/products", ProductViewSet)
router.register("catalog/categories", CategoryViewSet)
router.register("portfolio/projects", ProjectViewSet)

# --------------------------------------------------
# PROTECTED ADMIN CATALOGUE APIs
# --------------------------------------------------

router.register(
    "admin/catalog/products",
    AdminProductViewSet,
    basename="admin-catalog-products",
)

router.register(
    "admin/catalog/categories",
    AdminCategoryViewSet,
    basename="admin-catalog-categories",
)

router.register(
    "admin/catalog/variants",
    AdminProductVariantViewSet,
    basename="admin-catalog-variants",
)

router.register(
    "admin/catalog/images",
    AdminProductImageViewSet,
    basename="admin-catalog-images",
)

# --------------------------------------------------
# URL PATTERNS
# --------------------------------------------------

urlpatterns = [
    path("", include(router.urls)),

    # Customer authentication
    path("accounts/csrf/", csrf_token),
    path("accounts/register/", customer_register),
    path("accounts/login/", session_login),
    path("accounts/logout/", session_logout),
    path("accounts/me/", me),
    path("accounts/profile/", customer_profile),

    # Customer addresses
    path(
        "accounts/addresses/",
        AddressViewSet.as_view({
            "get": "list",
            "post": "create",
        }),
    ),

    # Shopping cart
    path("cart/", cart_detail),
    path("cart/items/", cart_add_item),
    path("cart/items/<int:item_id>/", cart_item_detail),
    path("cart/merge/", cart_merge),

    # Orders
    path("orders/", MyOrders.as_view()),
    path("orders/checkout/", checkout),
    path("orders/<int:order_id>/cancel/", cancel_order),

    # Payments
    path("payments/initialize/", pay_initialize),
    path("payments/verify/", pay_verify),
    path("payments/paystack/webhook/", paystack_webhook),

    # Consultations
    path("consultations/", CreateConsultation.as_view()),
    path("consultations/mine/", MyConsultations.as_view()),
    path(
        "admin/consultations/<int:pk>/transition/",
        consultation_transition,
    ),

    # Enquiries
    path("enquiries/", CreateEnquiry.as_view()),
]