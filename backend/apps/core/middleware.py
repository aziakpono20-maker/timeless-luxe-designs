
from urllib.parse import urlparse

from django.conf import settings


class OAuthCallbackOriginMiddleware:
    """
    Use the configured public HTTPS origin when constructing
    social-authentication URLs.
    """

    def __init__(self, get_response):
        self.get_response = get_response

    def __call__(self, request):
        origin = getattr(
            settings,
            "OAUTH_CALLBACK_ORIGIN",
            "",
        )

        parsed_origin = urlparse(origin)

        is_valid_origin = (
            parsed_origin.scheme == "https"
            and parsed_origin.hostname
        )

        is_social_auth_request = request.path.startswith(
            "/api/v1/auth/social/"
        )

        if is_valid_origin and is_social_auth_request:
            request.META["HTTP_X_FORWARDED_HOST"] = (
                parsed_origin.netloc
            )
            request.META["HTTP_X_FORWARDED_PROTO"] = "https"

        return self.get_response(request)

