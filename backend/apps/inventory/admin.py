from django.contrib import admin
from .models import StockLevel,StockAdjustment
admin.site.register([StockLevel,StockAdjustment])
