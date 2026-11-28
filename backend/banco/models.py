"""Banco de preguntas: categorías (ejes temáticos), preguntas, opciones e importaciones."""
import hashlib
import re
import unicodedata

from django.conf import settings
from django.db import models
from django.utils import timezone


def normalizar_texto(texto: str) -> str:
    """Minúsculas, sin tildes, sin signos y sin espacios repetidos (para detectar duplicadas)."""
    texto = unicodedata.normalize("NFKD", texto or "")
    texto = "".join(c for c in texto if not unicodedata.combining(c)).lower()
    texto = re.sub(r"[^\w\s]", " ", texto)
    return re.sub(r"\s+", " ", texto).strip()


def hash_enunciado(texto: str) -> str:
    return hashlib.sha256(normalizar_texto(texto).encode("utf-8")).hexdigest()


class Categoria(models.Model):
    class Estado(models.TextChoices):
        ACTIVA = "ACTIVA", "Activa"
        INACTIVA = "INACTIVA", "Inactiva"

    id_categoria = models.AutoField(primary_key=True)
    nombre = models.CharField(max_length=100, unique=True)
    descripcion = models.CharField(max_length=255, null=True, blank=True)
    estado = models.CharField(max_length=8, choices=Estado.choices, default=Estado.ACTIVA)

    class Meta:
        db_table = "categorias"
        ordering = ["nombre"]
        verbose_name = "categoría (eje temático)"
        verbose_name_plural = "categorías (ejes temáticos)"

    def __str__(self):
        return self.nombre


class Pregunta(models.Model):
    class Tipo(models.TextChoices):
        MULTIPLE = "MULTIPLE", "Selección múltiple"
        VERDADERO_FALSO = "VERDADERO_FALSO", "Verdadero o falso"

    class Estado(models.TextChoices):
        ACTIVA = "ACTIVA", "Activa"
        INACTIVA = "INACTIVA", "Inactiva"

    id_pregunta = models.AutoField(primary_key=True)
    categoria = models.ForeignKey(Categoria, on_delete=models.PROTECT, db_column="id_categoria", related_name="preguntas")
    creador = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.PROTECT, db_column="id_creador", related_name="preguntas_creadas")
    tipo = models.CharField(max_length=15, choices=Tipo.choices)
    competencia = models.CharField(max_length=100, null=True, blank=True, help_text="[NUEVO] Ej.: Porcentajes")
    texto_base = models.TextField(null=True, blank=True)
    enunciado = models.TextField()
    retroalimentacion = models.TextField(null=True, blank=True)
    puntaje = models.DecimalField(max_digits=6, decimal_places=2)
    estado = models.CharField(max_length=8, choices=Estado.choices, default=Estado.ACTIVA)
    hash_enunciado = models.CharField(max_length=64, editable=False)
    creado_en = models.DateTimeField(default=timezone.now)

    class Meta:
        db_table = "preguntas"
        ordering = ["-id_pregunta"]
        constraints = [
            models.UniqueConstraint(fields=["categoria", "hash_enunciado"], name="uq_pregunta_dup"),
            models.CheckConstraint(condition=models.Q(puntaje__gt=0), name="pregunta_puntaje_positivo"),
        ]

    def __str__(self):
        return self.enunciado[:80]

    def save(self, *args, **kwargs):
        self.hash_enunciado = hash_enunciado(self.enunciado)
        super().save(*args, **kwargs)

    @property
    def tiene_respuestas(self):
        return self.respuestas.filter(opcion_seleccionada__isnull=False).exists()


class OpcionRespuesta(models.Model):
    id_opcion = models.AutoField(primary_key=True)
    pregunta = models.ForeignKey(Pregunta, on_delete=models.CASCADE, db_column="id_pregunta", related_name="opciones")
    letra = models.CharField(max_length=1)
    texto_opcion = models.CharField(max_length=500)
    es_correcta = models.BooleanField(default=False)

    class Meta:
        db_table = "opciones_respuesta"
        ordering = ["letra"]
        constraints = [models.UniqueConstraint(fields=["pregunta", "letra"], name="uq_letra")]

    def __str__(self):
        return f"{self.letra}) {self.texto_opcion}"


class Importacion(models.Model):
    class Resultado(models.TextChoices):
        CONFIRMADA = "CONFIRMADA", "Confirmada"
        CANCELADA = "CANCELADA", "Cancelada"

    id_importacion = models.AutoField(primary_key=True)
    cuestionario = models.ForeignKey("evaluaciones.Cuestionario", on_delete=models.PROTECT, db_column="id_cuestionario", related_name="importaciones")
    usuario = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.PROTECT, db_column="id_usuario", related_name="importaciones")
    archivo = models.CharField(max_length=255)
    fecha = models.DateTimeField(default=timezone.now)
    total_filas = models.IntegerField()
    filas_validas = models.IntegerField()
    filas_duplicadas = models.IntegerField(default=0)
    filas_con_error = models.IntegerField()
    resultado = models.CharField(max_length=10, choices=Resultado.choices)

    class Meta:
        db_table = "importaciones"
        ordering = ["-fecha"]


class ImportacionDetalle(models.Model):
    class EstadoFila(models.TextChoices):
        VALIDA = "VALIDA", "Válida"
        DUPLICADA = "DUPLICADA", "Duplicada"
        ERROR = "ERROR", "Error"

    id_detalle = models.AutoField(primary_key=True)
    importacion = models.ForeignKey(Importacion, on_delete=models.CASCADE, db_column="id_importacion", related_name="detalles")
    fila = models.IntegerField()
    estado_fila = models.CharField(max_length=9, choices=EstadoFila.choices)
    campo = models.CharField(max_length=40, null=True, blank=True)
    motivo = models.CharField(max_length=255, null=True, blank=True)
    pregunta = models.ForeignKey(Pregunta, null=True, blank=True, on_delete=models.SET_NULL, db_column="id_pregunta")

    class Meta:
        db_table = "importacion_detalle"
        ordering = ["fila"]
