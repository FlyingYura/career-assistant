import os
from contextvars import ContextVar
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent


def _load_dotenv() -> None:
    env_file = ROOT / ".env"
    if not env_file.exists():
        return
    for line in env_file.read_text(encoding="utf-8").splitlines():
        line = line.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        key, value = line.split("=", 1)
        os.environ.setdefault(key.strip(), value.strip().strip('"').strip("'"))


_load_dotenv()

LMSTUDIO_URL = os.getenv("LMSTUDIO_URL", "http://127.0.0.1:1234/v1")
LMSTUDIO_KEY = os.getenv("LMSTUDIO_KEY", "lm-studio")
TEXT_MODEL = os.getenv("TEXT_MODEL", "qwen2.5-7b-instruct")
EMBEDDING_MODEL = os.getenv("EMBEDDING_MODEL", "")

HOST = os.getenv("HOST", "127.0.0.1")
PORT = int(os.getenv("PORT", "8000"))

KB_DIR = ROOT / "knowledge_base"
DATA_DIR = ROOT / "data"
OUTPUT_DIR = ROOT / "outputs" / "cover_letters"

CHUNK_SIZE = int(os.getenv("CHUNK_SIZE", "900"))
CHUNK_OVERLAP = int(os.getenv("CHUNK_OVERLAP", "120"))
TOP_K = int(os.getenv("TOP_K", "4"))
MAX_REQUIREMENTS = int(os.getenv("MAX_REQUIREMENTS", "12"))
MAX_TURNS = int(os.getenv("MAX_TURNS", "14"))
YOUTUBE_API_KEY = os.getenv("YOUTUBE_API_KEY", "")
GITHUB_TOKEN = os.getenv("GITHUB_TOKEN", "")
CANDIDATE_NAME = os.getenv("CANDIDATE_NAME", "")
OWNER_UID = os.getenv("FIREBASE_OWNER_UID", "").strip()
CHROMA_ROOT = os.getenv("CHROMA_ROOT", "")
DATABASE_ROOT = os.getenv("DATABASE_ROOT", "")
PG_URL = os.getenv("COPILOT_DATABASE_URL", "")
PG_PASSWORD_FILE = os.getenv("POSTGRES_PASSWORD_FILE", "")
USE_POSTGRES = bool(PG_URL or PG_PASSWORD_FILE)

# Context follows FastAPI worker calls and asyncio.to_thread without changing
# process-wide directories. Standalone CLI tools keep their local defaults.
account: ContextVar[str | None] = ContextVar("account", default=None)


def data_dir():
    key = account.get()
    return DATA_DIR / "users" / key if key else DATA_DIR


def kb_dir():
    return data_dir() / "knowledge_base" if account.get() else KB_DIR


def chroma_dir():
    # Keep SQLite-backed indexes on a native Docker filesystem on Windows.
    if CHROMA_ROOT:
        return Path(CHROMA_ROOT) / (account.get() or "legacy")
    return data_dir() / "chroma"


def output_dir():
    return data_dir() / "letters" if account.get() else OUTPUT_DIR

for _d in (DATA_DIR, OUTPUT_DIR, KB_DIR / "candidate", KB_DIR / "interview"):
    _d.mkdir(parents=True, exist_ok=True)
