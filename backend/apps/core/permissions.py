from rest_framework.permissions import BasePermission

class StaffRolePermission(BasePermission):
    """Restrict operational API actions to an explicit set of staff roles."""
    allowed_roles: set[str] = set()

    def has_permission(self, request, view):
        user = request.user
        return bool(user and user.is_authenticated and user.is_staff and (user.is_superuser or user.staff_role in self.allowed_roles))

class ConsultationManagerPermission(StaffRolePermission):
    allowed_roles = {"OWNER", "MANAGER", "SALES"}
