from rest_framework import serializers
from apps.catalog.models import Product,ProductVariant,Category,Wishlist
from apps.accounts.models import User,Address
from apps.orders.models import Order,OrderItem
from apps.consultations.models import ConsultationRequest
from apps.portfolio.models import Project
from apps.enquiries.models import Enquiry
class CategorySerializer(serializers.ModelSerializer):
 class Meta: model=Category; fields=["id","name","slug","parent"]
class VariantSerializer(serializers.ModelSerializer):
 class Meta: model=ProductVariant; fields=["id","sku","colour","size","price_ngn"]
class ProductSerializer(serializers.ModelSerializer):
 variants=VariantSerializer(many=True,read_only=True)
 class Meta: model=Product; fields=["id","name","slug","description","specs","fulfilment_type","lead_time_text","category","variants"]
class AddressSerializer(serializers.ModelSerializer):
 class Meta: model=Address; fields="__all__"; read_only_fields=["user"]
class OrderItemSerializer(serializers.ModelSerializer):
 class Meta: model=OrderItem; exclude=["id"]
class OrderSerializer(serializers.ModelSerializer):
 items=OrderItemSerializer(many=True,read_only=True)
 class Meta: model=Order; fields=["id","status","fulfilment","subtotal_ngn","delivery_fee_ngn","total_ngn","items","created_at"]
class ConsultationSerializer(serializers.ModelSerializer):
 class Meta: model=ConsultationRequest; fields=["id","consultation_type","status","preferred_slots","project_brief","created_at"]; read_only_fields=["customer","status"]
class ProjectSerializer(serializers.ModelSerializer):
 location=serializers.SerializerMethodField()
 def get_location(self,obj): return obj.location if obj.location_approved else ""
 class Meta: model=Project; fields=["id","title","slug","category","location","concept","related_services"]
class EnquirySerializer(serializers.ModelSerializer):
 class Meta: model=Enquiry; fields=["name","email","phone","subject","message"]
