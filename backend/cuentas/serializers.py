from django.contrib.auth import authenticate
from django.contrib.auth.password_validation import validate_password
from rest_framework import serializers
from rest_framework_simplejwt.tokens import RefreshToken

from .models import ConfiguracionSistema, Perfil, Permiso, Rol, Usuario


class PermisoSerializer(serializers.ModelSerializer):
    class Meta:
        model = Permiso
        fields = ["id_permiso", "modulo", "accion", "alcance"]


class RolSerializer(serializers.ModelSerializer):
    permisos = PermisoSerializer(many=True, read_only=True)
    total_usuarios = serializers.IntegerField(source="usuarios.count", read_only=True)

    class Meta:
        model = Rol
        fields = ["id_rol", "nombre", "descripcion", "activo", "permisos", "total_usuarios"]


class AsignarPermisosSerializer(serializers.Serializer):
    permisos = serializers.PrimaryKeyRelatedField(queryset=Permiso.objects.all(), many=True)


class PerfilSerializer(serializers.ModelSerializer):
    class Meta:
        model = Perfil
        fields = ["telefono", "programa", "foto_ruta"]


class UsuarioResumenSerializer(serializers.ModelSerializer):
    class Meta:
        model = Usuario
        fields = ["id_usuario", "nombre", "correo", "codigo"]


class MeSerializer(serializers.ModelSerializer):
    rol = serializers.CharField(source="rol.nombre", read_only=True)
    permisos = serializers.SerializerMethodField()
    perfil = PerfilSerializer(required=False)
    iniciales = serializers.CharField(read_only=True)

    class Meta:
        model = Usuario
        fields = ["id_usuario", "nombre", "correo", "codigo", "rol", "estado", "iniciales", "permisos", "perfil", "last_login"]
        read_only_fields = ["id_usuario", "correo", "codigo", "estado", "last_login"]

    def get_permisos(self, obj) -> list[str]:
        return obj.lista_permisos()

    def update(self, instance, validated_data):
        perfil_data = validated_data.pop("perfil", None)
        instance = super().update(instance, validated_data)
        if perfil_data is not None:
            perfil, _ = Perfil.objects.get_or_create(usuario=instance)
            for k, v in perfil_data.items():
                setattr(perfil, k, v)
            perfil.save()
        return instance


class LoginSerializer(serializers.Serializer):
    correo = serializers.EmailField()
    password = serializers.CharField(write_only=True, style={"input_type": "password"})

    def validate(self, attrs):
        correo = attrs["correo"].lower().strip()
        usuario = Usuario.objects.filter(correo=correo).select_related("rol").first()
        if usuario and usuario.check_password(attrs["password"]) and not usuario.is_active:
            raise serializers.ValidationError({"detail": "La cuenta está inactiva. Comuníquese con el administrador."})
        usuario = authenticate(self.context.get("request"), correo=correo, password=attrs["password"])
        if not usuario:
            raise serializers.ValidationError({"detail": "Correo o contraseña incorrectos."})
        attrs["usuario"] = usuario
        return attrs

    def tokens(self):
        usuario = self.validated_data["usuario"]
        refresh = RefreshToken.for_user(usuario)
        return {"access": str(refresh.access_token), "refresh": str(refresh)}


class LoginRespuestaSerializer(serializers.Serializer):
    access = serializers.CharField()
    refresh = serializers.CharField()
    usuario = MeSerializer()


class CambiarClaveSerializer(serializers.Serializer):
    actual = serializers.CharField(write_only=True)
    nueva = serializers.CharField(write_only=True)

    def validate_actual(self, valor):
        if not self.context["request"].user.check_password(valor):
            raise serializers.ValidationError("La contraseña actual no es correcta.")
        return valor

    def validate_nueva(self, valor):
        validate_password(valor, self.context["request"].user)
        return valor


class UsuarioSerializer(serializers.ModelSerializer):
    rol = serializers.SlugRelatedField(slug_field="nombre", queryset=Rol.objects.all())
    password = serializers.CharField(write_only=True, required=False, min_length=6, style={"input_type": "password"})
    perfil = PerfilSerializer(required=False)

    class Meta:
        model = Usuario
        fields = ["id_usuario", "nombre", "correo", "codigo", "rol", "estado", "password", "perfil", "last_login", "creado_en"]
        read_only_fields = ["id_usuario", "last_login", "creado_en"]

    def validate_correo(self, valor):
        return valor.lower().strip()

    def validate(self, attrs):
        if self.instance is None and not attrs.get("password"):
            raise serializers.ValidationError({"password": "La contraseña es obligatoria al crear el usuario."})
        return attrs

    def create(self, validated_data):
        perfil = validated_data.pop("perfil", {}) or {}
        password = validated_data.pop("password")
        usuario = Usuario(**validated_data)
        usuario.set_password(password)
        usuario.save()
        Perfil.objects.create(usuario=usuario, **perfil)
        return usuario

    def update(self, instance, validated_data):
        perfil = validated_data.pop("perfil", None)
        password = validated_data.pop("password", None)
        for k, v in validated_data.items():
            setattr(instance, k, v)
        if password:
            instance.set_password(password)
        instance.save()
        if perfil is not None:
            obj, _ = Perfil.objects.get_or_create(usuario=instance)
            for k, v in perfil.items():
                setattr(obj, k, v)
            obj.save()
        return instance


class ConfiguracionSerializer(serializers.ModelSerializer):
    class Meta:
        model = ConfiguracionSistema
        fields = ["nombre_sistema", "institucion", "logo_ruta", "zona_horaria", "correo_contacto", "telefono_ayuda"]
