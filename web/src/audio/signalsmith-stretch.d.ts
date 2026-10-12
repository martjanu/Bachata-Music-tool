// Types for signalsmith-stretch (ships JS only). See its README for semantics.
declare module 'signalsmith-stretch' {
  export interface StretchSchedule {
    /** AudioContext time for this change. */
    output?: number
    active?: boolean
    /** Position in the input buffer, seconds. */
    input?: number
    rate?: number
    semitones?: number
    tonalityHz?: number
    formantSemitones?: number
    formantCompensation?: boolean
    formantBaseHz?: number
    /** Auto-loop a section of the input. Disabled when loopStart === loopEnd. */
    loopStart?: number
    loopEnd?: number
  }

  export interface StretchNode extends AudioWorkletNode {
    readonly inputTime: number
    schedule(change: StretchSchedule): void
    start(when?: number, offset?: number, duration?: number, rate?: number, semitones?: number): void
    stop(when?: number): void
    addBuffers(channels: Float32Array[]): Promise<number>
    dropBuffers(toSeconds?: number): Promise<{ start: number; end: number }>
    latency(): number
    setUpdateInterval(seconds: number, callback?: (inputTime: number) => void): void
    configure(config: {
      blockMs?: number | null
      intervalMs?: number
      splitComputation?: boolean
      preset?: 'default' | 'cheaper'
    }): void
  }

  export default function SignalsmithStretch(
    context: BaseAudioContext,
    options?: AudioWorkletNodeOptions,
  ): Promise<StretchNode>
}
