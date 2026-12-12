
from django.core.management.base import BaseCommand, CommandError
from django.db import transaction

from apps.catalog.models import Product, ProductVariant


DEMO_VARIANTS = [
    # Sofa: three colours and three sizes, with different prices.
    {
        "product": "demo-contemporary-three-seater-sofa",
        "sku": "DEMO-SOFA-BEIGE-2",
        "colour": "Beige",
        "size": "Two seater",
        "price_ngn": 1500000,
    },
    {
        "product": "demo-contemporary-three-seater-sofa",
        "sku": "DEMO-SOFA-GREY-3",
        "colour": "Grey",
        "size": "Three seater",
        "price_ngn": 1950000,
    },
    {
        "product": "demo-contemporary-three-seater-sofa",
        "sku": "DEMO-SOFA-CREAM-4",
        "colour": "Cream",
        "size": "Four seater",
        "price_ngn": 2400000,
    },

    # Bed: different sizes and finishes.
    {
        "product": "demo-upholstered-king-bed",
        "sku": "DEMO-BED-GREY-QUEEN",
        "colour": "Grey",
        "size": "Queen",
        "price_ngn": 1100000,
    },
    {
        "product": "demo-upholstered-king-bed",
        "sku": "DEMO-BED-BEIGE-KING",
        "colour": "Beige",
        "size": "King",
        "price_ngn": 1350000,
    },

    # Dining table: different sizes and wood finishes.
    {
        "product": "demo-contemporary-dining-table",
        "sku": "DEMO-DINING-WALNUT-4",
        "colour": "Walnut",
        "size": "Four seater",
        "price_ngn": 850000,
    },
    {
        "product": "demo-contemporary-dining-table",
        "sku": "DEMO-DINING-OAK-8",
        "colour": "Natural oak",
        "size": "Eight seater",
        "price_ngn": 1250000,
    },

    # Dining chair: different upholstery colours.
    {
        "product": "demo-upholstered-dining-chair",
        "sku": "DEMO-CHAIR-GREY",
        "colour": "Grey",
        "size": "Standard",
        "price_ngn": 205000,
    },
    {
        "product": "demo-upholstered-dining-chair",
        "sku": "DEMO-CHAIR-BEIGE",
        "colour": "Beige",
        "size": "Standard",
        "price_ngn": 195000,
    },

    # Office chair: alternative finish.
    {
        "product": "demo-ergonomic-office-chair",
        "sku": "DEMO-OFFICE-CHAIR-GREY",
        "colour": "Grey",
        "size": "Standard",
        "price_ngn": 380000,
    },
]


class Command(BaseCommand):
    help = "Create or update additional demonstration product variants."

    @transaction.atomic
    def handle(self, *args, **options):
        created = 0
        updated = 0

        for item in DEMO_VARIANTS:
            try:
                product = Product.objects.get(
                    slug=item["product"],
                    is_active=True,
                )
            except Product.DoesNotExist:
                raise CommandError(
                    f"Active product '{item['product']}' was not found."
                )

            _, was_created = ProductVariant.objects.update_or_create(
                sku=item["sku"],
                defaults={
                    "product": product,
                    "colour": item["colour"],
                    "size": item["size"],
                    "price_ngn": item["price_ngn"],
                    "is_active": True,
                },
            )

            if was_created:
                created += 1
            else:
                updated += 1

        self.stdout.write(
            self.style.SUCCESS("Demonstration variants updated successfully.")
        )
        self.stdout.write(f"Additional variants created: {created}")
        self.stdout.write(f"Additional variants updated: {updated}")
