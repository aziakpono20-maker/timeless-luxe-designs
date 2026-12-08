from django.contrib import admin
from .models import Cart,CartItem,Order,OrderItem,OrderEvent
admin.site.register([Cart,CartItem,Order,OrderItem,OrderEvent])
