# Architecture

The frontend is a presentation client. Django owns validation, permissions, pricing snapshots, stock reservations, consultation transitions and payment truth. PostgreSQL is the system of record. Supplier costs remain in procurement-only models and serializers.

Domain boundaries: accounts, catalog, inventory, procurement, orders, payments, consultations, portfolio, enquiries, promotions, reports and core. Public APIs are versioned at `/api/v1/`; privileged operations are isolated below `/api/v1/admin/`.

Checkout sequence: authenticated customer creates an order from server-priced cart items; inventory reservations run in a database transaction; backend initializes Paystack; signed webhook verifies provider event and amount/reference; payment and order state update idempotently. A browser redirect never marks an order paid.

Consultation requests are submitted for staff review. No request is auto-confirmed. All transitions pass through the consultation transition service.
