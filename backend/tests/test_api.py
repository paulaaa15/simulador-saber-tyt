"""Pruebas de la API (se ejecutan sobre MariaDB/MySQL con: python manage.py test)."""
from decimal import Decimal
from io import BytesIO
from pathlib import Path

import openpyxl
from django.core.management import call_command
from django.utils import timezone
from rest_framework.test import APITestCase

from academico.models import Curso, PeriodoAcademico
from banco.models import OpcionRespuesta, Pregunta
from cuentas.models import Usuario
from evaluaciones.models import Cuestionario, Intento

AQUI = Path(__file__).parent


class Base(APITestCase):
    @classmethod
    def setUpTestData(cls):
        call_command("seed_demo", verbosity=0, stdout=open("/dev/null", "w"))

    def entrar(self, correo, clave):
        r = self.client.post("/api/auth/login/", {"correo": correo, "password": clave}, format="json")
        self.assertEqual(r.status_code, 200, r.content)
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {r.data['access']}")
        return r.data

    def como_admin(self):
        return self.entrar("admin@uniputumayo.edu.co", "Admin123*")

    def como_docente(self):
        return self.entrar("docente@uniputumayo.edu.co", "Docente123*")

    def como_estudiante(self, correo="estudiante@uniputumayo.edu.co"):
        return self.entrar(correo, "Estudiante123*")


class AutenticacionTests(Base):
    def test_login_devuelve_token_y_rol(self):
        data = self.como_docente()
        self.assertEqual(data["usuario"]["rol"], "Docente")
        self.assertIn("banco.ver:TODOS", data["usuario"]["permisos"])

    def test_login_incorrecto(self):
        r = self.client.post("/api/auth/login/", {"correo": "docente@uniputumayo.edu.co", "password": "mala"}, format="json")
        self.assertEqual(r.status_code, 400)

    def test_cuenta_inactiva(self):
        r = self.client.post("/api/auth/login/", {"correo": "inactivo@uniputumayo.edu.co", "password": "Estudiante123*"}, format="json")
        self.assertEqual(r.status_code, 400)
        self.assertIn("inactiva", str(r.data))

    def test_sin_token_401(self):
        for url in ["/api/reportes/", "/api/preguntas/", "/api/simulacros/", "/api/resultados/"]:
            self.assertEqual(self.client.get(url).status_code, 401, url)

    def test_salud(self):
        r = self.client.get("/api/health/")
        self.assertEqual(r.status_code, 200)
        self.assertEqual(r.data["base_de_datos"], "conectada")

    def test_swagger_y_esquema(self):
        self.assertEqual(self.client.get("/api/docs/").status_code, 200)
        self.assertEqual(self.client.get("/api/schema/").status_code, 200)


class PermisosTests(Base):
    def test_estudiante_no_ve_preguntas_ni_reportes(self):
        self.como_estudiante()
        self.assertEqual(self.client.get("/api/preguntas/").status_code, 403)
        self.assertEqual(self.client.get("/api/reportes/").status_code, 403)
        self.assertEqual(self.client.patch("/api/preguntas/1/", {"enunciado": "x"}, format="json").status_code, 403)

    def test_docente_no_administra_usuarios(self):
        self.como_docente()
        self.assertEqual(self.client.get("/api/usuarios/").status_code, 403)

    def test_estudiante_solo_ve_sus_resultados(self):
        yo = self.como_estudiante()["usuario"]["nombre"]
        r = self.client.get("/api/resultados/?tamano=200")
        self.assertEqual(r.status_code, 200)
        self.assertTrue(r.data["results"])
        self.assertTrue(all(x["estudiante"] == yo for x in r.data["results"]))

    def test_estudiante_no_abre_intento_ajeno(self):
        otro = Intento.objects.exclude(estudiante__correo="estudiante@uniputumayo.edu.co").first()
        self.como_estudiante()
        self.assertEqual(self.client.get(f"/api/intentos/{otro.pk}/").status_code, 404)
        self.assertEqual(self.client.post(f"/api/intentos/{otro.pk}/finalizar/").status_code, 404)

    def test_docente_no_presenta_simulacros(self):
        self.como_docente()
        c = Cuestionario.objects.get(codigo="TYT-2026-RC1")
        self.assertEqual(self.client.post("/api/intentos/", {"id_cuestionario": c.pk}, format="json").status_code, 403)


