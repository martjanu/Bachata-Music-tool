import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { api } from '../api'
import { Logo } from '../App'
import { PracticeEngine } from '../audio/engine'
import { beatIndexAt, countForBeat } from '../counting'
import { laneInfo } from '../lanes'
import { clampTempo, jumpTarget, nextMetronome, shortcutFor } from '../shortcuts'
import { isAudible, usePractice } from '../store'
import type { Analysis, Edits, Peaks, Track } from '../types'
import { BeatCounter } from './BeatCounter'
import { FocusPanel } from './FocusPanel'
import { StemLane } from './Lanes'
import { SectionStrip } from './SectionStrip'
import { Transport } from './Transport'

interface Loaded {
  track: Track
  analysis: Analysis
  edits: Edits
  peaks: Peaks
  engine: PracticeEngine
}

export function PracticeView({ trackId }: { trackId: string }) {
  const [data, setData] = useState<Loaded | null>(null)
  const [status, setStatus] = useState('Loading song…')
  const [time, setTime] = useState(0)
  const [playing, setPlaying] = useState(false)
  const { mix, tempo, loop, metronome, metronomeSound, initLanes } = usePractice()

  // Load metadata, analysis, waveform peaks and decode every stem into the engine.
  useEffect(() => {
    let cancelled = false
    let engine: PracticeEngine | null = null
    ;(async () => {
      const track = await api.track(trackId)
      const [{ analysis, edits }, peaks] = await Promise.all([api.analysis(trackId), api.peaks(track)])
      if (!analysis) throw new Error('This song has not been analysed yet.')
      engine = await PracticeEngine.load(
        track.stems.map((s) => ({ lane: s.lane, url: api.stemUrl(track, s.file), mono: laneInfo(s.lane).mono })),
        (done, total) => setStatus(`Decoding instruments ${done}/${total}…`),
      )
      if (cancelled) return engine.dispose()
      initLanes(track.stems.map((s) => s.lane))
      setData({ track, analysis, edits, peaks, engine })
    })().catch((e) => setStatus(String(e)))
    return () => {
      cancelled = true
      engine?.dispose()
    }
  }, [trackId, initLanes])

  const engine = data?.engine
  const oneIndex = data ? data.analysis.one_index : 0
  const shift = data?.edits.one_shift ?? 0
  const countOf = useCallback((i: number) => countForBeat(i, oneIndex, shift), [oneIndex, shift])

  // Push mixer and transport state into the engine.
  useEffect(() => {
    if (!engine) return
    for (const lane of Object.keys(mix)) engine.setLaneGain(lane, isAudible(mix, lane) ? mix[lane].volume : 0)
  }, [engine, mix])
  useEffect(() => engine?.setRate(tempo / 100), [engine, tempo])
  useEffect(() => engine?.setLoop(loop), [engine, loop])
  useEffect(() => {
    if (data) data.engine.setMetronome(data.analysis.beats, countOf, metronome, metronomeSound)
  }, [data, countOf, metronome, metronomeSound])

  // Poll the playhead once per frame.
  const raf = useRef(0)
  useEffect(() => {
    if (!engine) return
    const tick = () => {
      setTime(engine.time())
      setPlaying(engine.isPlaying())
      raf.current = requestAnimationFrame(tick)
    }
    raf.current = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf.current)
  }, [engine])

  const togglePlay = useCallback(() => {
    if (!engine) return
    if (engine.isPlaying()) engine.pause()
    else engine.play()
  }, [engine])

  const saveEdits = useCallback(
    (edits: Edits) => {
      setData((d) => (d ? { ...d, edits } : d))
      api.saveEdits(trackId, edits)
    },
    [trackId],
  )

  const sections = useMemo(() => (data ? data.edits.sections ?? data.analysis.sections : []), [data])

  // Keyboard shortcuts (see shortcuts.ts). Store state is read at key time, so
  // the listener is not re-bound on every mixer change.
  useEffect(() => {
    if (!data) return
    const { engine, analysis, track } = data
    const onKey = (e: KeyboardEvent) => {
      // A focused control (e.g. a section boundary) already used this key.
      if (e.defaultPrevented) return
      const action = shortcutFor({
        code: e.code,
        shiftKey: e.shiftKey,
        ctrlKey: e.ctrlKey,
        metaKey: e.metaKey,
        altKey: e.altKey,
        targetTag: (e.target as HTMLElement).tagName,
      })
      if (!action) return
      e.preventDefault()
      const s = usePractice.getState()
      const lane = 'index' in action ? track.stems[action.index]?.lane : undefined
      switch (action.type) {
        case 'toggle-play':
          return togglePlay()
        case 'jump':
          return engine.seek(
            jumpTarget(engine.time(), analysis.beats, oneIndex, shift, action.phrases, action.dir, engine.isPlaying()),
          )
        case 'restart':
          return engine.seek(s.loop ? s.loop[0] : 0)
        case 'tempo':
          return s.setTempo(clampTempo(s.tempo + action.delta))
        case 'tempo-reset':
          return s.setTempo(100)
        case 'solo':
          return lane && s.toggleSolo(lane)
        case 'mute':
          return lane && s.toggleMute(lane)
        case 'full-mix':
          return s.soloOnly([])
        case 'metronome':
          return s.setMetronome(nextMetronome(s.metronome))
        case 'metronome-sound':
          return s.setMetronomeSound(s.metronomeSound === 'voice' ? 'click' : 'voice')
        case 'loop': {
          if (s.loop) return s.setLoop(null)
          const t = engine.time()
          const here = sections.find((sec) => t >= sec.start && t < sec.end)
          return here && s.setLoop([here.start, here.end])
        }
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [data, togglePlay, oneIndex, shift, sections])

  if (!data || !engine) {
    return (
      <div className="app">
        <header className="topbar"><Logo /></header>
        <main className="practice"><p className="muted">{status}</p></main>
      </div>
    )
  }

  const { track, analysis, peaks } = data
  const beatIndex = beatIndexAt(analysis.beats, time)
  const count = beatIndex < 0 ? null : countOf(beatIndex)
  const progress = time / engine.duration
  const audibleCount = Object.keys(mix).filter((l) => mix[l] && isAudible(mix, l)).length

  return (
    <div className="app">
      <header className="topbar">
        <Logo />
        <span className="crumb">/</span>
        <span className="track-name">{track.title}</span>
        {track.artist && <span className="muted">— {track.artist}</span>}
        <a href="#/" className="button secondary push-right">Library</a>
      </header>

      <main className="practice">
        <Transport
          playing={playing}
          onTogglePlay={togglePlay}
          time={time}
          duration={engine.duration}
          bpm={analysis.bpm}
        />
        <BeatCounter count={count} shift={data.edits.one_shift} onShift={(s) => saveEdits({ ...data.edits, one_shift: s })} />

        <div className="workarea">
          <section className="lanes" aria-label="Instruments">
            <SectionStrip
              sections={sections}
              edited={data.edits.sections !== null}
              duration={engine.duration}
              time={time}
              beats={analysis.beats}
              oneIndex={oneIndex}
              shift={shift}
              audibleCount={audibleCount}
              totalLanes={track.stems.length}
              onSeek={(t) => engine.seek(t)}
              onChange={(s) => saveEdits({ ...data.edits, sections: s })}
              onReset={() => saveEdits({ ...data.edits, sections: null })}
            />
            {track.stems.map((s) => (
              <StemLane
                key={s.lane}
                lane={s.lane}
                approximate={s.approximate}
                peaks={peaks[s.lane] ?? []}
                progress={progress}
                duration={engine.duration}
                onSeek={(t) => engine.seek(t)}
              />
            ))}
          </section>
          <FocusPanel lanes={track.stems.map((s) => s.lane)} />
        </div>
      </main>
    </div>
  )
}
