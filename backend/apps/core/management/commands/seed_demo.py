from django.core.management.base import BaseCommand

from apps.catalog.models import Category, Product, ProductVariant


class Command(BaseCommand):
    help = "Create clearly labelled placeholder catalogue records."

    def handle(self, *args, **kwargs):
        category, _ = Category.objects.get_or_create(
            slug="placeholder-category",
            defaults={
                "name": "PLACEHOLDER Category",
            },
        )

        product, _ = Product.objects.get_or_create(
            slug="placeholder-product",
            defaults={
                "category": category,
                "name": "PLACEHOLDER Product",
                "description": (
                    "PLACEHOLDER: Replace with approved product description."
                ),
                "fulfilment_type": "MADE_TO_ORDER",
                "lead_time_text": (
                    "PLACEHOLDER: Timing to be confirmed by staff."
                ),
                "is_active": False,
                "is_placeholder": True,
            },
        )

        if not product.is_placeholder:
            product.is_placeholder = True
            product.save(update_fields=["is_placeholder"])

        ProductVariant.objects.get_or_create(
            sku="PLACEHOLDER-SKU",
            defaults={
                "product": product,
                "price_ngn": 0,
            },
        )

        self.stdout.write(
            self.style.SUCCESS(
                "Placeholder catalogue data is ready. "
                "The generic placeholder product remains inactive."
            )
        )
