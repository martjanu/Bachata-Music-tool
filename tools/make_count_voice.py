"""Generate the spoken-count samples web/public/count/1.wav … 8.wav.

Windows only: it speaks the numbers with a built-in SAPI voice, then trims
each recording so the word starts at sample 0 (the engine schedules a sample
exactly on its beat) and is short enough for fast songs.

Run from the repo root:  cd server && uv run python ../tools/make_count_voice.py
"""

import subprocess
import tempfile
from pathlib import Path

import numpy as np
import soundfile as sf

WORDS = ["one", "two", "three", "four", "five", "six", "seven", "eight"]
VOICE = "Microsoft Zira Desktop"
RATE = 3  # SAPI speaking rate, -10..10
SR = 22050
MAX_SECONDS = 0.42  # a beat at 143 BPM; longer words are faded out
OUT = Path(__file__).resolve().parents[1] / "web" / "public" / "count"

SPEAK = """
Add-Type -AssemblyName System.Speech
$s = New-Object System.Speech.Synthesis.SpeechSynthesizer
$s.SelectVoice('{voice}')
$s.Rate = {rate}
$f = New-Object System.Speech.AudioFormat.SpeechAudioFormatInfo({sr}, [System.Speech.AudioFormat.AudioBitsPerSample]::Sixteen, [System.Speech.AudioFormat.AudioChannel]::Mono)
$s.SetOutputToWaveFile('{path}', $f)
$s.Speak('{word}')
$s.Dispose()
"""


def trim(audio: np.ndarray) -> np.ndarray:
    """Cut silence at both ends, cap the length, fade the edges, normalise."""
    loud = np.flatnonzero(np.abs(audio) > 0.02 * np.abs(audio).max())
    audio = audio[max(loud[0] - int(0.003 * SR), 0) : loud[-1] + 1][: int(MAX_SECONDS * SR)]
    fade_in, fade_out = int(0.002 * SR), int(0.03 * SR)
    audio[:fade_in] *= np.linspace(0, 1, fade_in)
    audio[-fade_out:] *= np.linspace(1, 0, fade_out)
    return 0.9 * audio / np.abs(audio).max()


def main() -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory() as tmp:
        for i, word in enumerate(WORDS, start=1):
            raw = Path(tmp) / f"{i}.wav"
            script = SPEAK.format(voice=VOICE, rate=RATE, sr=SR, path=raw, word=word)
            subprocess.run(["powershell", "-NoProfile", "-Command", script], check=True)
            audio, _ = sf.read(str(raw), dtype="float32")
            audio = trim(audio)
            sf.write(str(OUT / f"{i}.wav"), audio, SR, subtype="PCM_16")
            print(f"{i}.wav  {word:<6} {len(audio) / SR * 1000:.0f} ms")


if __name__ == "__main__":
    main()
