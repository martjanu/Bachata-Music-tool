"""Folder-per-track storage. No database: each track is a directory

    <library>/<id>/
        meta.json        TrackMeta
        upload.<ext>     original upload or download (deleted after ingest)
        source.flac      normalized 44.1 kHz stereo
        stems/<lane>.opus
        peaks.json       {lane: [0..1, ...]} for waveform drawing
        analysis.json    Analysis
        edits.json       Edits (user corrections)
"""

import json
import re
import shutil
import threading
import uuid
from datetime import UTC, datetime
from pathlib import Path

from pydantic import BaseModel

from .models import Analysis, Edits, Source, TrackMeta

TRACK_ID = re.compile(r"^[0-9a-f]{12}$")


def _read(path: Path) -> str:
    """Read a JSON file as UTF-8.

    Files written on Windows before the encoding was pinned are in cp1252;
    they are still accepted, and become UTF-8 the next time they are written.
    """
    data = path.read_bytes()
    try:
        return data.decode("utf-8")
    except UnicodeDecodeError:
        return data.decode("cp1252")


class Library:
    def __init__(self, root: Path):
        self.root = root
        self.root.mkdir(parents=True, exist_ok=True)
        self._lock = threading.Lock()

    def dir(self, track_id: str) -> Path:
        if not TRACK_ID.match(track_id):
            raise KeyError(track_id)
        return self.root / track_id

    def create(self, title: str, source: Source) -> TrackMeta:
        track_id = uuid.uuid4().hex[:12]
        (self.root / track_id / "stems").mkdir(parents=True)
        meta = TrackMeta(id=track_id, title=title, source=source, created_at=datetime.now(UTC).isoformat())
        self.write_meta(meta)
        return meta

    def list(self) -> list[TrackMeta]:
        metas = []
        for d in self.root.iterdir():
            if TRACK_ID.match(d.name) and (d / "meta.json").exists():
                metas.append(self.meta(d.name))
        return sorted(metas, key=lambda m: m.created_at, reverse=True)

    def meta(self, track_id: str) -> TrackMeta:
        path = self.dir(track_id) / "meta.json"
        if not path.exists():
            raise KeyError(track_id)
        return TrackMeta.model_validate_json(_read(path))

    def write_meta(self, meta: TrackMeta) -> None:
        self._write(self.dir(meta.id) / "meta.json", meta)

    def update(self, track_id: str, **changes) -> TrackMeta:
        with self._lock:
            meta = self.meta(track_id).model_copy(update=changes)
            self.write_meta(meta)
            return meta

    def analysis(self, track_id: str) -> Analysis | None:
        path = self.dir(track_id) / "analysis.json"
        return Analysis.model_validate_json(_read(path)) if path.exists() else None

    def write_analysis(self, track_id: str, analysis: Analysis) -> None:
        self._write(self.dir(track_id) / "analysis.json", analysis)

    def edits(self, track_id: str) -> Edits:
        path = self.dir(track_id) / "edits.json"
        return Edits.model_validate_json(_read(path)) if path.exists() else Edits()

    def write_edits(self, track_id: str, edits: Edits) -> None:
        self._write(self.dir(track_id) / "edits.json", edits)

    def delete(self, track_id: str) -> None:
        shutil.rmtree(self.dir(track_id))

    @staticmethod
    def _write(path: Path, model: BaseModel | dict) -> None:
        # Write-then-rename so a crash never leaves a half-written JSON file.
        tmp = path.with_suffix(path.suffix + ".tmp")
        text = model.model_dump_json(indent=2) if isinstance(model, BaseModel) else json.dumps(model)
        tmp.write_text(text, encoding="utf-8")
        tmp.replace(path)
