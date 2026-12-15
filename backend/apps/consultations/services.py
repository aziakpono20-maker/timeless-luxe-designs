from django.core.exceptions import ValidationError
from django.db import transaction

from .models import ConsultationEvent, ConsultationRequest

ALLOWED = {
    "SUBMITTED": {"PENDING_REVIEW", "CANCELLED"},
    "PENDING_REVIEW": {
        "CONFIRMED",
        "RESCHEDULE_REQUESTED",
        "DECLINED",
        "CANCELLED",
    },
    "RESCHEDULE_REQUESTED": {"CONFIRMED", "DECLINED", "CANCELLED"},
    "CONFIRMED": {"COMPLETED", "CANCELLED", "RESCHEDULE_REQUESTED"},
    "DECLINED": set(),
    "CANCELLED": set(),
    "COMPLETED": set(),
}


@transaction.atomic
def transition(request_id, to_status, actor=None, note="", proposed_slot=None):
    obj = ConsultationRequest.objects.select_for_update().get(pk=request_id)
    old = obj.status

    if to_status not in ALLOWED.get(old, set()):
        raise ValidationError(
            f"Invalid consultation transition: {old} -> {to_status}"
        )

    obj.status = to_status

    if proposed_slot is not None:
        obj.proposed_slot = proposed_slot

    obj.save(update_fields=["status", "proposed_slot"])

    ConsultationEvent.objects.create(
        request=obj,
        from_status=old,
        to_status=to_status,
        actor=actor,
        note=note,
    )

    return obj
