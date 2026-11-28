"""Seguridad: roles, permisos, usuarios, perfiles y configuración general.

Las tablas y columnas conservan los nombres del modelo de datos del proyecto
(datos/simulador_tyt_modelo_mejorado.sql).
"""
from django.contrib.auth.base_user import AbstractBaseUser, BaseUserManager
from django.db import models
from django.utils import timezone


class Rol(models.Model):
    ADMINISTRADOR = "Administrador"
    DOCENTE = "Docente"
    ESTUDIANTE = "Estudiante"

    id_rol = models.AutoField(primary_key=True)
    nombre = models.CharField(max_length=40, unique=True)
    descripcion = models.CharField(max_length=255)
    activo = models.BooleanField(default=True)
    permisos = models.ManyToManyField("Permiso", through="RolPermiso", related_name="roles")

    class Meta:
        db_table = "roles"
        ordering = ["id_rol"]
        verbose_name_plural = "roles"

    def __str__(self):
        return self.nombre


class Permiso(models.Model):
    class Alcance(models.TextChoices):
        TODOS = "TODOS", "Todos"
        A_SU_CARGO = "A_SU_CARGO", "A su cargo"
        PROPIOS = "PROPIOS", "Propios"

    id_permiso = models.AutoField(primary_key=True)
    modulo = models.CharField(max_length=40)
    accion = models.CharField(max_length=40)
    alcance = models.CharField(max_length=10, choices=Alcance.choices, default=Alcance.TODOS)

    class Meta:
        db_table = "permisos"
        ordering = ["modulo", "accion"]
        constraints = [models.UniqueConstraint(fields=["modulo", "accion", "alcance"], name="uq_permiso")]

    def __str__(self):
        return f"{self.modulo}.{self.accion} ({self.alcance})"


class RolPermiso(models.Model):
    # Django necesita una clave propia; (rol, permiso) sigue siendo único como en el modelo SQL.
    id_rol_permiso = models.AutoField(primary_key=True)
    rol = models.ForeignKey(Rol, on_delete=models.CASCADE, db_column="id_rol")
    permiso = models.ForeignKey(Permiso, on_delete=models.CASCADE, db_column="id_permiso")

    class Meta:
        db_table = "rol_permiso"
        constraints = [models.UniqueConstraint(fields=["rol", "permiso"], name="uq_rol_permiso")]


class UsuarioManager(BaseUserManager):
    use_in_migrations = True

    def create_user(self, correo, nombre, codigo, rol, password=None, **extra):
        if not correo:
            raise ValueError("El correo es obligatorio")
        usuario = self.model(correo=self.normalize_email(correo).lower(), nombre=nombre, codigo=codigo, rol=rol, **extra)
        usuario.set_password(password)
        usuario.save(using=self._db)
        return usuario

    def create_superuser(self, correo, nombre="Administrador", codigo="ADMIN", password=None, **extra):
        rol, _ = Rol.objects.get_or_create(
            nombre=Rol.ADMINISTRADOR,
            defaults={"descripcion": "Gestiona usuarios, roles, permisos y configuración general"},
        )
        return self.create_user(correo, nombre, codigo, rol, password, **extra)


class Usuario(AbstractBaseUser):
    class Estado(models.TextChoices):
        ACTIVO = "ACTIVO", "Activo"
        INACTIVO = "INACTIVO", "Inactivo"

    id_usuario = models.AutoField(primary_key=True)
    rol = models.ForeignKey(Rol, on_delete=models.PROTECT, db_column="id_rol", related_name="usuarios")
    codigo = models.CharField(max_length=20, unique=True, help_text="Código institucional")
    nombre = models.CharField(max_length=120)
    correo = models.EmailField(max_length=150, unique=True)
    password = models.CharField("contraseña", max_length=255, db_column="contrasena_hash")
    estado = models.CharField(max_length=8, choices=Estado.choices, default=Estado.ACTIVO)
    last_login = models.DateTimeField("último acceso", null=True, blank=True, db_column="ultimo_acceso")
    creado_en = models.DateTimeField(default=timezone.now)

    objects = UsuarioManager()

    USERNAME_FIELD = "correo"
    EMAIL_FIELD = "correo"
    REQUIRED_FIELDS = ["nombre", "codigo"]

    class Meta:
        db_table = "usuarios"
        ordering = ["nombre"]

    def __str__(self):
        return f"{self.nombre} ({self.correo})"

    @property
    def is_active(self):
        return self.estado == self.Estado.ACTIVO

    @property
    def is_staff(self):
        return self.es_admin

    @property
    def is_superuser(self):
        return self.es_admin

    def has_perm(self, perm, obj=None):
        return self.is_active and self.es_admin

    def has_module_perms(self, app_label):
        return self.is_active and self.es_admin

    @property
    def es_admin(self):
        return self.rol.nombre == Rol.ADMINISTRADOR

    @property
    def es_docente(self):
        return self.rol.nombre == Rol.DOCENTE

    @property
    def es_estudiante(self):
        return self.rol.nombre == Rol.ESTUDIANTE

    def _mapa_permisos(self):
        if not hasattr(self, "_cache_permisos"):
            mapa = {}
            orden = {"PROPIOS": 0, "A_SU_CARGO": 1, "TODOS": 2}
            if self.rol.activo:
                for p in self.rol.permisos.all():
                    clave = f"{p.modulo}.{p.accion}"
                    if clave not in mapa or orden[p.alcance] > orden[mapa[clave]]:
                        mapa[clave] = p.alcance
            self._cache_permisos = mapa
        return self._cache_permisos

    def alcance(self, modulo, accion):
        """Devuelve TODOS, A_SU_CARGO, PROPIOS o None si no tiene el permiso."""
        return self._mapa_permisos().get(f"{modulo}.{accion}")

    def tiene_permiso(self, modulo, accion):
        return self.alcance(modulo, accion) is not None

    def lista_permisos(self):
        return sorted(f"{k}:{v}" for k, v in self._mapa_permisos().items())

    @property
    def iniciales(self):
        partes = [p for p in self.nombre.split() if p]
        return "".join(p[0] for p in partes[:2]).upper()


class Perfil(models.Model):
    usuario = models.OneToOneField(Usuario, primary_key=True, on_delete=models.CASCADE, db_column="id_usuario", related_name="perfil")
    foto_ruta = models.CharField(max_length=255, null=True, blank=True)
    telefono = models.CharField(max_length=30, null=True, blank=True)
    programa = models.CharField(max_length=100, null=True, blank=True)

    class Meta:
        db_table = "perfiles"
        verbose_name_plural = "perfiles"


class ConfiguracionSistema(models.Model):
    id_config = models.PositiveSmallIntegerField(primary_key=True, default=1)
    nombre_sistema = models.CharField(max_length=100, default="Simulador Saber TyT")
    institucion = models.CharField(max_length=150, default="Institución Universitaria del Putumayo")
    logo_ruta = models.CharField(max_length=255, null=True, blank=True)
    zona_horaria = models.CharField(max_length=50, default="America/Bogota")
    correo_contacto = models.EmailField(max_length=150, null=True, blank=True)
    telefono_ayuda = models.CharField(max_length=30, null=True, blank=True)

    class Meta:
        db_table = "configuracion_sistema"
        verbose_name = "configuración del sistema"
        verbose_name_plural = "configuración del sistema"
        constraints = [models.CheckConstraint(condition=models.Q(id_config=1), name="config_una_fila")]

    @classmethod
    def actual(cls):
        obj, _ = cls.objects.get_or_create(id_config=1)
        return obj
