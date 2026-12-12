from django.urls import path, include
from rest_framework.routers import DefaultRouter

from .views import (
    ProductViewSet,
    CategoryViewSet,
    ProjectViewSet,
    me,
    csrf_token,
    customer_register,
    customer_profile,
    session_login,
    session_logout,
    AddressViewSet,
    MyOrders,
    checkout,
    pay_initialize,
    paystack_webhook,
    CreateConsultation,
    MyConsultations,
    consultation_transition,
    CreateEnquiry,
    cart_detail,
    cart_add_item,
    cart_item_detail,
    cart_merge,
)

router = DefaultRouter()
router.register("catalog/products", ProductViewSet)
router.register("catalog/categories", CategoryViewSet)
router.register("portfolio/projects", ProjectViewSet)

urlpatterns = [
    path("", include(router.urls)),

    path("accounts/csrf/", csrf_token),
    path("accounts/register/", customer_register),
    path("accounts/login/", session_login),
    path("accounts/logout/", session_logout),
    path("accounts/me/", me),
    path("accounts/profile/", customer_profile),

    path(
        "accounts/addresses/",
        AddressViewSet.as_view({"get": "list", "post": "create"}),
    ),

    path("cart/", cart_detail),
    path("cart/items/", cart_add_item),
    path("cart/items/<int:item_id>/", cart_item_detail),
    path("cart/merge/", cart_merge),
    path("orders/", MyOrders.as_view()),
    path("orders/checkout/", checkout),
    path("payments/initialize/", pay_initialize),
    path("payments/paystack/webhook/", paystack_webhook),
    path("consultations/", CreateConsultation.as_view()),
    path("consultations/mine/", MyConsultations.as_view()),
    path(
        "admin/consultations/<int:pk>/transition/",
        consultation_transition,
    ),
    path("enquiries/", CreateEnquiry.as_view()),
]