# Runbook

- Check service health and database connectivity before investigating application errors.
- For payment discrepancies, reconcile Paystack transaction reference against verified webhook and payment record; never manually trust browser success.
- For stock discrepancies, inspect stock adjustments and order event logs; use transactional adjustments.
- Consultation disputes: inspect event history and use only allowed transitions.
- Back up PostgreSQL and media independently; periodically test restoration.
- Rotate compromised secrets, invalidate sessions, and review audit logs. Never put payment secrets or personal data in logs.
