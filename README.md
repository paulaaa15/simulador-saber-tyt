# Simulador Saber TyT — UniPutumayo

Proyecto integrador de **Electiva Profesional III – Frameworks** (Ingeniería de Sistemas).
Simulador de las Pruebas Saber TyT con API REST documentada en Swagger, base de datos MariaDB/MySQL en la nube y despliegue con URL pública HTTPS.

**Autora:** Paula Ayala

| Parte | Tecnología |
|---|---|
| Backend | Django 5.2 · Django REST Framework · drf-spectacular (Swagger/OpenAPI) · JWT (simplejwt) |
| Base de datos | MariaDB/MySQL (`django.db.backends.mysql` + PyMySQL, conexión TLS) |
| Frontend | React 19 + TypeScript · Vite · Tailwind CSS · React Three Fiber (3D) · TanStack Query · Recharts · Motion |
| Despliegue | GitHub + Vercel (alternativa justificada: Render, archivo `render.yaml`) |

---

## 1. Estructura

```
simulador-saber-tyt/
├── api/index.py          Punto de entrada de Vercel (expone la app WSGI de Django)
├── backend/              Proyecto Django
│   ├── config/           settings.py (variables de entorno), urls.py, manejo de errores
│   ├── cuentas/          Roles, permisos, usuarios, perfiles, configuración, login JWT, seed_demo
│   ├── academico/        Períodos, cursos y matrículas (para filtrar por año/curso)
│   ├── banco/            Categorías (ejes), preguntas, opciones, importación desde Excel
│   ├── evaluaciones/     Simulacros, intentos, respuestas y calificación (services.py)
│   ├── reportes/         Consultas con filtros, indicadores y exportación a Excel
│   ├── tests/            24 pruebas automáticas de la API
│   └── staticfiles/      Estáticos del admin y de DRF (generados con collectstatic)
├── frontend/             Aplicación React
├── docs/                 Modelo de datos original (SQL)
├── requirements.txt      Dependencias de Python
├── vercel.json           Build del frontend, función Python y rutas
├── render.yaml           Alternativa de despliegue
└── .env.example          Variables de entorno (sin secretos)
```

El modelo de datos conserva **las tablas y columnas del archivo `docs/modelo_datos_original.sql`**: roles, permisos, rol_permiso, usuarios, perfiles, configuracion_sistema, categorias, preguntas, opciones_respuesta, cuestionarios, cuestionario_preguntas, importaciones, importacion_detalle, intentos y respuestas_intento. Solo se agregaron `periodos_academicos`, `cursos`, `matriculas`, la columna `intentos.id_curso` y la columna opcional `preguntas.competencia`, porque los reportes deben filtrar por año, curso y eje.

---

## 2. Cuentas de prueba (datos ficticios)

| Rol | Correo | Contraseña |
|---|---|---|
| Administrador | admin@uniputumayo.edu.co | `Admin123*` |
| Docente | docente@uniputumayo.edu.co | `Docente123*` |
| Estudiante | estudiante@uniputumayo.edu.co | `Estudiante123*` |

---

## 3. Ejecutar en el computador

Requisitos: Python 3.12 o superior, Node.js 20.19 o superior y MariaDB/MySQL (XAMPP, Laragon o MariaDB).

```bash
# 1) Base de datos local (en HeidiSQL, phpMyAdmin o la consola de MariaDB)
CREATE DATABASE simulador_tyt CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

# 2) Backend
python -m venv venv
venv\Scripts\Activate.ps1          # Windows (PowerShell)   |  source venv/bin/activate  (Mac/Linux)
pip install -r requirements.txt
copy .env.example backend\.env     # y edite backend\.env: DEBUG=true, DB_SSL=false, datos de su MariaDB local
cd backend
python manage.py migrate
python manage.py seed_demo         # carga los datos ficticios (se puede repetir sin duplicar)
python manage.py runserver         # http://127.0.0.1:8000/api/docs/

# 3) Frontend (en otra terminal)
cd frontend
npm install
npm run dev                        # http://localhost:5173  (envía /api a Django)
```

Pruebas automáticas: `cd backend && python manage.py test tests`

---

## 4. API REST y Swagger

* Documentación interactiva: **`/api/docs/`** · Esquema OpenAPI: **`/api/schema/`** · ReDoc: `/api/redoc/`
* Autenticación: `POST /api/auth/login/` → copie `access` → botón **Authorize** → pegue el token.

