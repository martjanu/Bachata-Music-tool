// Mirrors server/src/bachata/pipeline/counting.py.

/** The 1..8 count of beat `index`. */
export function countForBeat(index: number, oneIndex: number, shift = 0): number {
  return ((((index - oneIndex - shift) % 8) + 8) % 8) + 1
}

/** Index of the last beat at or before `t`, or -1 before the first beat. */
export function beatIndexAt(beats: number[], t: number): number {
  let lo = 0
  let hi = beats.length - 1
  let found = -1
  while (lo <= hi) {
    const mid = (lo + hi) >> 1
    if (beats[mid] <= t) {
      found = mid
      lo = mid + 1
    } else {
      hi = mid - 1
    }
  }
  return found
}

export function formatTime(t: number): string {
  const m = Math.floor(t / 60)
  const s = Math.floor(t % 60)
  return `${m}:${s.toString().padStart(2, '0')}`
}
