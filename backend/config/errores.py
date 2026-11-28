"""Mensajes de error claros y en español para la API."""
from django.core.exceptions import ValidationError as DjangoValidationError
from django.db.models import ProtectedError
from rest_framework import status
from rest_framework.response import Response
from rest_framework.views import exception_handler


def manejador_errores(exc, context):
    if isinstance(exc, ProtectedError):
        return Response(
            {"detail": "No se puede eliminar: el registro está siendo usado por otros datos."},
            status=status.HTTP_409_CONFLICT,
        )
    if isinstance(exc, DjangoValidationError):
        detalle = exc.message_dict if hasattr(exc, "message_dict") else {"detail": exc.messages}
        return Response(detalle, status=status.HTTP_400_BAD_REQUEST)

    respuesta = exception_handler(exc, context)
    if respuesta is None:
        return None
    if respuesta.status_code == 401:
        respuesta.data = {"detail": "Debe iniciar sesión (token ausente, inválido o vencido)."}
    elif respuesta.status_code == 403 and isinstance(respuesta.data, dict) and "detail" in respuesta.data:
        if str(respuesta.data["detail"]).startswith("You do not have"):
            respuesta.data = {"detail": "No tiene permiso para realizar esta acción."}
    return respuesta
