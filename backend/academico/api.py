from drf_spectacular.utils import OpenApiParameter, extend_schema, extend_schema_view
from rest_framework import serializers, viewsets

from cuentas.models import Rol, Usuario
from cuentas.permisos import TienePermisoApp

from .models import Curso, Matricula, PeriodoAcademico

PERMISOS = {
    "list": [("academico", "ver"), ("reportes", "ver")], "retrieve": [("academico", "ver"), ("reportes", "ver")],
    "create": ("academico", "crear"), "update": ("academico", "editar"), "partial_update": ("academico", "editar"),
    "destroy": ("academico", "eliminar"),
}


class PeriodoSerializer(serializers.ModelSerializer):
    class Meta:
        model = PeriodoAcademico
        fields = ["id_periodo", "anio", "nombre", "fecha_inicio", "fecha_fin", "activo"]

    def validate(self, attrs):
        ini = attrs.get("fecha_inicio", getattr(self.instance, "fecha_inicio", None))
        fin = attrs.get("fecha_fin", getattr(self.instance, "fecha_fin", None))
        if ini and fin and fin <= ini:
            raise serializers.ValidationError({"fecha_fin": "Debe ser posterior a la fecha de inicio."})
        return attrs


class CursoSerializer(serializers.ModelSerializer):
    periodo_nombre = serializers.CharField(source="periodo.nombre", read_only=True)
    anio = serializers.IntegerField(source="periodo.anio", read_only=True)
    docente_nombre = serializers.CharField(source="docente.nombre", read_only=True, default=None)
    total_estudiantes = serializers.IntegerField(source="matriculas.count", read_only=True)
    id_periodo = serializers.PrimaryKeyRelatedField(source="periodo", queryset=PeriodoAcademico.objects.all())
    id_docente = serializers.PrimaryKeyRelatedField(
        source="docente", queryset=Usuario.objects.filter(rol__nombre=Rol.DOCENTE), required=False, allow_null=True
    )

    class Meta:
        model = Curso
        fields = ["id_curso", "nombre", "programa", "id_periodo", "periodo_nombre", "anio", "id_docente", "docente_nombre", "total_estudiantes"]


class MatriculaSerializer(serializers.ModelSerializer):
    id_curso = serializers.PrimaryKeyRelatedField(source="curso", queryset=Curso.objects.all())
    id_estudiante = serializers.PrimaryKeyRelatedField(source="estudiante", queryset=Usuario.objects.filter(rol__nombre=Rol.ESTUDIANTE))
    estudiante_nombre = serializers.CharField(source="estudiante.nombre", read_only=True)
    curso_nombre = serializers.CharField(source="curso.__str__", read_only=True)

    class Meta:
        model = Matricula
        fields = ["id_matricula", "id_curso", "curso_nombre", "id_estudiante", "estudiante_nombre", "activa", "fecha"]
        read_only_fields = ["fecha"]


@extend_schema(tags=["Académico"])
@extend_schema_view(list=extend_schema(summary="Períodos académicos", parameters=[OpenApiParameter("anio", int)]))
class PeriodoViewSet(viewsets.ModelViewSet):
    serializer_class = PeriodoSerializer
    permission_classes = [TienePermisoApp]
    permisos_requeridos = PERMISOS
    pagination_class = None

    def get_queryset(self):
        qs = PeriodoAcademico.objects.all()
        if self.request.query_params.get("anio"):
            qs = qs.filter(anio=self.request.query_params["anio"])
        return qs


@extend_schema(tags=["Académico"])
@extend_schema_view(list=extend_schema(summary="Cursos", parameters=[OpenApiParameter("periodo", int), OpenApiParameter("anio", int)]))
class CursoViewSet(viewsets.ModelViewSet):
    serializer_class = CursoSerializer
    permission_classes = [TienePermisoApp]
    permisos_requeridos = PERMISOS
    pagination_class = None

    def get_queryset(self):
        qs = Curso.objects.select_related("periodo", "docente")
        p = self.request.query_params
        if p.get("periodo"):
            qs = qs.filter(periodo_id=p["periodo"])
        if p.get("anio"):
            qs = qs.filter(periodo__anio=p["anio"])
        return qs


@extend_schema(tags=["Académico"])
@extend_schema_view(list=extend_schema(summary="Matrículas", parameters=[OpenApiParameter("curso", int), OpenApiParameter("estudiante", int)]))
class MatriculaViewSet(viewsets.ModelViewSet):
    serializer_class = MatriculaSerializer
    permission_classes = [TienePermisoApp]
    permisos_requeridos = PERMISOS

    def get_queryset(self):
        qs = Matricula.objects.select_related("curso__periodo", "estudiante")
        p = self.request.query_params
        if p.get("curso"):
            qs = qs.filter(curso_id=p["curso"])
        if p.get("estudiante"):
            qs = qs.filter(estudiante_id=p["estudiante"])
        return qs
