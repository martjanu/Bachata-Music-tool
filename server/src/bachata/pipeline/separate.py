"""Stem separation via python-audio-separator (htdemucs_6s by default).

htdemucs_6s outputs Vocals, Drums, Bass, Guitar, Piano, Other. Bachata has
no piano to speak of, so Piano and Other are summed into one "other" lane.
Splitting guitars into requinto/segunda and percussion into bongó/güira is
milestone 3 and will add lanes marked `approximate`.
"""

import re
import shutil
from functools import cache
from pathlib import Path

import numpy as np
import soundfile as sf

from ..config import LIBRARY_DIR, SEPARATION_MODEL

MODEL_STEM_TO_LANE = {
    "vocals": "vocals",
    "guitar": "guitars",
    "bass": "bass",
    "drums": "percussion",
    "piano": "other",
    "other": "other",
}
LANE_ORDER = ["vocals", "guitars", "bass", "percussion", "other"]

# The separator binds its output dir when the model loads, so it gets one
# fixed scratch dir that is emptied before each run.
WORK_DIR = LIBRARY_DIR / ".separator-work"


@cache
def _separator():
    from audio_separator.separator import Separator

    sep = Separator(output_dir=str(WORK_DIR), output_format="WAV")
    sep.load_model(model_filename=SEPARATION_MODEL)
    return sep


def separate(source: Path, stems_dir: Path) -> dict[str, Path]:
    """Writes stems_dir/<lane>.wav and returns {lane: path} in LANE_ORDER."""
    shutil.rmtree(WORK_DIR, ignore_errors=True)
    WORK_DIR.mkdir(parents=True)
    outputs = _separator().separate(str(source))

    lanes: dict[str, np.ndarray] = {}
    sr = None
    for name in outputs:
        path = Path(name) if Path(name).is_absolute() else WORK_DIR / name
        match = re.search(r"\(([^)]+)\)", path.name)
        lane = MODEL_STEM_TO_LANE.get(match.group(1).lower()) if match else None
        if lane is None:
            continue
        audio, sr = sf.read(str(path), dtype="float32", always_2d=True)
        lanes[lane] = lanes[lane] + audio if lane in lanes else audio
    shutil.rmtree(WORK_DIR, ignore_errors=True)

    out = {}
    for lane in LANE_ORDER:
        if lane in lanes:
            path = stems_dir / f"{lane}.wav"
            sf.write(str(path), np.clip(lanes[lane], -1, 1), sr)
            out[lane] = path
    return out
