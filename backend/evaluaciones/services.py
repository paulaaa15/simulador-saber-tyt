"""Lógica del simulacro: iniciar, responder, cerrar por tiempo y calificar.

Fórmula (modelo del proyecto):
    calificacion = puntaje_obtenido / puntaje_total_posible * calificacion_maxima
    aprobado     = calificacion >= calificacion_aprobacion
"""
import random
from decimal import ROUND_HALF_UP, Decimal

from django.db import transaction
from django.db.models import Q
from django.utils import timezone
from rest_framework.exceptions import PermissionDenied, ValidationError

from academico.models import Matricula
from banco.models import OpcionRespuesta

from .models import Cuestionario, Intento, RespuestaIntento

# Margen para la latencia de red al enviar la última respuesta.
GRACIA_SEGUNDOS = 5
DOS_DECIMALES = Decimal("0.01")


def cuestionarios_visibles_para_estudiante():
    ahora = timezone.now()
    return Cuestionario.objects.filter(
        estado=Cuestionario.Estado.DISPONIBLE, fecha_apertura__lte=ahora, fecha_cierre__gte=ahora
    )


def matricula_vigente(estudiante):
    hoy = timezone.localdate()
    base = Matricula.objects.filter(estudiante=estudiante, activa=True).select_related("curso__periodo")
    return (
        base.filter(curso__periodo__fecha_inicio__lte=hoy, curso__periodo__fecha_fin__gte=hoy).first()
        or base.order_by("-curso__periodo__fecha_inicio").first()
    )


def intentos_usados(estudiante, cuestionario):
    return Intento.objects.filter(estudiante=estudiante, cuestionario=cuestionario).count()


@transaction.atomic
def iniciar_intento(estudiante, cuestionario: Cuestionario) -> tuple[Intento, bool]:
    """Crea un intento nuevo o devuelve el que está en curso. Retorna (intento, creado)."""
    if not estudiante.tiene_permiso("cuestionarios", "presentar"):
        raise PermissionDenied("Su rol no puede presentar simulacros.")

    en_curso = Intento.objects.filter(estudiante=estudiante, cuestionario=cuestionario, estado=Intento.Estado.EN_CURSO).first()
    if en_curso:
        cerrar_si_vencido(en_curso)
        if en_curso.estado == Intento.Estado.EN_CURSO:
            return en_curso, False

    if not cuestionario.abierto:
        raise ValidationError({"detail": "El simulacro no está disponible en este momento."})
    items = list(cuestionario.items.select_related("pregunta").order_by("orden"))
    if not items:
        raise ValidationError({"detail": "El simulacro todavía no tiene preguntas."})
    usados = intentos_usados(estudiante, cuestionario)
    if usados >= cuestionario.intentos_permitidos:
        raise ValidationError({"detail": f"Ya usó los {cuestionario.intentos_permitidos} intento(s) permitidos."})

    matricula = matricula_vigente(estudiante)
    intento = Intento.objects.create(
        cuestionario=cuestionario,
        estudiante=estudiante,
        curso=matricula.curso if matricula else None,
        numero_intento=usados + 1,
        fecha_inicio=timezone.now(),
        puntaje_total_posible=sum((i.puntaje_en_cuestionario for i in items), Decimal("0")),
    )
    if cuestionario.mezclar_preguntas:
        random.Random(intento.id_intento).shuffle(items)
    # Se crean todas las respuestas vacías: NULL = sin responder (regla R09).
    RespuestaIntento.objects.bulk_create([RespuestaIntento(intento=intento, pregunta=i.pregunta) for i in items])
    return intento, True


def orden_opciones(intento: Intento, pregunta):
    opciones = list(pregunta.opciones.all())
    if intento.cuestionario.mezclar_respuestas:
        random.Random(f"{intento.id_intento}-{pregunta.id_pregunta}").shuffle(opciones)
    return opciones


def cerrar_si_vencido(intento: Intento) -> bool:
    """Si el tiempo se agotó, cierra y califica el intento. Retorna True si lo cerró."""
    if intento.estado != Intento.Estado.EN_CURSO:
        return False
    if timezone.now() > intento.fecha_limite + timezone.timedelta(seconds=GRACIA_SEGUNDOS):
        calificar(intento, Intento.Estado.CERRADO_POR_TIEMPO, fecha_fin=intento.fecha_limite)
        return True
    return False


