from django.contrib import admin
from .models import User,Profile,Address
admin.site.register([User,Profile,Address])
