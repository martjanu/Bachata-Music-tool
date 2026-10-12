import { memo, useEffect, useRef } from 'react'
import { laneInfo } from '../lanes'
import { isAudible, usePractice } from '../store'

interface LaneProps {
  lane: string
  approximate: boolean
  peaks: number[]
  progress: number
  duration: number
  onSeek: (t: number) => void
}

export function StemLane({ lane, approximate, peaks, progress, duration, onSeek }: LaneProps) {
  const info = laneInfo(lane)
  const { mix, loop, toggleMute, toggleSolo, setVolume } = usePractice()
  const m = mix[lane]
  if (!m) return null
  const audible = isAudible(mix, lane)

  return (
    <div className="lane-grid lane">
      <div className="lane-controls">
        <span className="lane-color" style={{ background: info.color }} />
        <div className="lane-body">
          <div className="lane-title">
            <span className="lane-name">{info.name}</span>
            <span className="muted small ellipsis">{approximate ? `${info.role} (approximate)` : info.role}</span>
          </div>
          <div className="row">
            <button className="ms mono" aria-pressed={m.muted} aria-label={`Mute ${info.name}`} onClick={() => toggleMute(lane)}>M</button>
            <button
              className="ms mono"
              aria-pressed={m.soloed}
              aria-label={`Solo ${info.name}`}
              style={m.soloed ? { background: info.color, borderColor: info.color } : undefined}
              onClick={() => toggleSolo(lane)}
            >
              S
            </button>
            <input
              type="range"
              min={0}
              max={1}
              step={0.01}
              value={m.volume}
              aria-label={`${info.name} volume`}
              onChange={(e) => setVolume(lane, Number(e.target.value))}
            />
          </div>
        </div>
      </div>
      <div
        className="wave"
        onClick={(e) => {
          const r = e.currentTarget.getBoundingClientRect()
          onSeek(((e.clientX - r.left) / r.width) * duration)
        }}
      >
        {loop && (
          <div className="wave-loop" style={{ left: `${(loop[0] / duration) * 100}%`, width: `${((loop[1] - loop[0]) / duration) * 100}%` }} />
        )}
        <Waveform peaks={peaks} color={audible ? info.color : '#4A4C55'} volume={m.volume} />
        <div className="playhead" style={{ left: `${progress * 100}%` }} />
      </div>
    </div>
  )
}

/** Canvas waveform; redraws only when its inputs change, not every frame. */
const Waveform = memo(function Waveform({ peaks, color, volume }: { peaks: number[]; color: string; volume: number }) {
  const canvas = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const el = canvas.current
    if (!el) return
    const draw = () => {
      const dpr = window.devicePixelRatio || 1
      const w = el.clientWidth
      const h = el.clientHeight
      el.width = w * dpr
      el.height = h * dpr
      const g = el.getContext('2d')!
      g.scale(dpr, dpr)
      g.clearRect(0, 0, w, h)
      g.fillStyle = color
      const bars = Math.max(1, Math.floor(w / 3))
      const scale = 0.35 + 0.65 * volume
      for (let i = 0; i < bars; i++) {
        const a = Math.floor((i / bars) * peaks.length)
        const b = Math.max(a + 1, Math.floor(((i + 1) / bars) * peaks.length))
        let peak = 0
        for (let j = a; j < b && j < peaks.length; j++) peak = Math.max(peak, peaks[j])
        const bh = Math.max(2, peak * scale * (h - 8))
        g.fillRect(i * 3, (h - bh) / 2, 2, bh)
      }
    }
    draw()
    const ro = new ResizeObserver(draw)
    ro.observe(el)
    return () => ro.disconnect()
  }, [peaks, color, volume])
  return <canvas ref={canvas} className="wave-canvas" aria-hidden="true" />
})