def responder(intento: Intento, id_pregunta: int, id_opcion=None, marcada=None) -> RespuestaIntento:
    # El cierre por tiempo se guarda antes de responder con el error (fuera de la transacción).
    if cerrar_si_vencido(intento):
        raise ValidationError({"detail": "El tiempo del simulacro terminó; el intento se cerró y fue calificado."})
    with transaction.atomic():
        return _guardar_respuesta(intento, id_pregunta, id_opcion, marcada)


def _guardar_respuesta(intento, id_pregunta, id_opcion, marcada):
    intento = Intento.objects.select_for_update().select_related("cuestionario").get(pk=intento.pk)
    if intento.estado != Intento.Estado.EN_CURSO:
        raise ValidationError({"detail": "El intento ya fue finalizado."})
    try:
        respuesta = intento.respuestas.get(pregunta_id=id_pregunta)
    except RespuestaIntento.DoesNotExist:
        raise ValidationError({"id_pregunta": "La pregunta no pertenece a este intento."})

    if id_opcion is not None:
        try:
            opcion = OpcionRespuesta.objects.get(pk=id_opcion, pregunta_id=id_pregunta)
        except OpcionRespuesta.DoesNotExist:
            raise ValidationError({"id_opcion": "La opción no pertenece a la pregunta."})
        respuesta.opcion_seleccionada = opcion
    elif marcada is None:
        respuesta.opcion_seleccionada = None
    if marcada is not None:
        respuesta.marcada_para_revision = bool(marcada)
    respuesta.save(update_fields=["opcion_seleccionada", "marcada_para_revision"])
    return respuesta


@transaction.atomic
def calificar(intento: Intento, estado=Intento.Estado.FINALIZADO, fecha_fin=None) -> Intento:
    intento = Intento.objects.select_for_update().select_related("cuestionario").get(pk=intento.pk)
    if intento.estado != Intento.Estado.EN_CURSO:
        return intento
    cuestionario = intento.cuestionario
    puntajes = dict(cuestionario.items.values_list("pregunta_id", "puntaje_en_cuestionario"))

    obtenido = Decimal("0")
    for r in intento.respuestas.select_related("opcion_seleccionada"):
        correcta = bool(r.opcion_seleccionada and r.opcion_seleccionada.es_correcta)
        r.es_correcta = correcta if r.opcion_seleccionada_id else None
        r.puntaje_obtenido = puntajes.get(r.pregunta_id, Decimal("0")) if correcta else Decimal("0")
        obtenido += r.puntaje_obtenido
        r.save(update_fields=["es_correcta", "puntaje_obtenido"])

    intento.puntaje_obtenido = obtenido
    intento.calificacion = (obtenido / intento.puntaje_total_posible * cuestionario.calificacion_maxima).quantize(
        DOS_DECIMALES, rounding=ROUND_HALF_UP
    )
    intento.aprobado = intento.calificacion >= cuestionario.calificacion_aprobacion
    intento.estado = estado
    intento.fecha_fin = fecha_fin or timezone.now()
    intento.save()
    return intento


def intentos_segun_alcance(usuario, base=None):
    """Filtra intentos según el alcance del permiso resultados.ver."""
    qs = base if base is not None else Intento.objects.all()
    alcance = usuario.alcance("resultados", "ver")
    if alcance == "TODOS":
        return qs
    if alcance == "A_SU_CARGO":
        return qs.filter(Q(cuestionario__docente=usuario) | Q(curso__docente=usuario))
    if alcance == "PROPIOS":
        return qs.filter(estudiante=usuario)
    return qs.none()


def cuestionarios_segun_alcance(usuario, base=None):
    qs = base if base is not None else Cuestionario.objects.all()
    alcance = usuario.alcance("cuestionarios", "ver")
    if alcance == "TODOS":
        return qs
    if alcance == "A_SU_CARGO":
        return qs.filter(docente=usuario)
    if usuario.tiene_permiso("cuestionarios", "presentar"):
        return qs.filter(pk__in=cuestionarios_visibles_para_estudiante().values("pk"))
    return qs.none()