| Operación exigida por la guía | Ruta | Permiso |
|---|---|---|
| Listar simulacros disponibles | `GET /api/simulacros/` | cuestionarios.ver / presentar |
| Consultar preguntas autorizadas | `GET /api/preguntas/` | banco.ver (el estudiante recibe 403) |
| Registrar un intento | `POST /api/intentos/` | cuestionarios.presentar (solo estudiantes) |
| Consultar resultados permitidos | `GET /api/resultados/` | resultados.ver (estudiante: solo los suyos) |
| Filtrar por año, curso y eje | `GET /api/reportes/?anio=&periodo=&curso=&categoria=` | reportes.ver |
| Actualizar una pregunta autorizada | `PATCH /api/preguntas/{id}/` | banco.editar |

Otras rutas: responder y finalizar intentos (`/api/intentos/{id}/responder/`, `/finalizar/`), CRUD de preguntas, categorías, simulacros, usuarios, períodos, cursos y matrículas, roles y permisos, importación desde Excel, reportes por período, curso, eje, historial y preguntas difíciles, exportación a Excel (`/api/reportes/{consolidado|eje|historial}/excel/`) y **`/api/health/`**, que comprueba la base con `SELECT 1` e informa si la conexión usa TLS.

Códigos: 200/201 éxito · 400 validación o filtros incoherentes · 401 sin token · 403 rol sin permiso · 404 no existe o no le pertenece · 409 registro en uso.

---

## 5. Despliegue paso a paso

### 5.1 Base de datos en la nube: MariaDB Cloud (plan gratuito)

1. Cree una cuenta en <https://mariadb.com/products/cloud/> y luego una base de datos **Serverless** (plan gratuito Foundation).
2. En la configuración de seguridad o lista de IP permitidas, agregue **`0.0.0.0/0`**, porque Vercel no tiene una IP fija. Si el proveedor ofrece un certificado CA propio para TLS, descárguelo y guárdelo en `certs/ca.pem` (es público, no es secreto).
3. Copie de la pantalla **Connect** el host, el puerto, el usuario y la contraseña.
4. Cree la base de datos: `CREATE DATABASE simulador_tyt CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;`

> Aiven dejó de permitir bases MySQL gratuitas nuevas desde el 6 de noviembre de 2026. Por eso se usa MariaDB Cloud. La guía no permite PostgreSQL ni Supabase.

### 5.2 Copia de seguridad local y carga en la nube

```bash
# Respaldo de la base local (evidencia de la guía)
mysqldump -u root -p --single-transaction simulador_tyt > respaldo_simulador_tyt.sql
#   (o en phpMyAdmin/HeidiSQL: Exportar → SQL)

# Opción A — importar el respaldo en la nube
mariadb -h HOST -P PUERTO -u USUARIO -p --ssl simulador_tyt < respaldo_simulador_tyt.sql

# Opción B — crear las tablas en la nube con Django (sin duplicar registros)
#   Ponga en backend/.env los datos de la nube con DB_SSL=true y ejecute:
python manage.py migrate
python manage.py seed_demo
```

Compruebe la conexión desde Django: `python manage.py shell -c "from django.db import connection; c=connection.cursor(); c.execute('SELECT 1'); print(c.fetchone())"`

El archivo `.sql` no se sube a GitHub: `.gitignore` lo excluye.

### 5.3 GitHub

```bash
git init
git add .
git commit -m "Simulador Saber TyT: API REST, Swagger, React y despliegue"
git branch -M main
git remote add origin https://github.com/USUARIO/simulador-saber-tyt.git
git push -u origin main
```

Antes de hacer `push`, revise con `git status` que **no** aparezcan `.env`, `venv/`, `node_modules/` ni archivos `.sql`. Después invite al docente como colaborador en Settings → Collaborators.

### 5.4 Vercel

1. En <https://vercel.com/new> importe el repositorio. En *Framework Preset* elija **Other**. No cambie el *Root Directory* ni los comandos, porque `vercel.json` ya los define.
2. En **Settings → Environment Variables** registre:

