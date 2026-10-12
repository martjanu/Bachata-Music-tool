import subprocess
from pathlib import Path


def to_opus(src: Path, dest: Path, bitrate: str = "160k") -> None:
    subprocess.run(
        ["ffmpeg", "-y", "-loglevel", "error", "-i", str(src), "-c:a", "libopus", "-b:a", bitrate, str(dest)],
        check=True,
    )
