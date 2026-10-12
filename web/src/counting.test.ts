import { describe, expect, it } from 'vitest'
import { beatIndexAt, countForBeat, formatTime } from './counting'

describe('countForBeat', () => {
  it('matches the Python implementation', () => {
    expect([2, 3, 4, 5, 6, 7, 8, 9, 10, 11].map((i) => countForBeat(i, 2))).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 1, 2])
    expect(countForBeat(0, 2)).toBe(7)
    expect(countForBeat(2, 2, 1)).toBe(8)
  })
})

describe('beatIndexAt', () => {
  const beats = [0.5, 1.0, 1.5, 2.0]
  it('finds the last beat at or before t', () => {
    expect(beatIndexAt(beats, 0.2)).toBe(-1)
    expect(beatIndexAt(beats, 0.5)).toBe(0)
    expect(beatIndexAt(beats, 1.7)).toBe(2)
    expect(beatIndexAt(beats, 9)).toBe(3)
  })
})

it('formats time', () => {
  expect(formatTime(222.9)).toBe('3:42')
  expect(formatTime(5)).toBe('0:05')
})
