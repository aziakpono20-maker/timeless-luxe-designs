from django.contrib import admin
from .models import ConsultationRequest,ConsultationEvent
admin.site.register([ConsultationRequest,ConsultationEvent])
