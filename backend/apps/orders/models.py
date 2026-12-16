
from django.conf import settings
from django.db import models


class Cart(models.Model):
    user = models.OneToOneField(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="cart",
    )
    updated_at = models.DateTimeField(auto_now=True)


class CartItem(models.Model):
    cart = models.ForeignKey(
        Cart,
        on_delete=models.CASCADE,
        related_name="items",
    )
    variant = models.ForeignKey(
        "catalog.ProductVariant",
        on_delete=models.PROTECT,
    )
    quantity = models.PositiveIntegerField(default=1)

    class Meta:
        unique_together = [("cart", "variant")]


class Order(models.Model):
    STATUSES = [
        (x, x.replace("_", " ").title())
        for x in [
            "PENDING_PAYMENT",
            "PAID",
            "PROCESSING",
            "READY_FOR_PICKUP",
            "SHIPPED",
            "COMPLETED",
            "CANCELLED",
            "REFUNDED",
        ]
    ]

    FULFILMENT = [
        ("DELIVERY", "Delivery"),
        ("PICKUP", "Pickup"),
    ]

    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.PROTECT,
        related_name="orders",
    )
    status = models.CharField(
        max_length=30,
        choices=STATUSES,
        default="PENDING_PAYMENT",
    )
    fulfilment = models.CharField(
        max_length=12,
        choices=FULFILMENT,
    )
    subtotal_ngn = models.PositiveBigIntegerField()
    delivery_fee_ngn = models.PositiveBigIntegerField(default=0)
    total_ngn = models.PositiveBigIntegerField()
    delivery_address = models.JSONField(default=dict, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    stock_consumed_at = models.DateTimeField(null=True, blank=True)


class OrderItem(models.Model):
    order = models.ForeignKey(
        Order,
        on_delete=models.CASCADE,
        related_name="items",
    )
    variant = models.ForeignKey(
        "catalog.ProductVariant",
        on_delete=models.PROTECT,
    )
    product_name = models.CharField(max_length=200)
    sku = models.CharField(max_length=80)
    unit_price_ngn = models.PositiveBigIntegerField()
    quantity = models.PositiveIntegerField()


class OrderEvent(models.Model):
    order = models.ForeignKey(
        Order,
        on_delete=models.CASCADE,
        related_name="events",
    )
    status = models.CharField(max_length=30)
    note = models.CharField(max_length=255, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
