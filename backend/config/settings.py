"""Configuración del Simulador Saber TyT.

Todo lo sensible se lee de variables de entorno (ver .env.example).
En local se puede usar un archivo .env en la carpeta backend/.
"""
import os
from datetime import timedelta
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent.parent


def _cargar_env(ruta: Path) -> None:
    """Lee un archivo .env sencillo (CLAVE=valor) sin dependencias externas."""
    if not ruta.exists():
        return
    for linea in ruta.read_text(encoding="utf-8").splitlines():
        linea = linea.strip()
        if not linea or linea.startswith("#") or "=" not in linea:
            continue
        clave, valor = linea.split("=", 1)
        os.environ.setdefault(clave.strip(), valor.strip().strip('"').strip("'"))


_cargar_env(BASE_DIR / ".env")
_cargar_env(BASE_DIR.parent / ".env")


def env(nombre, defecto=None):
    return os.environ.get(nombre, defecto)


def env_bool(nombre, defecto=False):
    valor = os.environ.get(nombre)
    if valor is None:
        return defecto
    return valor.strip().lower() in {"1", "true", "yes", "si", "sí", "on"}


def env_list(nombre, defecto=""):
    return [v.strip() for v in os.environ.get(nombre, defecto).split(",") if v.strip()]


DEBUG = env_bool("DEBUG", False)
SECRET_KEY = env("SECRET_KEY") or ("clave-solo-para-desarrollo-local" if DEBUG else None)
if not SECRET_KEY:
    raise RuntimeError("Falta la variable de entorno SECRET_KEY.")

ALLOWED_HOSTS = env_list("ALLOWED_HOSTS", "localhost,127.0.0.1,.vercel.app")
CSRF_TRUSTED_ORIGINS = env_list("CSRF_TRUSTED_ORIGINS", "")

INSTALLED_APPS = [
    "django.contrib.admin",
    "django.contrib.auth",
    "django.contrib.contenttypes",
    "django.contrib.sessions",
    "django.contrib.messages",
    "django.contrib.staticfiles",
    "rest_framework",
    "rest_framework_simplejwt",
    "drf_spectacular",
    "cuentas",
    "academico",
    "banco",
    "evaluaciones",
    "reportes",
]

MIDDLEWARE = [
    "django.middleware.security.SecurityMiddleware",
    "whitenoise.middleware.WhiteNoiseMiddleware",
    "django.contrib.sessions.middleware.SessionMiddleware",
    "django.middleware.common.CommonMiddleware",
    "django.middleware.csrf.CsrfViewMiddleware",
    "django.contrib.auth.middleware.AuthenticationMiddleware",
    "django.contrib.messages.middleware.MessageMiddleware",
    "django.middleware.clickjacking.XFrameOptionsMiddleware",
]

ROOT_URLCONF = "config.urls"

TEMPLATES = [
    {
        "BACKEND": "django.template.backends.django.DjangoTemplates",
        "DIRS": [BASE_DIR / "templates"],
        "APP_DIRS": True,
        "OPTIONS": {
            "context_processors": [
                "django.template.context_processors.request",
                "django.contrib.auth.context_processors.auth",
                "django.contrib.messages.context_processors.messages",
            ],
        },
    },
]

WSGI_APPLICATION = "config.wsgi.application"

# Base de datos: MariaDB/MySQL
DB_ENGINE = env("DB_ENGINE", "mysql")
if DB_ENGINE == "sqlite":
    # Solo para pruebas rápidas sin MariaDB. La entrega usa MariaDB/MySQL.
    DATABASES = {"default": {"ENGINE": "django.db.backends.sqlite3", "NAME": BASE_DIR / "db.sqlite3"}}
else:
    opciones = {
        "charset": "utf8mb4",
        "init_command": "SET sql_mode='STRICT_TRANS_TABLES'",
    }
    if env_bool("DB_SSL", False):
        import certifi

        ca = env("DB_SSL_CA")
        if ca and not os.path.isabs(ca):
            ca = str(BASE_DIR.parent / ca)
        opciones["ssl"] = {"ca": ca or certifi.where()}
    DATABASES = {
        "default": {
            "ENGINE": "django.db.backends.mysql",
            "NAME": env("DB_NAME", "simulador_tyt"),
            "USER": env("DB_USER", "root"),
            "PASSWORD": env("DB_PASSWORD", ""),
            "HOST": env("DB_HOST", "127.0.0.1"),
            "PORT": env("DB_PORT", "3306"),
            "OPTIONS": opciones,
            "CONN_MAX_AGE": int(env("DB_CONN_MAX_AGE", "0")),
            "TEST": {"NAME": env("DB_TEST_NAME", "test_simulador_tyt"), "CHARSET": "utf8mb4", "COLLATION": "utf8mb4_unicode_ci"},
        }
    }

AUTH_USER_MODEL = "cuentas.Usuario"

AUTH_PASSWORD_VALIDATORS = [
    {"NAME": "django.contrib.auth.password_validation.MinimumLengthValidator", "OPTIONS": {"min_length": 6}},
]

