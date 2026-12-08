from django.contrib import admin
from .models import Supplier,ProcurementOrder,ProcurementItem
admin.site.register([Supplier,ProcurementOrder,ProcurementItem])
