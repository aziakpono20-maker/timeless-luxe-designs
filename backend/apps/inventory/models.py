from django.conf import settings
from django.db import models

from apps.catalog.models import ProductVariant


class StockLevel(models.Model):
    variant = models.OneToOneField(
        ProductVariant,
        on_delete=models.CASCADE,
        related_name="stock",
    )
    on_hand = models.PositiveIntegerField(default=0)
    reserved = models.PositiveIntegerField(default=0)

    @property
    def available(self):
        return max(0, self.on_hand - self.reserved)


class StockAdjustment(models.Model):
    stock = models.ForeignKey(
        StockLevel,
        on_delete=models.CASCADE,
        related_name="adjustments",
    )
    delta = models.IntegerField()
    reason = models.CharField(max_length=240)
    actor = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        null=True,
        on_delete=models.SET_NULL,
    )
    created_at = models.DateTimeField(auto_now_add=True)
