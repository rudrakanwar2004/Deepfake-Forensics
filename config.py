
import os
from pathlib import Path
from dotenv import load_dotenv

BASE_DIR = Path(__file__).resolve().parent
load_dotenv(BASE_DIR / ".env", override=True)

OLLAMA_BASE_URL = os.getenv(
    "OLLAMA_BASE_URL",
    "http://localhost:11434"
).rstrip("/")

OLLAMA_MODEL = os.getenv(
    "OLLAMA_MODEL",
    "qwen2.5vl:3b"
).strip()

DATABASE_PATH = os.getenv(
    "DATABASE_PATH",
    str(BASE_DIR / "forensics_cache.db")
)

MAX_UPLOAD_MB = int(os.getenv("MAX_UPLOAD_MB", "10"))
