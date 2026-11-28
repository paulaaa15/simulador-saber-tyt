from django.db.models import Count, Q
from drf_spectacular.utils import OpenApiExample, OpenApiParameter, OpenApiResponse, extend_schema, extend_schema_view, inline_serializer
from rest_framework import mixins, serializers, status, viewsets
from rest_framework.decorators import action
from rest_framework.parsers import FormParser, MultiPartParser
from rest_framework.response import Response

from cuentas.permisos import TienePermisoApp
from evaluaciones.models import Cuestionario

from . import importacion as imp
from .models import Categoria, Importacion, Pregunta
from .serializers import CategoriaSerializer, PreguntaSerializer

R401 = OpenApiResponse(description="No autenticado.")
R403 = OpenApiResponse(description="El rol no tiene permiso (por ejemplo, un estudiante).")
R409 = OpenApiResponse(description="No se puede eliminar porque el registro está en uso.")


@extend_schema(tags=["Banco"], responses={401: R401, 403: R403})
@extend_schema_view(
    list=extend_schema(summary="Listar categorías (ejes temáticos)"),
    create=extend_schema(summary="Crear categoría"),
    partial_update=extend_schema(summary="Editar o desactivar categoría"),
    destroy=extend_schema(summary="Eliminar categoría sin preguntas", responses={204: None, 409: R409}),
)
class CategoriaViewSet(viewsets.ModelViewSet):
    serializer_class = CategoriaSerializer
    permission_classes = [TienePermisoApp]
    pagination_class = None
    http_method_names = ["get", "post", "patch", "delete"]
    permisos_requeridos = {
        "list": [("banco", "ver"), ("reportes", "ver"), ("resultados", "ver")], "retrieve": ("banco", "ver"),
        "create": ("banco", "crear"), "partial_update": ("banco", "editar"), "destroy": ("banco", "eliminar"),
    }

    def get_queryset(self):
        return Categoria.objects.annotate(total_preguntas=Count("preguntas"))


PARAMS_PREGUNTAS = [
    OpenApiParameter("categoria", int, description="id_categoria (eje temático)"),
    OpenApiParameter("tipo", str, enum=["MULTIPLE", "VERDADERO_FALSO"]),
    OpenApiParameter("estado", str, enum=["ACTIVA", "INACTIVA"]),
    OpenApiParameter("cuestionario", int, description="Solo preguntas de este simulacro"),
    OpenApiParameter("q", str, description="Texto a buscar en el enunciado o la competencia"),
]

EJEMPLO_PREGUNTA = {
    "id_categoria": 2, "tipo": "MULTIPLE", "competencia": "Porcentajes",
    "enunciado": "¿Cuál es el 10 % de 350?", "retroalimentacion": "350 × 0,10 = 35.", "puntaje": "1.00",
    "opciones": [
        {"letra": "A", "texto_opcion": "3,5", "es_correcta": False},
        {"letra": "B", "texto_opcion": "35", "es_correcta": True},
        {"letra": "C", "texto_opcion": "350", "es_correcta": False},
        {"letra": "D", "texto_opcion": "0,35", "es_correcta": False},
    ],
}


@extend_schema(tags=["Preguntas"], responses={401: R401, 403: R403})
@extend_schema_view(
    list=extend_schema(summary="Consultar preguntas autorizadas", parameters=PARAMS_PREGUNTAS,
                       description="Solo roles con permiso `banco.ver` (docente y administrador). Un estudiante recibe 403."),
    retrieve=extend_schema(summary="Detalle de una pregunta con sus opciones"),
    create=extend_schema(summary="Crear pregunta con sus opciones", examples=[OpenApiExample("Selección múltiple", value=EJEMPLO_PREGUNTA, request_only=True)],
                         responses={201: PreguntaSerializer, 400: OpenApiResponse(description="Validación: opciones, duplicada, puntaje")}),
    partial_update=extend_schema(
        summary="Actualizar una pregunta autorizada",
        description=("Actualiza campos y opciones (por letra). Si la pregunta ya tiene respuestas de estudiantes, "
                     "no se permite cambiar la opción correcta, el tipo, el puntaje ni quitar opciones elegidas."),
        examples=[OpenApiExample("Corregir enunciado", value={"enunciado": "¿Cuál es el 10 % de 350 unidades?"}, request_only=True)],
        responses={200: PreguntaSerializer, 400: OpenApiResponse(description="Validación o pregunta protegida")},
    ),
    destroy=extend_schema(summary="Eliminar pregunta no usada", responses={204: None, 409: R409}),
)
class PreguntaViewSet(viewsets.ModelViewSet):
    serializer_class = PreguntaSerializer
    permission_classes = [TienePermisoApp]
    http_method_names = ["get", "post", "patch", "delete"]
    permisos_requeridos = {
        "list": ("banco", "ver"), "retrieve": ("banco", "ver"), "create": ("banco", "crear"),
        "partial_update": ("banco", "editar"), "destroy": ("banco", "eliminar"),
    }

    def get_queryset(self):
        qs = Pregunta.objects.select_related("categoria", "creador").prefetch_related("opciones")
        p = self.request.query_params
        if p.get("categoria"):
            qs = qs.filter(categoria_id=p["categoria"])
        if p.get("tipo"):
            qs = qs.filter(tipo=p["tipo"])
        if p.get("estado"):
            qs = qs.filter(estado=p["estado"])
        if p.get("cuestionario"):
            qs = qs.filter(en_cuestionarios__cuestionario_id=p["cuestionario"])
        if p.get("q"):
            qs = qs.filter(Q(enunciado__icontains=p["q"]) | Q(competencia__icontains=p["q"]))
        return qs


