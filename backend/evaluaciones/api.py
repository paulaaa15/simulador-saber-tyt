from django.db import transaction
from django.db.models import Max
from drf_spectacular.utils import OpenApiExample, OpenApiParameter, OpenApiResponse, extend_schema, extend_schema_view
from rest_framework import mixins, serializers, status, viewsets
from rest_framework.decorators import action
from rest_framework.exceptions import NotFound, PermissionDenied
from rest_framework.response import Response

from cuentas.permisos import TienePermisoApp

from . import services
from .models import Cuestionario, CuestionarioPregunta, Intento
from .serializers import (
    AsignarPreguntasSerializer, IniciarIntentoSerializer, IntentoDetalleSerializer, ItemSimulacroSerializer,
    ResponderSerializer, ResultadoSerializer, SimulacroSerializer, anotar_simulacros,
)

R401 = OpenApiResponse(description="No autenticado.")
R403 = OpenApiResponse(description="El rol no tiene permiso.")
R409 = OpenApiResponse(description="Conflicto: el simulacro ya tiene intentos.")


@extend_schema(tags=["Simulacros"], responses={401: R401, 403: R403})
@extend_schema_view(
    list=extend_schema(
        summary="Listar simulacros disponibles",
        description=("Estudiante: solo los abiertos, con sus intentos usados y mejor nota. "
                     "Docente: los que tiene a cargo. Administrador: todos."),
        parameters=[OpenApiParameter("estado", str, enum=[e for e, _ in Cuestionario.Estado.choices]),
                    OpenApiParameter("q", str, description="Busca por código o nombre")],
    ),
    retrieve=extend_schema(summary="Detalle de un simulacro"),
    create=extend_schema(summary="Crear simulacro"),
    partial_update=extend_schema(summary="Editar simulacro (incluye publicar: estado=DISPONIBLE)"),
    destroy=extend_schema(summary="Eliminar simulacro sin intentos", responses={204: None, 409: R409}),
)
class SimulacroViewSet(viewsets.ModelViewSet):
    serializer_class = SimulacroSerializer
    permission_classes = [TienePermisoApp]
    http_method_names = ["get", "post", "patch", "put", "delete"]
    permisos_requeridos = {
        "list": [("cuestionarios", "ver"), ("cuestionarios", "presentar")],
        "retrieve": [("cuestionarios", "ver"), ("cuestionarios", "presentar")],
        "create": ("cuestionarios", "crear"), "partial_update": ("cuestionarios", "editar"),
        "destroy": ("cuestionarios", "eliminar"), "preguntas": ("cuestionarios", "ver"),
    }

    def get_queryset(self):
        qs = services.cuestionarios_segun_alcance(self.request.user)
        p = self.request.query_params
        if p.get("estado"):
            qs = qs.filter(estado=p["estado"])
        if p.get("q"):
            from django.db.models import Q
            qs = qs.filter(Q(codigo__icontains=p["q"]) | Q(nombre__icontains=p["q"]))
        return anotar_simulacros(qs).order_by("-fecha_apertura")

    def _verificar_a_cargo(self, cuestionario, accion):
        if self.request.user.alcance("cuestionarios", accion) == "A_SU_CARGO" and cuestionario.docente_id != self.request.user.pk:
            raise PermissionDenied("Solo puede modificar simulacros a su cargo.")

    def perform_create(self, serializer):
        usuario = self.request.user
        docente = serializer.validated_data.get("docente") if usuario.es_admin else usuario
        serializer.save(docente=docente or usuario)

    def perform_update(self, serializer):
        self._verificar_a_cargo(serializer.instance, "editar")
        if not self.request.user.es_admin:
            serializer.validated_data.pop("docente", None)
        serializer.save()

    def perform_destroy(self, instance):
        self._verificar_a_cargo(instance, "eliminar")
        if instance.intentos.exists():
            raise serializers.ValidationError({"detail": "El simulacro tiene intentos registrados; ciérrelo en lugar de eliminarlo."})
        instance.delete()

    @extend_schema(
        methods=["GET"], summary="Preguntas del simulacro", responses={200: ItemSimulacroSerializer(many=True)},
    )
    @extend_schema(
        methods=["PUT"], summary="Asignar preguntas al simulacro (reemplaza la lista y el orden)",
        request=AsignarPreguntasSerializer, responses={200: ItemSimulacroSerializer(many=True), 409: R409},
        examples=[OpenApiExample("Tres preguntas", value={"preguntas": [{"id_pregunta": 1}, {"id_pregunta": 2, "puntaje": "2.00"}, {"id_pregunta": 5}]},
                                 request_only=True)],
    )
    @action(detail=True, methods=["get", "put"])
    def preguntas(self, request, pk=None):
        cuestionario = self.get_object()
        if request.method == "PUT":
            if not request.user.tiene_permiso("cuestionarios", "editar"):
                raise PermissionDenied()
            self._verificar_a_cargo(cuestionario, "editar")
            if cuestionario.intentos.exists():
                return Response({"detail": "El simulacro ya tiene intentos: no se pueden cambiar sus preguntas."}, status=status.HTTP_409_CONFLICT)
            s = AsignarPreguntasSerializer(data=request.data)
            s.is_valid(raise_exception=True)
            with transaction.atomic():
                cuestionario.items.all().delete()
                CuestionarioPregunta.objects.bulk_create([
                    CuestionarioPregunta(cuestionario=cuestionario, pregunta=i["pregunta"], orden=n,
                                         puntaje_en_cuestionario=i.get("puntaje") or i["pregunta"].puntaje)
                    for n, i in enumerate(s.validated_data["preguntas"], start=1)
                ])
        items = cuestionario.items.select_related("pregunta__categoria")
        return Response(ItemSimulacroSerializer(items, many=True).data)


