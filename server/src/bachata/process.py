"""Processing pipeline: ingest -> separate -> analyze -> encode.

`process` runs every step for one track, updating meta.json as it goes so the
frontend can follow progress. Heavy models load lazily on first use and stay
in memory for the life of the worker thread.
"""

import json

import soundfile as sf

from .library import Library
from .models import Analysis, Stem
from .pipeline import beats, counting, encode, features, ingest, sections, separate


def process(lib: Library, track_id: str) -> None:
    d = lib.dir(track_id)
    meta = lib.meta(track_id)

    lib.update(track_id, status="ingesting", progress=0.02, error=None)
    source = d / "source.flac"
    if not source.exists():  # a retry after a later step failed skips ingest
        if meta.source.kind == "youtube" and not any(d.glob("upload.*")):
            _, title, artist = ingest.download_youtube(meta.source.url, d)
            lib.update(track_id, title=title, artist=artist)
        upload = next(d.glob("upload.*"))
        ingest.to_flac(upload, source)
        upload.unlink()
    duration = sf.info(str(source)).duration
    lib.update(track_id, duration=duration, progress=0.1)

    lib.update(track_id, status="separating", progress=0.15)
    stem_wavs = separate.separate(d / "source.flac", d / "stems")
    lib.update(track_id, progress=0.6)

    lib.update(track_id, status="analyzing", progress=0.65)
    beat_times, downbeat_times = beats.detect(d / "source.flac")
    audio = {lane: sf.read(str(p), dtype="float32", always_2d=True) for lane, p in stem_wavs.items()}
    if "bass" in audio:
        bass, sr = audio["bass"]
        accents = features.beat_accents(bass, sr, beat_times)
    else:
        accents = None
    one_index = counting.choose_one_index(beat_times, downbeat_times, accents)
    starts = counting.phrase_starts(beat_times, one_index)
    energies = {lane: features.phrase_energies(a, sr, starts, duration) for lane, (a, sr) in audio.items()}
    labels = sections.label_phrases(energies)
    lib.write_analysis(
        track_id,
        Analysis(
            bpm=counting.estimate_bpm(beat_times),
            beats=beat_times,
            downbeats=downbeat_times,
            one_index=one_index,
            sections=sections.merge(labels, starts, duration),
        ),
    )
    lib.update(track_id, progress=0.8)

    lib.update(track_id, status="encoding", progress=0.85)
    peaks = {lane: features.peaks(a) for lane, (a, _) in audio.items()}
    (d / "peaks.json").write_text(json.dumps(peaks))
    stems = []
    for lane, wav in stem_wavs.items():
        encode.to_opus(wav, d / "stems" / f"{lane}.opus")
        wav.unlink()
        stems.append(Stem(lane=lane, file=f"{lane}.opus"))

    lib.update(track_id, status="ready", progress=1.0, stems=stems, revision=lib.meta(track_id).revision + 1)

