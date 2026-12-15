from django.contrib import admin

from .models import StockAdjustment, StockLevel

admin.site.register([StockLevel,StockAdjustment])
