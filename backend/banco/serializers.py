from django.db import transaction
from rest_framework import serializers

from .models import Categoria, OpcionRespuesta, Pregunta, hash_enunciado

LETRAS = "ABCD"


class CategoriaSerializer(serializers.ModelSerializer):
    total_preguntas = serializers.IntegerField(read_only=True, default=0)

    class Meta:
        model = Categoria
        fields = ["id_categoria", "nombre", "descripcion", "estado", "total_preguntas"]

    def validate_nombre(self, valor):
        valor = valor.strip()
        qs = Categoria.objects.filter(nombre__iexact=valor)
        if self.instance:
            qs = qs.exclude(pk=self.instance.pk)
        if qs.exists():
            raise serializers.ValidationError("Ya existe una categoría con ese nombre.")
        return valor


class OpcionSerializer(serializers.ModelSerializer):
    class Meta:
        model = OpcionRespuesta
        fields = ["id_opcion", "letra", "texto_opcion", "es_correcta"]
        read_only_fields = ["id_opcion"]


class OpcionEntradaSerializer(serializers.Serializer):
    letra = serializers.ChoiceField(choices=list(LETRAS))
    texto_opcion = serializers.CharField(max_length=500)
    es_correcta = serializers.BooleanField(default=False)


class PreguntaSerializer(serializers.ModelSerializer):
    """Pregunta con sus opciones. Al editar, las opciones se actualizan por letra (nunca se borran y recrean)."""

    opciones = OpcionEntradaSerializer(many=True, write_only=True, required=False)
    opciones_detalle = OpcionSerializer(source="opciones", many=True, read_only=True)
    id_categoria = serializers.PrimaryKeyRelatedField(source="categoria", queryset=Categoria.objects.all())
    categoria_nombre = serializers.CharField(source="categoria.nombre", read_only=True)
    creador_nombre = serializers.CharField(source="creador.nombre", read_only=True)
    tiene_respuestas = serializers.BooleanField(read_only=True)
    usada_en = serializers.SerializerMethodField()

    class Meta:
        model = Pregunta
        fields = [
            "id_pregunta", "id_categoria", "categoria_nombre", "tipo", "competencia", "texto_base", "enunciado",
            "retroalimentacion", "puntaje", "estado", "opciones", "opciones_detalle", "creador_nombre", "creado_en",
            "tiene_respuestas", "usada_en",
        ]
        read_only_fields = ["id_pregunta", "creado_en"]

    def get_usada_en(self, obj) -> list[str]:
        return [cp.cuestionario.codigo for cp in obj.en_cuestionarios.select_related("cuestionario")]

    def to_representation(self, instance):
        data = super().to_representation(instance)
        data["opciones"] = data.pop("opciones_detalle")
        return data

    def validate_puntaje(self, valor):
        if valor <= 0:
            raise serializers.ValidationError("El puntaje debe ser mayor que 0.")
        return valor

    def validate(self, attrs):
        instancia = self.instance
        tipo = attrs.get("tipo", getattr(instancia, "tipo", None))
        categoria = attrs.get("categoria", getattr(instancia, "categoria", None))
        enunciado = attrs.get("enunciado", getattr(instancia, "enunciado", None))
        opciones = attrs.get("opciones")

        if instancia is None and opciones is None:
            raise serializers.ValidationError({"opciones": "Debe enviar las opciones de respuesta."})
        if enunciado is not None and not enunciado.strip():
            raise serializers.ValidationError({"enunciado": "El enunciado es obligatorio."})

        # Duplicadas: mismo enunciado normalizado en la misma categoría.
        if enunciado and categoria:
            dup = Pregunta.objects.filter(categoria=categoria, hash_enunciado=hash_enunciado(enunciado))
            if instancia:
                dup = dup.exclude(pk=instancia.pk)
            if dup.exists():
                raise serializers.ValidationError({"enunciado": "Ya existe una pregunta igual en esta categoría."})

        if opciones is not None or (instancia and "tipo" in attrs):
            lista = opciones if opciones is not None else [
                {"letra": o.letra, "texto_opcion": o.texto_opcion, "es_correcta": o.es_correcta} for o in instancia.opciones.all()
            ]
            self._validar_opciones(tipo, lista)

        if instancia and instancia.tiene_respuestas:
            self._validar_protegida(instancia, attrs)
        return attrs

    def _validar_opciones(self, tipo, opciones):
        letras = [o["letra"] for o in opciones]
        if len(set(letras)) != len(letras):
            raise serializers.ValidationError({"opciones": "Hay letras repetidas."})
        if letras != list(LETRAS[: len(letras)]):
            raise serializers.ValidationError({"opciones": "Las letras deben ser consecutivas desde A (A, B, C, D)."})
        if any(not o["texto_opcion"].strip() for o in opciones):
            raise serializers.ValidationError({"opciones": "Todas las opciones deben tener texto."})
        if tipo == Pregunta.Tipo.VERDADERO_FALSO and len(opciones) != 2:
            raise serializers.ValidationError({"opciones": "Verdadero o falso usa exactamente 2 opciones: A = Verdadero, B = Falso."})
        if tipo == Pregunta.Tipo.MULTIPLE and not 2 <= len(opciones) <= 4:
            raise serializers.ValidationError({"opciones": "Selección múltiple usa entre 2 y 4 opciones."})
        if sum(1 for o in opciones if o["es_correcta"]) != 1:
            raise serializers.ValidationError({"opciones": "Debe haber exactamente una respuesta correcta."})

    def _validar_protegida(self, instancia, attrs):
        """Si la pregunta ya fue respondida, se protegen los datos históricos."""
        if "tipo" in attrs and attrs["tipo"] != instancia.tipo:
            raise serializers.ValidationError({"tipo": "La pregunta ya tiene respuestas: no se puede cambiar el tipo."})
        if "puntaje" in attrs and attrs["puntaje"] != instancia.puntaje:
            raise serializers.ValidationError({"puntaje": "La pregunta ya tiene respuestas: no se puede cambiar el puntaje."})
        opciones = attrs.get("opciones")
        if opciones is None:
            return
        actual_correcta = instancia.opciones.filter(es_correcta=True).values_list("letra", flat=True).first()
        nueva_correcta = next(o["letra"] for o in opciones if o["es_correcta"])
        if actual_correcta != nueva_correcta:
            raise serializers.ValidationError({"opciones": "La pregunta ya tiene respuestas: no se puede cambiar la opción correcta."})
        elegidas = set(
            instancia.opciones.filter(elegida_en__isnull=False).values_list("letra", flat=True).distinct()
        )
        faltan = elegidas - {o["letra"] for o in opciones}
        if faltan:
            raise serializers.ValidationError({"opciones": f"No se pueden quitar opciones ya elegidas por estudiantes: {', '.join(sorted(faltan))}."})

    @transaction.atomic
    def create(self, validated_data):
        opciones = validated_data.pop("opciones")
        pregunta = Pregunta.objects.create(creador=self.context["request"].user, **validated_data)
        for o in opciones:
            OpcionRespuesta.objects.create(pregunta=pregunta, **o)
        return pregunta

    @transaction.atomic
    def update(self, instance, validated_data):
        opciones = validated_data.pop("opciones", None)
        for k, v in validated_data.items():
            setattr(instance, k, v)
        instance.save()
        if opciones is not None:
            existentes = {o.letra: o for o in instance.opciones.all()}
            nuevas = {o["letra"] for o in opciones}
            # Primero se quitan las letras que ya no van (solo si nunca fueron elegidas).
            for letra, o in existentes.items():
                if letra not in nuevas:
                    o.delete()
            # Se desmarca la correcta anterior antes de marcar la nueva.
            instance.opciones.update(es_correcta=False)
            for o in opciones:
                obj = existentes.get(o["letra"])
                if obj:
                    obj.texto_opcion = o["texto_opcion"]
                    obj.es_correcta = o["es_correcta"]
                    obj.save(update_fields=["texto_opcion", "es_correcta"])
                else:
                    OpcionRespuesta.objects.create(pregunta=instance, **o)
        return instance
