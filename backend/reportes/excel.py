"""Exportación de reportes a Excel con openpyxl (mismos filtros que la consulta)."""
from io import BytesIO

from django.utils import timezone
from openpyxl import Workbook
from openpyxl.styles import Alignment, Border, Font, PatternFill, Side
from openpyxl.utils import get_column_letter

from . import services

TINTA = "1B2A41"
ARENA = "F5F1EA"
BORDE = Border(bottom=Side(style="thin", color="D9D4CB"))
FORMATO_NOTA = "0.00"
FORMATO_FECHA = "dd/mm/yyyy hh:mm"


def _local(dt):
    return timezone.localtime(dt).replace(tzinfo=None) if dt else None


def _encabezado(ws, titulo, f, n_cols):
    ws["A1"] = titulo
    ws["A1"].font = Font(size=15, bold=True, color=TINTA)
    ws["A2"] = f"Generado: {timezone.localtime():%d/%m/%Y %H:%M} · Simulador Saber TyT — UniPutumayo"
    ws["A2"].font = Font(size=9, color="6B7280")
    filtros = " · ".join(f"{k}: {v}" for k, v in f.descripcion())
    ws["A3"] = f"Filtros: {filtros}"
    ws["A4"] = "Regla: notas en escala 0,00 a 5,00; aprobado si la calificación ≥ calificación de aprobación del simulacro."
    for c in ("A3", "A4"):
        ws[c].font = Font(size=9, italic=True, color="4B5563")
    for fila in (1, 2, 3, 4):
        ws.merge_cells(start_row=fila, start_column=1, end_row=fila, end_column=max(n_cols, 1))
    return 6


def _tabla(ws, fila, columnas, datos):
    """columnas: [(título, clave, ancho, formato)]"""
    for j, (titulo, _, ancho, _) in enumerate(columnas, start=1):
        c = ws.cell(row=fila, column=j, value=titulo)
        c.font = Font(bold=True, color="FFFFFF")
        c.fill = PatternFill("solid", fgColor=TINTA)
        c.alignment = Alignment(horizontal="center", vertical="center", wrap_text=True)
        ws.column_dimensions[get_column_letter(j)].width = ancho
    ws.row_dimensions[fila].height = 30
    if not datos:
        ws.cell(row=fila + 1, column=1, value="Sin resultados para los filtros seleccionados.").font = Font(italic=True, color="9CA3AF")
        return fila + 2
    for i, registro in enumerate(datos, start=fila + 1):
        for j, (_, clave, _, formato) in enumerate(columnas, start=1):
            valor = registro.get(clave)
            if hasattr(valor, "tzinfo"):
                valor = _local(valor)
            if isinstance(valor, bool):
                valor = "Sí" if valor else "No"
            c = ws.cell(row=i, column=j, value=valor)
            c.border = BORDE
            if formato:
                c.number_format = formato
        if (i - fila) % 2 == 0:
            for j in range(1, len(columnas) + 1):
                ws.cell(row=i, column=j).fill = PatternFill("solid", fgColor=ARENA)
    ws.freeze_panes = ws.cell(row=fila + 1, column=1)
    ws.auto_filter.ref = f"A{fila}:{get_column_letter(len(columnas))}{fila + len(datos)}"
    return fila + len(datos) + 2


def _libro():
    wb = Workbook()
    return wb, wb.active


def _guardar(wb):
    buffer = BytesIO()
    wb.save(buffer)
    return buffer.getvalue()


