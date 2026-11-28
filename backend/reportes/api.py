from django.http import HttpResponse
from django.utils import timezone
from drf_spectacular.types import OpenApiTypes
from drf_spectacular.utils import OpenApiParameter, OpenApiResponse, extend_schema
from rest_framework.response import Response
from rest_framework.views import APIView

from config.paginacion import Paginacion
from cuentas.permisos import TienePermisoApp

from . import excel, services

FILTROS = [
    OpenApiParameter("anio", int, description="Año académico, ej. 2026"),
    OpenApiParameter("periodo", int, description="id_periodo (debe pertenecer al año)"),
    OpenApiParameter("curso", int, description="id_curso (debe pertenecer al período)"),
    OpenApiParameter("categoria", int, description="id_categoria del eje temático"),
    OpenApiParameter("estudiante", int, description="id_usuario del estudiante"),
    OpenApiParameter("cuestionario", int, description="id_cuestionario del simulacro"),
]
R400 = OpenApiResponse(description="Filtros incoherentes, p. ej. un curso de otro período")
R401 = OpenApiResponse(description="No autenticado")
R403 = OpenApiResponse(description="El rol no tiene permiso reportes.ver (p. ej. un estudiante)")
XLSX = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"


class ReporteBase(APIView):
    permission_classes = [TienePermisoApp]
    permisos_requeridos = {"*": ("reportes", "ver")}

    def filtros(self, request):
        return services.leer_filtros(request.query_params)


class ReporteConsolidadoView(ReporteBase):
    @extend_schema(
        tags=["Reportes"], summary="Filtrar resultados por año, curso y eje temático",
        description=("Devuelve los filtros aplicados, los indicadores y el listado paginado de resultados. "
                     "Docente: solo sus simulacros o cursos. Administrador: todos."),
        parameters=FILTROS + [
            OpenApiParameter("orden", str, enum=list(services.ORDENES)),
            OpenApiParameter("page", int), OpenApiParameter("tamano", int, description="Registros por página (máx. 200)"),
        ],
        responses={200: OpenApiTypes.OBJECT, 400: R400, 401: R401, 403: R403},
    )
    def get(self, request):
        f = self.filtros(request)
        ver_codigo = request.user.tiene_permiso("reportes", "ver_identificacion")
        paginador = Paginacion()
        pagina = paginador.paginate_queryset(services.listado(request.user, f), request, view=self)
        return Response({
            "filtros": f.como_dict(),
            "indicadores": services.indicadores(request.user, f),
            "total": paginador.page.paginator.count,
            "pagina": paginador.page.number,
            "paginas": paginador.page.paginator.num_pages,
            "resultados": [services.fila_resultado(i, ver_codigo) for i in pagina],
        })


def _vista(nombre, resumen, funcion, extra=None):
    class Vista(ReporteBase):
        @extend_schema(tags=["Reportes"], summary=resumen, parameters=FILTROS + (extra or []),
                       responses={200: OpenApiTypes.OBJECT, 400: R400, 401: R401, 403: R403})
        def get(self, request):
            return Response(funcion(request.user, self.filtros(request)))

    Vista.__name__ = nombre
    return Vista


ReportePeriodoView = _vista("ReportePeriodoView", "Comparativo por año y período", services.por_periodo)
ReporteCursoView = _vista("ReporteCursoView", "Resultados por curso", services.por_curso)
ReporteEjeView = _vista("ReporteEjeView", "Desempeño por eje temático", services.por_eje)
ReporteHistorialView = _vista("ReporteHistorialView", "Historial individual (requiere estudiante)", services.historial)
ReporteDificilesView = _vista("ReporteDificilesView", "Preguntas con menor porcentaje de acierto", services.preguntas_dificiles)
ReporteOpcionesView = _vista("ReporteOpcionesView", "Opciones válidas de los filtros en cascada", services.opciones_filtros)


class ExportarExcelView(ReporteBase):
    permisos_requeridos = {"*": ("reportes", "exportar")}

    @extend_schema(
        tags=["Reportes"], summary="Exportar reporte a Excel (.xlsx)",
        description="tipo: `consolidado` (A), `eje` (B) o `historial` (C, requiere estudiante). Exporta todos los registros filtrados.",
        parameters=FILTROS, responses={(200, XLSX): OpenApiTypes.BINARY, 400: R400, 401: R401, 403: R403},
    )
    def get(self, request, tipo):
        if tipo not in excel.REPORTES:
            return Response({"detail": "Tipo de reporte no válido. Use consolidado, eje o historial."}, status=404)
        funcion, nombre = excel.REPORTES[tipo]
        contenido = funcion(request.user, self.filtros(request))
        archivo = f"{nombre}_{timezone.localtime():%Y%m%d_%H%M}.xlsx"
        respuesta = HttpResponse(contenido, content_type=XLSX)
        respuesta["Content-Disposition"] = f'attachment; filename="{archivo}"'
        respuesta["Access-Control-Expose-Headers"] = "Content-Disposition"
        return respuesta
