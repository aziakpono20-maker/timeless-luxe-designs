# Deployment

Deploy frontend and Django as separate services or containers. Use managed PostgreSQL with automated backups, TLS, a secret manager, object storage and an HTTPS reverse proxy. Set `DJANGO_SETTINGS_MODULE=config.settings.prod`, `DJANGO_DEBUG=0`, exact `DJANGO_ALLOWED_HOSTS`, trusted origins and secure cookie settings. Configure Paystack live credentials and webhook URL only in the production secret manager. Run migrations as a release job, collect static files, configure media storage and verify health checks before routing traffic.

Do not deploy with demo seed data, development server, wildcard hosts, test payment keys or placeholder legal policies.
