"""8-count alignment. Pure functions on beat times, no audio.

Bachata counts in 8s spanning two 4-beat bars. A downbeat tracker finds the
first beat of every bar, but only every other bar starts an 8-count, so we
pick the bar parity whose "1"s have the strongest bass accent.
"""

from statistics import median

DOWNBEAT_TOLERANCE = 0.07  # seconds between a downbeat and its matching beat


def estimate_bpm(beats: list[float]) -> float:
    if len(beats) < 2:
        return 0.0
    intervals = [b - a for a, b in zip(beats, beats[1:]) if b > a]
    return round(60.0 / median(intervals), 1)


def downbeat_indices(beats: list[float], downbeats: list[float]) -> list[int]:
    """Indices into `beats` of the beats that coincide with a downbeat."""
    out = []
    i = 0
    for d in downbeats:
        while i < len(beats) - 1 and abs(beats[i + 1] - d) <= abs(beats[i] - d):
            i += 1
        if beats and abs(beats[i] - d) <= DOWNBEAT_TOLERANCE:
            out.append(i)
    return out


def choose_one_index(beats: list[float], downbeats: list[float], accents: list[float] | None = None) -> int:
    """Index of the first beat that starts an 8-count.

    `accents` is one strength value per beat (e.g. bass energy just after the
    beat). Without it, the first downbeat wins.
    """
    bars = downbeat_indices(beats, downbeats)
    if not bars:
        return 0
    if not accents or len(bars) < 2:
        return bars[0]

    def score(parity: int) -> float:
        picks = [accents[i] for i in bars[parity::2] if i < len(accents)]
        return sum(picks) / len(picks) if picks else 0.0

    return bars[0] if score(0) >= score(1) else bars[1]


def count_for_beat(index: int, one_index: int, shift: int = 0) -> int:
    """The 1..8 count of beat `index`. Mirrored in web/src/counting.ts."""
    return (index - one_index - shift) % 8 + 1


def phrase_starts(beats: list[float], one_index: int) -> list[float]:
    """Start time of every full 8-count from the first "1" onwards."""
    return [beats[i] for i in range(one_index, len(beats), 8)]
