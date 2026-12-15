from django.conf import settings
from django.db import models


class ConsultationRequest(models.Model):
    TYPES = [
        ("FREE", "Free discovery call"),
        ("PAID", "Detailed consultation"),
    ]

    STATES = [
        (status, status.replace("_", " ").title())
        for status in [
            "SUBMITTED",
            "PENDING_REVIEW",
            "CONFIRMED",
            "RESCHEDULE_REQUESTED",
            "DECLINED",
            "CANCELLED",
            "COMPLETED",
        ]
    ]

    customer = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="consultations",
    )
    consultation_type = models.CharField(
        max_length=8,
        choices=TYPES,
    )
    status = models.CharField(
        max_length=24,
        choices=STATES,
        default="SUBMITTED",
    )
    preferred_slots = models.JSONField(default=list)
    proposed_slot = models.JSONField(default=dict, blank=True)
    project_brief = models.TextField()
    staff_note = models.TextField(blank=True)
    created_at = models.DateTimeField(auto_now_add=True)


class ConsultationEvent(models.Model):
    request = models.ForeignKey(
        ConsultationRequest,
        on_delete=models.CASCADE,
        related_name="events",
    )
    from_status = models.CharField(max_length=24)
    to_status = models.CharField(max_length=24)
    actor = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        null=True,
        on_delete=models.SET_NULL,
    )
    note = models.TextField(blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
