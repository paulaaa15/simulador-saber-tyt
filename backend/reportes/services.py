"""Consultas de resultados con filtros por año, período, curso, eje temático y estudiante.

Todas las consultas parten de `intentos_filtrados`, así la pantalla, la API y el Excel
muestran exactamente los mismos registros.
"""
from dataclasses import dataclass
from decimal import Decimal

from django.db.models import Avg, Count, DecimalField, ExpressionWrapper, F, Max, Min, Q, Sum
from rest_framework.exceptions import ValidationError

from academico.models import Curso, PeriodoAcademico
from banco.models import Categoria
from cuentas.models import Usuario
from evaluaciones.models import Cuestionario, Intento, RespuestaIntento
from evaluaciones.services import intentos_segun_alcance

NOTA5 = ExpressionWrapper(F("calificacion") * 5 / F("cuestionario__calificacion_maxima"), output_field=DecimalField(max_digits=6, decimal_places=2))
FINALIZADOS = ~Q(estado=Intento.Estado.EN_CURSO) & Q(calificacion__isnull=False)
ORDENES = {"fecha": "-fecha_fin", "nota": "-nota5", "nota_asc": "nota5", "estudiante": "estudiante__nombre"}


@dataclass
class Filtros:
    anio: int | None = None
    periodo: PeriodoAcademico | None = None
    curso: Curso | None = None
    categoria: Categoria | None = None
    estudiante: Usuario | None = None
    cuestionario: Cuestionario | None = None
    orden: str = "fecha"

    def descripcion(self):
        partes = [
            ("Año", self.anio), ("Período", self.periodo and self.periodo.nombre), ("Curso", self.curso and self.curso.nombre),
            ("Eje temático", self.categoria and self.categoria.nombre), ("Estudiante", self.estudiante and self.estudiante.nombre),
            ("Simulacro", self.cuestionario and self.cuestionario.codigo),
        ]
        return [(k, v if v else "Todos") for k, v in partes]

    def como_dict(self):
        claves = ["anio", "periodo", "curso", "eje", "estudiante", "simulacro"]
        return {c: v for c, (_, v) in zip(claves, self.descripcion())}


def _obj(modelo, valor, campo):
    if valor in (None, "", "todos"):
        return None
    try:
        return modelo.objects.get(pk=int(valor))
    except (ValueError, modelo.DoesNotExist):
        raise ValidationError({campo: f"No existe el valor «{valor}»."})


def leer_filtros(params) -> Filtros:
    f = Filtros()
    if params.get("anio") not in (None, "", "todos"):
        try:
            f.anio = int(params["anio"])
        except ValueError:
            raise ValidationError({"anio": "Debe ser un número."})
    f.periodo = _obj(PeriodoAcademico, params.get("periodo"), "periodo")
    f.curso = _obj(Curso, params.get("curso"), "curso")
    f.categoria = _obj(Categoria, params.get("categoria") or params.get("eje"), "categoria")
    f.estudiante = _obj(Usuario, params.get("estudiante"), "estudiante")
    f.cuestionario = _obj(Cuestionario, params.get("cuestionario"), "cuestionario")
    f.orden = params.get("orden") if params.get("orden") in ORDENES else "fecha"
    # Coherencia de los filtros en cascada (año → período → curso)
    if f.periodo and f.anio and f.periodo.anio != f.anio:
        raise ValidationError({"periodo": f"El período {f.periodo.nombre} no pertenece al año {f.anio}."})
    if f.curso and f.periodo and f.curso.periodo_id != f.periodo.pk:
        raise ValidationError({"curso": f"El curso {f.curso.nombre} no pertenece al período {f.periodo.nombre}."})
    if f.curso and f.anio and f.curso.periodo.anio != f.anio:
        raise ValidationError({"curso": f"El curso {f.curso.nombre} no pertenece al año {f.anio}."})
    return f


def intentos_filtrados(usuario, f: Filtros, solo_finalizados=False):
    qs = Intento.objects.select_related("estudiante", "cuestionario", "curso__periodo").annotate(nota5=NOTA5)
    qs = intentos_segun_alcance(usuario, qs)
    if f.anio:
        qs = qs.filter(curso__periodo__anio=f.anio)
    if f.periodo:
        qs = qs.filter(curso__periodo=f.periodo)
    if f.curso:
        qs = qs.filter(curso=f.curso)
    if f.estudiante:
        qs = qs.filter(estudiante=f.estudiante)
    if f.cuestionario:
        qs = qs.filter(cuestionario=f.cuestionario)
    if f.categoria:
        con_eje = RespuestaIntento.objects.filter(pregunta__categoria=f.categoria).values("intento_id")
        qs = qs.filter(pk__in=con_eje)
    if solo_finalizados:
        qs = qs.filter(FINALIZADOS)
    return qs