def consolidado(usuario, f):
    ver_codigo = usuario.tiene_permiso("reportes", "ver_identificacion")
    filas = [services.fila_resultado(i, ver_codigo) for i in services.listado(usuario, f)]
    wb, ws = _libro()
    ws.title = "Resultados"
    cols = [("Año", "anio", 8, None), ("Período", "periodo", 10, None), ("Curso", "curso", 14, None), ("Estudiante", "estudiante", 26, None)]
    if ver_codigo:
        cols.append(("Código", "codigo_estudiante", 14, None))
    cols += [("Simulacro", "simulacro", 32, None), ("Intento", "numero_intento", 8, None), ("Fecha", "fecha", 17, FORMATO_FECHA),
             ("Nota (0–5)", "nota", 11, FORMATO_NOTA), ("Aprobado", "aprobado", 10, None), ("Estado", "estado", 18, None)]
    inicio = _encabezado(ws, "Reporte A — Consolidado de resultados", f, len(cols))
    _tabla(ws, inicio, cols, filas)

    ind = services.indicadores(usuario, f)
    ws2 = wb.create_sheet("Indicadores")
    inicio = _encabezado(ws2, "Indicadores", f, 2)
    etiquetas = [("Estudiantes evaluados", "estudiantes"), ("Intentos finalizados", "intentos_finalizados"), ("Promedio", "promedio"),
                 ("Nota mínima", "nota_minima"), ("Nota máxima", "nota_maxima"), ("Aprobados", "aprobados"), ("No aprobados", "no_aprobados"),
                 ("% de aprobación", "porcentaje_aprobacion"), ("Respuestas registradas", "respuestas_registradas"), ("% de aciertos", "porcentaje_aciertos")]
    _tabla(ws2, inicio, [("Indicador", "k", 28, None), ("Valor", "v", 14, "0.00")], [{"k": e, "v": ind[c]} for e, c in etiquetas])

    ws3 = wb.create_sheet("Promedio por estudiante")
    inicio = _encabezado(ws3, "Promedio por estudiante", f, 4)
    acumulado = {}
    for r in filas:
        if r["nota"] is None:
            continue
        a = acumulado.setdefault(r["estudiante"], {"estudiante": r["estudiante"], "intentos": 0, "suma": 0, "mejor": 0})
        a["intentos"] += 1
        a["suma"] += r["nota"]
        a["mejor"] = max(a["mejor"], r["nota"])
    datos = [{**a, "promedio": round(a["suma"] / a["intentos"], 2)} for a in acumulado.values()]
    datos.sort(key=lambda d: -d["promedio"])
    _tabla(ws3, inicio, [("Estudiante", "estudiante", 28, None), ("Intentos", "intentos", 10, None),
                         ("Promedio", "promedio", 11, FORMATO_NOTA), ("Mejor nota", "mejor", 11, FORMATO_NOTA)], datos)
    return _guardar(wb)


def por_eje(usuario, f):
    filas = services.por_eje(usuario, f)
    wb, ws = _libro()
    ws.title = "Desempeño por eje"
    cols = [("Eje temático", "eje", 28, None), ("Preguntas presentadas", "presentadas", 13, None), ("Respondidas", "respondidas", 12, None),
            ("Aciertos", "aciertos", 10, None), ("Errores", "errores", 10, None), ("Sin responder", "sin_responder", 12, None),
            ("% aciertos", "porcentaje_aciertos", 11, "0.00"), ("Equivalente sobre 5", "nota_equivalente", 13, FORMATO_NOTA)]
    _tabla(ws, _encabezado(ws, "Reporte B — Desempeño por eje temático", f, len(cols)), cols, filas)
    return _guardar(wb)


def historial(usuario, f):
    data = services.historial(usuario, f)
    wb, ws = _libro()
    ws.title = "Historial"
    cols = [("Fecha", "fecha", 17, FORMATO_FECHA), ("Período", "periodo", 10, None), ("Curso", "curso", 12, None), ("Simulacro", "simulacro", 32, None),
            ("Intento", "numero_intento", 8, None), ("Preguntas", "preguntas", 10, None), ("Respondidas", "respondidas", 11, None),
            ("Aciertos", "aciertos", 10, None), ("Errores", "errores", 9, None), ("Nota (0–5)", "nota", 11, FORMATO_NOTA),
            ("Variación", "variacion", 10, "+0.00;-0.00;0.00"), ("Estado", "estado", 18, None)]
    titulo = f"Reporte C — Historial individual: {data['estudiante']['nombre']}"
    _tabla(ws, _encabezado(ws, titulo, f, len(cols)), cols, data["intentos"])
    return _guardar(wb)


REPORTES = {
    "consolidado": (consolidado, "reporte_a_consolidado"),
    "eje": (por_eje, "reporte_b_desempeno_por_eje"),
    "historial": (historial, "reporte_c_historial_individual"),
}
