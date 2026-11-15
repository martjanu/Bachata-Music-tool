import subprocess
from pathlib import Path

import soundfile as sf

from ..config import SAMPLE_RATE


def download_youtube(url: str, dest_dir: Path) -> tuple[Path, str, str | None]:
    """Download best audio only. Returns (file, title, artist)."""
    import yt_dlp

    opts = {
        "format": "bestaudio/best",
        "outtmpl": str(dest_dir / "upload.%(ext)s"),
        "noplaylist": True,
        "quiet": True,
        "no_warnings": True,
        "noprogress": True,
        # YouTube media URLs 403 unless a JS challenge is solved (yt-dlp-ejs +
        # a runtime). yt-dlp enables only deno by default; node is usually installed.
        "js_runtimes": {"deno": {}, "node": {}},
    }
    with yt_dlp.YoutubeDL(opts) as ydl:
        info = ydl.extract_info(url, download=True)
        path = Path(ydl.prepare_filename(info))
    title = info.get("track") or info.get("title") or "Untitled"
    return path, title, clean_artist(info.get("artist"), info.get("uploader"))


# More unique names than this means yt-dlp gave the full credit list, not the performers.
MAX_ARTISTS = 3


def clean_artist(artist: str | None, uploader: str | None = None) -> str | None:
    """Turn yt-dlp's artist field into something short enough to show.

    For YouTube Music uploads, `artist` is every credited person joined with
    ", ": performers first, then writers, producers, studios and the label,
    often with repeats. Repeats are dropped, and a list that is still long is
    cut down to its first name, the main performer.
    """
    names: list[str] = []
    for name in (artist or "").split(","):
        name = name.strip()
        if name and name not in names:
            names.append(name)
    if not names:
        # Auto-generated channels are called "<artist> - Topic".
        return (uploader or "").removesuffix(" - Topic").strip() or None
    if len(names) > MAX_ARTISTS:
        names = names[:1]
    return ", ".join(names)


def to_flac(src: Path, dest: Path) -> float:
    """Decode anything ffmpeg reads to 44.1 kHz stereo FLAC. Returns duration in seconds."""
    subprocess.run(
        ["ffmpeg", "-y", "-loglevel", "error", "-i", str(src), "-vn", "-ac", "2", "-ar", str(SAMPLE_RATE), str(dest)],
        check=True,
    )
    return sf.info(str(dest)).duration