def _r(valor, d=2):
    return None if valor is None else round(Decimal(valor), d)


def indicadores(usuario, f: Filtros):
    base = intentos_filtrados(usuario, f)
    fin = base.filter(FINALIZADOS)
    datos = fin.aggregate(
        estudiantes=Count("estudiante", distinct=True), intentos=Count("id_intento"),
        promedio=Avg("nota5"), minima=Min("nota5"), maxima=Max("nota5"),
        aprobados=Count("id_intento", filter=Q(aprobado=True)), no_aprobados=Count("id_intento", filter=Q(aprobado=False)),
    )
    respuestas = RespuestaIntento.objects.filter(intento__in=fin.values("pk"))
    if f.categoria:
        respuestas = respuestas.filter(pregunta__categoria=f.categoria)
    r = respuestas.aggregate(total=Count("pk"), respondidas=Count("pk", filter=Q(opcion_seleccionada__isnull=False)),
                             aciertos=Count("pk", filter=Q(es_correcta=True)))
    return {
        "estudiantes": datos["estudiantes"], "intentos_finalizados": datos["intentos"],
        "intentos_en_curso": base.filter(estado=Intento.Estado.EN_CURSO).count(),
        "promedio": _r(datos["promedio"]), "nota_minima": _r(datos["minima"]), "nota_maxima": _r(datos["maxima"]),
        "aprobados": datos["aprobados"], "no_aprobados": datos["no_aprobados"],
        "porcentaje_aprobacion": _r(datos["aprobados"] * 100 / datos["intentos"]) if datos["intentos"] else None,
        "preguntas_presentadas": r["total"], "respuestas_registradas": r["respondidas"], "aciertos": r["aciertos"],
        "porcentaje_aciertos": _r(r["aciertos"] * 100 / r["total"]) if r["total"] else None,
    }


def listado(usuario, f: Filtros):
    return intentos_filtrados(usuario, f).order_by(ORDENES[f.orden], "-id_intento")


def fila_resultado(i, ver_codigo):
    return {
        "id_intento": i.pk, "anio": i.curso.periodo.anio if i.curso else None, "periodo": i.curso.periodo.nombre if i.curso else None,
        "curso": i.curso.nombre if i.curso else "Sin curso", "estudiante": i.estudiante.nombre,
        "codigo_estudiante": i.estudiante.codigo if ver_codigo else None, "simulacro": i.cuestionario.nombre,
        "codigo_simulacro": i.cuestionario.codigo, "numero_intento": i.numero_intento, "fecha": i.fecha_fin or i.fecha_inicio,
        "nota": _r(i.nota5), "aprobado": i.aprobado, "estado": i.get_estado_display(),
    }


def por_periodo(usuario, f: Filtros):
    return [
        {**d, "promedio": _r(d["promedio"]), "porcentaje_aprobacion": _r(d["aprobados"] * 100 / d["intentos"]) if d["intentos"] else None}
        for d in intentos_filtrados(usuario, f, True)
        .values(anio=F("curso__periodo__anio"), periodo=F("curso__periodo__nombre"))
        .annotate(simulacros=Count("cuestionario", distinct=True), estudiantes=Count("estudiante", distinct=True),
                  intentos=Count("id_intento"), promedio=Avg("nota5"), aprobados=Count("id_intento", filter=Q(aprobado=True)))
        .order_by("periodo")
    ]


def por_curso(usuario, f: Filtros):
    return [
        {**d, "promedio": _r(d["promedio"]), "minima": _r(d["minima"]), "maxima": _r(d["maxima"]),
         "porcentaje_aprobacion": _r(d["aprobados"] * 100 / d["intentos"]) if d["intentos"] else None}
        for d in intentos_filtrados(usuario, f, True)
        .values(id_curso=F("curso__id_curso"), nombre_curso=F("curso__nombre"), periodo=F("curso__periodo__nombre"))
        .annotate(estudiantes=Count("estudiante", distinct=True), intentos=Count("id_intento"), promedio=Avg("nota5"),
                  minima=Min("nota5"), maxima=Max("nota5"), aprobados=Count("id_intento", filter=Q(aprobado=True)))
        .order_by("periodo", "nombre_curso")
    ]


def por_eje(usuario, f: Filtros):
    intentos = intentos_filtrados(usuario, f, True).values("pk")
    qs = RespuestaIntento.objects.filter(intento__in=intentos)
    if f.categoria:
        qs = qs.filter(pregunta__categoria=f.categoria)
    filas = []
    for d in (
        qs.values(id_categoria=F("pregunta__categoria__id_categoria"), eje=F("pregunta__categoria__nombre"))
        .annotate(presentadas=Count("pk"), respondidas=Count("pk", filter=Q(opcion_seleccionada__isnull=False)),
                  aciertos=Count("pk", filter=Q(es_correcta=True)), errores=Count("pk", filter=Q(es_correcta=False)),
                  puntaje=Sum("puntaje_obtenido"))
        .order_by("eje")
    ):
        d["sin_responder"] = d["presentadas"] - d["respondidas"]
        d["porcentaje_aciertos"] = _r(d["aciertos"] * 100 / d["presentadas"]) if d["presentadas"] else None
        # Equivalente sobre 5: proporción de aciertos del eje × 5
        d["nota_equivalente"] = _r(Decimal(d["aciertos"]) * 5 / d["presentadas"]) if d["presentadas"] else None
        d.pop("puntaje")
        filas.append(d)
    return filas


