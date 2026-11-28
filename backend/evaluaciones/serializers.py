from decimal import Decimal

from django.db.models import Count, Max, Q
from rest_framework import serializers

from banco.models import Pregunta
from cuentas.models import Rol, Usuario

from . import services
from .models import Cuestionario, CuestionarioPregunta, Intento


class SimulacroSerializer(serializers.ModelSerializer):
    docente_nombre = serializers.CharField(source="docente.nombre", read_only=True)
    id_docente = serializers.PrimaryKeyRelatedField(
        source="docente", queryset=Usuario.objects.filter(rol__nombre__in=[Rol.DOCENTE, Rol.ADMINISTRADOR]), required=False
    )
    total_preguntas = serializers.IntegerField(read_only=True)
    puntaje_total = serializers.DecimalField(max_digits=7, decimal_places=2, read_only=True)
    total_intentos = serializers.IntegerField(read_only=True)
    abierto = serializers.BooleanField(read_only=True)
    intentos_usados = serializers.SerializerMethodField()
    intento_en_curso = serializers.SerializerMethodField()
    mejor_nota = serializers.SerializerMethodField()

    class Meta:
        model = Cuestionario
        fields = [
            "id_cuestionario", "codigo", "nombre", "descripcion", "fecha_apertura", "fecha_cierre", "tiempo_limite_minutos",
            "intentos_permitidos", "calificacion_maxima", "calificacion_aprobacion", "mezclar_preguntas", "mezclar_respuestas",
            "permitir_revision", "estado", "id_docente", "docente_nombre", "total_preguntas", "puntaje_total", "total_intentos",
            "abierto", "intentos_usados", "intento_en_curso", "mejor_nota",
        ]

    def _propios(self, obj):
        usuario = self.context["request"].user
        if not usuario.es_estudiante:
            return None
        cache = self.context.setdefault("_propios", {})
        if obj.pk not in cache:
            cache[obj.pk] = list(Intento.objects.filter(cuestionario=obj, estudiante=usuario))
        return cache[obj.pk]

    def get_intentos_usados(self, obj) -> int | None:
        propios = self._propios(obj)
        return None if propios is None else len(propios)

    def get_intento_en_curso(self, obj) -> int | None:
        propios = self._propios(obj) or []
        return next((i.pk for i in propios if i.estado == Intento.Estado.EN_CURSO and i.segundos_restantes > 0), None)

    def get_mejor_nota(self, obj) -> Decimal | None:
        notas = [i.nota_sobre_5 for i in (self._propios(obj) or []) if i.nota_sobre_5 is not None]
        return max(notas) if notas else None

    def validate(self, attrs):
        g = lambda k: attrs.get(k, getattr(self.instance, k, None))  # noqa: E731
        if g("fecha_apertura") and g("fecha_cierre") and g("fecha_cierre") <= g("fecha_apertura"):
            raise serializers.ValidationError({"fecha_cierre": "Debe ser posterior a la fecha de apertura (R01)."})
        maxima = g("calificacion_maxima") or Decimal("5")
        if maxima <= 0:
            raise serializers.ValidationError({"calificacion_maxima": "Debe ser mayor que 0 (R02)."})
        aprob = g("calificacion_aprobacion")
        if aprob is not None and not (0 <= aprob <= maxima):
            raise serializers.ValidationError({"calificacion_aprobacion": "Debe estar entre 0 y la calificación máxima (R03)."})
        for campo in ("tiempo_limite_minutos", "intentos_permitidos"):
            if g(campo) is not None and g(campo) <= 0:
                raise serializers.ValidationError({campo: "Debe ser mayor que 0 (R04)."})
        if attrs.get("estado") == Cuestionario.Estado.DISPONIBLE:
            if self.instance is None or not self.instance.items.exists():
                raise serializers.ValidationError({"estado": "Agregue preguntas antes de publicar el simulacro."})
        return attrs


def anotar_simulacros(qs):
    from django.db.models import OuterRef, Subquery, Sum

    suma = (
        CuestionarioPregunta.objects.filter(cuestionario=OuterRef("pk"))
        .values("cuestionario").annotate(s=Sum("puntaje_en_cuestionario")).values("s")
    )
    return qs.select_related("docente").annotate(
        total_preguntas=Count("items", distinct=True),
        total_intentos=Count("intentos", distinct=True),
        puntaje_total=Subquery(suma),
    )


class ItemSimulacroSerializer(serializers.ModelSerializer):
    id_pregunta = serializers.IntegerField(source="pregunta.id_pregunta")
    enunciado = serializers.CharField(source="pregunta.enunciado")
    categoria = serializers.CharField(source="pregunta.categoria.nombre")
    tipo = serializers.CharField(source="pregunta.tipo")

    class Meta:
        model = CuestionarioPregunta
        fields = ["orden", "id_pregunta", "enunciado", "categoria", "tipo", "puntaje_en_cuestionario"]


class ItemEntradaSerializer(serializers.Serializer):
    id_pregunta = serializers.PrimaryKeyRelatedField(queryset=Pregunta.objects.filter(estado=Pregunta.Estado.ACTIVA), source="pregunta")
    puntaje = serializers.DecimalField(max_digits=6, decimal_places=2, required=False, min_value=Decimal("0.01"))


class AsignarPreguntasSerializer(serializers.Serializer):
    preguntas = ItemEntradaSerializer(many=True)

    def validate_preguntas(self, valor):
        ids = [v["pregunta"].pk for v in valor]
        if len(ids) != len(set(ids)):
            raise serializers.ValidationError("Hay preguntas repetidas.")
        return valor


class IniciarIntentoSerializer(serializers.Serializer):
    id_cuestionario = serializers.PrimaryKeyRelatedField(queryset=Cuestionario.objects.all(), source="cuestionario")


