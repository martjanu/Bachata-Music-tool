"""Audio features that feed the pure counting/sections logic."""

import numpy as np


def to_mono(audio: np.ndarray) -> np.ndarray:
    return audio.mean(axis=1) if audio.ndim == 2 else audio


def window_rms(audio: np.ndarray, sr: int, start: float, end: float) -> float:
    a, b = int(start * sr), int(end * sr)
    seg = audio[a:b]
    return float(np.sqrt(np.mean(seg**2))) if len(seg) else 0.0


def beat_accents(audio: np.ndarray, sr: int, beats: list[float], window: float = 0.1) -> list[float]:
    """RMS in a short window after each beat; on the bass stem this marks the 1."""
    mono = to_mono(audio)
    return [window_rms(mono, sr, b, b + window) for b in beats]


def phrase_energies(audio: np.ndarray, sr: int, starts: list[float], duration: float) -> list[float]:
    mono = to_mono(audio)
    bounds = starts + [duration]
    return [window_rms(mono, sr, a, b) for a, b in zip(bounds, bounds[1:])]


def peaks(audio: np.ndarray, buckets: int = 2000) -> list[float]:
    """Max absolute amplitude per bucket, normalized to 0..1, for waveform drawing."""
    mono = np.abs(to_mono(audio))
    if len(mono) == 0:
        return []
    edges = np.linspace(0, len(mono), buckets + 1, dtype=int)
    out = np.array([mono[a:b].max() if b > a else 0.0 for a, b in zip(edges, edges[1:])])
    top = out.max()
    return np.round(out / top if top > 0 else out, 3).tolist()
