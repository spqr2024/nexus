import os
import secrets
from pathlib import Path

BASE = Path(__file__).resolve().parent
SECRET_KEY = secrets.token_urlsafe(48)
ALLOWED_HOSTS = ["127.0.0.1", "localhost"]
ROOT_URLCONF = "core.views"
INSTALLED_APPS = ["core"]
MIDDLEWARE = [
    "django.middleware.security.SecurityMiddleware",
    "django.middleware.csrf.CsrfViewMiddleware",
    "django.middleware.clickjacking.XFrameOptionsMiddleware",
]
DATABASES = {
    "default": dict(
        ENGINE="django.db.backends.sqlite3",
        NAME=os.getenv("NEXUS_DB", BASE / "nexus.sqlite3"),
        OPTIONS={"transaction_mode": "IMMEDIATE", "timeout": 20},
    )
}
LANGUAGE_CODE = "ru"
TIME_ZONE = "Europe/Kyiv"
USE_TZ = True
TEMPLATES = [
    dict(
        BACKEND="django.template.backends.django.DjangoTemplates",
        APP_DIRS=True,
        OPTIONS={"context_processors": ["django.template.context_processors.request"]},
    )
]
SECURE_REFERRER_POLICY = "same-origin"
DEFAULT_AUTO_FIELD = "django.db.models.AutoField"
