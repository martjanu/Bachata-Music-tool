import os
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parents[3]

# Every imported song lives in its own folder under here.
LIBRARY_DIR = Path(os.environ.get("BACHATA_LIBRARY", Path.home() / "BachataLibrary"))

# Built frontend, served by FastAPI when present (`make build`).
WEB_DIST = REPO_ROOT / "web" / "dist"

DEVICE = os.environ.get("BACHATA_DEVICE", "cuda")
SAMPLE_RATE = 44100
HOST = os.environ.get("BACHATA_HOST", "127.0.0.1")
PORT = int(os.environ.get("BACHATA_PORT", "8000"))

# Stem separation model, as named by python-audio-separator.
SEPARATION_MODEL = os.environ.get("BACHATA_SEPARATION_MODEL", "htdemucs_6s.yaml")
