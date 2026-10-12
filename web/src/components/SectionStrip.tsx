import { useRef, useState } from 'react'
import { formatTime } from '../counting'
import { moveBoundary, removeSection, SECTION_TYPES, setType, snap, splitAt, step } from '../sectionEdits'
import { usePractice } from '../store'
import type { Section } from '../types'

interface Props {
  sections: Section[]
  edited: boolean // sections come from the user's edits, not detection
  duration: number
  time: number
  beats: number[]
  oneIndex: number
  shift: number
  audibleCount: number
  totalLanes: number
  onSeek: (t: number) => void
  onChange: (sections: Section[]) => void
  onReset: () => void
}

const pct = (t: number, duration: number) => `${(t / duration) * 100}%`
const sameSpan = (s: Section, loop: [number, number] | null) => !!loop && loop[0] === s.start && loop[1] === s.end

export function SectionStrip(props: Props) {
  const { sections, edited, duration, time, beats, oneIndex, shift, onSeek, onChange, onReset } = props
  const { loop, setLoop } = usePractice()
  const [editing, setEditing] = useState(false)
  const [selected, setSelected] = useState<number | null>(null)
  const [draft, setDraft] = useState<Section[] | null>(null) // live state while dragging a boundary
  const strip = useRef<HTMLDivElement>(null)
  const shown = draft ?? sections

  /**
   * Save an edit. When the edit keeps section indices stable (moving a boundary,
   * relabelling), a loop over section k follows it; otherwise the loop is dropped.
   */
  const commit = (next: Section[], stableIndices: boolean) => {
    const k = sections.findIndex((s) => sameSpan(s, loop))
    if (k >= 0) setLoop(stableIndices && next[k] ? [next[k].start, next[k].end] : null)
    onChange(next)
  }

  const timeAt = (clientX: number) => {
    const r = strip.current!.getBoundingClientRect()
    return Math.min(duration, Math.max(0, ((clientX - r.left) / r.width) * duration))
  }
  // Shift = snap to single beats instead of 8-count phrases. (Not Alt: on Linux, Alt-drag moves the window.)
  const snapTo = (t: number, fine: boolean) => snap(t, beats, oneIndex, shift, !fine)

  const handlePointerDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId)
    setDraft(sections)
    setSelected(null)
  }
  const handlePointerMove = (i: number) => (e: React.PointerEvent<HTMLButtonElement>) => {
    if (!draft) return
    setDraft(moveBoundary(sections, i, snapTo(timeAt(e.clientX), e.shiftKey)))
  }
  const handlePointerUp = () => {
    if (draft && draft !== sections) commit(draft, true)
    setDraft(null)
  }
  const handleKey = (i: number) => (e: React.KeyboardEvent<HTMLButtonElement>) => {
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return
    e.preventDefault()
    const to = step(sections[i].end, beats, oneIndex, shift, !e.shiftKey, e.key === 'ArrowRight' ? 1 : -1)
    commit(moveBoundary(sections, i, to), true)
  }

  const clickSection = (i: number) => {
    const s = shown[i]
    if (editing) {
      setSelected(i === selected ? null : i)
      onSeek(s.start)
      return
    }
    setLoop(sameSpan(s, loop) ? null : [s.start, s.end])
    onSeek(s.start)
  }

  const sel = selected !== null && selected < sections.length ? selected : null

  return (
    <div className="lane-grid">
      <div className="lanes-head">
        <span className="label">Instruments</span>
        <span className="muted small">{props.audibleCount} of {props.totalLanes} playing</span>
      </div>
      <div className="sections-wrap">
        <div className="sections-head muted small">
          <span>
            {editing ? 'Drag a boundary (Shift = single beats) or select a section' : 'Sections — click one to loop it'}
            {edited && !editing && <span className="edited-chip">edited</span>}
          </span>
          <span className="row">
            {loop && !editing && <button className="link-button" onClick={() => setLoop(null)}>Clear loop</button>}
            <button
              className="link-button"
              aria-pressed={editing}
              onClick={() => {
                setEditing(!editing)
                setSelected(null)
              }}
            >
              {editing ? 'Done' : 'Edit sections'}
            </button>
          </span>
        </div>

        <div ref={strip} className={`sections${editing ? ' editing' : ''}`}>
          {shown.map((s, i) => {
            const looping = sameSpan(s, loop)
            const current = time >= s.start && time < s.end
            const state = editing ? (i === sel ? ' selected' : '') : looping ? ' looping' : current ? ' current' : ''
            return (
              <button
                key={i}
                className={`section type-${s.type}${state}`}
                style={{ left: `calc(${pct(s.start, duration)} + 1px)`, width: `calc(${pct(s.end - s.start, duration)} - 2px)` }}
                aria-pressed={editing ? i === sel : looping}
                title={`${s.type} ${formatTime(s.start)}–${formatTime(s.end)}`}
                onClick={() => clickSection(i)}
              >
                {s.type}
              </button>
            )
          })}
          {editing &&
            shown.slice(0, -1).map((s, i) => (
              <button
                key={`b${i}`}
                className="section-handle"
                style={{ left: pct(s.end, duration) }}
                aria-label={`Boundary between ${s.type} and ${shown[i + 1].type} at ${formatTime(s.end)}. Arrow keys move it by an 8-count, Shift+arrow by a beat.`}
                onPointerDown={handlePointerDown}
                onPointerMove={handlePointerMove(i)}
                onPointerUp={handlePointerUp}
                onPointerCancel={() => setDraft(null)}
                onKeyDown={handleKey(i)}
              />
            ))}
        </div>

        {editing && (
          <div className="section-tools">
            <div className="pills" role="group" aria-label="Section type">
              {SECTION_TYPES.map((type) => (
                <button
                  key={type}
                  className="pill"
                  disabled={sel === null}
                  aria-pressed={sel !== null && sections[sel].type === type}
                  onClick={() => sel !== null && commit(setType(sections, sel, type), true)}
                >
                  {type}
                </button>
              ))}
            </div>
            <div className="pills">
              <button className="pill" onClick={() => commit(splitAt(sections, snapTo(time, false)), false)}>
                Split at playhead
              </button>
              <button
                className="pill"
                disabled={sel === null || sections.length <= 1}
                onClick={() => {
                  if (sel === null) return
                  commit(removeSection(sections, sel), false)
                  setSelected(null)
                }}
              >
                Remove section
              </button>
              <button
                className="pill"
                disabled={!edited}
                onClick={() => {
                  setSelected(null)
                  setLoop(null)
                  onReset()
                }}
              >
                Reset to detected
              </button>
            </div>
          </div>
        )}
        {loop && <div className="sr-only">Looping {formatTime(loop[0])} to {formatTime(loop[1])} of {formatTime(duration)}</div>}
      </div>
    </div>
  )
}
