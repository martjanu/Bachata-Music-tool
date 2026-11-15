"""Rule-based section labelling over 8-count phrases.

Inputs are per-phrase RMS energies of each separated lane, so this module is
pure and testable without audio. Each phrase is first described by two facts:

- singing: the vocal lane is clearly above its bleed level
- rhythm:  percussion (and, for the intro, bass) is playing at a normal level

Rules (first match wins):

- from the start until singing and the full rhythm are both there   -> intro
- from where percussion stops for good, or the short instrumental
  tail after the last sung phrase                                   -> outro
- percussion drops out in the middle of the song                    -> break
- nobody sings but the rhythm keeps going                           -> mambo
- everything else                                                   -> derecho

Majao is not detected yet: it differs from derecho mainly in the bongó
pattern, which needs onset-pattern features rather than energy. Users mark
it by hand for now; their edits are the future training labels.

The thresholds were set by looking at these energies for a handful of songs,
not by listening, so they are a starting point for the user's edits.
"""

from statistics import median

from ..models import Section

# A phrase counts as sung when its vocal energy reaches this share of the
# level of the song's clearly sung phrases (the 80th percentile).
SINGING = 0.25
# Percussion or bass at this share of its median counts as playing.
RHYTHM = 0.5
# An instrumental tail with fewer phrases than this is part of the outro,
# not a mambo of its own.
MIN_CLOSING_MAMBO = 4


def _percentile(values: list[float], q: float) -> float:
    ordered = sorted(values)
    return ordered[min(len(ordered) - 1, int(q * len(ordered)))] if ordered else 0.0


def _relative(values: list[float], n: int) -> list[float]:
    """Each phrase's energy relative to the lane's median; a missing lane counts as playing."""
    if not values:
        return [1.0] * n
    level = median([v for v in values if v > 0] or [1.0])
    return [(values[i] if i < len(values) else 0.0) / level for i in range(n)]


def _smooth(flags: list[bool]) -> list[bool]:
    """Remove one-phrase blips: a singer pausing for a phrase is still singing,
    and a single shout in an instrumental part is not a verse."""
    out = flags[:]
    for value in (False, True):
        for i in range(1, len(out) - 1):
            if out[i] == value and out[i - 1] != value and out[i + 1] != value:
                out[i] = not value
    return out


def label_phrases(energies: dict[str, list[float]]) -> list[str]:
    n = max((len(v) for v in energies.values()), default=0)
    if n == 0:
        return []
    vocals = energies.get("vocals", [])
    sung_level = _percentile([v for v in vocals if v > 0], 0.8)
    singing = _smooth([i < len(vocals) and sung_level > 0 and vocals[i] >= SINGING * sung_level for i in range(n)])
    drums = [p >= RHYTHM for p in _relative(energies.get("percussion", []), n)]
    bass = [b >= RHYTHM for b in _relative(energies.get("bass", []), n)]
    rhythm = [d and b for d, b in zip(drums, bass)]

    # Intro: until the song is properly under way.
    full = [i for i in range(n) if rhythm[i] and singing[i]] or [i for i in range(n) if rhythm[i]]
    intro_end = full[0] if full else 0

    # Outro: the percussion-less end of the song...
    outro_start = n
    while outro_start > intro_end and not drums[outro_start - 1]:
        outro_start -= 1
    # ...and a short instrumental tail leading into it.
    last_sung = max((i for i in range(n) if singing[i]), default=-1)
    if intro_end <= last_sung < outro_start and outro_start - (last_sung + 1) < MIN_CLOSING_MAMBO:
        outro_start = last_sung + 1

    labels = []
    for i in range(n):
        if i < intro_end:
            labels.append("intro")
        elif i >= outro_start:
            labels.append("outro")
        elif not drums[i]:
            labels.append("break")
        elif not singing[i]:
            labels.append("mambo")
        else:
            labels.append("derecho")
    return labels


def merge(labels: list[str], phrase_starts: list[float], duration: float) -> list[Section]:
    """Collapse consecutive equal phrase labels into sections.

    Audio before the first phrase is folded into the first section.
    """
    sections: list[Section] = []
    for i, label in enumerate(labels):
        start = 0.0 if i == 0 else phrase_starts[i]
        end = phrase_starts[i + 1] if i + 1 < len(labels) else duration
        if sections and sections[-1].type == label:
            sections[-1].end = end
        else:
            sections.append(Section(type=label, start=start, end=end))
    return sections