ImportarEntrada = inline_serializer("ImportarEntrada", {
    "archivo": serializers.FileField(help_text="Archivo .xlsx con la hoja «Preguntas»"),
    "id_cuestionario": serializers.IntegerField(help_text="Simulacro al que se vinculan las preguntas válidas"),
})
ImportarResultado = inline_serializer("ImportarResultado", {
    "total_filas": serializers.IntegerField(), "filas_validas": serializers.IntegerField(),
    "filas_duplicadas": serializers.IntegerField(), "filas_con_error": serializers.IntegerField(),
    "filas": serializers.ListField(child=serializers.DictField()),
})


class ImportacionSerializer(serializers.ModelSerializer):
    cuestionario = serializers.CharField(source="cuestionario.codigo")
    usuario = serializers.CharField(source="usuario.nombre")

    class Meta:
        model = Importacion
        fields = ["id_importacion", "cuestionario", "usuario", "archivo", "fecha", "total_filas", "filas_validas",
                  "filas_duplicadas", "filas_con_error", "resultado"]


@extend_schema(tags=["Banco"], responses={401: R401, 403: R403})
@extend_schema_view(list=extend_schema(summary="Historial de importaciones"))
class ImportacionViewSet(mixins.ListModelMixin, viewsets.GenericViewSet):
    serializer_class = ImportacionSerializer
    permission_classes = [TienePermisoApp]
    parser_classes = [MultiPartParser, FormParser]
    permisos_requeridos = {"*": ("importar", "importar")}

    def get_queryset(self):
        return Importacion.objects.select_related("cuestionario", "usuario")

    def _cuestionario(self, request):
        try:
            c = Cuestionario.objects.get(pk=request.data.get("id_cuestionario"))
        except (Cuestionario.DoesNotExist, ValueError, TypeError):
            raise serializers.ValidationError({"id_cuestionario": "Seleccione un simulacro válido."})
        if request.user.alcance("cuestionarios", "editar") == "A_SU_CARGO" and c.docente_id != request.user.pk:
            raise serializers.ValidationError({"id_cuestionario": "Solo puede importar a simulacros a su cargo."})
        return c

    def _archivo(self, request):
        archivo = request.FILES.get("archivo")
        if not archivo:
            raise serializers.ValidationError({"archivo": "Adjunte un archivo .xlsx."})
        if not archivo.name.lower().endswith(".xlsx"):
            raise serializers.ValidationError({"archivo": "El archivo debe ser .xlsx."})
        return archivo

    @extend_schema(summary="Paso 1: validar Excel (no guarda nada)", request={"multipart/form-data": ImportarEntrada},
                   responses={200: ImportarResultado, 400: OpenApiResponse(description="Archivo inválido")})
    @action(detail=False, methods=["post"])
    def validar(self, request):
        archivo = self._archivo(request)
        try:
            return Response(imp.resumen(imp.validar(archivo)))
        except imp.ErrorArchivo as e:
            raise serializers.ValidationError({"archivo": str(e)})

    @extend_schema(summary="Paso 2: confirmar importación", request={"multipart/form-data": ImportarEntrada},
                   responses={201: ImportarResultado, 400: OpenApiResponse(description="Archivo inválido")})
    @action(detail=False, methods=["post"])
    def confirmar(self, request):
        archivo = self._archivo(request)
        cuestionario = self._cuestionario(request)
        try:
            importacion, info = imp.confirmar(archivo, archivo.name, cuestionario, request.user)
        except imp.ErrorArchivo as e:
            raise serializers.ValidationError({"archivo": str(e)})
        return Response({"id_importacion": importacion.pk, **info}, status=status.HTTP_201_CREATED)
