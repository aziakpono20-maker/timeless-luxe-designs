from django.contrib import admin

from .models import Category, Product, ProductImage, ProductVariant, Wishlist

admin.site.register([Category,Product,ProductVariant,ProductImage,Wishlist])