def historial(usuario, f: Filtros):
    if not f.estudiante:
        raise ValidationError({"estudiante": "Seleccione un estudiante para ver su historial."})
    qs = intentos_filtrados(usuario, f, True).order_by("fecha_fin", "id_intento").annotate(
        respondidas=Count("respuestas", filter=Q(respuestas__opcion_seleccionada__isnull=False)),
        aciertos=Count("respuestas", filter=Q(respuestas__es_correcta=True)),
        errores=Count("respuestas", filter=Q(respuestas__es_correcta=False)),
        total=Count("respuestas"),
    )
    filas, anterior = [], None
    for i in qs:
        nota = _r(i.nota5)
        filas.append({
            "id_intento": i.pk, "fecha": i.fecha_fin, "periodo": i.curso.periodo.nombre if i.curso else None,
            "curso": i.curso.nombre if i.curso else "Sin curso", "simulacro": i.cuestionario.nombre, "numero_intento": i.numero_intento,
            "preguntas": i.total, "respondidas": i.respondidas, "aciertos": i.aciertos, "errores": i.errores,
            "nota": nota, "variacion": (nota - anterior) if (nota is not None and anterior is not None) else None,
            "aprobado": i.aprobado, "estado": i.get_estado_display(),
        })
        anterior = nota
    return {"estudiante": {"id_usuario": f.estudiante.pk, "nombre": f.estudiante.nombre}, "intentos": filas}


def preguntas_dificiles(usuario, f: Filtros, limite=10):
    intentos = intentos_filtrados(usuario, f, True).values("pk")
    qs = RespuestaIntento.objects.filter(intento__in=intentos)
    if f.categoria:
        qs = qs.filter(pregunta__categoria=f.categoria)
    filas = (
        qs.values(id_pregunta=F("pregunta__id_pregunta"), enunciado=F("pregunta__enunciado"), eje=F("pregunta__categoria__nombre"))
        .annotate(presentadas=Count("pk"), aciertos=Count("pk", filter=Q(es_correcta=True)))
        .filter(presentadas__gte=3)
    )
    salida = [{**d, "errores": d["presentadas"] - d["aciertos"], "porcentaje_aciertos": _r(d["aciertos"] * 100 / d["presentadas"])} for d in filas]
    return sorted(salida, key=lambda d: (d["porcentaje_aciertos"], -d["presentadas"]))[:limite]


def opciones_filtros(usuario, f: Filtros):
    """Opciones válidas para cada filtro según lo ya elegido (cascada)."""
    periodos = PeriodoAcademico.objects.all()
    if f.anio:
        periodos = periodos.filter(anio=f.anio)
    cursos = Curso.objects.select_related("periodo")
    if f.periodo:
        cursos = cursos.filter(periodo=f.periodo)
    elif f.anio:
        cursos = cursos.filter(periodo__anio=f.anio)
    base = intentos_segun_alcance(usuario, Intento.objects.all())
    if f.anio:
        base = base.filter(curso__periodo__anio=f.anio)
    if f.periodo:
        base = base.filter(curso__periodo=f.periodo)
    if f.curso:
        base = base.filter(curso=f.curso)
    ejes = Categoria.objects.filter(preguntas__respuestas__intento__in=base.values("pk")).distinct()
    estudiantes = Usuario.objects.filter(intentos__in=base.values("pk")).distinct().order_by("nombre")
    ver_codigo = usuario.tiene_permiso("reportes", "ver_identificacion")
    return {
        "anios": sorted(set(PeriodoAcademico.objects.values_list("anio", flat=True)), reverse=True),
        "periodos": [{"id": p.pk, "nombre": p.nombre, "anio": p.anio} for p in periodos],
        "cursos": [{"id": c.pk, "nombre": c.nombre, "periodo": c.periodo.nombre} for c in cursos],
        "ejes": [{"id": c.pk, "nombre": c.nombre} for c in ejes],
        "estudiantes": [{"id": u.pk, "nombre": u.nombre, "codigo": u.codigo if ver_codigo else None} for u in estudiantes],
        "simulacros": [{"id": c.pk, "codigo": c.codigo, "nombre": c.nombre}
                       for c in Cuestionario.objects.filter(intentos__in=base.values("pk")).distinct()],
    }
