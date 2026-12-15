
from rest_framework import serializers

from apps.catalog.models import (
    Category,
    Product,
    ProductImage,
    ProductVariant,
)


class AdminCategorySerializer(serializers.ModelSerializer):
    class Meta:
        model = Category
        fields = [
            "id",
            "name",
            "slug",
            "parent",
            "is_active",
        ]


class AdminProductVariantSerializer(serializers.ModelSerializer):
    price_ngn = serializers.IntegerField(min_value=0)

    class Meta:
        model = ProductVariant
        fields = [
            "id",
            "product",
            "sku",
            "colour",
            "size",
            "price_ngn",
            "is_active",
        ]

    def validate_product(self, value):
        if (
            self.instance is not None
            and value.pk != self.instance.product_id
        ):
            raise serializers.ValidationError(
                "A variant cannot be moved to another product."
            )

        return value


class AdminProductImageSerializer(serializers.ModelSerializer):
    image = serializers.ImageField(use_url=False)

    class Meta:
        model = ProductImage
        fields = [
            "id",
            "product",
            "image",
            "alt_text",
            "position",
        ]

    def validate_product(self, value):
        if (
            self.instance is not None
            and value.pk != self.instance.product_id
        ):
            raise serializers.ValidationError(
                "An image cannot be moved to another product."
            )

        return value


class AdminProductSerializer(serializers.ModelSerializer):
    variants = AdminProductVariantSerializer(
        many=True,
        read_only=True,
    )
    images = AdminProductImageSerializer(
        many=True,
        read_only=True,
    )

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
            "is_active",
            "is_placeholder",
            "created_at",
        ]
        read_only_fields = ["id", "created_at"]

    def validate_specs(self, value):
        if not isinstance(value, dict):
            raise serializers.ValidationError(
                "Product specifications must be an object."
            )

        return value
