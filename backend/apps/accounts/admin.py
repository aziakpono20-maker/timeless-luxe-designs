from django.contrib import admin

from .models import Address, Profile, User

admin.site.register([User,Profile,Address])
