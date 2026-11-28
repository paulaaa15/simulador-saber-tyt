"""Organización académica: años/períodos, cursos y matrículas.

Se agregan para poder filtrar resultados por año, período y curso, como pide la guía.
No modifican las tablas originales del modelo.
"""
from django.conf import settings
from django.db import models


class PeriodoAcademico(models.Model):
    id_periodo = models.AutoField(primary_key=True)
    anio = models.PositiveSmallIntegerField()
    nombre = models.CharField(max_length=20, unique=True, help_text="Ej.: 2026-2")
    fecha_inicio = models.DateField()
    fecha_fin = models.DateField()
    activo = models.BooleanField(default=True)

    class Meta:
        db_table = "periodos_academicos"
        ordering = ["-anio", "-nombre"]
        verbose_name = "período académico"
        verbose_name_plural = "períodos académicos"
        constraints = [models.CheckConstraint(condition=models.Q(fecha_fin__gt=models.F("fecha_inicio")), name="periodo_fechas")]

    def __str__(self):
        return self.nombre


class Curso(models.Model):
    id_curso = models.AutoField(primary_key=True)
    periodo = models.ForeignKey(PeriodoAcademico, on_delete=models.PROTECT, db_column="id_periodo", related_name="cursos")
    nombre = models.CharField(max_length=80, help_text="Ej.: Sexto A")
    programa = models.CharField(max_length=100, default="Ingeniería de Sistemas")
    docente = models.ForeignKey(
        settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL, db_column="id_docente", related_name="cursos_dictados"
    )

    class Meta:
        db_table = "cursos"
        ordering = ["periodo__nombre", "nombre"]
        constraints = [models.UniqueConstraint(fields=["periodo", "nombre"], name="uq_curso_periodo")]

    def __str__(self):
        return f"{self.nombre} ({self.periodo.nombre})"


class Matricula(models.Model):
    id_matricula = models.AutoField(primary_key=True)
    curso = models.ForeignKey(Curso, on_delete=models.PROTECT, db_column="id_curso", related_name="matriculas")
    estudiante = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.PROTECT, db_column="id_estudiante", related_name="matriculas")
    activa = models.BooleanField(default=True)
    fecha = models.DateField(auto_now_add=True)

    class Meta:
        db_table = "matriculas"
        ordering = ["curso", "estudiante__nombre"]
        constraints = [models.UniqueConstraint(fields=["curso", "estudiante"], name="uq_matricula")]

    def __str__(self):
        return f"{self.estudiante.nombre} → {self.curso}"
