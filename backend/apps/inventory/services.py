from django.db import transaction
from django.core.exceptions import ValidationError
from .models import StockLevel
@transaction.atomic
def reserve_stock(variant, quantity):
    stock=StockLevel.objects.select_for_update().get(variant=variant)
    if quantity < 1 or stock.on_hand-stock.reserved < quantity: raise ValidationError("Insufficient available stock")
    stock.reserved += quantity; stock.save(update_fields=["reserved"]); return stock
