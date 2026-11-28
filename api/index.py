"""Punto de entrada de Vercel: expone la aplicación WSGI de Django.

vercel.json redirige /api/*, /admin/* y /static/* a esta función;
Django recibe la ruta original y la resuelve con config/urls.py.
"""
import os
import sys
from pathlib import Path

BACKEND = Path(__file__).resolve().parent.parent / "backend"
sys.path.insert(0, str(BACKEND))
os.environ.setdefault("DJANGO_SETTINGS_MODULE", "config.settings")

from config.wsgi import application  # noqa: E402  (también importa PyMySQL)

app = application
