import { describe, expect, it } from 'vitest'
import { moveBoundary, removeSection, setType, snap, splitAt, step } from './sectionEdits'
import type { Section } from './types'

const S: Section[] = [
  { type: 'intro', start: 0, end: 10 },
  { type: 'derecho', start: 10, end: 40 },
  { type: 'mambo', start: 40, end: 60 },
]

const tiles = (xs: Section[]) => xs.every((s, i) => s.end > s.start && (i === 0 || xs[i - 1].end === s.start))

describe('moveBoundary', () => {
  it('moves the shared edge of two neighbours', () => {
    const out = moveBoundary(S, 0, 15)
    expect(out[0].end).toBe(15)
    expect(out[1].start).toBe(15)
    expect(tiles(out)).toBe(true)
  })
  it('never collapses a neighbour', () => {
    expect(moveBoundary(S, 0, -5)[0].end).toBe(1)
    expect(moveBoundary(S, 0, 100)[1].start).toBe(39)
  })
  it('ignores the outer edges', () => {
    expect(moveBoundary(S, 2, 50)).toBe(S)
  })
})

describe('splitAt', () => {
  it('splits the section under t, keeping its type', () => {
    const out = splitAt(S, 25)
    expect(out.map((s) => [s.type, s.start, s.end])).toEqual([
      ['intro', 0, 10],
      ['derecho', 10, 25],
      ['derecho', 25, 40],
      ['mambo', 40, 60],
    ])
  })
  it('refuses slivers', () => {
    expect(splitAt(S, 10.5)).toBe(S)
  })
})

describe('removeSection', () => {
  it('gives the time to the previous section', () => {
    expect(removeSection(S, 1).map((s) => [s.type, s.start, s.end])).toEqual([
      ['intro', 0, 40],
      ['mambo', 40, 60],
    ])
  })
  it('gives the first section to the next one', () => {
    expect(removeSection(S, 0)[0]).toEqual({ type: 'derecho', start: 0, end: 40 })
  })
  it('keeps the last remaining section', () => {
    expect(removeSection([S[0]], 0)).toEqual([S[0]])
  })
})

it('setType relabels one section', () => {
  expect(setType(S, 1, 'break')[1].type).toBe('break')
})

describe('snap and step', () => {
  const beats = Array.from({ length: 24 }, (_, i) => i * 0.5) // 0, 0.5, … 11.5; "1"s at 0, 4, 8 with oneIndex 0
  it('snaps to phrase starts or beats', () => {
    expect(snap(5.1, beats, 0, 0, true)).toBe(4)
    expect(snap(5.1, beats, 0, 0, false)).toBe(5)
    expect(snap(5.1, beats, 0, 2, true)).toBe(5) // shifted 1 moves the phrase grid
  })
  it('steps to the next or previous target', () => {
    expect(step(4, beats, 0, 0, true, 1)).toBe(8)
    expect(step(4, beats, 0, 0, true, -1)).toBe(0)
    expect(step(4, beats, 0, 0, false, 1)).toBe(4.5)
  })
})
