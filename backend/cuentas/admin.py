from django.contrib import admin

from .models import ConfiguracionSistema, Perfil, Permiso, Rol, RolPermiso, Usuario


class RolPermisoInline(admin.TabularInline):
    model = RolPermiso
    extra = 0


@admin.register(Rol)
class RolAdmin(admin.ModelAdmin):
    list_display = ["nombre", "descripcion", "activo"]
    inlines = [RolPermisoInline]


@admin.register(Permiso)
class PermisoAdmin(admin.ModelAdmin):
    list_display = ["modulo", "accion", "alcance"]
    list_filter = ["modulo", "alcance"]


@admin.register(Usuario)
class UsuarioAdmin(admin.ModelAdmin):
    list_display = ["nombre", "correo", "codigo", "rol", "estado", "last_login"]
    list_filter = ["rol", "estado"]
    search_fields = ["nombre", "correo", "codigo"]
    exclude = ["password"]


admin.site.register(Perfil)
admin.site.register(ConfiguracionSistema)
