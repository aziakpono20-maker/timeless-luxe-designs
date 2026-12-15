from django.contrib import admin

from .models import ProcurementItem, ProcurementOrder, Supplier

admin.site.register([Supplier,ProcurementOrder,ProcurementItem])
