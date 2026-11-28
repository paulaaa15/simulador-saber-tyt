"""Carga datos FICTICIOS de prueba. Se puede ejecutar varias veces sin duplicar.

    python manage.py seed_demo
"""
import random
from datetime import date, datetime, timedelta
from decimal import Decimal

from django.core.management.base import BaseCommand
from django.db import transaction
from django.utils import timezone

from academico.models import Curso, Matricula, PeriodoAcademico
from banco.models import Categoria, OpcionRespuesta, Pregunta
from cuentas.models import ConfiguracionSistema, Perfil, Permiso, Rol, RolPermiso, Usuario
from cuentas.permisos import CATALOGO_PERMISOS
from evaluaciones.models import Cuestionario, CuestionarioPregunta, Intento, RespuestaIntento
from evaluaciones.services import calificar

from .datos_preguntas import PREGUNTAS

DESCRIPCION_ROLES = {
    "Administrador": "Gestiona usuarios, roles, permisos y configuración general",
    "Docente": "Gestiona categorías, preguntas, importaciones y sus cuestionarios",
    "Estudiante": "Presenta intentos y consulta sus resultados y perfil",
}

CATEGORIAS = {
    "Lectura crítica": "Comprensión, interpretación y evaluación de textos",
    "Razonamiento cuantitativo": "Uso de conceptos matemáticos para resolver problemas",
    "Competencias ciudadanas": "Constitución, participación y convivencia",
    "Comunicación escrita": "Producción de textos coherentes y correctos",
    "Inglés": "Comprensión de lectura y uso del idioma",
    "Genérica TyT": "Conocimientos del programa de Ingeniería de Sistemas",
}

# nombre, correo, código, contraseña
ADMIN = ("Laura Benavides", "admin@uniputumayo.edu.co", "ADM-001", "Admin123*")
DOCENTES = [
    ("Raúl Martínez", "docente@uniputumayo.edu.co", "DOC-001", "Docente123*"),
    ("Sandra Muñoz", "docente2@uniputumayo.edu.co", "DOC-002", "Docente123*"),
]
ESTUDIANTES = [
    ("Camila Rojas", "estudiante@uniputumayo.edu.co", "EST-2023001"),
    ("Andrés Quiñones", "andres.quinones@uniputumayo.edu.co", "EST-2023002"),
    ("Valentina Ortiz", "valentina.ortiz@uniputumayo.edu.co", "EST-2023003"),
    ("Santiago Burbano", "santiago.burbano@uniputumayo.edu.co", "EST-2023004"),
    ("Daniela Chamorro", "daniela.chamorro@uniputumayo.edu.co", "EST-2023005"),
    ("Juan Pablo Erazo", "juan.erazo@uniputumayo.edu.co", "EST-2023006"),
    ("María José Guerrero", "maria.guerrero@uniputumayo.edu.co", "EST-2023007"),
    ("Kevin Narváez", "kevin.narvaez@uniputumayo.edu.co", "EST-2023008"),
    ("Luisa Fernanda Jojoa", "luisa.jojoa@uniputumayo.edu.co", "EST-2023009"),
    ("Esteban Mora", "esteban.mora@uniputumayo.edu.co", "EST-2023010"),
]
CLAVE_ESTUDIANTE = "Estudiante123*"

PERIODOS = [
    (2025, "2025-2", date(2025, 7, 28), date(2025, 12, 5)),
    (2026, "2026-1", date(2026, 2, 2), date(2026, 6, 12)),
    (2026, "2026-2", date(2026, 7, 27), date(2026, 12, 11)),
]
# período → cursos con sus estudiantes (índices de ESTUDIANTES)
CURSOS = {
    "2025-2": {"Cuarto A": range(0, 10)},
    "2026-1": {"Quinto A": range(0, 5), "Quinto B": range(5, 10)},
    "2026-2": {"Sexto A": range(0, 5), "Sexto B": range(5, 10)},
}
# Habilidad simulada de cada estudiante (probabilidad de acertar)
HABILIDAD = [0.72, 0.55, 0.83, 0.48, 0.66, 0.38, 0.77, 0.6, 0.5, 0.69]


