from django.urls import path,include
from rest_framework.routers import DefaultRouter
from .views import *
router=DefaultRouter(); router.register("catalog/products",ProductViewSet); router.register("catalog/categories",CategoryViewSet); router.register("portfolio/projects",ProjectViewSet)
urlpatterns=[path("",include(router.urls)),path("accounts/me/",me),path("accounts/addresses/",AddressViewSet.as_view({"get":"list","post":"create"})),path("orders/",MyOrders.as_view()),path("orders/checkout/",checkout),path("payments/initialize/",pay_initialize),path("payments/paystack/webhook/",paystack_webhook),path("consultations/",CreateConsultation.as_view()),path("consultations/mine/",MyConsultations.as_view()),path("admin/consultations/<int:pk>/transition/",consultation_transition),path("enquiries/",CreateEnquiry.as_view())]
