"""Permisos de la API basados en las tablas roles, permisos y rol_permiso.

Cada vista declara qué permiso (módulo, acción) exige por acción o método HTTP:

    permisos_requeridos = {
        "list": ("banco", "ver"),
        "create": ("banco", "crear"),
    }

Si la vista no declara un permiso para la acción, basta con estar autenticado.
"""
from rest_framework.permissions import BasePermission

# Catálogo usado por seed_demo y por la pantalla de roles.
CATALOGO_PERMISOS = {
    "Administrador": [
        ("usuarios", "ver", "TODOS"), ("usuarios", "crear", "TODOS"), ("usuarios", "editar", "TODOS"), ("usuarios", "desactivar", "TODOS"),
        ("roles", "ver", "TODOS"), ("roles", "editar", "TODOS"),
        ("config", "ver", "TODOS"), ("config", "editar", "TODOS"),
        ("academico", "ver", "TODOS"), ("academico", "crear", "TODOS"), ("academico", "editar", "TODOS"), ("academico", "eliminar", "TODOS"),
        ("banco", "ver", "TODOS"), ("banco", "crear", "TODOS"), ("banco", "editar", "TODOS"), ("banco", "eliminar", "TODOS"),
        ("importar", "importar", "TODOS"),
        ("cuestionarios", "ver", "TODOS"), ("cuestionarios", "crear", "TODOS"), ("cuestionarios", "editar", "TODOS"), ("cuestionarios", "eliminar", "TODOS"),
        ("resultados", "ver", "TODOS"),
        ("reportes", "ver", "TODOS"), ("reportes", "exportar", "TODOS"), ("reportes", "ver_identificacion", "TODOS"),
        ("perfil", "ver", "PROPIOS"), ("perfil", "editar", "PROPIOS"),
    ],
    "Docente": [
        ("academico", "ver", "TODOS"),
        ("banco", "ver", "TODOS"), ("banco", "crear", "TODOS"), ("banco", "editar", "TODOS"), ("banco", "eliminar", "TODOS"),
        ("importar", "importar", "TODOS"),
        ("cuestionarios", "ver", "A_SU_CARGO"), ("cuestionarios", "crear", "A_SU_CARGO"),
        ("cuestionarios", "editar", "A_SU_CARGO"), ("cuestionarios", "eliminar", "A_SU_CARGO"),
        ("resultados", "ver", "A_SU_CARGO"),
        ("reportes", "ver", "A_SU_CARGO"), ("reportes", "exportar", "A_SU_CARGO"),
        ("perfil", "ver", "PROPIOS"), ("perfil", "editar", "PROPIOS"),
    ],
    "Estudiante": [
        ("cuestionarios", "presentar", "PROPIOS"),
        ("resultados", "ver", "PROPIOS"),
        ("perfil", "ver", "PROPIOS"), ("perfil", "editar", "PROPIOS"),
    ],
}


class TienePermisoApp(BasePermission):
    message = "No tiene permiso para realizar esta acción."

    def has_permission(self, request, view):
        usuario = request.user
        if not usuario or not usuario.is_authenticated:
            return False
        requeridos = getattr(view, "permisos_requeridos", {}) or {}
        accion = getattr(view, "action", None)
        regla = requeridos.get(accion) if accion else None
        if regla is None:
            regla = requeridos.get(request.method)
        if regla is None:
            regla = requeridos.get("*")
        if regla is None:
            return True
        if isinstance(regla, list):
            return any(usuario.tiene_permiso(m, a) for m, a in regla)
        modulo, accion_perm = regla
        return usuario.tiene_permiso(modulo, accion_perm)
