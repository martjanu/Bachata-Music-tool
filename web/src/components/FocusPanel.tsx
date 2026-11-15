import { laneInfo, PRESETS } from '../lanes'
import { SHORTCUT_HELP } from '../shortcuts'
import { usePractice } from '../store'

export function FocusPanel({ lanes }: { lanes: string[] }) {
  const { mix, soloOnly } = usePractice()
  const soloed = lanes.filter((l) => mix[l]?.soloed)
  const anyMuted = lanes.some((l) => mix[l]?.muted)

  return (
    <aside className="panel focus" aria-label="Practice focus">
      <h2>Practice focus</h2>
      <p className="muted small">Solo what carries the thing you are training. You can still fine-tune each lane.</p>
      {PRESETS.filter((p) => p.solo.every((l) => lanes.includes(l))).map((p) => {
        const active = p.solo.length === soloed.length && p.solo.every((l) => soloed.includes(l)) && (p.solo.length > 0 || !anyMuted)
        return (
          <button key={p.title} className="preset" aria-pressed={active} onClick={() => soloOnly(p.solo)}>
            <span className="preset-title">{p.title}</span>
            <span className="muted small">{p.description}</span>
            <span className="chips">
              {(p.solo.length ? p.solo : lanes).map((l) => (
                <span key={l} className="chip mono" style={{ color: laneInfo(l).color }}>{laneInfo(l).name}</span>
              ))}
            </span>
          </button>
        )
      })}
      <details className="shortcuts">
        <summary className="muted small">Keyboard shortcuts</summary>
        <dl>
          {SHORTCUT_HELP.map((s) => (
            <div key={s.keys}>
              <dt className="mono">{s.keys}</dt>
              <dd className="muted small">{s.does}</dd>
            </div>
          ))}
        </dl>
      </details>
    </aside>
  )
}
