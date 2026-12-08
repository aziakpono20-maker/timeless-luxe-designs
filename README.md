# Timeless Luxe Design Platform

A single-brand commerce, interior design portfolio and consultation platform for Timeless Luxe Designs.

## Architecture

```mermaid
flowchart TD
  C[Customers and visitors] --> N[Next.js App Router]
  A[Staff] --> N
  N -->|JSON REST /api/v1| D[Django REST Framework]
  D --> P[(PostgreSQL)]
  D --> S[Paystack API and signed webhooks]
  D --> M[Local media / S3-compatible storage]
```

## Stack
- Next.js App Router, React, TypeScript, Tailwind CSS, Motion for React
- Django, Django REST Framework, PostgreSQL, drf-spectacular
- Paystack server-side payment initialization and signature-verified webhooks
- Docker Compose, pytest, Ruff, ESLint, Prettier, Playwright and GitHub Actions

## Run locally (Docker)
1. Copy `.env.example` to `.env` and set `DJANGO_SECRET_KEY` and `PAYSTACK_SECRET_KEY` (test key for development).
2. Run `docker compose up --build`.
3. Frontend: http://localhost:3000 · API: http://localhost:8000/api/v1/ · Admin: http://localhost:8000/admin/
4. In another terminal, seed explicitly labelled sample content: `docker compose exec backend python manage.py seed_demo`.

For a local non-Docker backend: create a virtualenv, install `backend/requirements.txt`, set `DJANGO_SETTINGS_MODULE=config.settings.dev`, run `python manage.py migrate` and `python manage.py runserver` from `backend/`.

## Environment
See `.env.example`. Never commit `.env`, credentials, private keys or real customer data.

## Tests
- Backend: `cd backend && pytest`
- Frontend: `cd frontend && npm install && npm run lint && npm run typecheck && npm run build`
- E2E: `cd frontend && npm run test:e2e` (requires running services and configured Playwright browsers).

## Before launch
- [ ] Replace placeholder logo with approved SVG at `frontend/public/brand/logo.svg`.
- [ ] Add licensed project and product photography and real catalogue data.
- [ ] Confirm product prices, fulfilment descriptions, delivery/pickup rules and policies.
- [ ] Configure production PostgreSQL, HTTPS, secure cookie domains and S3-compatible media storage.
- [ ] Configure and verify Paystack live keys and webhook URL in the Paystack dashboard.
- [ ] Review privacy, returns, delivery, consultation and terms policies with appropriate advisers.
- [ ] Create staff accounts and assign least-privilege roles.

## Important implementation notes
The code enforces server-side payment verification and consultation state transitions. The Paystack callback page is not proof of payment. Non-stock fulfilment timing is informational and must be confirmed by staff. Seed data is labelled PLACEHOLDER. Production deployment, credentials, content, policies, payment-provider configuration and a full operational security review remain launch tasks.


## Current implementation boundary
This repository is a substantial runnable foundation, not yet a launch-certified finished commerce system. Before production, complete and test: commit and verify the generated Django migrations; customer registration/login/logout and CSRF bootstrap; cart mutation and full checkout UI; Paystack checkout UX and reconciliation; cancellation/refund and stock-reservation release/fulfilment accounting; staff-role permission matrix and full admin CRUD/report tables; CSV import/dry-run; image validation/resizing and S3 storage wiring; dynamic delivery quotes; paid-consultation payment workflow; portfolio detail/gallery upload; and full Playwright coverage. Initial Django migrations have been generated for the application apps and successfully applied to PostgreSQL. Commit these migrations with the project so fresh installations can recreate the database schema. The Docker development command applies migrations automatically when the backend starts.
