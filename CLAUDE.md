# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## What this is

A personal, local-only bachata musicality trainer. It will never be a public service, so don't add accounts, cloud storage, job queues or multi-user concerns. A Python backend splits songs into stems and analyses beats and sections on the user's NVIDIA GPU (an RTX 3080 with 10 GB). A React frontend plays the stems back in sync with tempo change at constant pitch. The UI design reference is the canvas at https://claude.ai/artifact/WsEMqRKFuFtKMX2FQRPrTT.

## Commands

The Makefile wraps everything (the user's shell aliases `make` to `make -j12`):

- `make setup`: `uv sync` in `server/` (Python 3.12, torch from the `pytorch-cu128` index) and `npm install` in `web/`
- `make dev`: uvicorn with `--factory --reload` on :8000, plus Vite on :5173, which proxies `/api` to :8000
- `make run`: build `web/dist` and serve it from FastAPI on :8000
- `make test`: pytest, then `tsc --noEmit` and vitest
- Single tests: `cd server && uv run pytest tests/test_counting.py::test_one_follows_bass_accent_parity`, or `cd web && npx vitest run src/counting.test.ts -t beatIndexAt`
- Windows (no `make`): `start.bat` builds `web/dist` and runs `uv run python -m bachata` in `server/` with `BACHATA_DEVICE=cpu` by default. Tests: `uv run pytest` in `server/`, `npx tsc --noEmit` and `npx vitest run` in `web/`.

The tests never load ML models. Keep it that way: put logic in pure functions (`pipeline/counting.py`, `pipeline/sections.py`) and test those.

## Architecture

**Backend (`server/src/bachata/`)**
- **One process.** `app.py` holds the FastAPI routes. `jobs.py` runs one daemon thread that processes tracks one at a time. On startup it re-queues any track that isn't `ready` or `failed`.
- **Storage.** `library.py` stores each track as a folder under `~/BachataLibrary/<12-hex id>/`: `meta.json`, `source.flac`, `stems/<lane>.opus`, `peaks.json`, `analysis.json` and `edits.json`. There is no database. JSON is written atomically (to a temp file, then renamed).
- **Pipeline.** `process.py` orchestrates the steps in `pipeline/`: ingest (yt-dlp, then ffmpeg to 44.1 kHz FLAC), separate, beats, counting, sections, then encode (Opus and peaks). Each step updates `status`/`progress` in `meta.json`. The SSE endpoint `/api/tracks/{id}/events` simply polls that file.
- **Heavy imports load lazily.** `audio_separator`, `beat_this` and `yt_dlp` are imported inside functions, and the models are cached with `functools.cache`. The API starts without torch, and tests don't need a GPU.
- **Lanes.** `htdemucs_6s` produces Vocals, Drums, Bass, Guitar, Piano and Other. These map to five lanes: vocals, guitars, bass, percussion, other (Piano and Other are summed). Bachata-specific splits (bongó/güira, requinto/segunda) are planned as extra lanes with `approximate: true`. Lane display names, colours and practice presets live in `web/src/lanes.ts`.
- **Edits.** `models.py` defines the API types, and `web/src/types.ts` mirrors them by hand. `Edits` (user corrections) are stored separately and applied over `Analysis`, never merged into it. They are the future training labels for section classification.

**Bachata counting**
- Beat This! gives beats plus downbeats (the start of each 4-beat bar). An 8-count spans two bars, so `choose_one_index` picks the bar parity with the strongest bass accent.
- `count_for_beat` exists in both `counting.py` and `web/src/counting.ts`, and the two must stay identical.
- Section rules (`sections.py`) label each 8-count phrase as intro, derecho, mambo, break or outro from two facts per phrase: is someone singing, and is the rhythm (percussion, bass) playing. A break here means percussion dropping out for a phrase or more, not a stop of a few beats. Majao is not auto-detected yet; the user marks it. The thresholds were set from the energies of six songs, not by listening.
- `estimate_bpm` averages the steady beat intervals. Beat times come in 20 ms steps, so the median interval alone gives only a few possible tempos.
- **Section editing.** All edit operations live in `web/src/sectionEdits.ts` as pure functions (move boundary, split, remove, relabel, snap). Every edit must leave the sections tiling the whole track with no gaps or overlaps. The server enforces this too: the `Edits.sections` validator rejects anything else with 422. Boundaries snap to 8-count "1"s by default, or to single beats with Shift. Don't use Alt as a modifier: on Linux desktops Alt-drag moves the window.

**Frontend audio (`web/src/audio/engine.ts`)**
- **One stretch node for all stems.** Every stem is fed into a single Signalsmith Stretch AudioWorklet node, as a channel pair or, for a lane marked `mono` in `lanes.ts` (bass), a single channel. Its output goes through a ChannelSplitter, then a gain per lane (with a merger for stereo lanes). One `schedule()` call moves every stem, so they cannot drift apart. Don't switch to one stretcher per stem.
- **Mute, solo, volume.** These are only lane `GainNode` values (`isAudible` in `store.ts`; any solo wins over mutes).
- **Metronome.** The clicks are scheduled after the stretcher by a look-ahead timer that converts song-time beats to output time ((beat − now) / rate).
- **Spoken count.** With the sound set to voice, the same scheduler plays `web/public/count/<1..8>.wav` instead of a click. The samples start exactly at the word, so they are scheduled like clicks. Regenerate them with `tools/make_count_voice.py` (Windows only, uses a SAPI voice). Don't use `speechSynthesis`: it cannot be scheduled on a beat.
- **Time while paused.** `inputTime` from the stretch node only advances while it plays, so the engine tracks `pausedAt` itself.
- **Memory.** All stems are decoded to Float32 in memory: about 380 MB for a 4-minute song (4 stereo lanes and a mono bass at 44.1 kHz). The AudioContext is created at 44.1 kHz, the rate of the sources, because stems are decoded at the context's rate. That's acceptable for desktop-only use; a phone would need the song loaded in pieces.

**UI state**
- Zustand (`store.ts`) holds mix, tempo, loop and metronome. `PracticeView` pushes the state into the engine with effects and polls `engine.time()` once per animation frame.
- Waveform canvases are memoised and redraw only when peaks, colour or volume change. The playhead is a separate div.
- Routing is hash-based: `#/track/<id>`.
- Keyboard shortcuts: `web/src/shortcuts.ts` maps a key press to an action as a pure function (by `e.code`, so the digit row works on non-English layouts), and `PracticeView` carries it out. Update `SHORTCUT_HELP` and the README table when adding one.

## Gotchas

- `signalsmith-stretch` ships no types; they live in `web/src/audio/signalsmith-stretch.d.ts`, written from its README.
- `audio-separator` binds its output dir when the model loads, so `separate.py` uses one fixed work dir (`<library>/.separator-work`) and clears it on each run.
- On Windows, Smart App Control blocks the unsigned `bachata.exe` launcher that uv generates, so start the server with `python -m bachata` (`__main__.py`).
- `BACHATA_DEVICE=cpu` sets `CUDA_VISIBLE_DEVICES=-1` in `config.py`, because `audio-separator` picks CUDA by itself whenever torch can see a GPU. This must happen before torch is imported.
- `audio-separator` scales each stem whose peak is above 0.9 down by its own factor, which changes the balance between lanes (percussion was 4 dB too quiet on a loud master). `separate.py` therefore feeds it the source at `INPUT_GAIN` and restores the level with one gain for all lanes. Keep the lanes summing to the source.
- Library JSON is read and written as UTF-8 explicitly. The Windows default (cp1252) cannot store every title; files written that way by older versions are still read.
- Stems and peaks are served with `Cache-Control: immutable`, and a redo (`POST .../retry` on a ready track) overwrites them in place. `TrackMeta.revision` goes up on every finished run and the frontend appends it as `?v=`; keep that when adding served files.
- `GET /api/tracks/{id}/files/...` only serves paths matching `SERVABLE` (`stems/*.opus`, `peaks.json`).