| Variable | Valor |
|---|---|
| `SECRET_KEY` | una clave larga y aleatoria |
| `DEBUG` | `false` |
| `ALLOWED_HOSTS` | `.vercel.app` |
| `CSRF_TRUSTED_ORIGINS` | `https://SU-PROYECTO.vercel.app` |
| `DB_NAME`, `DB_USER`, `DB_PASSWORD`, `DB_HOST`, `DB_PORT` | datos de MariaDB Cloud |
| `DB_SSL` | `true` |
| `DB_SSL_CA` | `certs/ca.pem` (solo si el proveedor exige su propio CA) |

3. Pulse **Deploy**. Cuando termine, abra:
   * `https://SU-PROYECTO.vercel.app/` para la aplicación,
   * `/api/health/`, que debe mostrar `"base_de_datos": "conectada"` y `"tls": true`,
   * `/api/docs/` para Swagger,
   * `/admin/` para el admin de Django.
4. Si algo falla, revise el error en **Deployments → (el despliegue) → Logs**.

Las migraciones se ejecutan desde el computador contra la base de la nube (paso 5.2), no en Vercel.

### 5.5 Alternativa justificada: Render

Use Render solo si Vercel no logra conectarse a la base. Cree un *Blueprint* con el archivo `render.yaml` y complete las variables. En Render, Django entrega también el frontend compilado.

---

## 6. Guion de la demostración (sábado 28 de noviembre, 9:00 a. m.)

1. Abrir la URL pública desde otro equipo, entrar como **administrador** (Usuarios, Roles y permisos) y como **estudiante** (no ve el banco de preguntas ni los reportes).
2. Como **docente**, en Banco de preguntas: **crear** una pregunta y luego **editarla**. Verificar ambos cambios en MariaDB:
   `SELECT id_pregunta, enunciado FROM preguntas ORDER BY id_pregunta DESC LIMIT 3;`
3. **Eliminar** un registro de prueba que no esté relacionado: la pregunta recién creada, o un período o curso nuevo. Verificar en MariaDB que ya no está.
4. Como **estudiante**: presentar un simulacro, ver el temporizador, responder, finalizar y revisar la nota. Comprobar en MariaDB:
   `SELECT id_intento, calificacion, aprobado, estado FROM intentos ORDER BY id_intento DESC LIMIT 1;`
5. Como **docente**, en Consultas y reportes: filtrar por año, período, curso y eje y comparar con MariaDB:
   ```sql
   SELECT COUNT(*), ROUND(AVG(i.calificacion), 2)
   FROM intentos i JOIN cursos c ON c.id_curso = i.id_curso JOIN periodos_academicos p ON p.id_periodo = c.id_periodo
   WHERE p.anio = 2026 AND p.nombre = '2026-2' AND c.nombre = 'Sexto A' AND i.estado <> 'EN_CURSO';
   ```
6. En **Swagger**: `POST /api/auth/login/` → Authorize → `GET /api/simulacros/` y `POST /api/intentos/` con el token del estudiante. Luego, con el mismo token, `GET /api/preguntas/` debe responder **403**, y sin token debe responder **401**.

### Tabla de pruebas de extremo a extremo (para el informe)

| # | Operación en Django | Resultado esperado | Resultado obtenido | Registro verificado en MariaDB | Evidencia |
|---|---|---|---|---|---|
| 1 | Iniciar sesión como administrador y como estudiante | Menú y permisos distintos por rol | | `usuarios.ultimo_acceso` | Figura |
| 2 | Crear pregunta | 201 y aparece en el banco | | `preguntas`, `opciones_respuesta` | Figura |
| 3 | Editar pregunta | 200 y texto actualizado | | `preguntas.enunciado` | Figura |
| 4 | Eliminar registro de prueba | 204 y desaparece | | `SELECT` sin resultados | Figura |
| 5 | Presentar simulacro (temporizador) | Intento EN_CURSO con tiempo restante | | `intentos.estado` | Figura |
| 6 | Finalizar simulacro | Nota = obtenido ÷ total × máxima | | `intentos.calificacion`, `aprobado` | Figura |
| 7 | Filtros por año, curso y eje | Indicadores iguales a la consulta SQL | | `SELECT COUNT/AVG` | Figura |
| 8 | GET/POST en Swagger con token | 200/201 | | `intentos` nuevo | Figura |
| 9 | Acceso sin permiso | 403 (y 401 sin token) | | — | Figura |
| 10 | Persistencia después de un nuevo despliegue | Los datos siguen | | Mismo `SELECT` | Figura |
