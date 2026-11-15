// Keyboard shortcuts of the practice view, as pure functions: a key press maps
// to an action, and PracticeView carries the action out.
import type { MetronomeMode } from './audio/engine'
import { step } from './sectionEdits'

export type ShortcutAction =
  | { type: 'toggle-play' }
  | { type: 'jump'; dir: 1 | -1; phrases: boolean }
  | { type: 'restart' }
  | { type: 'tempo'; delta: number }
  | { type: 'tempo-reset' }
  | { type: 'solo'; index: number }
  | { type: 'mute'; index: number }
  | { type: 'full-mix' }
  | { type: 'metronome' }
  | { type: 'metronome-sound' }
  | { type: 'loop' }

export interface KeyPress {
  code: string
  shiftKey: boolean
  ctrlKey: boolean
  metaKey: boolean
  altKey: boolean
  /** Tag name of the focused element, upper case. */
  targetTag: string
}

export const TEMPO_MIN = 50
export const TEMPO_MAX = 120
export const TEMPO_STEP = 5

/** Shown in the UI; keep in step with `shortcutFor`. */
export const SHORTCUT_HELP: { keys: string; does: string }[] = [
  { keys: 'Space', does: 'Play / pause' },
  { keys: '← →', does: 'Previous / next 8-count (Shift: one beat)' },
  { keys: 'Home', does: 'Back to the start of the loop or song' },
  { keys: '↑ ↓', does: `Tempo ±${TEMPO_STEP}% (R: back to 100%)` },
  { keys: '1–5', does: 'Solo a lane (Shift: mute it)' },
  { keys: '0', does: 'Full mix' },
  { keys: 'L', does: 'Loop the section under the playhead' },
  { keys: 'M', does: 'Next metronome mode' },
  { keys: 'V', does: 'Click or spoken count' },
]

/**
 * The action for a key press, or null. Uses `code` (the physical key), so the
 * digit row works on layouts where it types letters, e.g. Lithuanian.
 */
export function shortcutFor(k: KeyPress): ShortcutAction | null {
  if (k.ctrlKey || k.metaKey || k.altKey) return null
  if (['INPUT', 'TEXTAREA', 'SELECT'].includes(k.targetTag)) return null
  // A focused button keeps Space for itself.
  if (k.code === 'Space') return k.targetTag === 'BUTTON' ? null : { type: 'toggle-play' }

  const digit = /^(?:Digit|Numpad)(\d)$/.exec(k.code)
  if (digit) {
    const n = Number(digit[1])
    if (n === 0) return { type: 'full-mix' }
    return { type: k.shiftKey ? 'mute' : 'solo', index: n - 1 }
  }

  switch (k.code) {
    case 'ArrowLeft':
      return { type: 'jump', dir: -1, phrases: !k.shiftKey }
    case 'ArrowRight':
      return { type: 'jump', dir: 1, phrases: !k.shiftKey }
    case 'ArrowUp':
      return { type: 'tempo', delta: TEMPO_STEP }
    case 'ArrowDown':
      return { type: 'tempo', delta: -TEMPO_STEP }
    case 'Home':
      return { type: 'restart' }
    case 'KeyR':
      return { type: 'tempo-reset' }
    case 'KeyL':
      return { type: 'loop' }
    case 'KeyM':
      return { type: 'metronome' }
    case 'KeyV':
      return { type: 'metronome-sound' }
  }
  return null
}

export const clampTempo = (tempo: number) => Math.min(TEMPO_MAX, Math.max(TEMPO_MIN, tempo))

const METRONOME_ORDER: MetronomeMode[] = ['off', 'one', 'taps', 'all']
export const nextMetronome = (mode: MetronomeMode): MetronomeMode =>
  METRONOME_ORDER[(METRONOME_ORDER.indexOf(mode) + 1) % METRONOME_ORDER.length]

/** While playing, a backward jump this soon after a snap point skips to the one before it. */
export const JUMP_BACK_GRACE = 0.4

/**
 * Where a jump lands: the next/previous "1" (or beat, without `phrases`).
 * While playing, the playhead has already moved past the point it just jumped
 * to, so a backward jump looks from slightly earlier; otherwise pressing ←
 * twice would land on the same "1" twice.
 */
export function jumpTarget(
  t: number,
  beats: number[],
  oneIndex: number,
  shift: number,
  phrases: boolean,
  dir: 1 | -1,
  playing: boolean,
): number {
  if (dir > 0) return step(t, beats, oneIndex, shift, phrases, 1)
  const from = playing ? t - JUMP_BACK_GRACE : t
  const to = step(from, beats, oneIndex, shift, phrases, -1)
  // Nothing earlier: go to the very start.
  return to === from ? 0 : to
}