class Command(BaseCommand):
    help = "Carga datos ficticios de prueba (idempotente)."

    def handle(self, *args, **opts):
        with transaction.atomic():
            roles = self.roles_y_permisos()
            ConfiguracionSistema.actual()
            admin, docentes, estudiantes = self.usuarios(roles)
            cursos = self.academico(docentes, estudiantes)
            categorias = self.categorias()
            preguntas = self.preguntas(categorias, docentes[0])
            cuestionarios = self.cuestionarios(docentes, preguntas)
            self.historial(cuestionarios, cursos, estudiantes)
        self.stdout.write(self.style.SUCCESS("Datos de prueba listos."))
        self.stdout.write("  admin@uniputumayo.edu.co / Admin123*")
        self.stdout.write("  docente@uniputumayo.edu.co / Docente123*")
        self.stdout.write("  estudiante@uniputumayo.edu.co / Estudiante123*")

    def roles_y_permisos(self):
        roles = {}
        for nombre, permisos in CATALOGO_PERMISOS.items():
            rol, _ = Rol.objects.get_or_create(nombre=nombre, defaults={"descripcion": DESCRIPCION_ROLES[nombre]})
            roles[nombre] = rol
            for modulo, accion, alcance in permisos:
                permiso, _ = Permiso.objects.get_or_create(modulo=modulo, accion=accion, alcance=alcance)
                RolPermiso.objects.get_or_create(rol=rol, permiso=permiso)
        return roles

    def _usuario(self, rol, nombre, correo, codigo, clave, estado=Usuario.Estado.ACTIVO, programa=None):
        usuario = Usuario.objects.filter(correo=correo).first()
        if not usuario:
            usuario = Usuario.objects.create_user(correo, nombre, codigo, rol, clave, estado=estado)
        Perfil.objects.get_or_create(usuario=usuario, defaults={"programa": programa or "Ingeniería de Sistemas"})
        return usuario

    def usuarios(self, roles):
        admin = self._usuario(roles["Administrador"], *ADMIN)
        docentes = [self._usuario(roles["Docente"], *d) for d in DOCENTES]
        estudiantes = [self._usuario(roles["Estudiante"], n, c, cod, CLAVE_ESTUDIANTE) for n, c, cod in ESTUDIANTES]
        self._usuario(roles["Estudiante"], "Cuenta Inactiva", "inactivo@uniputumayo.edu.co", "EST-0000000", CLAVE_ESTUDIANTE, Usuario.Estado.INACTIVO)
        return admin, docentes, estudiantes

    def academico(self, docentes, estudiantes):
        cursos = {}
        for anio, nombre, ini, fin in PERIODOS:
            periodo, _ = PeriodoAcademico.objects.get_or_create(nombre=nombre, defaults={"anio": anio, "fecha_inicio": ini, "fecha_fin": fin})
            for i, (nombre_curso, indices) in enumerate(CURSOS[nombre].items()):
                curso, _ = Curso.objects.get_or_create(periodo=periodo, nombre=nombre_curso, defaults={"docente": docentes[i % len(docentes)]})
                cursos[(nombre, nombre_curso)] = curso
                for idx in indices:
                    Matricula.objects.get_or_create(curso=curso, estudiante=estudiantes[idx])
        return cursos

    def categorias(self):
        return {n: Categoria.objects.get_or_create(nombre=n, defaults={"descripcion": d})[0] for n, d in CATEGORIAS.items()}

    def preguntas(self, categorias, docente):
        resultado = []
        for cat, competencia, tipo, base, enunciado, opciones, correcta, retro in PREGUNTAS:
            p = Pregunta.objects.filter(enunciado=enunciado, categoria=categorias[cat]).first()
            if not p:
                p = Pregunta.objects.create(
                    categoria=categorias[cat], creador=docente, tipo=tipo, competencia=competencia,
                    texto_base=base, enunciado=enunciado, retroalimentacion=retro, puntaje=Decimal("1"),
                )
                for letra, texto in zip("ABCD", opciones):
                    OpcionRespuesta.objects.create(pregunta=p, letra=letra, texto_opcion=texto, es_correcta=(letra == correcta))
            resultado.append(p)
        return resultado

    def _cuestionario(self, codigo, docente, preguntas, **campos):
        c, creado = Cuestionario.objects.get_or_create(codigo=codigo, defaults={"docente": docente, **campos})
        if creado:
            for orden, p in enumerate(preguntas, start=1):
                CuestionarioPregunta.objects.create(cuestionario=c, pregunta=p, orden=orden, puntaje_en_cuestionario=p.puntaje)
        return c

    def cuestionarios(self, docentes, preguntas):
        tz = timezone.get_current_timezone()
        ahora = timezone.now()
        por_cat = {}
        for p in preguntas:
            por_cat.setdefault(p.categoria.nombre, []).append(p)
        rng = random.Random(2026)
        general = []
        for lista in por_cat.values():
            general += rng.sample(lista, min(4, len(lista)))

        def fecha(y, m, d):
            return datetime(y, m, d, 7, 0, tzinfo=tz)

        return {
            "diag-2025-2": self._cuestionario(
                "TYT-2025-2-DG", docentes[0], general[:16], nombre="Diagnóstico Saber TyT 2025-2",
                descripcion="Prueba diagnóstica del semestre 2025-2.", fecha_apertura=fecha(2025, 9, 1), fecha_cierre=fecha(2025, 11, 28),
                tiempo_limite_minutos=40, intentos_permitidos=1, estado=Cuestionario.Estado.CERRADO,
            ),
            "diag-2026-1": self._cuestionario(
                "TYT-2026-1-DG", docentes[0], general[2:20], nombre="Diagnóstico Saber TyT 2026-1",
                descripcion="Prueba diagnóstica del semestre 2026-1.", fecha_apertura=fecha(2026, 3, 2), fecha_cierre=fecha(2026, 6, 5),
                tiempo_limite_minutos=40, intentos_permitidos=1, estado=Cuestionario.Estado.CERRADO,
            ),
            "general": self._cuestionario(
                "TYT-2026-SG1", docentes[0], general, nombre="Simulacro general Saber TyT",
                descripcion="Simulacro con preguntas de todos los módulos de la prueba.",
                fecha_apertura=ahora - timedelta(days=30), fecha_cierre=ahora + timedelta(days=90),
                tiempo_limite_minutos=45, intentos_permitidos=3, mezclar_preguntas=True, mezclar_respuestas=True,
                estado=Cuestionario.Estado.DISPONIBLE,
            ),
            "rc": self._cuestionario(
                "TYT-2026-RC1", docentes[0], por_cat["Razonamiento cuantitativo"], nombre="Razonamiento cuantitativo",
                descripcion="Porcentajes, proporcionalidad, álgebra, estadística y probabilidad.",
                fecha_apertura=ahora - timedelta(days=20), fecha_cierre=ahora + timedelta(days=90),
                tiempo_limite_minutos=20, intentos_permitidos=3, estado=Cuestionario.Estado.DISPONIBLE,
            ),
            "lc-ing": self._cuestionario(
                "TYT-2026-LC1", docentes[1], por_cat["Lectura crítica"] + por_cat["Inglés"], nombre="Lectura crítica e inglés",
                descripcion="Comprensión de textos en español e inglés.",
                fecha_apertura=ahora - timedelta(days=15), fecha_cierre=ahora + timedelta(days=90),
                tiempo_limite_minutos=25, intentos_permitidos=2, estado=Cuestionario.Estado.DISPONIBLE,
            ),
            "borrador": self._cuestionario(
                "TYT-2026-CC1", docentes[0], por_cat["Competencias ciudadanas"][:3], nombre="Competencias ciudadanas (en preparación)",
                descripcion="Borrador para la demostración de edición.",
                fecha_apertura=ahora + timedelta(days=5), fecha_cierre=ahora + timedelta(days=60),
                tiempo_limite_minutos=15, intentos_permitidos=1, estado=Cuestionario.Estado.BORRADOR,
            ),
        }

    def _simular(self, rng, cuestionario, estudiante, curso, inicio, habilidad, numero):
        items = list(cuestionario.items.select_related("pregunta"))
        intento = Intento.objects.create(
            cuestionario=cuestionario, estudiante=estudiante, curso=curso, numero_intento=numero, fecha_inicio=inicio,
            puntaje_total_posible=sum((i.puntaje_en_cuestionario for i in items), Decimal("0")),
        )
        for it in items:
            opciones = list(it.pregunta.opciones.all())
            r = rng.random()
            if r < 0.06:
                elegida = None  # sin responder
            elif r < 0.06 + habilidad:
                elegida = next(o for o in opciones if o.es_correcta)
            else:
                elegida = rng.choice([o for o in opciones if not o.es_correcta])
            RespuestaIntento.objects.create(intento=intento, pregunta=it.pregunta, opcion_seleccionada=elegida)
        duracion = timedelta(minutes=rng.randint(8, cuestionario.tiempo_limite_minutos - 1))
        calificar(intento, fecha_fin=inicio + duracion)

    def historial(self, c, cursos, estudiantes):
        if Intento.objects.exists():
            return
        rng = random.Random(28112026)
        tz = timezone.get_current_timezone()
        plan = [  # (cuestionario, período, fecha base, intentos máximos por estudiante)
            ("diag-2025-2", "2025-2", datetime(2025, 10, 6, 9, 0, tzinfo=tz), 1),
            ("diag-2026-1", "2026-1", datetime(2026, 4, 13, 9, 0, tzinfo=tz), 1),
            ("general", "2026-2", timezone.now() - timedelta(days=25), 2),
            ("rc", "2026-2", timezone.now() - timedelta(days=18), 2),
            ("lc-ing", "2026-2", timezone.now() - timedelta(days=10), 1),
        ]
        for clave, periodo, base, maximo in plan:
            cuestionario = c[clave]
            for idx, estudiante in enumerate(estudiantes):
                curso = next(cu for (p, _), cu in cursos.items() if p == periodo and cu.matriculas.filter(estudiante=estudiante).exists())
                if clave in ("lc-ing",) and idx % 3 == 0:
                    continue  # algunos no lo han presentado
                n = 1 if maximo == 1 else rng.randint(1, maximo)
                if idx == 0 and clave in ("general", "rc"):
                    n = 1  # la estudiante de la demo conserva intentos disponibles
                for numero in range(1, n + 1):
                    progreso = 0.06 * (numero - 1) + (0.04 if periodo == "2026-2" else 0)
                    inicio = base + timedelta(days=rng.randint(0, 6) + 2 * (numero - 1), hours=rng.randint(0, 8))
                    self._simular(rng, cuestionario, estudiante, curso, inicio, min(0.95, HABILIDAD[idx] + progreso), numero)