class SimulacroTests(Base):
    def test_flujo_completo_y_calificacion(self):
        self.como_estudiante()
        lista = self.client.get("/api/simulacros/").data["results"]
        codigos = {s["codigo"] for s in lista}
        self.assertIn("TYT-2026-RC1", codigos)
        self.assertNotIn("TYT-2026-CC1", codigos)  # borrador no visible

        c = Cuestionario.objects.get(codigo="TYT-2026-RC1")
        r = self.client.post("/api/intentos/", {"id_cuestionario": c.pk}, format="json")
        self.assertEqual(r.status_code, 201, r.content)
        intento = r.data
        self.assertNotIn("id_opcion_correcta", str(intento["preguntas"]))  # no revela respuestas
        self.assertGreater(intento["segundos_restantes"], 0)

        # Repetir POST devuelve el mismo intento en curso
        r2 = self.client.post("/api/intentos/", {"id_cuestionario": c.pk}, format="json")
        self.assertEqual(r2.status_code, 200)
        self.assertEqual(r2.data["id_intento"], intento["id_intento"])

        # Responde bien las 4 primeras y deja el resto sin responder
        preguntas = intento["preguntas"]
        for p in preguntas[:4]:
            correcta = OpcionRespuesta.objects.get(pregunta_id=p["id_pregunta"], es_correcta=True)
            r = self.client.post(f"/api/intentos/{intento['id_intento']}/responder/",
                                 {"id_pregunta": p["id_pregunta"], "id_opcion": correcta.pk}, format="json")
            self.assertEqual(r.status_code, 200, r.content)
        r = self.client.post(f"/api/intentos/{intento['id_intento']}/finalizar/")
        self.assertEqual(r.status_code, 200)
        total = len(preguntas)
        esperado = (Decimal(4) / Decimal(total) * c.calificacion_maxima).quantize(Decimal("0.01"))
        self.assertEqual(Decimal(r.data["calificacion"]), esperado)
        self.assertEqual(r.data["aprobado"], esperado >= c.calificacion_aprobacion)
        self.assertIn("id_opcion_correcta", r.data["preguntas"][0])  # revisión habilitada

        # No se puede responder después de finalizar
        r = self.client.post(f"/api/intentos/{intento['id_intento']}/responder/",
                             {"id_pregunta": preguntas[5]["id_pregunta"], "id_opcion": None}, format="json")
        self.assertEqual(r.status_code, 400)

    def test_fuera_de_tiempo_se_cierra(self):
        self.como_estudiante()
        c = Cuestionario.objects.get(codigo="TYT-2026-LC1")
        r = self.client.post("/api/intentos/", {"id_cuestionario": c.pk}, format="json")
        intento = Intento.objects.get(pk=r.data["id_intento"])
        intento.fecha_inicio = timezone.now() - timezone.timedelta(minutes=c.tiempo_limite_minutos + 1)
        intento.save()
        p = r.data["preguntas"][0]
        r = self.client.post(f"/api/intentos/{intento.pk}/responder/",
                             {"id_pregunta": p["id_pregunta"], "id_opcion": p["opciones"][0]["id_opcion"]}, format="json")
        self.assertEqual(r.status_code, 400)
        intento.refresh_from_db()
        self.assertEqual(intento.estado, Intento.Estado.CERRADO_POR_TIEMPO)

    def test_limite_de_intentos(self):
        self.como_estudiante("andres.quinones@uniputumayo.edu.co")
        c = Cuestionario.objects.get(codigo="TYT-2026-LC1")  # 2 intentos permitidos
        usados = Intento.objects.filter(cuestionario=c, estudiante__correo="andres.quinones@uniputumayo.edu.co").count()
        for _ in range(c.intentos_permitidos - usados):
            r = self.client.post("/api/intentos/", {"id_cuestionario": c.pk}, format="json")
            self.client.post(f"/api/intentos/{r.data['id_intento']}/finalizar/")
        r = self.client.post("/api/intentos/", {"id_cuestionario": c.pk}, format="json")
        self.assertEqual(r.status_code, 400)

    def test_no_cambiar_preguntas_con_intentos(self):
        self.como_docente()
        c = Cuestionario.objects.get(codigo="TYT-2026-RC1")
        r = self.client.put(f"/api/simulacros/{c.pk}/preguntas/", {"preguntas": [{"id_pregunta": 1}]}, format="json")
        self.assertEqual(r.status_code, 409)


