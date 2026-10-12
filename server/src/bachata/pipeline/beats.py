from functools import cache
from pathlib import Path

from ..config import DEVICE


@cache
def _model():
    from beat_this.inference import File2Beats

    return File2Beats(checkpoint_path="final0", device=DEVICE, dbn=False)


def detect(path: Path) -> tuple[list[float], list[float]]:
    """Beat and downbeat times in seconds, via Beat This!."""
    beats, downbeats = _model()(str(path))
    return [float(b) for b in beats], [float(d) for d in downbeats]
