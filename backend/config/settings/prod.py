import os

from .base import *  # noqa: F403

DEBUG = False

# Require production secrets and persistent database configuration.
DJANGO_SECRET_KEY = os.getenv("DJANGO_SECRET_KEY", "").strip()
if not DJANGO_SECRET_KEY:
    raise RuntimeError("DJANGO_SECRET_KEY must be set in production.")

DATABASE_URL = os.getenv("DATABASE_URL", "").strip()
if not DATABASE_URL.startswith(("postgres://", "postgresql://")):
    raise RuntimeError(
        "Production requires DATABASE_URL pointing to PostgreSQL."
    )

SECRET_KEY = DJANGO_SECRET_KEY

# HTTPS and browser security.
SECURE_SSL_REDIRECT = True
SESSION_COOKIE_SECURE = True
CSRF_COOKIE_SECURE = True

SECURE_HSTS_SECONDS = 31536000
SECURE_HSTS_INCLUDE_SUBDOMAINS = True

SECURE_CONTENT_TYPE_NOSNIFF = True
X_FRAME_OPTIONS = "DENY"

SESSION_COOKIE_SAMESITE = "Lax"

# Persistent S3-compatible media storage.
AWS_ACCESS_KEY_ID = os.getenv("AWS_ACCESS_KEY_ID", "").strip()
AWS_SECRET_ACCESS_KEY = os.getenv("AWS_SECRET_ACCESS_KEY", "").strip()
AWS_STORAGE_BUCKET_NAME = os.getenv(
    "AWS_STORAGE_BUCKET_NAME", ""
).strip()
AWS_S3_ENDPOINT_URL = os.getenv("AWS_S3_ENDPOINT_URL", "").strip()
AWS_S3_CUSTOM_DOMAIN = os.getenv("AWS_S3_CUSTOM_DOMAIN", "").strip()

if not all(
    [
        AWS_ACCESS_KEY_ID,
        AWS_SECRET_ACCESS_KEY,
        AWS_STORAGE_BUCKET_NAME,
        AWS_S3_ENDPOINT_URL,
        AWS_S3_CUSTOM_DOMAIN,
    ]
):
    raise RuntimeError(
        "Production media storage requires AWS_ACCESS_KEY_ID, "
        "AWS_SECRET_ACCESS_KEY, AWS_STORAGE_BUCKET_NAME, "
        "AWS_S3_ENDPOINT_URL, and AWS_S3_CUSTOM_DOMAIN."
    )

AWS_DEFAULT_ACL = None
AWS_QUERYSTRING_AUTH = False
AWS_S3_FILE_OVERWRITE = False
AWS_S3_REGION_NAME = os.getenv("AWS_S3_REGION_NAME", "").strip() or "auto"
AWS_S3_URL_PROTOCOL = "https:"

STORAGES = {
    "default": {
        "BACKEND": "storages.backends.s3.S3Storage",
    },
    "staticfiles": {
        "BACKEND": "django.contrib.staticfiles.storage.StaticFilesStorage",
    },
}
