
from django.db import transaction
from django.http import HttpResponseRedirect

from allauth.core.exceptions import ImmediateHttpResponse
from allauth.socialaccount.adapter import DefaultSocialAccountAdapter

from apps.accounts.models import Profile, User


class CustomerSocialAccountAdapter(DefaultSocialAccountAdapter):
    """
    Restrict social authentication to customers and support
    explicit connections to existing customer accounts.
    """

    def _is_admin(self, user):
        return (
            user.is_staff
            or user.is_superuser
            or bool(user.staff_role)
        )

    def _redirect(self, url):
        raise ImmediateHttpResponse(HttpResponseRedirect(url))

    def pre_social_login(self, request, sociallogin):
        user = sociallogin.user

        # Never allow administrators to use customer social login.
        if request.user.is_authenticated and self._is_admin(request.user):
            self._redirect("/admin/login?social_error=admin_account")

        # Handle an existing social account.
        if sociallogin.is_existing:
            if self._is_admin(user):
                self._redirect("/admin/login?social_error=admin_account")

            # Do not allow an already-linked social account to
            # connect to a different customer's account.
            if (
                request.user.is_authenticated
                and request.user.pk != user.pk
            ):
                self._redirect("/account?social_error=already_linked")

            return

        # Handle an explicitly requested connection.
        if request.user.is_authenticated:
            process = sociallogin.state.get("process")

            if process != "connect":
                self._redirect(
                    "/account/login?social_error=connect_required"
                )

            social_email = (user.email or "").strip().lower()
            customer_email = (
                request.user.email or ""
            ).strip().lower()

            verified_email = any(
                address.email.strip().lower() == social_email
                and address.verified
                for address in sociallogin.email_addresses
            )

            if (
                not social_email
                or social_email != customer_email
                or not verified_email
            ):
                self._redirect(
                    "/account?social_error=email_mismatch"
                )

            # Allow Allauth to complete the explicit connection.
            return

        # Do not silently connect a social account to an
        # existing password account.
        email = (user.email or "").strip()

        if email and User.objects.filter(email__iexact=email).exists():
            self._redirect(
                "/account/login?social_error=existing_account"
            )

    def save_user(self, request, sociallogin, form=None):
        with transaction.atomic():
            user = sociallogin.user

            if user.email:
                user.email = user.email.strip().lower()

            # Use Allauth's normal social account creation process.
            user = super().save_user(request, sociallogin, form)

            # New social registrations must always be customers.
            user.is_staff = False
            user.is_superuser = False
            user.staff_role = ""

            user.save(
                update_fields=[
                    "is_staff",
                    "is_superuser",
                    "staff_role",
                ]
            )

            Profile.objects.get_or_create(user=user)

        return user
