import { describe, expect, it } from 'vitest'
import { clampTempo, jumpTarget, nextMetronome, shortcutFor, type KeyPress } from './shortcuts'

const press = (code: string, extra: Partial<KeyPress> = {}): KeyPress => ({
  code,
  shiftKey: false,
  ctrlKey: false,
  metaKey: false,
  altKey: false,
  targetTag: 'BODY',
  ...extra,
})

describe('shortcutFor', () => {
  it('maps keys to actions', () => {
    expect(shortcutFor(press('Space'))).toEqual({ type: 'toggle-play' })
    expect(shortcutFor(press('ArrowLeft'))).toEqual({ type: 'jump', dir: -1, phrases: true })
    expect(shortcutFor(press('ArrowRight', { shiftKey: true }))).toEqual({ type: 'jump', dir: 1, phrases: false })
    expect(shortcutFor(press('ArrowUp'))).toEqual({ type: 'tempo', delta: 5 })
    expect(shortcutFor(press('ArrowDown'))).toEqual({ type: 'tempo', delta: -5 })
    expect(shortcutFor(press('KeyR'))).toEqual({ type: 'tempo-reset' })
    expect(shortcutFor(press('Home'))).toEqual({ type: 'restart' })
    expect(shortcutFor(press('KeyL'))).toEqual({ type: 'loop' })
    expect(shortcutFor(press('KeyM'))).toEqual({ type: 'metronome' })
    expect(shortcutFor(press('KeyV'))).toEqual({ type: 'metronome-sound' })
    expect(shortcutFor(press('KeyQ'))).toBeNull()
  })

  it('uses the digit row for lanes', () => {
    expect(shortcutFor(press('Digit1'))).toEqual({ type: 'solo', index: 0 })
    expect(shortcutFor(press('Digit5', { shiftKey: true }))).toEqual({ type: 'mute', index: 4 })
    expect(shortcutFor(press('Numpad3'))).toEqual({ type: 'solo', index: 2 })
    expect(shortcutFor(press('Digit0'))).toEqual({ type: 'full-mix' })
  })

  it('stays out of the way of text fields, sliders and browser shortcuts', () => {
    expect(shortcutFor(press('ArrowLeft', { targetTag: 'INPUT' }))).toBeNull()
    expect(shortcutFor(press('KeyL', { targetTag: 'TEXTAREA' }))).toBeNull()
    expect(shortcutFor(press('KeyR', { ctrlKey: true }))).toBeNull()
    expect(shortcutFor(press('ArrowLeft', { altKey: true }))).toBeNull()
    expect(shortcutFor(press('KeyL', { metaKey: true }))).toBeNull()
  })

  it('leaves Space to a focused button, but not the other keys', () => {
    expect(shortcutFor(press('Space', { targetTag: 'BUTTON' }))).toBeNull()
    expect(shortcutFor(press('KeyM', { targetTag: 'BUTTON' }))).toEqual({ type: 'metronome' })
  })
})

describe('jumpTarget', () => {
  // Beats every 0.5 s from 1.0; beat 2 (t = 2.0) is the first "1", beat 10 (t = 6.0) the next.
  const beats = Array.from({ length: 24 }, (_, i) => 1 + i * 0.5)
  const jump = (t: number, phrases: boolean, dir: 1 | -1, playing = false) =>
    jumpTarget(t, beats, 2, 0, phrases, dir, playing)

  it('moves by 8-counts', () => {
    expect(jump(3.2, true, 1)).toBe(6)
    expect(jump(6, true, 1)).toBe(10)
    expect(jump(7.1, true, -1)).toBe(6)
    expect(jump(6, true, -1)).toBe(2)
  })

  it('moves by single beats', () => {
    expect(jump(3.2, false, 1)).toBe(3.5)
    expect(jump(3.2, false, -1)).toBe(3)
  })

  it('goes to the start when nothing is earlier', () => {
    expect(jump(1.5, true, -1)).toBe(0)
    expect(jump(0, true, -1)).toBe(0)
  })

  it('skips back a whole phrase when pressed again while playing', () => {
    expect(jump(6.2, true, -1, true)).toBe(2)
    expect(jump(6.2, true, -1, false)).toBe(6)
    expect(jump(7.5, true, -1, true)).toBe(6)
  })

  it('stays put at the end', () => {
    expect(jump(12.5, false, 1)).toBe(12.5)
  })
})

it('clamps tempo and cycles the metronome', () => {
  expect(clampTempo(45)).toBe(50)
  expect(clampTempo(125)).toBe(120)
  expect(clampTempo(85)).toBe(85)
  expect(nextMetronome('off')).toBe('one')
  expect(nextMetronome('all')).toBe('off')
})
