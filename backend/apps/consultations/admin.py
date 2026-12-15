from django.contrib import admin

from .models import ConsultationEvent, ConsultationRequest

admin.site.register([ConsultationRequest,ConsultationEvent])