class PreguntaTests(Base):
    def test_crear_y_editar_pregunta(self):
        self.como_docente()
        cat = Pregunta.objects.first().categoria_id
        datos = {
            "id_categoria": cat, "tipo": "MULTIPLE", "enunciado": "Pregunta creada en la prueba automática", "puntaje": "1.00",
            "opciones": [{"letra": "A", "texto_opcion": "Uno", "es_correcta": False}, {"letra": "B", "texto_opcion": "Dos", "es_correcta": True}],
        }
        r = self.client.post("/api/preguntas/", datos, format="json")
        self.assertEqual(r.status_code, 201, r.content)
        pid = r.data["id_pregunta"]
        self.assertEqual(self.client.post("/api/preguntas/", datos, format="json").status_code, 400)  # duplicada
        r = self.client.patch(f"/api/preguntas/{pid}/", {"enunciado": "Pregunta editada en la prueba"}, format="json")
        self.assertEqual(r.status_code, 200)
        self.assertEqual(Pregunta.objects.get(pk=pid).enunciado, "Pregunta editada en la prueba")
        self.assertEqual(self.client.delete(f"/api/preguntas/{pid}/").status_code, 204)

    def test_validaciones_de_opciones(self):
        self.como_docente()
        cat = Pregunta.objects.first().categoria_id
        base = {"id_categoria": cat, "tipo": "VERDADERO_FALSO", "enunciado": "Validación VF", "puntaje": "1"}
        tres = [{"letra": l, "texto_opcion": l, "es_correcta": l == "A"} for l in "ABC"]
        self.assertEqual(self.client.post("/api/preguntas/", {**base, "opciones": tres}, format="json").status_code, 400)
        dos_correctas = [{"letra": "A", "texto_opcion": "V", "es_correcta": True}, {"letra": "B", "texto_opcion": "F", "es_correcta": True}]
        self.assertEqual(self.client.post("/api/preguntas/", {**base, "opciones": dos_correctas}, format="json").status_code, 400)

    def test_pregunta_con_respuestas_esta_protegida(self):
        self.como_docente()
        p = Pregunta.objects.filter(respuestas__opcion_seleccionada__isnull=False).distinct().first()
        ids_antes = set(p.opciones.values_list("id_opcion", flat=True))
        opciones = [{"letra": o.letra, "texto_opcion": o.texto_opcion + " (editada)", "es_correcta": o.es_correcta} for o in p.opciones.all()]
        r = self.client.patch(f"/api/preguntas/{p.pk}/", {"opciones": opciones}, format="json")
        self.assertEqual(r.status_code, 200, r.content)
        self.assertEqual(ids_antes, set(p.opciones.values_list("id_opcion", flat=True)))  # no se recrearon
        # Cambiar la correcta no se permite
        cambiada = [{**o, "es_correcta": not o["es_correcta"]} for o in opciones]
        if sum(o["es_correcta"] for o in cambiada) != 1:
            cambiada = [{**o, "es_correcta": o["letra"] == ("B" if opciones[0]["es_correcta"] else "A")} for o in opciones]
        self.assertEqual(self.client.patch(f"/api/preguntas/{p.pk}/", {"opciones": cambiada}, format="json").status_code, 400)
        # Eliminarla devuelve 409
        self.assertEqual(self.client.delete(f"/api/preguntas/{p.pk}/").status_code, 409)


