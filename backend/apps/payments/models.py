
from django.db import models


class PaystackTransaction(models.Model):
    order = models.ForeignKey(
        "orders.Order",
        on_delete=models.PROTECT,
        related_name="payments",
    )
    reference = models.CharField(max_length=100, unique=True)
    amount_kobo = models.PositiveBigIntegerField()
    status = models.CharField(max_length=20, default="INITIALIZED")
    authorization_url = models.URLField(max_length=500, blank=True)
    provider_id = models.CharField(max_length=100, blank=True)
    verified_at = models.DateTimeField(null=True, blank=True)
    raw_event = models.JSONField(default=dict, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
