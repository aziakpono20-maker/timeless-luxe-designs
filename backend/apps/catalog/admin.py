from django.contrib import admin
from .models import Category,Product,ProductVariant,ProductImage,Wishlist
admin.site.register([Category,Product,ProductVariant,ProductImage,Wishlist])
