from django.contrib import admin

from .models import Cuestionario, CuestionarioPregunta, Intento, RespuestaIntento


class ItemInline(admin.TabularInline):
    model = CuestionarioPregunta
    extra = 0
    raw_id_fields = ["pregunta"]


@admin.register(Cuestionario)
class CuestionarioAdmin(admin.ModelAdmin):
    list_display = ["codigo", "nombre", "estado", "fecha_apertura", "fecha_cierre", "docente"]
    list_filter = ["estado"]
    inlines = [ItemInline]


class RespuestaInline(admin.TabularInline):
    model = RespuestaIntento
    extra = 0
    raw_id_fields = ["pregunta", "opcion_seleccionada"]


@admin.register(Intento)
class IntentoAdmin(admin.ModelAdmin):
    list_display = ["id_intento", "estudiante", "cuestionario", "curso", "numero_intento", "calificacion", "aprobado", "estado"]
    list_filter = ["estado", "cuestionario", "curso__periodo"]
    inlines = [RespuestaInline]
