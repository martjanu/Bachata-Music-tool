// Pure edits on a section list. Every function returns a new list that still
// tiles the track (contiguous, non-empty), which the server also validates.
import { countForBeat } from './counting'
import type { Section, SectionType } from './types'

export const SECTION_TYPES: SectionType[] = ['intro', 'derecho', 'majao', 'mambo', 'break', 'outro']

/** Shortest section an edit may leave behind, seconds. */
export const MIN_SECTION = 1

/** Move the boundary between sections i and i+1 to `t`, clamped so neither collapses. */
export function moveBoundary(sections: Section[], i: number, t: number): Section[] {
  if (i < 0 || i >= sections.length - 1) return sections
  const lo = sections[i].start + MIN_SECTION
  const hi = sections[i + 1].end - MIN_SECTION
  if (lo > hi) return sections
  const at = Math.min(hi, Math.max(lo, t))
  return sections.map((s, j) => (j === i ? { ...s, end: at } : j === i + 1 ? { ...s, start: at } : s))
}

/** Split the section containing `t` in two; both halves keep its type. */
export function splitAt(sections: Section[], t: number): Section[] {
  const i = sections.findIndex((s) => t >= s.start && t < s.end)
  if (i < 0) return sections
  const s = sections[i]
  if (t - s.start < MIN_SECTION || s.end - t < MIN_SECTION) return sections
  return [...sections.slice(0, i), { ...s, end: t }, { ...s, start: t }, ...sections.slice(i + 1)]
}

/** Remove section i; its time goes to the previous section (or the next, for the first). */
export function removeSection(sections: Section[], i: number): Section[] {
  if (sections.length <= 1 || i < 0 || i >= sections.length) return sections
  const out = sections.filter((_, j) => j !== i)
  if (i === 0) out[0] = { ...out[0], start: sections[0].start }
  else out[i - 1] = { ...out[i - 1], end: sections[i].end }
  return out
}

export function setType(sections: Section[], i: number, type: SectionType): Section[] {
  return sections.map((s, j) => (j === i ? { ...s, type } : s))
}

/**
 * Snap a time to the nearest beat. With `phrases`, only beats that are a "1"
 * count, since bachata sections change on 8-count boundaries.
 */
export function snap(t: number, beats: number[], oneIndex: number, shift: number, phrases: boolean): number {
  let best = t
  let bestDist = Infinity
  for (let i = 0; i < beats.length; i++) {
    if (phrases && countForBeat(i, oneIndex, shift) !== 1) continue
    const d = Math.abs(beats[i] - t)
    if (d < bestDist) {
      best = beats[i]
      bestDist = d
    }
  }
  return best
}

/** The snap target one step before/after `t` (for keyboard nudging). */
export function step(t: number, beats: number[], oneIndex: number, shift: number, phrases: boolean, dir: 1 | -1): number {
  const candidates = beats.filter((_, i) => !phrases || countForBeat(i, oneIndex, shift) === 1)
  if (dir > 0) return candidates.find((b) => b > t + 1e-3) ?? t
  for (let i = candidates.length - 1; i >= 0; i--) if (candidates[i] < t - 1e-3) return candidates[i]
  return t
}
