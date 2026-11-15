import type { MetronomeMode, MetronomeSound } from '../audio/engine'
import { formatTime } from '../counting'
import { usePractice } from '../store'

const TEMPO_PRESETS = [70, 85, 100, 110]
const METRONOME: { mode: MetronomeMode; label: string }[] = [
  { mode: 'off', label: 'Off' },
  { mode: 'one', label: 'On 1' },
  { mode: 'taps', label: '1 + taps' },
  { mode: 'all', label: 'Every beat' },
]
const SOUNDS: { sound: MetronomeSound; label: string }[] = [
  { sound: 'click', label: 'Click' },
  { sound: 'voice', label: 'Voice' },
]

interface Props {
  playing: boolean
  onTogglePlay: () => void
  time: number
  duration: number
  bpm: number
}

export function Transport({ playing, onTogglePlay, time, duration, bpm }: Props) {
  const { tempo, setTempo, metronome, setMetronome, metronomeSound, setMetronomeSound } = usePractice()
  return (
    <section className="panel transport" aria-label="Transport">
      <button className="play" onClick={onTogglePlay} aria-label={playing ? 'Pause' : 'Play'}>
        {playing ? (
          <svg width="24" height="24" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><rect x="6" y="5" width="4" height="14" rx="1" /><rect x="14" y="5" width="4" height="14" rx="1" /></svg>
        ) : (
          <svg width="24" height="24" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M8 5.5v13a1 1 0 0 0 1.5.86l10.5-6.5a1 1 0 0 0 0-1.72L9.5 4.64A1 1 0 0 0 8 5.5z" /></svg>
        )}
      </button>
      <div className="clock">
        <span className="mono big">{formatTime(time)}</span>
        <span className="mono muted small">of {formatTime(duration)}</span>
      </div>

      <div className="tempo">
        <div className="tempo-head">
          <label htmlFor="tempo">Tempo</label>
          <span className="mono accent">{Math.round((bpm * tempo) / 100)} BPM</span>
          <span className="mono muted small">{tempo}% of {Math.round(bpm)}</span>
        </div>
        <input id="tempo" type="range" min={50} max={120} step={1} value={tempo} onChange={(e) => setTempo(Number(e.target.value))} />
        <div className="pills">
          {TEMPO_PRESETS.map((v) => (
            <button key={v} className="pill mono" aria-pressed={tempo === v} onClick={() => setTempo(v)}>{v}%</button>
          ))}
        </div>
      </div>

      <div className="metronome">
        <div className="metronome-head">
          <span className="label">Metronome</span>
          <div className="segmented" role="group" aria-label="Metronome sound">
            {SOUNDS.map((s) => (
              <button key={s.sound} aria-pressed={metronomeSound === s.sound} onClick={() => setMetronomeSound(s.sound)}>{s.label}</button>
            ))}
          </div>
        </div>
        <div className="pills">
          {METRONOME.map((m) => (
            <button key={m.mode} className="pill" aria-pressed={metronome === m.mode} onClick={() => setMetronome(m.mode)}>{m.label}</button>
          ))}
        </div>
      </div>
    </section>
  )
}