class ResponderSerializer(serializers.Serializer):
    id_pregunta = serializers.IntegerField()
    id_opcion = serializers.IntegerField(required=False, allow_null=True, help_text="null para borrar la respuesta")
    marcada_para_revision = serializers.BooleanField(required=False, allow_null=True, default=None)


class IntentoDetalleSerializer(serializers.ModelSerializer):
    """Intento para presentar o revisar. Las respuestas correctas solo se muestran al finalizar."""

    cuestionario = serializers.SerializerMethodField()
    estudiante = serializers.CharField(source="estudiante.nombre")
    curso = serializers.SerializerMethodField()
    fecha_limite = serializers.DateTimeField(read_only=True)
    segundos_restantes = serializers.IntegerField(read_only=True)
    nota_sobre_5 = serializers.DecimalField(max_digits=4, decimal_places=2, read_only=True)
    preguntas = serializers.SerializerMethodField()
    por_eje = serializers.SerializerMethodField()
    resumen = serializers.SerializerMethodField()

    class Meta:
        model = Intento
        fields = [
            "id_intento", "cuestionario", "estudiante", "curso", "numero_intento", "estado", "fecha_inicio", "fecha_fin",
            "fecha_limite", "segundos_restantes", "puntaje_obtenido", "puntaje_total_posible", "calificacion", "nota_sobre_5",
            "aprobado", "resumen", "por_eje", "preguntas",
        ]

    def get_cuestionario(self, obj) -> dict:
        c = obj.cuestionario
        return {
            "id_cuestionario": c.pk, "codigo": c.codigo, "nombre": c.nombre, "tiempo_limite_minutos": c.tiempo_limite_minutos,
            "calificacion_maxima": c.calificacion_maxima, "calificacion_aprobacion": c.calificacion_aprobacion,
            "permitir_revision": c.permitir_revision,
        }

    def get_curso(self, obj) -> str | None:
        return str(obj.curso) if obj.curso else None

    def _respuestas(self, obj):
        if not hasattr(self, "_cache_resp"):
            self._cache_resp = list(
                obj.respuestas.select_related("pregunta__categoria", "opcion_seleccionada").prefetch_related("pregunta__opciones")
            )
        return self._cache_resp

    def get_resumen(self, obj) -> dict:
        r = self._respuestas(obj)
        respondidas = sum(1 for x in r if x.opcion_seleccionada_id)
        datos = {"total": len(r), "respondidas": respondidas, "sin_responder": len(r) - respondidas,
                 "marcadas": sum(1 for x in r if x.marcada_para_revision)}
        if obj.finalizado:
            datos["aciertos"] = sum(1 for x in r if x.es_correcta)
            datos["errores"] = sum(1 for x in r if x.es_correcta is False)
        return datos

    def get_por_eje(self, obj) -> list[dict]:
        if not obj.finalizado:
            return []
        ejes = {}
        for x in self._respuestas(obj):
            e = ejes.setdefault(x.pregunta.categoria.nombre, {"eje": x.pregunta.categoria.nombre, "preguntas": 0, "aciertos": 0})
            e["preguntas"] += 1
            e["aciertos"] += 1 if x.es_correcta else 0
        for e in ejes.values():
            e["porcentaje"] = round(e["aciertos"] * 100 / e["preguntas"], 1)
        return sorted(ejes.values(), key=lambda e: e["eje"])

    def get_preguntas(self, obj) -> list[dict]:
        revisar = obj.finalizado and obj.cuestionario.permitir_revision
        salida = []
        for n, x in enumerate(self._respuestas(obj), start=1):
            p = x.pregunta
            opciones = services.orden_opciones(obj, p)
            item = {
                "numero": n, "id_pregunta": p.pk, "categoria": p.categoria.nombre, "tipo": p.tipo, "texto_base": p.texto_base,
                "enunciado": p.enunciado, "id_opcion_seleccionada": x.opcion_seleccionada_id, "marcada_para_revision": x.marcada_para_revision,
                "opciones": [{"id_opcion": o.pk, "letra": "ABCD"[i], "texto": o.texto_opcion} for i, o in enumerate(opciones)],
            }
            if revisar:
                item.update({
                    "es_correcta": x.es_correcta, "puntaje_obtenido": x.puntaje_obtenido,
                    "id_opcion_correcta": next((o.pk for o in opciones if o.es_correcta), None),
                    "retroalimentacion": p.retroalimentacion,
                })
            salida.append(item)
        return salida


class ResultadoSerializer(serializers.ModelSerializer):
    estudiante = serializers.CharField(source="estudiante.nombre")
    codigo_estudiante = serializers.SerializerMethodField()
    cuestionario = serializers.CharField(source="cuestionario.nombre")
    codigo_cuestionario = serializers.CharField(source="cuestionario.codigo")
    curso = serializers.CharField(source="curso.nombre", default=None)
    periodo = serializers.CharField(source="curso.periodo.nombre", default=None)
    nota_sobre_5 = serializers.DecimalField(max_digits=4, decimal_places=2, read_only=True)

    class Meta:
        model = Intento
        fields = [
            "id_intento", "estudiante", "codigo_estudiante", "cuestionario", "codigo_cuestionario", "curso", "periodo",
            "numero_intento", "fecha_inicio", "fecha_fin", "estado", "puntaje_obtenido", "puntaje_total_posible",
            "calificacion", "nota_sobre_5", "aprobado",
        ]

    def get_codigo_estudiante(self, obj) -> str | None:
        usuario = self.context["request"].user
        if usuario.tiene_permiso("reportes", "ver_identificacion") or obj.estudiante_id == usuario.pk:
            return obj.estudiante.codigo
        return None
