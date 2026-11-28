"""Importación de preguntas desde Excel (.xlsx) con validación fila por fila.

Acepta la plantilla del proyecto (categoria, tipo, texto_base, pregunta, opcion_a..d,
respuesta_correcta, retroalimentacion, puntaje) y el formato de preguntas_ejemplo.xlsx
(enunciado, categoria, competencia, tipo unica/vf, puntaje, opcion_a..d, correcta).
"""
from dataclasses import dataclass, field
from decimal import Decimal, InvalidOperation

import openpyxl
from django.db import transaction
from django.db.models import Max

from evaluaciones.models import CuestionarioPregunta

from .models import Categoria, Importacion, ImportacionDetalle, OpcionRespuesta, Pregunta, hash_enunciado, normalizar_texto

ALIAS = {
    "categoria": "categoria", "eje": "categoria", "eje_tematico": "categoria",
    "tipo": "tipo",
    "texto_base": "texto_base",
    "pregunta": "enunciado", "enunciado": "enunciado",
    "competencia": "competencia",
    "opcion_a": "opcion_a", "opcion_b": "opcion_b", "opcion_c": "opcion_c", "opcion_d": "opcion_d",
    "respuesta_correcta": "correcta", "correcta": "correcta",
    "retroalimentacion": "retroalimentacion",
    "puntaje": "puntaje",
}
TIPOS = {
    "multiple": Pregunta.Tipo.MULTIPLE, "unica": Pregunta.Tipo.MULTIPLE, "seleccion_multiple": Pregunta.Tipo.MULTIPLE,
    "verdadero_falso": Pregunta.Tipo.VERDADERO_FALSO, "vf": Pregunta.Tipo.VERDADERO_FALSO,
}
OBLIGATORIAS = {"categoria", "tipo", "enunciado", "opcion_a", "opcion_b", "correcta"}
MAX_FILAS = 500


class ErrorArchivo(Exception):
    pass


@dataclass
class Fila:
    fila: int
    estado: str = "VALIDA"
    campo: str | None = None
    motivo: str | None = None
    datos: dict = field(default_factory=dict)

    def error(self, campo, motivo):
        self.estado, self.campo, self.motivo = "ERROR", campo, motivo
        return self

    def resumen(self):
        return {
            "fila": self.fila, "estado": self.estado, "campo": self.campo, "motivo": self.motivo,
            "categoria": self.datos.get("categoria_nombre"), "enunciado": self.datos.get("enunciado"),
            "tipo": self.datos.get("tipo"), "correcta": self.datos.get("correcta"),
        }


def _texto(valor):
    if valor is None:
        return ""
    if isinstance(valor, float) and valor.is_integer():
        valor = int(valor)
    return str(valor).strip()


def leer_filas(archivo):
    try:
        libro = openpyxl.load_workbook(archivo, read_only=True, data_only=True)
    except Exception:
        raise ErrorArchivo("El archivo no es un Excel (.xlsx) válido.")
    hoja = libro["Preguntas"] if "Preguntas" in libro.sheetnames else libro.worksheets[0]
    filas = list(hoja.iter_rows(values_only=True))
    if not filas:
        raise ErrorArchivo("La hoja está vacía.")
    encabezados = [ALIAS.get(normalizar_texto(_texto(h)).replace(" ", "_")) for h in filas[0]]
    faltan = OBLIGATORIAS - set(filter(None, encabezados))
    if faltan:
        raise ErrorArchivo(f"Faltan columnas obligatorias: {', '.join(sorted(faltan))}.")
    datos = []
    for n, fila in enumerate(filas[1:], start=2):
        registro = {enc: _texto(v) for enc, v in zip(encabezados, fila) if enc}
        if any(registro.values()):
            datos.append((n, registro))
    if len(datos) > MAX_FILAS:
        raise ErrorArchivo(f"El archivo supera el máximo de {MAX_FILAS} filas.")
    return datos


