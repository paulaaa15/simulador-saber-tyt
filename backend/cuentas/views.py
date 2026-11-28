from django.db import connection
from django.db.models import Q
from django.utils import timezone
from drf_spectacular.types import OpenApiTypes
from drf_spectacular.utils import OpenApiExample, OpenApiParameter, OpenApiResponse, extend_schema, extend_schema_view, inline_serializer
from rest_framework import mixins, serializers, status, viewsets
from rest_framework.decorators import action, api_view, permission_classes
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from .models import ConfiguracionSistema, Permiso, Rol, Usuario
from .permisos import TienePermisoApp
from .serializers import (
    AsignarPermisosSerializer, CambiarClaveSerializer, ConfiguracionSerializer, LoginRespuestaSerializer,
    LoginSerializer, MeSerializer, PermisoSerializer, RolSerializer, UsuarioSerializer,
)

R401 = OpenApiResponse(description="No autenticado: falta el token o venció.")
R403 = OpenApiResponse(description="El rol no tiene permiso.")


class LoginView(APIView):
    permission_classes = [AllowAny]
    authentication_classes = []

    @extend_schema(
        tags=["Autenticación"], summary="Iniciar sesión (obtener token JWT)",
        description="Devuelve el token `access` (2 h) para el botón **Authorize** y el `refresh` (1 día).",
        request=LoginSerializer,
        responses={200: LoginRespuestaSerializer, 400: OpenApiResponse(description="Credenciales incorrectas o cuenta inactiva")},
        examples=[OpenApiExample("Docente", value={"correo": "docente@uniputumayo.edu.co", "password": "Docente123*"}, request_only=True),
                  OpenApiExample("Estudiante", value={"correo": "estudiante@uniputumayo.edu.co", "password": "Estudiante123*"}, request_only=True)],
    )
    def post(self, request):
        s = LoginSerializer(data=request.data, context={"request": request})
        s.is_valid(raise_exception=True)
        usuario = s.validated_data["usuario"]
        usuario.last_login = timezone.now()
        usuario.save(update_fields=["last_login"])
        return Response({**s.tokens(), "usuario": MeSerializer(usuario).data})


class MeView(APIView):
    @extend_schema(tags=["Autenticación"], summary="Usuario actual, rol y permisos", responses={200: MeSerializer, 401: R401})
    def get(self, request):
        return Response(MeSerializer(request.user).data)

    @extend_schema(tags=["Autenticación"], summary="Actualizar mi perfil", request=MeSerializer, responses={200: MeSerializer, 401: R401})
    def patch(self, request):
        s = MeSerializer(request.user, data=request.data, partial=True)
        s.is_valid(raise_exception=True)
        s.save()
        return Response(s.data)


class CambiarClaveView(APIView):
    @extend_schema(tags=["Autenticación"], summary="Cambiar mi contraseña", request=CambiarClaveSerializer,
                   responses={204: None, 400: OpenApiResponse(description="Contraseña actual incorrecta o nueva inválida")})
    def post(self, request):
        s = CambiarClaveSerializer(data=request.data, context={"request": request})
        s.is_valid(raise_exception=True)
        request.user.set_password(s.validated_data["nueva"])
        request.user.save(update_fields=["password"])
        return Response(status=status.HTTP_204_NO_CONTENT)


@extend_schema_view(
    list=extend_schema(summary="Listar usuarios", parameters=[
        OpenApiParameter("rol", str, description="Administrador, Docente o Estudiante"),
        OpenApiParameter("estado", str, enum=["ACTIVO", "INACTIVO"]),
        OpenApiParameter("q", str, description="Busca por nombre, correo o código"),
    ]),
    retrieve=extend_schema(summary="Detalle de un usuario"),
    create=extend_schema(summary="Crear usuario"),
    partial_update=extend_schema(summary="Editar o desactivar usuario (estado=INACTIVO)"),
)
@extend_schema(tags=["Administración"], responses={401: R401, 403: R403})
class UsuarioViewSet(mixins.ListModelMixin, mixins.RetrieveModelMixin, mixins.CreateModelMixin, mixins.UpdateModelMixin, viewsets.GenericViewSet):
    serializer_class = UsuarioSerializer
    permission_classes = [TienePermisoApp]
    http_method_names = ["get", "post", "patch"]
    permisos_requeridos = {
        "list": ("usuarios", "ver"), "retrieve": ("usuarios", "ver"),
        "create": ("usuarios", "crear"), "partial_update": ("usuarios", "editar"),
    }

    def get_queryset(self):
        qs = Usuario.objects.select_related("rol", "perfil").order_by("nombre")
        p = self.request.query_params
        if p.get("rol"):
            qs = qs.filter(rol__nombre=p["rol"])
        if p.get("estado"):
            qs = qs.filter(estado=p["estado"])
        if p.get("q"):
            qs = qs.filter(Q(nombre__icontains=p["q"]) | Q(correo__icontains=p["q"]) | Q(codigo__icontains=p["q"]))
        return qs

    def perform_update(self, serializer):
        if serializer.instance == self.request.user and serializer.validated_data.get("estado") == Usuario.Estado.INACTIVO:
            raise serializers.ValidationError({"estado": "No puede desactivar su propia cuenta."})
        serializer.save()


