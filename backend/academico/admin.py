from django.contrib import admin

from .models import Curso, Matricula, PeriodoAcademico


@admin.register(PeriodoAcademico)
class PeriodoAdmin(admin.ModelAdmin):
    list_display = ["nombre", "anio", "fecha_inicio", "fecha_fin", "activo"]


@admin.register(Curso)
class CursoAdmin(admin.ModelAdmin):
    list_display = ["nombre", "periodo", "programa", "docente"]
    list_filter = ["periodo"]


@admin.register(Matricula)
class MatriculaAdmin(admin.ModelAdmin):
    list_display = ["estudiante", "curso", "activa"]
    list_filter = ["curso__periodo", "curso"]
