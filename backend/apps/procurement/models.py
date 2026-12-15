from django.db import models


class Supplier(models.Model):
    name = models.CharField(max_length=180)
    email = models.EmailField(blank=True)
    phone = models.CharField(max_length=40, blank=True)
    notes = models.TextField(blank=True)


class ProcurementOrder(models.Model):
    STATUS = [
        ("DRAFT", "Draft"),
        ("ORDERED", "Ordered"),
        ("PARTIAL", "Partially received"),
        ("RECEIVED", "Received"),
        ("CANCELLED", "Cancelled"),
    ]

    supplier = models.ForeignKey(Supplier, on_delete=models.PROTECT)
    status = models.CharField(
        max_length=20,
        choices=STATUS,
        default="DRAFT",
    )
    expected_arrival = models.DateField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)


class ProcurementItem(models.Model):
    order = models.ForeignKey(
        ProcurementOrder,
        on_delete=models.CASCADE,
        related_name="items",
    )
    variant = models.ForeignKey(
        "catalog.ProductVariant",
        on_delete=models.PROTECT,
    )
    quantity = models.PositiveIntegerField()
    unit_cost_ngn = models.PositiveBigIntegerField()
    goods_received = models.PositiveIntegerField(default=0)
    status = models.CharField(max_length=20, default="PENDING")
    expected_arrival = models.DateField(null=True, blank=True)
