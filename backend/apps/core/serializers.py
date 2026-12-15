
from rest_framework import serializers

from apps.accounts.models import Address, Profile
from apps.catalog.models import (
    Category,
    Product,
    ProductImage,
    ProductVariant,
)
from apps.consultations.models import ConsultationRequest
from apps.enquiries.models import Enquiry
from apps.orders.models import Cart, CartItem, Order, OrderItem
from apps.portfolio.models import Project, ProjectImage


class CategorySerializer(serializers.ModelSerializer):
    class Meta:
        model = Category
        fields = ["id", "name", "slug", "parent"]


class VariantSerializer(serializers.ModelSerializer):
    class Meta:
        model = ProductVariant
        fields = ["id", "sku", "colour", "size", "price_ngn"]


class ProductImageSerializer(serializers.ModelSerializer):
    image = serializers.ImageField(use_url=False)

    class Meta:
        model = ProductImage
        fields = ["id", "image", "alt_text", "position"]


class ProductSerializer(serializers.ModelSerializer):
    variants = serializers.SerializerMethodField()
    images = ProductImageSerializer(many=True, read_only=True)

    def get_variants(self, obj):
        active_variants = [
            variant for variant in obj.variants.all()
            if variant.is_active
        ]
        return VariantSerializer(active_variants, many=True).data

    class Meta:
        model = Product
        fields = [
            "id",
            "name",
            "slug",
            "description",
            "specs",
            "fulfilment_type",
            "lead_time_text",
            "category",
            "variants",
            "images",
        ]


class AddressSerializer(serializers.ModelSerializer):
    class Meta:
        model = Address
        fields = "__all__"
        read_only_fields = ["user"]


class OrderItemSerializer(serializers.ModelSerializer):
    class Meta:
        model = OrderItem
        exclude = ["id"]


class OrderSerializer(serializers.ModelSerializer):
    items = OrderItemSerializer(many=True, read_only=True)

    class Meta:
        model = Order
        fields = [
            "id",
            "status",
            "fulfilment",
            "subtotal_ngn",
            "delivery_fee_ngn",
            "total_ngn",
            "items",
            "created_at",
        ]


class ConsultationSerializer(serializers.ModelSerializer):
    class Meta:
        model = ConsultationRequest
        fields = [
            "id",
            "consultation_type",
            "status",
            "preferred_slots",
            "project_brief",
            "created_at",
        ]
        read_only_fields = ["customer", "status"]


class ProjectImageSerializer(serializers.ModelSerializer):
    image = serializers.ImageField(use_url=False)

    class Meta:
        model = ProjectImage
        fields = ["id", "image", "alt_text", "position"]


class ProjectSerializer(serializers.ModelSerializer):
    location = serializers.SerializerMethodField()
    gallery = serializers.SerializerMethodField()

    def get_location(self, obj):
        return obj.location if obj.location_approved else ""

    def get_gallery(self, obj):
        images = sorted(
            obj.gallery.all(),
            key=lambda image: (image.position, image.pk),
        )
        return ProjectImageSerializer(
            images,
            many=True,
            context=self.context,
        ).data

    class Meta:
        model = Project
        fields = [
            "id",
            "title",
            "slug",
            "category",
            "location",
            "concept",
            "related_services",
            "gallery",
        ]


class EnquirySerializer(serializers.ModelSerializer):
    class Meta:
        model = Enquiry
        fields = ["name", "email", "phone", "subject", "message"]


class CustomerProfileSerializer(serializers.Serializer):
    first_name = serializers.CharField(max_length=150)
    last_name = serializers.CharField(max_length=150)
    email = serializers.EmailField(read_only=True)
    phone = serializers.CharField(
        source="profile.phone",
        max_length=30,
        allow_blank=True,
        required=False,
    )

    def update(self, instance, validated_data):
        profile_data = validated_data.pop("profile", {})

        for field, value in validated_data.items():
            setattr(instance, field, value)

        if validated_data:
            instance.save(update_fields=list(validated_data.keys()))

        if "phone" in profile_data:
            profile, _ = Profile.objects.get_or_create(user=instance)
            profile.phone = profile_data["phone"]
            profile.save(update_fields=["phone"])

        return instance


class CartItemReadSerializer(serializers.ModelSerializer):
    variant = serializers.SerializerMethodField()
    line_total_ngn = serializers.SerializerMethodField()
    available_quantity = serializers.SerializerMethodField()

    class Meta:
        model = CartItem
        fields = [
            "id",
            "variant",
            "quantity",
            "line_total_ngn",
            "available_quantity",
        ]

    def get_variant(self, obj):
        product = obj.variant.product

        return {
            "id": obj.variant.id,
            "sku": obj.variant.sku,
            "colour": obj.variant.colour,
            "size": obj.variant.size,
            "price_ngn": obj.variant.price_ngn,
            "product": {
                "id": product.id,
                "name": product.name,
                "slug": product.slug,
                "fulfilment_type": product.fulfilment_type,
                "lead_time_text": product.lead_time_text,
                "images": ProductImageSerializer(
                    product.images.all(),
                    many=True,
                    context=self.context,
                ).data,
            },
        }

    def get_line_total_ngn(self, obj):
        return obj.variant.price_ngn * obj.quantity

    def get_available_quantity(self, obj):
        if obj.variant.product.fulfilment_type != "IN_STOCK":
            return None

        stock = getattr(obj.variant, "stock", None)
        return stock.available if stock else 0


class CartReadSerializer(serializers.ModelSerializer):
    items = CartItemReadSerializer(many=True, read_only=True)
    subtotal_ngn = serializers.SerializerMethodField()

    class Meta:
        model = Cart
        fields = ["id", "items", "subtotal_ngn", "updated_at"]

    def get_subtotal_ngn(self, obj):
        return sum(
            item.variant.price_ngn * item.quantity
            for item in obj.items.select_related("variant").all()
        )
