# API overview

Base path: `/api/v1/`. OpenAPI schema: `/api/schema/`; Swagger UI: `/api/docs/`.

Public: `GET /catalog/products/`, `GET /catalog/categories/`, `GET /portfolio/projects/`, `POST /enquiries/`, `POST /consultations/`. Authenticated customer: `/accounts/me/`, `/accounts/addresses/`, `/orders/`, `/consultations/mine/`, `/wishlist/`. Checkout: `POST /orders/checkout/`; payment initialization: `POST /payments/initialize/`; provider webhook: `POST /payments/paystack/webhook/`.

Admin endpoints require authenticated staff and a mapped staff role. Do not expose procurement models or supplier cost values in customer-facing serializers. Filters and pagination are server-side. Exact endpoint coverage can be extended as operational workflows are finalized.
