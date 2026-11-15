import asyncio
import re
from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import FastAPI, HTTPException, UploadFile
from fastapi.responses import FileResponse, StreamingResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel

from . import config
from .jobs import JobRunner
from .library import Library
from .models import Analysis, Edits, Source, TrackMeta

# Only these files inside a track folder are served.
SERVABLE = re.compile(r"^(stems/[a-z]+\.opus|peaks\.json)$")


def create_app(library_dir: Path = config.LIBRARY_DIR, start_worker: bool = True) -> FastAPI:
    lib = Library(library_dir)
    jobs = JobRunner(lib)

    @asynccontextmanager
    async def lifespan(_: FastAPI):
        if start_worker:
            jobs.start()
        yield

    app = FastAPI(title="Bachata Musicality", lifespan=lifespan)

    def meta_or_404(track_id: str) -> TrackMeta:
        try:
            return lib.meta(track_id)
        except KeyError:
            raise HTTPException(404, "track not found")

    @app.get("/api/tracks")
    def list_tracks() -> list[TrackMeta]:
        return lib.list()

    @app.post("/api/tracks")
    async def upload_track(file: UploadFile) -> TrackMeta:
        name = Path(file.filename or "audio").name
        meta = lib.create(Path(name).stem, Source(kind="file", filename=name))
        suffix = Path(name).suffix.lower() or ".bin"
        with open(lib.dir(meta.id) / f"upload{suffix}", "wb") as out:
            while chunk := await file.read(1 << 20):
                out.write(chunk)
        jobs.enqueue(meta.id)
        return meta

    class FromUrl(BaseModel):
        url: str

    @app.post("/api/tracks/from-url")
    def track_from_url(body: FromUrl) -> TrackMeta:
        if not re.match(r"^https?://", body.url):
            raise HTTPException(422, "url must start with http(s)://")
        meta = lib.create("Downloading…", Source(kind="youtube", url=body.url))
        jobs.enqueue(meta.id)
        return meta

    @app.get("/api/tracks/{track_id}")
    def get_track(track_id: str) -> TrackMeta:
        return meta_or_404(track_id)

    @app.post("/api/tracks/{track_id}/retry")
    def retry_track(track_id: str) -> TrackMeta:
        """Process a track again: a failed one, or a ready one to redo it with the
        current pipeline. The stored source is reused; edits are kept."""
        meta = meta_or_404(track_id)
        if meta.status not in ("failed", "ready"):
            raise HTTPException(409, "this track is already being processed")
        meta = lib.update(track_id, status="queued", error=None)
        jobs.enqueue(track_id)
        return meta

    @app.delete("/api/tracks/{track_id}", status_code=204)
    def delete_track(track_id: str) -> None:
        meta_or_404(track_id)
        lib.delete(track_id)

    @app.get("/api/tracks/{track_id}/events")
    async def track_events(track_id: str) -> StreamingResponse:
        """Server-sent events with the track's meta whenever it changes, until ready/failed."""
        meta_or_404(track_id)

        async def stream():
            last = None
            while True:
                try:
                    meta = lib.meta(track_id)
                except KeyError:
                    return
                text = meta.model_dump_json()
                if text != last:
                    yield f"data: {text}\n\n"
                    last = text
                if meta.status in ("ready", "failed"):
                    return
                await asyncio.sleep(0.5)

        return StreamingResponse(stream(), media_type="text/event-stream")

    class AnalysisResponse(BaseModel):
        analysis: Analysis | None
        edits: Edits

    @app.get("/api/tracks/{track_id}/analysis")
    def get_analysis(track_id: str) -> AnalysisResponse:
        meta_or_404(track_id)
        return AnalysisResponse(analysis=lib.analysis(track_id), edits=lib.edits(track_id))

    @app.put("/api/tracks/{track_id}/edits")
    def put_edits(track_id: str, edits: Edits) -> Edits:
        meta_or_404(track_id)
        lib.write_edits(track_id, edits)
        return edits

    @app.get("/api/tracks/{track_id}/files/{path:path}")
    def get_file(track_id: str, path: str) -> FileResponse:
        meta_or_404(track_id)
        full = lib.dir(track_id) / path
        if not SERVABLE.match(path) or not full.exists():
            raise HTTPException(404, "file not found")
        return FileResponse(full, headers={"Cache-Control": "max-age=31536000, immutable"})

    if config.WEB_DIST.exists():
        app.mount("/", StaticFiles(directory=config.WEB_DIST, html=True), name="web")

    return app


def main() -> None:
    import logging

    import uvicorn

    logging.basicConfig(level=logging.INFO)
    print(f"Bachata Musicality: http://{config.HOST}:{config.PORT}  (library: {config.LIBRARY_DIR})")
    uvicorn.run(create_app(), host=config.HOST, port=config.PORT)
