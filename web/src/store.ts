import { create } from 'zustand'
import type { MetronomeMode, MetronomeSound } from './audio/engine'

export interface LaneMix {
  muted: boolean
  soloed: boolean
  volume: number // 0..1
}

interface PracticeState {
  mix: Record<string, LaneMix>
  tempo: number // percent of original
  loop: [number, number] | null
  metronome: MetronomeMode
  metronomeSound: MetronomeSound
  initLanes: (lanes: string[]) => void
  toggleMute: (lane: string) => void
  toggleSolo: (lane: string) => void
  setVolume: (lane: string, volume: number) => void
  soloOnly: (lanes: string[]) => void
  setTempo: (tempo: number) => void
  setLoop: (loop: [number, number] | null) => void
  setMetronome: (mode: MetronomeMode) => void
  setMetronomeSound: (sound: MetronomeSound) => void
}

const patch = (mix: Record<string, LaneMix>, lane: string, change: Partial<LaneMix>) => ({
  mix: { ...mix, [lane]: { ...mix[lane], ...change } },
})

export const usePractice = create<PracticeState>()((set) => ({
  mix: {},
  tempo: 100,
  loop: null,
  metronome: 'off',
  metronomeSound: 'click',
  initLanes: (lanes) =>
    set({ mix: Object.fromEntries(lanes.map((l) => [l, { muted: false, soloed: false, volume: 0.8 }])), loop: null }),
  toggleMute: (lane) => set((s) => patch(s.mix, lane, { muted: !s.mix[lane].muted })),
  toggleSolo: (lane) => set((s) => patch(s.mix, lane, { soloed: !s.mix[lane].soloed })),
  setVolume: (lane, volume) => set((s) => patch(s.mix, lane, { volume })),
  soloOnly: (lanes) =>
    set((s) => ({
      mix: Object.fromEntries(Object.entries(s.mix).map(([l, m]) => [l, { ...m, muted: false, soloed: lanes.includes(l) }])),
    })),
  setTempo: (tempo) => set({ tempo }),
  setLoop: (loop) => set({ loop }),
  setMetronome: (metronome) => set({ metronome }),
  setMetronomeSound: (metronomeSound) => set({ metronomeSound }),
}))

/** Whether a lane is heard: any solo wins over mutes. */
export function isAudible(mix: Record<string, LaneMix>, lane: string): boolean {
  const anySolo = Object.values(mix).some((m) => m.soloed)
  return anySolo ? mix[lane].soloed : !mix[lane].muted
}
