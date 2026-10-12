const TAGS: Record<number, string> = { 1: 'one', 4: 'tap', 5: 'five', 8: 'tap' }

interface Props {
  count: number | null
  shift: number
  onShift: (shift: number) => void
}

export function BeatCounter({ count, shift, onShift }: Props) {
  return (
    <section className="beat-counter" aria-label="Beat counter">
      <div className="beat-legend">
        <span className="label">Count</span>
        <span className="muted small">Wrong 1? Move it:</span>
        <div className="pills">
          <button className="pill mono" onClick={() => onShift(shift - 1)} aria-label="Move the 1 one beat earlier">−1</button>
          <button className="pill mono" onClick={() => onShift(shift + 1)} aria-label="Move the 1 one beat later">+1</button>
        </div>
      </div>
      <div className="beats" aria-live="off">
        {Array.from({ length: 8 }, (_, i) => i + 1).map((n) => (
          <div key={n} className={`beat${n === 4 || n === 8 ? ' tap' : ''}${n === count ? ' active' : ''}`}>
            <span className="mono beat-n">{n}</span>
            <span className="beat-tag">{TAGS[n] ?? ''}</span>
          </div>
        ))}
      </div>
    </section>
  )
}
