import SignalsmithStretch, { type StretchNode } from 'signalsmith-stretch'

/**
 * Plays all stems of a track in lockstep with tempo change at constant pitch.
 *
 * Every stem goes into ONE Signalsmith Stretch node as a 2-channel pair
 * (stem i → channels 2i, 2i+1), so one schedule() call moves every stem:
 * they cannot drift. Its output is split back per stem, through a gain
 * (mute/solo/volume), and summed.
 *
 *   stretch(2N ch) → splitter → [merger(2) → gain]×N → master → speakers
 *
 * The metronome is scheduled AFTER the stretcher, from beat times converted
 * to output time, so clicks stay sharp at any tempo.
 */
export class PracticeEngine {
  readonly duration: number
  private playing = false
  /** Position while paused; the stretch node only reports time while it runs. */
  private pausedAt = 0
  private rate = 1
  private loop: [number, number] | null = null
  private clicks: ClickScheduler

  private constructor(
    private ctx: AudioContext,
    private stretch: StretchNode,
    private gains: Map<string, GainNode>,
    duration: number,
  ) {
    this.duration = duration
    this.clicks = new ClickScheduler(ctx, () => this.time(), () => (this.playing ? this.rate : 0))
  }

  static async load(
    stems: { lane: string; url: string }[],
    onProgress?: (done: number, total: number) => void,
  ): Promise<PracticeEngine> {
    const ctx = new AudioContext({ latencyHint: 'interactive' })
    let done = 0
    const buffers = await Promise.all(
      stems.map(async (s) => {
        const data = await fetch(s.url).then((r) => r.arrayBuffer())
        const buf = await ctx.decodeAudioData(data)
        onProgress?.(++done, stems.length)
        return buf
      }),
    )

    const length = Math.max(...buffers.map((b) => b.length))
    const channels: Float32Array[] = []
    for (const buf of buffers) {
      const left = buf.getChannelData(0)
      const right = buf.numberOfChannels > 1 ? buf.getChannelData(1) : left
      channels.push(padTo(left, length), padTo(right, length))
    }

    const stretch = await SignalsmithStretch(ctx, {
      numberOfInputs: 1,
      numberOfOutputs: 1,
      outputChannelCount: [channels.length],
    })
    await stretch.addBuffers(channels)
    stretch.setUpdateInterval(0.02)

    const master = ctx.createGain()
    master.connect(ctx.destination)
    const splitter = ctx.createChannelSplitter(channels.length)
    stretch.connect(splitter)
    const gains = new Map<string, GainNode>()
    stems.forEach((s, i) => {
      const merger = ctx.createChannelMerger(2)
      splitter.connect(merger, 2 * i, 0)
      splitter.connect(merger, 2 * i + 1, 1)
      const gain = ctx.createGain()
      merger.connect(gain).connect(master)
      gains.set(s.lane, gain)
    })

    return new PracticeEngine(ctx, stretch, gains, length / ctx.sampleRate)
  }

  /** Current position in the song, seconds. */
  time(): number {
    return this.playing ? this.stretch.inputTime : this.pausedAt
  }

  isPlaying(): boolean {
    return this.playing
  }

  async play(): Promise<void> {
    await this.ctx.resume()
    const at = this.pausedAt >= this.duration ? 0 : this.pausedAt
    this.stretch.schedule({ active: true, input: at, rate: this.rate, ...this.loopFields() })
    this.playing = true
  }

  pause(): void {
    this.pausedAt = this.stretch.inputTime
    this.stretch.schedule({ active: false })
    this.playing = false
  }

  seek(t: number): void {
    const at = Math.max(0, Math.min(t, this.duration))
    this.pausedAt = at
    if (this.playing) this.stretch.schedule({ input: at })
    this.clicks.reset()
  }

  setRate(rate: number): void {
    this.rate = rate
    this.stretch.schedule({ rate })
  }

  setLoop(loop: [number, number] | null): void {
    this.loop = loop
    this.stretch.schedule(this.loopFields())
  }

  /** Linear gain per lane; 0 mutes. Ramped briefly to avoid clicks. */
  setLaneGain(lane: string, gain: number): void {
    this.gains.get(lane)?.gain.setTargetAtTime(gain, this.ctx.currentTime, 0.015)
  }

  setMetronome(beats: number[], countOf: (beatIndex: number) => number, mode: MetronomeMode): void {
    this.clicks.configure(beats, countOf, mode)
  }

  async dispose(): Promise<void> {
    this.clicks.stop()
    this.stretch.disconnect()
    await this.ctx.close()
  }

  private loopFields() {
    const [loopStart, loopEnd] = this.loop ?? [0, 0]
    return { loopStart, loopEnd }
  }
}

export type MetronomeMode = 'off' | 'one' | 'taps' | 'all'

/** Look-ahead scheduler: every 25 ms, queue clicks for beats in the next ~120 ms of output. */
class ClickScheduler {
  private beats: number[] = []
  private countOf: (i: number) => number = () => 1
  private mode: MetronomeMode = 'off'
  private lastScheduled = -1
  private lastTime = 0
  private timer: number

  constructor(
    private ctx: AudioContext,
    private songTime: () => number,
    private rate: () => number,
  ) {
    this.timer = window.setInterval(() => this.tick(), 25)
  }

  configure(beats: number[], countOf: (i: number) => number, mode: MetronomeMode) {
    this.beats = beats
    this.countOf = countOf
    this.mode = mode
    this.reset()
  }

  reset() {
    this.lastScheduled = -1
  }

  stop() {
    clearInterval(this.timer)
  }

  private tick() {
    const rate = this.rate()
    const t = this.songTime()
    if (t < this.lastTime) this.reset() // looped or seeked backwards
    this.lastTime = t
    if (this.mode === 'off' || rate === 0) return

    const horizon = t + 0.12 * rate
    for (let i = Math.max(this.lastScheduled + 1, 0); i < this.beats.length && this.beats[i] < horizon; i++) {
      this.lastScheduled = i
      if (this.beats[i] < t) continue
      const count = this.countOf(i)
      const tap = count === 4 || count === 8
      const audible = this.mode === 'all' || (this.mode === 'one' && count === 1) || (this.mode === 'taps' && (tap || count === 1))
      if (audible) this.click(this.ctx.currentTime + (this.beats[i] - t) / rate, count === 1 ? 1600 : tap ? 1100 : 800)
    }
  }

  private click(when: number, freq: number) {
    const osc = this.ctx.createOscillator()
    const env = this.ctx.createGain()
    osc.frequency.value = freq
    env.gain.setValueAtTime(0.0001, when)
    env.gain.exponentialRampToValueAtTime(0.5, when + 0.002)
    env.gain.exponentialRampToValueAtTime(0.0001, when + 0.05)
    osc.connect(env).connect(this.ctx.destination)
    osc.start(when)
    osc.stop(when + 0.06)
  }
}

function padTo(data: Float32Array, length: number): Float32Array {
  if (data.length === length) return data
  const out = new Float32Array(length)
  out.set(data)
  return out
}
