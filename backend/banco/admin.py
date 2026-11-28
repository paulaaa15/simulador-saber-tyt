from django.contrib import admin

from .models import Categoria, Importacion, ImportacionDetalle, OpcionRespuesta, Pregunta


class OpcionInline(admin.TabularInline):
    model = OpcionRespuesta
    extra = 0


@admin.register(Pregunta)
class PreguntaAdmin(admin.ModelAdmin):
    list_display = ["id_pregunta", "enunciado", "categoria", "tipo", "puntaje", "estado"]
    list_filter = ["categoria", "tipo", "estado"]
    search_fields = ["enunciado"]
    inlines = [OpcionInline]


@admin.register(Categoria)
class CategoriaAdmin(admin.ModelAdmin):
    list_display = ["nombre", "estado"]


class DetalleInline(admin.TabularInline):
    model = ImportacionDetalle
    extra = 0


@admin.register(Importacion)
class ImportacionAdmin(admin.ModelAdmin):
    list_display = ["id_importacion", "archivo", "cuestionario", "usuario", "fecha", "filas_validas", "filas_con_error"]
    inlines = [DetalleInline]
