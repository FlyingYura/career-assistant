import os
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

for _d in (DATA_DIR, OUTPUT_DIR, KB_DIR / "candidate", KB_DIR / "interview"):
    _d.mkdir(parents=True, exist_ok=True)