class IntentoBase:
    def _intento(self, pk, solo_propio=False):
        usuario = self.request.user
        qs = Intento.objects.select_related("cuestionario", "estudiante", "curso__periodo")
        try:
            intento = qs.get(pk=pk)
        except (Intento.DoesNotExist, ValueError):
            raise NotFound("Intento no encontrado.")
        if intento.estudiante_id == usuario.pk:
            return intento
        if solo_propio or not services.intentos_segun_alcance(usuario, Intento.objects.filter(pk=intento.pk)).exists():
            raise NotFound("Intento no encontrado.")  # no se revela que existe
        return intento


@extend_schema(tags=["Intentos"], responses={401: R401, 403: R403})
class IntentoViewSet(IntentoBase, mixins.ListModelMixin, viewsets.GenericViewSet):
    permission_classes = [TienePermisoApp]
    serializer_class = IntentoDetalleSerializer
    permisos_requeridos = {"create": ("cuestionarios", "presentar"), "responder": ("cuestionarios", "presentar"),
                           "finalizar": ("cuestionarios", "presentar"), "list": ("cuestionarios", "presentar")}

    def get_queryset(self):
        return Intento.objects.filter(estudiante=self.request.user).select_related("cuestionario", "curso__periodo", "estudiante")

    def get_serializer_class(self):
        return ResultadoSerializer if self.action == "list" else IntentoDetalleSerializer

    @extend_schema(summary="Mis intentos (estudiante)", responses={200: ResultadoSerializer(many=True)})
    def list(self, request, *args, **kwargs):
        for i in self.get_queryset().filter(estado=Intento.Estado.EN_CURSO):
            services.cerrar_si_vencido(i)
        return super().list(request, *args, **kwargs)

    @extend_schema(
        summary="Registrar un intento (iniciar simulacro)",
        description=("Crea el intento del estudiante autenticado y devuelve las preguntas **sin** las respuestas correctas. "
                     "Si ya hay un intento en curso para ese simulacro, lo devuelve (200). "
                     "Valida fechas, estado del simulacro e intentos permitidos."),
        request=IniciarIntentoSerializer,
        examples=[OpenApiExample("Iniciar", value={"id_cuestionario": 4}, request_only=True)],
        responses={201: IntentoDetalleSerializer, 200: IntentoDetalleSerializer,
                   400: OpenApiResponse(description="No disponible o sin intentos"), 403: OpenApiResponse(description="Rol sin permiso para presentar")},
    )
    def create(self, request):
        s = IniciarIntentoSerializer(data=request.data)
        s.is_valid(raise_exception=True)
        cuestionario = s.validated_data["cuestionario"]
        if not services.cuestionarios_visibles_para_estudiante().filter(pk=cuestionario.pk).exists():
            raise serializers.ValidationError({"detail": "El simulacro no está disponible en este momento."})
        intento, creado = services.iniciar_intento(request.user, cuestionario)
        return Response(IntentoDetalleSerializer(intento).data, status=status.HTTP_201_CREATED if creado else status.HTTP_200_OK)

    @extend_schema(summary="Ver un intento (preguntas, respuestas y tiempo restante)", responses={200: IntentoDetalleSerializer, 404: OpenApiResponse(description="No existe o no es suyo")})
    def retrieve(self, request, pk=None):
        intento = self._intento(pk)
        services.cerrar_si_vencido(intento)
        intento.refresh_from_db()
        return Response(IntentoDetalleSerializer(intento).data)

    @extend_schema(
        summary="Guardar la respuesta de una pregunta",
        description="Se guarda al instante. `id_opcion: null` borra la respuesta. Fuera de tiempo, el intento se cierra y califica.",
        request=ResponderSerializer,
        examples=[OpenApiExample("Responder", value={"id_pregunta": 3, "id_opcion": 11}, request_only=True),
                  OpenApiExample("Marcar para revisar", value={"id_pregunta": 3, "marcada_para_revision": True}, request_only=True)],
        responses={200: OpenApiResponse(description="Respuesta guardada"), 400: OpenApiResponse(description="Fuera de tiempo o datos inválidos")},
    )
    @action(detail=True, methods=["post"])
    def responder(self, request, pk=None):
        intento = self._intento(pk, solo_propio=True)
        s = ResponderSerializer(data=request.data)
        s.is_valid(raise_exception=True)
        d = s.validated_data
        if "id_opcion" not in request.data and d.get("marcada_para_revision") is None:
            raise serializers.ValidationError({"detail": "Envíe id_opcion o marcada_para_revision."})
        r = services.responder(intento, d["id_pregunta"], d.get("id_opcion"), d.get("marcada_para_revision"))
        return Response({"id_pregunta": r.pregunta_id, "id_opcion_seleccionada": r.opcion_seleccionada_id,
                         "marcada_para_revision": r.marcada_para_revision, "segundos_restantes": intento.segundos_restantes})

    @extend_schema(summary="Finalizar y calificar el intento", request=None,
                   description="Django califica: puntaje obtenido ÷ puntaje total × calificación máxima.",
                   responses={200: IntentoDetalleSerializer})
    @action(detail=True, methods=["post"])
    def finalizar(self, request, pk=None):
        intento = self._intento(pk, solo_propio=True)
        if not services.cerrar_si_vencido(intento):
            services.calificar(intento)
        intento.refresh_from_db()
        return Response(IntentoDetalleSerializer(intento).data)


