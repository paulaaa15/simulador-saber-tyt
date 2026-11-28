from django.contrib import admin
from django.conf import settings
from django.http import FileResponse, HttpResponseNotFound
from django.urls import include, path, re_path
from drf_spectacular.views import SpectacularAPIView, SpectacularRedocView, SpectacularSwaggerView
from rest_framework.routers import DefaultRouter
from rest_framework_simplejwt.views import TokenRefreshView
from drf_spectacular.utils import extend_schema, extend_schema_view

from academico.api import CursoViewSet, MatriculaViewSet, PeriodoViewSet
from banco.api import CategoriaViewSet, ImportacionViewSet, PreguntaViewSet
from cuentas.views import CambiarClaveView, ConfiguracionView, LoginView, MeView, PermisoViewSet, RolViewSet, UsuarioViewSet, salud
from evaluaciones.api import IntentoViewSet, ResultadoViewSet, SimulacroViewSet
from reportes import api as reportes

router = DefaultRouter(use_regex_path=False)
router.register("simulacros", SimulacroViewSet, basename="simulacros")
router.register("preguntas", PreguntaViewSet, basename="preguntas")
router.register("intentos", IntentoViewSet, basename="intentos")
router.register("resultados", ResultadoViewSet, basename="resultados")
router.register("categorias", CategoriaViewSet, basename="categorias")
router.register("importaciones", ImportacionViewSet, basename="importaciones")
router.register("periodos", PeriodoViewSet, basename="periodos")
router.register("cursos", CursoViewSet, basename="cursos")
router.register("matriculas", MatriculaViewSet, basename="matriculas")
router.register("usuarios", UsuarioViewSet, basename="usuarios")
router.register("roles", RolViewSet, basename="roles")
router.register("permisos", PermisoViewSet, basename="permisos")

# Todas las claves primarias son enteras: <int:pk> en las rutas (y en Swagger).
for _, viewset, _ in router.registry:
    viewset.lookup_value_converter = "int"

Refrescar = extend_schema_view(post=extend_schema(tags=["Autenticación"], summary="Renovar el token de acceso"))(TokenRefreshView)

api = [
    path("auth/login/", LoginView.as_view(), name="login"),
    path("auth/refresh/", Refrescar.as_view(), name="refresh"),
    path("auth/me/", MeView.as_view(), name="me"),
    path("auth/cambiar-clave/", CambiarClaveView.as_view(), name="cambiar-clave"),
    path("configuracion/", ConfiguracionView.as_view(), name="configuracion"),
    path("health/", salud, name="health"),
    path("reportes/", reportes.ReporteConsolidadoView.as_view(), name="reportes"),
    path("reportes/opciones/", reportes.ReporteOpcionesView.as_view()),
    path("reportes/por-periodo/", reportes.ReportePeriodoView.as_view()),
    path("reportes/por-curso/", reportes.ReporteCursoView.as_view()),
    path("reportes/por-eje/", reportes.ReporteEjeView.as_view()),
    path("reportes/historial/", reportes.ReporteHistorialView.as_view()),
    path("reportes/preguntas-dificiles/", reportes.ReporteDificilesView.as_view()),
    path("reportes/<str:tipo>/excel/", reportes.ExportarExcelView.as_view(), name="reporte-excel"),
    path("schema/", SpectacularAPIView.as_view(), name="schema"),
    path("docs/", SpectacularSwaggerView.as_view(url_name="schema"), name="swagger"),
    path("redoc/", SpectacularRedocView.as_view(url_name="schema"), name="redoc"),
    path("", include(router.urls)),
]

admin.site.site_header = "Simulador Saber TyT — Administración Django"
admin.site.site_title = "Simulador Saber TyT"
admin.site.index_title = "Datos del simulador"

urlpatterns = [
    path("admin/", admin.site.urls),
    path("api/", include(api)),
]


def spa(request):
    """Entrega la aplicación React para cualquier ruta que no sea de la API."""
    index = settings.FRONTEND_DIST / "index.html"
    if not index.exists():
        return HttpResponseNotFound("Frontend no compilado. Ejecute: cd frontend && npm run build")
    return FileResponse(open(index, "rb"), content_type="text/html")


urlpatterns.append(re_path(r"^(?!api/|admin/|static/).*$", spa))
