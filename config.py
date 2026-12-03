import os
from pathlib import Path

from dotenv import load_dotenv

BASE_DIR = Path(__file__).resolve().parent

load_dotenv(BASE_DIR / ".env", override=True)


# Ollama
OLLAMA_BASE_URL = os.getenv(
    "OLLAMA_BASE_URL",
    "http://localhost:11434",
).rstrip("/")

OLLAMA_MODEL = os.getenv(
    "OLLAMA_MODEL",
    "gemma4:e2b",
).strip()


# Database
DATABASE_PATH = os.getenv(
    "DATABASE_PATH",
    str(BASE_DIR / "forensics_cache.db"),
)


# Upload configuration
MAX_UPLOAD_MB = int(
    os.getenv("MAX_UPLOAD_MB", "10")
)


# Google Cloud Vision Web Detection
ENABLE_WEB_INVESTIGATION = (
    os.getenv("ENABLE_WEB_INVESTIGATION", "false").lower()
    in {"true", "1", "yes"}
)

GOOGLE_APPLICATION_CREDENTIALS = os.getenv(
    "GOOGLE_APPLICATION_CREDENTIALS",
    "",
).strip()

GOOGLE_CLOUD_PROJECT = os.getenv(
    "GOOGLE_CLOUD_PROJECT",
    "",
).strip()

WEB_INVESTIGATION_MAX_RESULTS = int(
    os.getenv("WEB_INVESTIGATION_MAX_RESULTS", "8")
)