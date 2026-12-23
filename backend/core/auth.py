"""
Authentification par jeton signé (Django Signing) et permissions DRF
avec cloisonnement strict du secret médical par rôle.
"""

from django.core import signing
from rest_framework import authentication, exceptions, permissions
from .models import Utilisateur

TOKEN_SALT = 'inphb-sante-api-token-v1'
TOKEN_MAX_AGE_SECONDS = 60 * 60 * 24 * 7  # 7 jours


def create_access_token(utilisateur: Utilisateur) -> str:
    payload = {
        'uid': utilisateur.id_utilisateur,
        'role': utilisateur.role_code,
    }
    return signing.dumps(payload, salt=TOKEN_SALT)


class SignedTokenAuthentication(authentication.BaseAuthentication):
    keyword = 'Bearer'

    def authenticate(self, request):
        auth_header = authentication.get_authorization_header(request).decode('utf-8')
        if not auth_header:
            return None
        parts = auth_header.split()
        if len(parts) != 2 or parts[0].lower() != 'bearer':
            return None
        token = parts[1]
        try:
            payload = signing.loads(token, salt=TOKEN_SALT, max_age=TOKEN_MAX_AGE_SECONDS)
        except signing.SignatureExpired:
            raise exceptions.AuthenticationFailed('Session expirée. Veuillez vous reconnecter.')
        except signing.BadSignature:
            raise exceptions.AuthenticationFailed('Jeton d\'authentification invalide.')

        uid = payload.get('uid')
        try:
            user = Utilisateur.objects.select_related('id_role', 'id_centre').get(id_utilisateur=uid)
        except Utilisateur.DoesNotExist:
            raise exceptions.AuthenticationFailed('Compte utilisateur introuvable.')

        if user.statut_compte != 'ACTIF':
            raise exceptions.AuthenticationFailed('Ce compte est actuellement désactivé ou suspendu.')

        return (user, token)


def role_required(*allowed_roles):
    """Fabrique une classe de permission DRF limitant strictement l'accès aux rôles autorisés."""

    class RolePermission(permissions.BasePermission):
        message = 'Accès refusé : votre profil ne dispose pas des droits requis (secret médical).'

        def has_permission(self, request, view):
            user = getattr(request, 'user', None)
            if not user or not getattr(user, 'is_authenticated', False):
                return False
            return user.role_code in allowed_roles

    return RolePermission