PARAMS_RESULTADOS = [
    OpenApiParameter("anio", int), OpenApiParameter("periodo", int, description="id_periodo"),
    OpenApiParameter("curso", int, description="id_curso"), OpenApiParameter("cuestionario", int),
    OpenApiParameter("estudiante", int, description="id_usuario del estudiante"),
    OpenApiParameter("aprobado", bool),
]


@extend_schema(tags=["Resultados"], responses={401: R401})
@extend_schema_view(
    list=extend_schema(
        summary="Consultar resultados permitidos",
        description="Estudiante: solo los suyos. Docente: de sus simulacros o cursos. Administrador: todos.",
        parameters=PARAMS_RESULTADOS,
    ),
)
class ResultadoViewSet(IntentoBase, mixins.ListModelMixin, viewsets.GenericViewSet):
    serializer_class = ResultadoSerializer
    permission_classes = [TienePermisoApp]
    permisos_requeridos = {"*": ("resultados", "ver")}

    def get_queryset(self):
        qs = Intento.objects.exclude(estado=Intento.Estado.EN_CURSO).select_related("estudiante", "cuestionario", "curso__periodo")
        qs = services.intentos_segun_alcance(self.request.user, qs)
        p = self.request.query_params
        filtros = {"anio": "curso__periodo__anio", "periodo": "curso__periodo_id", "curso": "curso_id",
                   "cuestionario": "cuestionario_id", "estudiante": "estudiante_id"}
        for param, campo in filtros.items():
            if p.get(param):
                qs = qs.filter(**{campo: p[param]})
        if p.get("aprobado") in ("true", "false"):
            qs = qs.filter(aprobado=p["aprobado"] == "true")
        return qs.order_by("-fecha_fin")

    @extend_schema(summary="Detalle de un resultado con revisión por pregunta y por eje", responses={200: IntentoDetalleSerializer})
    def retrieve(self, request, pk=None):
        intento = self._intento(pk)
        services.cerrar_si_vencido(intento)
        intento.refresh_from_db()
        if not intento.finalizado:
            raise NotFound("El intento todavía está en curso.")
        return Response(IntentoDetalleSerializer(intento).data)
