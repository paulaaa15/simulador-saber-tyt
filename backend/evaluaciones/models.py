"""Cuestionarios (simulacros), intentos y respuestas."""
from decimal import Decimal

from django.conf import settings
from django.db import models
from django.utils import timezone


class Cuestionario(models.Model):
    class Estado(models.TextChoices):
        BORRADOR = "BORRADOR", "Borrador"
        PROGRAMADO = "PROGRAMADO", "Programado"
        DISPONIBLE = "DISPONIBLE", "Disponible"
        CERRADO = "CERRADO", "Cerrado"

    id_cuestionario = models.AutoField(primary_key=True)
    docente = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.PROTECT, db_column="id_docente", related_name="cuestionarios")
    codigo = models.CharField(max_length=20, unique=True, help_text="Ej.: TYT-2026-RC1")
    nombre = models.CharField(max_length=150)
    descripcion = models.TextField(null=True, blank=True)
    fecha_apertura = models.DateTimeField()
    fecha_cierre = models.DateTimeField()
    tiempo_limite_minutos = models.PositiveIntegerField()
    intentos_permitidos = models.PositiveIntegerField(default=1)
    calificacion_maxima = models.DecimalField(max_digits=5, decimal_places=2, default=Decimal("5.00"))
    calificacion_aprobacion = models.DecimalField(max_digits=5, decimal_places=2, default=Decimal("3.00"))
    mezclar_preguntas = models.BooleanField(default=False)
    mezclar_respuestas = models.BooleanField(default=False)
    permitir_revision = models.BooleanField(default=True)
    estado = models.CharField(max_length=10, choices=Estado.choices, default=Estado.BORRADOR)
    preguntas = models.ManyToManyField("banco.Pregunta", through="CuestionarioPregunta", related_name="cuestionarios")

    class Meta:
        db_table = "cuestionarios"
        ordering = ["-fecha_apertura"]
        verbose_name = "cuestionario (simulacro)"
        verbose_name_plural = "cuestionarios (simulacros)"
        constraints = [
            models.CheckConstraint(condition=models.Q(fecha_cierre__gt=models.F("fecha_apertura")), name="r01"),
            models.CheckConstraint(condition=models.Q(calificacion_maxima__gt=0), name="r02"),
            models.CheckConstraint(
                condition=models.Q(calificacion_aprobacion__gte=0, calificacion_aprobacion__lte=models.F("calificacion_maxima")), name="r03"
            ),
            models.CheckConstraint(condition=models.Q(tiempo_limite_minutos__gt=0, intentos_permitidos__gt=0), name="r04"),
        ]

    def __str__(self):
        return f"{self.codigo} — {self.nombre}"

    @property
    def abierto(self):
        ahora = timezone.now()
        return self.estado == self.Estado.DISPONIBLE and self.fecha_apertura <= ahora <= self.fecha_cierre

    def puntaje_total(self):
        return self.items.aggregate(t=models.Sum("puntaje_en_cuestionario"))["t"] or Decimal("0")


class CuestionarioPregunta(models.Model):
    id_cuestionario_pregunta = models.AutoField(primary_key=True)
    cuestionario = models.ForeignKey(Cuestionario, on_delete=models.CASCADE, db_column="id_cuestionario", related_name="items")
    pregunta = models.ForeignKey("banco.Pregunta", on_delete=models.PROTECT, db_column="id_pregunta", related_name="en_cuestionarios")
    orden = models.PositiveIntegerField()
    puntaje_en_cuestionario = models.DecimalField(max_digits=6, decimal_places=2)

    class Meta:
        db_table = "cuestionario_preguntas"
        ordering = ["orden"]
        constraints = [
            models.UniqueConstraint(fields=["cuestionario", "pregunta"], name="uq_cp"),
            models.UniqueConstraint(fields=["cuestionario", "orden"], name="uq_orden"),
            models.CheckConstraint(condition=models.Q(puntaje_en_cuestionario__gt=0), name="cp_puntaje_positivo"),
        ]


class Intento(models.Model):
    class Estado(models.TextChoices):
        EN_CURSO = "EN_CURSO", "En curso"
        FINALIZADO = "FINALIZADO", "Finalizado"
        CERRADO_POR_TIEMPO = "CERRADO_POR_TIEMPO", "Cerrado por tiempo"

    id_intento = models.AutoField(primary_key=True)
    cuestionario = models.ForeignKey(Cuestionario, on_delete=models.PROTECT, db_column="id_cuestionario", related_name="intentos")
    estudiante = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.PROTECT, db_column="id_estudiante", related_name="intentos")
    curso = models.ForeignKey(
        "academico.Curso", null=True, blank=True, on_delete=models.PROTECT, db_column="id_curso", related_name="intentos",
        help_text="[NUEVO] Curso de la matrícula vigente al iniciar el intento",
    )
    numero_intento = models.PositiveIntegerField()
    fecha_inicio = models.DateTimeField(default=timezone.now)
    fecha_fin = models.DateTimeField(null=True, blank=True)
    puntaje_obtenido = models.DecimalField(max_digits=7, decimal_places=2, default=Decimal("0"))
    puntaje_total_posible = models.DecimalField(max_digits=7, decimal_places=2)
    calificacion = models.DecimalField(max_digits=5, decimal_places=2, null=True, blank=True)
    aprobado = models.BooleanField(null=True, blank=True)
    estado = models.CharField(max_length=18, choices=Estado.choices, default=Estado.EN_CURSO)

    class Meta:
        db_table = "intentos"
        ordering = ["-fecha_inicio"]
        constraints = [
            models.UniqueConstraint(fields=["cuestionario", "estudiante", "numero_intento"], name="uq_intento"),
            models.CheckConstraint(condition=models.Q(puntaje_total_posible__gt=0), name="intento_total_positivo"),
        ]

    def __str__(self):
        return f"Intento {self.numero_intento} de {self.estudiante.nombre} en {self.cuestionario.codigo}"

    @property
    def fecha_limite(self):
        return self.fecha_inicio + timezone.timedelta(minutes=self.cuestionario.tiempo_limite_minutos)

    @property
    def segundos_restantes(self):
        if self.estado != self.Estado.EN_CURSO:
            return 0
        return max(0, int((self.fecha_limite - timezone.now()).total_seconds()))

    @property
    def finalizado(self):
        return self.estado != self.Estado.EN_CURSO

    @property
    def nota_sobre_5(self):
        if self.calificacion is None:
            return None
        return (self.calificacion / self.cuestionario.calificacion_maxima * 5).quantize(Decimal("0.01"))


class RespuestaIntento(models.Model):
    id_respuesta = models.AutoField(primary_key=True)
    intento = models.ForeignKey(Intento, on_delete=models.CASCADE, db_column="id_intento", related_name="respuestas")
    pregunta = models.ForeignKey("banco.Pregunta", on_delete=models.PROTECT, db_column="id_pregunta", related_name="respuestas")
    opcion_seleccionada = models.ForeignKey(
        "banco.OpcionRespuesta", null=True, blank=True, on_delete=models.PROTECT, db_column="id_opcion_seleccionada", related_name="elegida_en"
    )
    es_correcta = models.BooleanField(null=True, blank=True)
    puntaje_obtenido = models.DecimalField(max_digits=6, decimal_places=2, default=Decimal("0"))
    marcada_para_revision = models.BooleanField(default=False)

    class Meta:
        db_table = "respuestas_intento"
        ordering = ["id_respuesta"]
        constraints = [models.UniqueConstraint(fields=["intento", "pregunta"], name="uq_resp")]