LANGUAGE_CODE = "es-co"
TIME_ZONE = "America/Bogota"
USE_I18N = True
USE_TZ = True

STATIC_URL = "/static/"
STATIC_ROOT = BASE_DIR / "staticfiles"

# Frontend React compilado (npm run build). En Vercel lo sirve Vercel; en Render o en
# local (un solo servidor) lo sirve Django con WhiteNoise.
FRONTEND_DIST = BASE_DIR.parent / "frontend" / "dist"
if FRONTEND_DIST.exists():
    WHITENOISE_ROOT = FRONTEND_DIST
STORAGES = {
    "default": {"BACKEND": "django.core.files.storage.FileSystemStorage"},
    "staticfiles": {"BACKEND": "whitenoise.storage.CompressedStaticFilesStorage"},
}
DEFAULT_AUTO_FIELD = "django.db.models.BigAutoField"

# API REST, JWT y Swagger
REST_FRAMEWORK = {
    "DEFAULT_AUTHENTICATION_CLASSES": [
        "rest_framework_simplejwt.authentication.JWTAuthentication",
        "rest_framework.authentication.SessionAuthentication",
    ],
    "DEFAULT_PERMISSION_CLASSES": ["rest_framework.permissions.IsAuthenticated"],
    "DEFAULT_SCHEMA_CLASS": "drf_spectacular.openapi.AutoSchema",
    "DEFAULT_PAGINATION_CLASS": "config.paginacion.Paginacion",
    "PAGE_SIZE": 10,
    "DEFAULT_RENDERER_CLASSES": ["rest_framework.renderers.JSONRenderer", "rest_framework.renderers.BrowsableAPIRenderer"],
    "EXCEPTION_HANDLER": "config.errores.manejador_errores",
}

SIMPLE_JWT = {
    "ACCESS_TOKEN_LIFETIME": timedelta(hours=2),
    "REFRESH_TOKEN_LIFETIME": timedelta(days=1),
    "USER_ID_FIELD": "id_usuario",
    "USER_ID_CLAIM": "id_usuario",
    "UPDATE_LAST_LOGIN": True,
}

SPECTACULAR_SETTINGS = {
    "TITLE": "API Simulador Saber TyT — UniPutumayo",
    "DESCRIPTION": (
        "Servicios REST del Simulador de las Pruebas Saber TyT.\n\n"
        "**Cómo probar:** use `POST /api/auth/login/` con una cuenta de prueba, copie el valor `access`, "
        "pulse **Authorize** y péguelo. Sin token la API responde 401; con un rol sin permiso, 403.\n\n"
        "Cuentas de prueba: admin@uniputumayo.edu.co / Admin123*, docente@uniputumayo.edu.co / Docente123*, "
        "estudiante@uniputumayo.edu.co / Estudiante123*"
    ),
    "VERSION": "1.0.0",
    "SERVE_INCLUDE_SCHEMA": False,
    "COMPONENT_SPLIT_REQUEST": True,
    "SCHEMA_PATH_PREFIX": r"/api/",
    "ENUM_NAME_OVERRIDES": {
        "EstadoUsuarioEnum": "cuentas.models.Usuario.Estado",
        "EstadoActivaInactivaEnum": "banco.models.Pregunta.Estado",
        "EstadoSimulacroEnum": "evaluaciones.models.Cuestionario.Estado",
        "EstadoIntentoEnum": "evaluaciones.models.Intento.Estado",
    },
    "SWAGGER_UI_SETTINGS": {"persistAuthorization": True, "displayRequestDuration": True, "filter": True},
    "TAGS": [
        {"name": "Autenticación", "description": "Inicio de sesión con JWT y perfil del usuario"},
        {"name": "Simulacros", "description": "Cuestionarios tipo Saber TyT"},
        {"name": "Preguntas", "description": "Banco de preguntas autorizadas"},
        {"name": "Intentos", "description": "Presentación de simulacros y calificación"},
        {"name": "Resultados", "description": "Resultados según el alcance del rol"},
        {"name": "Reportes", "description": "Consultas con filtros por año, período, curso y eje temático"},
        {"name": "Banco", "description": "Categorías (ejes temáticos) e importación desde Excel"},
        {"name": "Académico", "description": "Períodos, cursos y matrículas"},
        {"name": "Administración", "description": "Usuarios, roles, permisos y configuración"},
        {"name": "Sistema", "description": "Estado del servicio y de la base de datos"},
    ],
}

# Seguridad en producción (HTTPS lo pone Vercel/Render)
if not DEBUG:
    SECURE_PROXY_SSL_HEADER = ("HTTP_X_FORWARDED_PROTO", "https")
    SESSION_COOKIE_SECURE = True
    CSRF_COOKIE_SECURE = True
    SECURE_CONTENT_TYPE_NOSNIFF = True

LOGGING = {
    "version": 1,
    "disable_existing_loggers": False,
    "handlers": {"console": {"class": "logging.StreamHandler"}},
    "root": {"handlers": ["console"], "level": "WARNING"},
}
