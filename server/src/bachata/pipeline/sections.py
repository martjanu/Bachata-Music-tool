"""Rule-based section labelling over 8-count phrases.

Inputs are per-phrase RMS energies of each separated lane, so this module is
pure and testable without audio. Rules (first match wins):

- before vocals first come in, and percussion is light   -> intro
- after vocals last leave, and energy falls off          -> outro
- percussion well above its median while vocals are low  -> mambo
- everything else                                        -> derecho

Majao is not detected yet: it differs from derecho mainly in the bongó
pattern, which needs onset-pattern features rather than energy. Users mark
it by hand for now; their edits are the future training labels.
"""

from statistics import median

from ..models import Section

VOCALS_PRESENT = 0.35  # fraction of median vocal energy that counts as singing
MAMBO_PERCUSSION = 1.2  # percussion energy relative to its median
INTRO_PERCUSSION = 0.8


def label_phrases(energies: dict[str, list[float]]) -> list[str]:
    vocals = energies.get("vocals", [])
    perc = energies.get("percussion", [])
    n = max((len(v) for v in energies.values()), default=0)
    if n == 0:
        return []
    v_med = median([v for v in vocals if v > 0] or [1.0])
    p_med = median([p for p in perc if p > 0] or [1.0])

    def get(xs: list[float], i: int) -> float:
        return xs[i] if i < len(xs) else 0.0

    singing = [get(vocals, i) >= VOCALS_PRESENT * v_med for i in range(n)]
    first_vocal = singing.index(True) if any(singing) else n
    last_vocal = n - 1 - singing[::-1].index(True) if any(singing) else -1

    labels = []
    for i in range(n):
        p = get(perc, i) / p_med
        if i < first_vocal and p < INTRO_PERCUSSION:
            labels.append("intro")
        elif i > last_vocal and i >= n - 2:
            labels.append("outro")
        elif p >= MAMBO_PERCUSSION and not singing[i]:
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
