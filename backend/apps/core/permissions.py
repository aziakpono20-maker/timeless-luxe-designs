from rest_framework.permissions import BasePermission


class StaffRolePermission(BasePermission):
    """Restrict operational API actions to explicit staff roles."""

    allowed_roles: set[str] = set()

    def has_permission(self, request, view):
        user = request.user

        return bool(
            user
            and user.is_authenticated
            and user.is_active
            and user.is_staff
            and (
                user.is_superuser
                or user.staff_role in self.allowed_roles
            )
        )


class ConsultationManagerPermission(StaffRolePermission):
    allowed_roles = {"OWNER", "MANAGER", "SALES"}


class CatalogueReadPermission(StaffRolePermission):
    """All authorized staff can view the catalogue."""

    allowed_roles = {
        "OWNER",
        "MANAGER",
        "CONTENT",
        "PROCUREMENT",
        "SALES",
    }


class CatalogueContentPermission(StaffRolePermission):
    """Content staff can manage product content and images."""

    allowed_roles = {
        "OWNER",
        "MANAGER",
        "CONTENT",
    }


class CatalogueProcurementPermission(StaffRolePermission):
    """Procurement staff can manage product variants and prices."""

    allowed_roles = {
        "OWNER",
        "MANAGER",
        "PROCUREMENT",
    }


class CatalogueFullPermission(StaffRolePermission):
    """Only owners and managers have unrestricted catalogue control."""

    allowed_roles = {
        "OWNER",
        "MANAGER",
    }
