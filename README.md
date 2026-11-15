# Bachata Musicality

A personal practice tool for bachata musicality. You import a song from a file or a YouTube link, and it is split into instrument lanes: vocals, guitars, bass, percussion and other. You can then slow the song down without changing the pitch, solo the instruments you are training, follow a 1–8 count with a click track, and loop intro, derecho, majao, mambo, break or outro sections.

Everything runs locally. A FastAPI backend does the heavy processing on your NVIDIA GPU, and the browser does the playback. There are no accounts and no cloud services.

## Requirements

- Linux with an NVIDIA GPU and a recent driver (CUDA 12.8 wheels; developed on an RTX 3080 with 10 GB)
- [`uv`](https://docs.astral.sh/uv/) (it installs Python 3.12 for you)
- Node.js and npm
- `ffmpeg` on your `PATH`
- A desktop browser. A 4-minute song takes about 380 MB of memory while it plays, because every stem is decoded into memory.

## Setup

```sh
sudo pacman -S uv ffmpeg nodejs npm   # or: curl -LsSf https://astral.sh/uv/install.sh | sh
make setup                            # Python 3.12 + CUDA PyTorch into server/.venv, npm deps into web/
```

The first import downloads the model weights (`htdemucs_6s` for separation and Beat This! for beats), so it takes longer than later imports.

## Running

```sh
make run        # build the UI and serve everything on http://127.0.0.1:8000
make dev        # development: API on :8000 with reload, UI on http://localhost:5173
make test       # pytest, then tsc typecheck and vitest
make notebook   # Jupyter: check separation and beat tracking on your own songs
```

### Windows

There is no `make` on Windows. After `uv sync` in `server/` and `npm install` in `web/`, double-click `start.bat`: it builds the UI, starts the server with `python -m bachata` and opens the browser. It defaults to `BACHATA_DEVICE=cpu`, because it was written for a machine whose GPU the CUDA 12.8 PyTorch build cannot use; set `BACHATA_DEVICE=cuda` first if yours can. On the CPU a song takes several minutes to process.

## Using it

1. **Import.** In the library, drop in an audio file or paste a YouTube link. The track runs through download, stem separation, beat tracking, counting and section detection. Progress shows live, and a failed track can be retried. **Redo** processes a finished song again with the current pipeline, reusing the stored audio and keeping your edits.
2. **Practise.** Open a track to get one waveform lane per instrument, with mute, solo and volume controls. Space plays and pauses. Change the tempo; the pitch stays the same. The metronome can sound on the 1 only, on the 1 plus the taps (4 and 8), or on every beat, either as a click or as a voice that says the count ("one" … "eight"). If the counter's "1" is in the wrong place, move it one beat at a time with −1 and +1.
3. **Focus presets** set up common drills: bass alone to find the 1, percussion alone to feel the 4 and 8, guitars, vocals, then the full mix again.
4. **Sections.** Click a section in the strip to loop it. Choose **Edit sections** to fix the detection:
   - drag a boundary to move it. It snaps to the "1" of an 8-count; hold Shift to snap to single beats. A focused boundary also moves with the arrow keys (Shift+arrow moves it by one beat).
   - select a section and relabel it (intro, derecho, majao, mambo, break, outro)
   - **Split at playhead**, **Remove section**, or **Reset to detected**

   Your edits are saved next to the track and kept separate from the automatic analysis.

### Keyboard shortcuts

| Key | Action |
| --- | --- |
| Space | Play / pause |
| ← → | Previous / next 8-count; with Shift, one beat |
| Home | Back to the start of the loop, or of the song |
| ↑ ↓ | Tempo ±5%; R returns to 100% |
| 1–5 | Solo a lane, top to bottom; with Shift, mute it |
| 0 | Full mix |
| L | Loop the section under the playhead, or clear the loop |
| M | Next metronome mode |
| V | Click or spoken count |

The same list is under **Keyboard shortcuts** in the Practice focus panel. Shortcuts are off while a slider or text field has focus.

Intro, derecho, mambo, break and outro are detected automatically from whether someone is singing and whether the rhythm section is playing. A detected break is a phrase or more without percussion; shorter stops are not found. Majao is not detected yet, so you mark it yourself. Treat the detected sections as a first draft to correct.

## Configuration

Set these as environment variables before `make run` or `make dev`:

| Variable | Default | Meaning |
| --- | --- | --- |
| `BACHATA_LIBRARY` | `~/BachataLibrary` | Where imported songs are stored |
| `BACHATA_DEVICE` | `cuda` | Torch device for separation and beat tracking |
| `BACHATA_HOST` | `127.0.0.1` | Address that `make run` binds to |
| `BACHATA_PORT` | `8000` | Port that `make run` listens on |
| `BACHATA_SEPARATION_MODEL` | `htdemucs_6s.yaml` | Separation model, as named by `audio-separator` |

Each song is a folder `~/BachataLibrary/<id>/` containing `meta.json`, `source.flac`, `stems/*.opus`, `peaks.json`, `analysis.json` and `edits.json`. There is no database: to back up your library, copy the folder, and to delete a song, delete it in the UI or remove its folder.

## Project layout

```
server/                 FastAPI backend (Python 3.12, uv)
  src/bachata/
    app.py              HTTP routes, SSE progress, serves web/dist
    jobs.py             single background worker, one track at a time
    library.py          folder-per-track storage, atomic JSON writes
    process.py          runs the pipeline steps
    pipeline/           ingest, separate, beats, counting, sections, encode
  tests/                pure-logic and API tests (no ML models loaded)
web/                    React + TypeScript + Vite frontend
  src/audio/engine.ts   Web Audio engine: every stem through one Signalsmith Stretch node
  src/counting.ts       1–8 count (mirrors server pipeline/counting.py)
  src/sectionEdits.ts   pure section-editing operations
  src/lanes.ts          lane names, colours and focus presets
notebooks/              separation and beat-tracking spike
```

See `CLAUDE.md` for architecture notes and the rules the code relies on.

## Roadmap

0. **Spike:** run `notebooks/00_separation_spike.ipynb` on about 10 songs you know well and decide whether the lanes are good enough.
1. **First usable version (done):** import, 5 lanes, mute, solo and volume, tempo change at the same pitch, 1–8 counter with a nudge, click track.
2. **Sections and practice flow:** interactive section editing with majao and break labels, keyboard shortcuts and a spoken count (done). The section rules were reworked on six songs; still to do: check them by ear against more songs, and detect majao.
3. **Bachata-specific lanes:** split percussion into bongó and güira, and guitars into requinto and segunda (marked as approximate). Train a section classifier on your edits.

**Later:** a mobile version of the app. This is only an intention for now: nothing is designed or started, and the current app is desktop-only.