class ReporteTests(Base):
    def test_filtros_cambian_resultados(self):
        self.como_admin()
        todos = self.client.get("/api/reportes/").data
        periodo = PeriodoAcademico.objects.get(nombre="2026-2")
        curso = Curso.objects.get(periodo=periodo, nombre="Sexto A")
        filtrado = self.client.get(f"/api/reportes/?anio=2026&periodo={periodo.pk}&curso={curso.pk}").data
        self.assertLess(filtrado["total"], todos["total"])
        self.assertTrue(all(r["curso"] == "Sexto A" for r in filtrado["resultados"]))
        cat = Pregunta.objects.get(enunciado__startswith="Choose the correct option: She").categoria_id
        eje = self.client.get(f"/api/reportes/?anio=2026&periodo={periodo.pk}&curso={curso.pk}&categoria={cat}").data
        self.assertLessEqual(eje["total"], filtrado["total"])

    def test_filtros_incoherentes_400(self):
        self.como_admin()
        p1 = PeriodoAcademico.objects.get(nombre="2026-1")
        curso = Curso.objects.get(periodo__nombre="2026-2", nombre="Sexto A")
        self.assertEqual(self.client.get(f"/api/reportes/?periodo={p1.pk}&curso={curso.pk}").status_code, 400)
        self.assertEqual(self.client.get(f"/api/reportes/?anio=2025&periodo={p1.pk}").status_code, 400)

    def test_consultas_auxiliares(self):
        self.como_docente()
        for url in ["/api/reportes/por-periodo/", "/api/reportes/por-curso/", "/api/reportes/por-eje/",
                    "/api/reportes/preguntas-dificiles/", "/api/reportes/opciones/"]:
            self.assertEqual(self.client.get(url).status_code, 200, url)
        est = Usuario.objects.get(correo="estudiante@uniputumayo.edu.co")
        r = self.client.get(f"/api/reportes/historial/?estudiante={est.pk}")
        self.assertEqual(r.status_code, 200)
        self.assertTrue(r.data["intentos"])

    def test_excel(self):
        self.como_docente()
        est = Usuario.objects.get(correo="estudiante@uniputumayo.edu.co")
        for tipo, extra in [("consolidado", ""), ("eje", ""), ("historial", f"?estudiante={est.pk}")]:
            r = self.client.get(f"/api/reportes/{tipo}/excel/{extra}")
            self.assertEqual(r.status_code, 200, tipo)
            libro = openpyxl.load_workbook(BytesIO(r.content))
            self.assertGreater(libro.active.max_row, 6)


class ImportacionTests(Base):
    def test_validar_plantilla_del_proyecto(self):
        self.como_docente()
        with open(AQUI / "plantilla_importacion_saber_tyt.xlsx", "rb") as f:
            r = self.client.post("/api/importaciones/validar/", {"archivo": f}, format="multipart")
        self.assertEqual(r.status_code, 200, r.content)
        estados = {x["fila"]: x["estado"] for x in r.data["filas"]}
        self.assertEqual(estados[5], "ERROR")  # respuesta_correcta vacía
        self.assertEqual(estados[6], "ERROR")  # tipo OPCIONAL
        self.assertEqual(estados[2], "VALIDA")

    def test_confirmar_preguntas_ejemplo(self):
        self.como_docente()
        c = Cuestionario.objects.get(codigo="TYT-2026-CC1")
        with open(AQUI / "preguntas_ejemplo.xlsx", "rb") as f:
            r = self.client.post("/api/importaciones/confirmar/", {"archivo": f, "id_cuestionario": c.pk}, format="multipart")
        self.assertEqual(r.status_code, 201, r.content)
        # Las 15 ya existen en el banco (seed) → todas duplicadas
        self.assertEqual(r.data["filas_duplicadas"], 15)