@extend_schema(tags=["Administración"], responses={401: R401, 403: R403})
@extend_schema_view(list=extend_schema(summary="Roles con sus permisos"), retrieve=extend_schema(summary="Detalle de un rol"))
class RolViewSet(viewsets.ReadOnlyModelViewSet):
    queryset = Rol.objects.prefetch_related("permisos").all()
    serializer_class = RolSerializer
    permission_classes = [TienePermisoApp]
    pagination_class = None
    permisos_requeridos = {"list": ("roles", "ver"), "retrieve": ("roles", "ver"), "permisos": ("roles", "editar")}

    @extend_schema(summary="Asignar permisos a un rol", request=AsignarPermisosSerializer, responses={200: RolSerializer})
    @action(detail=True, methods=["put"])
    def permisos(self, request, pk=None):
        rol = self.get_object()
        s = AsignarPermisosSerializer(data=request.data)
        s.is_valid(raise_exception=True)
        if rol.nombre == Rol.ADMINISTRADOR and not any(p.modulo == "roles" and p.accion == "editar" for p in s.validated_data["permisos"]):
            raise serializers.ValidationError({"permisos": "El Administrador debe conservar el permiso roles.editar."})
        rol.permisos.set(s.validated_data["permisos"])
        return Response(RolSerializer(rol).data)


@extend_schema(tags=["Administración"], summary="Catálogo de permisos")
class PermisoViewSet(viewsets.ReadOnlyModelViewSet):
    queryset = Permiso.objects.all()
    serializer_class = PermisoSerializer
    permission_classes = [TienePermisoApp]
    pagination_class = None
    permisos_requeridos = {"*": ("roles", "ver")}


class ConfiguracionView(APIView):
    permission_classes = [TienePermisoApp]
    permisos_requeridos = {"PATCH": ("config", "editar")}

    @extend_schema(tags=["Administración"], summary="Configuración general", responses={200: ConfiguracionSerializer})
    def get(self, request):
        return Response(ConfiguracionSerializer(ConfiguracionSistema.actual()).data)

    @extend_schema(tags=["Administración"], summary="Editar configuración general", request=ConfiguracionSerializer,
                   responses={200: ConfiguracionSerializer, 403: R403})
    def patch(self, request):
        s = ConfiguracionSerializer(ConfiguracionSistema.actual(), data=request.data, partial=True)
        s.is_valid(raise_exception=True)
        s.save()
        return Response(s.data)


@extend_schema(
    tags=["Sistema"], summary="Estado del servicio y conexión a la base de datos",
    description="Ejecuta `SELECT 1` con la conexión de Django. No expone credenciales.",
    responses={200: inline_serializer("Salud", {"estado": serializers.CharField(), "base_de_datos": serializers.CharField(),
                                                "motor": serializers.CharField(), "version_servidor": serializers.CharField(),
                                                "tls": serializers.BooleanField(), "hora_servidor": serializers.DateTimeField()})},
)
@api_view(["GET"])
@permission_classes([AllowAny])
def salud(request):
    try:
        with connection.cursor() as c:
            c.execute("SELECT 1")
            c.fetchone()
            version = ""
            tls = False
            if connection.vendor == "mysql":
                c.execute("SELECT VERSION()")
                version = c.fetchone()[0]
                c.execute("SHOW SESSION STATUS LIKE 'Ssl_cipher'")
                fila = c.fetchone()
                socket = getattr(connection.connection, "_sock", None)
                tls = bool(fila and fila[1]) or hasattr(socket, "cipher")
        return Response({
            "estado": "ok", "base_de_datos": "conectada", "motor": connection.vendor,
            "version_servidor": version, "tls": tls, "hora_servidor": timezone.now(),
        })
    except Exception as exc:
        return Response({"estado": "error", "base_de_datos": "sin conexión", "detalle": exc.__class__.__name__},
                        status=status.HTTP_503_SERVICE_UNAVAILABLE)