def validar(archivo) -> list[Fila]:
    categorias = {normalizar_texto(c.nombre): c for c in Categoria.objects.filter(estado=Categoria.Estado.ACTIVA)}
    vistos = set()
    resultado = []
    for n, r in leer_filas(archivo):
        f = Fila(fila=n, datos={"enunciado": r.get("enunciado"), "categoria_nombre": r.get("categoria")})
        resultado.append(f)
        categoria = categorias.get(normalizar_texto(r.get("categoria", "")))
        if not r.get("categoria"):
            f.error("categoria", "Está vacía.")
            continue
        if not categoria:
            f.error("categoria", f"La categoría «{r['categoria']}» no existe o está inactiva.")
            continue
        tipo = TIPOS.get(normalizar_texto(r.get("tipo", "")).replace(" ", "_"))
        if not tipo:
            f.error("tipo", f"Valor «{r.get('tipo', '')}»: debe ser MULTIPLE o VERDADERO_FALSO.")
            continue
        if not r.get("enunciado"):
            f.error("pregunta", "El enunciado está vacío.")
            continue
        letras = [l for l in "abcd" if r.get(f"opcion_{l}")]
        if tipo == Pregunta.Tipo.VERDADERO_FALSO:
            if letras != ["a", "b"]:
                f.error("opciones", "Verdadero o falso: A = Verdadero, B = Falso; C y D vacías.")
                continue
        elif len(letras) < 2 or letras != list("abcd"[: len(letras)]):
            f.error("opciones", "Selección múltiple: entre 2 y 4 opciones consecutivas desde A.")
            continue
        correcta = r.get("correcta", "").upper()
        if not correcta:
            f.error("respuesta_correcta", "Está vacía.")
            continue
        if correcta.lower() not in letras:
            f.error("respuesta_correcta", f"«{correcta}» no corresponde a una opción con texto.")
            continue
        try:
            puntaje = Decimal(r.get("puntaje") or "1")
            if puntaje <= 0:
                raise InvalidOperation
        except InvalidOperation:
            f.error("puntaje", "Debe ser un número mayor que 0.")
            continue
        h = hash_enunciado(r["enunciado"])
        if (categoria.pk, h) in vistos or Pregunta.objects.filter(categoria=categoria, hash_enunciado=h).exists():
            f.estado, f.campo, f.motivo = "DUPLICADA", "pregunta", "Ya existe en el banco o está repetida en el archivo."
            continue
        vistos.add((categoria.pk, h))
        f.datos.update({
            "categoria": categoria, "categoria_nombre": categoria.nombre, "tipo": tipo, "texto_base": r.get("texto_base") or None,
            "competencia": r.get("competencia") or None, "retroalimentacion": r.get("retroalimentacion") or None,
            "puntaje": puntaje, "correcta": correcta,
            "opciones": [(l.upper(), r[f"opcion_{l}"]) for l in letras],
        })
    return resultado


def resumen(filas):
    return {
        "total_filas": len(filas),
        "filas_validas": sum(f.estado == "VALIDA" for f in filas),
        "filas_duplicadas": sum(f.estado == "DUPLICADA" for f in filas),
        "filas_con_error": sum(f.estado == "ERROR" for f in filas),
        "filas": [f.resumen() for f in filas],
    }


@transaction.atomic
def confirmar(archivo, nombre_archivo, cuestionario, usuario):
    filas = validar(archivo)
    info = resumen(filas)
    importacion = Importacion.objects.create(
        cuestionario=cuestionario, usuario=usuario, archivo=nombre_archivo[:255], total_filas=info["total_filas"],
        filas_validas=info["filas_validas"], filas_duplicadas=info["filas_duplicadas"], filas_con_error=info["filas_con_error"],
        resultado=Importacion.Resultado.CONFIRMADA,
    )
    orden = (cuestionario.items.aggregate(m=Max("orden"))["m"] or 0) if cuestionario else 0
    for f in filas:
        pregunta = None
        if f.estado == "VALIDA":
            d = f.datos
            pregunta = Pregunta.objects.create(
                categoria=d["categoria"], creador=usuario, tipo=d["tipo"], competencia=d["competencia"], texto_base=d["texto_base"],
                enunciado=d["enunciado"], retroalimentacion=d["retroalimentacion"], puntaje=d["puntaje"],
            )
            for letra, texto in d["opciones"]:
                OpcionRespuesta.objects.create(pregunta=pregunta, letra=letra, texto_opcion=texto, es_correcta=(letra == d["correcta"]))
            orden += 1
            CuestionarioPregunta.objects.create(cuestionario=cuestionario, pregunta=pregunta, orden=orden, puntaje_en_cuestionario=d["puntaje"])
        ImportacionDetalle.objects.create(
            importacion=importacion, fila=f.fila, estado_fila=f.estado, campo=f.campo, motivo=f.motivo, pregunta=pregunta
        )
    return importacion, info
