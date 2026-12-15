from rest_framework import status, viewsets
from rest_framework.exceptions import PermissionDenied
from rest_framework.response import Response

from apps.catalog.models import Category, Product, ProductImage, ProductVariant

from .admin_catalog_serializers import (
    AdminCategorySerializer,
    AdminProductImageSerializer,
    AdminProductSerializer,
    AdminProductVariantSerializer,
)
from .permissions import (
    CatalogueContentPermission,
    CatalogueFullPermission,
    CatalogueProcurementPermission,
    CatalogueReadPermission,
)


class AdminProductViewSet(viewsets.ModelViewSet):
    serializer_class = AdminProductSerializer
    queryset = (
        Product.objects.select_related("category")
        .prefetch_related("variants", "images")
        .order_by("-created_at")
    )

    content_fields = {
    "name",
    "slug",
    "description",
    "specs",
    "is_active",
}

    def get_permissions(self):
        if self.action in ("list", "retrieve"):
            permission_classes = [CatalogueReadPermission]
        elif self.action in ("update", "partial_update"):
            permission_classes = [CatalogueContentPermission]
        else:
            permission_classes = [CatalogueFullPermission]

        return [permission() for permission in permission_classes]

    def perform_update(self, serializer):
        user = self.request.user

        if not (user.is_superuser or user.staff_role in {"OWNER", "MANAGER"}):
            submitted_fields = set(self.request.data.keys())
            forbidden_fields = submitted_fields - self.content_fields

            if forbidden_fields:
                raise PermissionDenied(
                    "Your role cannot edit these product fields: "
                    + ", ".join(sorted(forbidden_fields))
                )

        serializer.save()

    def destroy(self, request, *args, **kwargs):
        product = self.get_object()
        product.is_active = False
        product.save(update_fields=["is_active"])
        return Response(status=status.HTTP_204_NO_CONTENT)


class AdminCategoryViewSet(viewsets.ModelViewSet):
    queryset = Category.objects.select_related("parent").order_by("name")
    serializer_class = AdminCategorySerializer

    def get_permissions(self):
        if self.action in ("list", "retrieve"):
            permission_classes = [CatalogueReadPermission]
        else:
            permission_classes = [CatalogueFullPermission]

        return [permission() for permission in permission_classes]

    def destroy(self, request, *args, **kwargs):
        category = self.get_object()

        if category.products.exists() or category.children.exists():
            return Response(
                {
                    "detail": (
                        "This category is in use. Deactivate it instead "
                        "of deleting it."
                    )
                },
                status=status.HTTP_409_CONFLICT,
            )

        category.delete()
        return Response(status=status.HTTP_204_NO_CONTENT)


class AdminProductVariantViewSet(viewsets.ModelViewSet):
    queryset = ProductVariant.objects.select_related("product").all()
    serializer_class = AdminProductVariantSerializer

    def get_permissions(self):
        if self.action in ("list", "retrieve"):
            permission_classes = [CatalogueReadPermission]
        else:
            permission_classes = [CatalogueProcurementPermission]

        return [permission() for permission in permission_classes]

    def destroy(self, request, *args, **kwargs):
        variant = self.get_object()
        variant.is_active = False
        variant.save(update_fields=["is_active"])
        return Response(status=status.HTTP_204_NO_CONTENT)


class AdminProductImageViewSet(viewsets.ModelViewSet):
    queryset = ProductImage.objects.select_related("product").all()
    serializer_class = AdminProductImageSerializer

    def get_permissions(self):
        if self.action in ("list", "retrieve"):
            permission_classes = [CatalogueReadPermission]
        else:
            permission_classes = [CatalogueContentPermission]

        return [permission() for permission in permission_classes]

    def perform_update(self, serializer):
        old_image = self.get_object().image
        old_name = old_image.name if old_image else None

        instance = serializer.save()

        if "image" in self.request.FILES and old_name:
            new_name = instance.image.name
            if old_name != new_name:
                old_image.storage.delete(old_name)

    def perform_destroy(self, instance):
        image = instance.image
        image_name = image.name if image else None

        instance.delete()

        if image_name:
            image.storage.delete(image_name)
