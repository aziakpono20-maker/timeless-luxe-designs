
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


@transaction.atomic
def consume_reserved_stock(variant, quantity):
    try:
        stock = StockLevel.objects.select_for_update().get(
            variant=variant
        )
    except StockLevel.DoesNotExist:
        raise ValidationError("Stock record not found")

    if quantity < 1:
        raise ValidationError("Quantity must be greater than zero")

    if stock.reserved < quantity or stock.on_hand < quantity:
        raise ValidationError(
            "Reserved stock is insufficient to complete this order"
        )

    stock.on_hand -= quantity
    stock.reserved -= quantity

    stock.save(update_fields=["on_hand", "reserved"])

    return stock


@transaction.atomic
def release_reserved_stock(variant, quantity):
    try:
        stock = StockLevel.objects.select_for_update().get(
            variant=variant
        )
    except StockLevel.DoesNotExist:
        raise ValidationError("Stock record not found")

    if quantity < 1:
        raise ValidationError("Quantity must be greater than zero")

    if stock.reserved < quantity:
        raise ValidationError(
            "Reserved stock is insufficient to release"
        )

    stock.reserved -= quantity
    stock.save(update_fields=["reserved"])

    return stock
