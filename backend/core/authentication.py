from dataclasses import dataclass
from rest_framework import authentication, exceptions, permissions
from firebase.client import get_firestore_client, verify_id_token

BOOTSTRAP_ADMIN_EMAIL = "naeemkk10000@gmail.com"


@dataclass
class FirebasePrincipal:
    uid: str
    email: str
    email_verified: bool
    role: str
    is_authenticated: bool = True


class FirebaseAuthentication(authentication.BaseAuthentication):
    def authenticate(self, request):
        header = request.META.get("HTTP_AUTHORIZATION", "")
        if not header.startswith("Bearer "):
            return None
        token = header[7:].strip()
        if not token:
            raise exceptions.AuthenticationFailed("Empty Firebase Bearer token.")
        try:
            decoded = verify_id_token(token)
        except Exception as exc:
            raise exceptions.AuthenticationFailed(f"Invalid Firebase ID token: {exc}")

        email = (decoded.get("email") or "").lower()
        email_verified = bool(decoded.get("email_verified", False))
        role = "CUSTOMER"
        if email_verified and email == BOOTSTRAP_ADMIN_EMAIL:
            role = "SUPER_ADMIN"
        else:
            try:
                db = get_firestore_client()
                admin_doc = db.collection("admins").document(decoded["uid"]).get()
                if admin_doc.exists and admin_doc.to_dict().get("active"):
                    role = admin_doc.to_dict().get("role", "CUSTOMER")
            except Exception:
                pass

        return (
            FirebasePrincipal(
                uid=decoded["uid"],
                email=email,
                email_verified=email_verified,
                role=role,
            ),
            token,
        )


class HasStaffRole(permissions.BasePermission):
    allowed_roles: tuple[str, ...] = ("SUPER_ADMIN",)

    def has_permission(self, request, view):
        user = getattr(request, "user", None)
        if not user or not getattr(user, "is_authenticated", False):
            return False
        return bool(user.email_verified and user.role in self.allowed_roles)
