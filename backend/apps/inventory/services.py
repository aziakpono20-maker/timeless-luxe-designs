from django.core.exceptions import ValidationError
from django.db import transaction

from .models import StockLevel


@transaction.atomic
def reserve_stock(variant, quantity):
    try:
        stock = StockLevel.objects.select_for_update().get(
            variant=variant
        )
    except StockLevel.DoesNotExist:
        raise ValidationError(
            "Stock availability has not been configured for this product. "
            "Please contact the team."
        )

    if quantity < 1 or stock.on_hand - stock.reserved < quantity:
        raise ValidationError("Insufficient available stock")

    stock.reserved += quantity
    stock.save(update_fields=["reserved"])

    return stock
