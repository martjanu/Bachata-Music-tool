import SignalsmithStretch, { type StretchNode } from 'signalsmith-stretch'

/**
 * Plays all stems of a track in lockstep with tempo change at constant pitch.
 *
 * Every stem goes into ONE Signalsmith Stretch node, as a 2-channel pair or,
 * for a mono lane, a single channel, so one schedule() call moves every stem:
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
    voice: AudioBuffer[],
  ) {
    this.duration = duration
    this.clicks = new ClickScheduler(ctx, voice, () => this.time(), () => (this.playing ? this.rate : 0))
  }

  static async load(
    stems: { lane: string; url: string; mono?: boolean }[],
    onProgress?: (done: number, total: number) => void,
  ): Promise<PracticeEngine> {
    // Stems are decoded at the context's rate. The sources are 44.1 kHz, so the
    // usual 48 kHz default would only cost memory.
    const ctx = new AudioContext({ latencyHint: 'interactive', sampleRate: STEM_SAMPLE_RATE })
    let done = 0
    const voice = loadCountVoice(ctx)
    const buffers = await Promise.all(
      stems.map(async (s) => {
        const data = await fetch(s.url).then((r) => r.arrayBuffer())
        const buf = await ctx.decodeAudioData(data)
        onProgress?.(++done, stems.length)
        return buf
      }),
    )

    // A stereo stem takes two channels of the stretch node, a mono one a single
    // channel. `first[i]` is where stem i starts.
    const length = Math.max(...buffers.map((b) => b.length))
    const channels: Float32Array[] = []
    const first: number[] = []
    const isMono = buffers.map((buf, i) => stems[i].mono || buf.numberOfChannels === 1)
    buffers.forEach((buf, i) => {
      first.push(channels.length)
      const left = buf.getChannelData(0)
      if (buf.numberOfChannels === 1) channels.push(padTo(left, length))
      else if (isMono[i]) channels.push(downmix(left, buf.getChannelData(1), length))
      else channels.push(padTo(left, length), padTo(buf.getChannelData(1), length))
    })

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
      const gain = ctx.createGain()
      if (isMono[i]) {
        // One channel into the gain; the stereo master puts it in the centre.
        splitter.connect(gain, first[i])
      } else {
        const merger = ctx.createChannelMerger(2)
        splitter.connect(merger, first[i], 0)
        splitter.connect(merger, first[i] + 1, 1)
        merger.connect(gain)
      }
      gain.connect(master)
      gains.set(s.lane, gain)
    })

    return new PracticeEngine(ctx, stretch, gains, length / ctx.sampleRate, await voice)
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

  setMetronome(
    beats: number[],
    countOf: (beatIndex: number) => number,
    mode: MetronomeMode,
    sound: MetronomeSound = 'click',
  ): void {
    this.clicks.configure(beats, countOf, mode, sound)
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
/** What marks a beat: a click, or a voice saying its count. */
export type MetronomeSound = 'click' | 'voice'

/**
 * The spoken numbers 1..8 (web/public/count, made by tools/make_count_voice.py).
 * Each sample starts right at the word, so it can be scheduled on the beat like
 * a click. Returns [] when they cannot be loaded; the voice then falls back to clicks.
 */
async function loadCountVoice(ctx: AudioContext): Promise<AudioBuffer[]> {
  try {
    return await Promise.all(
      [1, 2, 3, 4, 5, 6, 7, 8].map(async (n) => {
        const r = await fetch(`${import.meta.env.BASE_URL}count/${n}.wav`)
        if (!r.ok) throw new Error(r.statusText)
        return ctx.decodeAudioData(await r.arrayBuffer())
      }),
    )
  } catch {
    return []
  }
}

/** Look-ahead scheduler: every 25 ms, queue clicks for beats in the next ~120 ms of output. */
class ClickScheduler {
  private beats: number[] = []
  private countOf: (i: number) => number = () => 1
  private mode: MetronomeMode = 'off'
  private sound: MetronomeSound = 'click'
  private lastScheduled = -1
  private lastTime = 0
  private timer: number

  constructor(
    private ctx: AudioContext,
    private voice: AudioBuffer[],
    private songTime: () => number,
    private rate: () => number,
  ) {
    this.timer = window.setInterval(() => this.tick(), 25)
  }

  configure(beats: number[], countOf: (i: number) => number, mode: MetronomeMode, sound: MetronomeSound) {
    this.beats = beats
    this.countOf = countOf
    this.mode = mode
    this.sound = sound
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
      if (!audible) continue
      const when = this.ctx.currentTime + (this.beats[i] - t) / rate
      const word = this.sound === 'voice' ? this.voice[count - 1] : undefined
      if (word) this.say(when, word, count === 1 ? 1 : 0.7)
      else this.click(when, count === 1 ? 1600 : tap ? 1100 : 800)
    }
  }

  private say(when: number, word: AudioBuffer, gain: number) {
    const src = this.ctx.createBufferSource()
    const vol = this.ctx.createGain()
    src.buffer = word
    vol.gain.value = gain
    src.connect(vol).connect(this.ctx.destination)
    src.start(when)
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

/** Matches SAMPLE_RATE in server/src/bachata/config.py. */
const STEM_SAMPLE_RATE = 44100

/** (left + right) / 2, zero-padded to `length`. */
function downmix(left: Float32Array, right: Float32Array, length: number): Float32Array {
  const out = new Float32Array(length)
  for (let i = 0; i < left.length; i++) out[i] = (left[i] + right[i]) / 2
  return out
}

function padTo(data: Float32Array, length: number): Float32Array {
  if (data.length === length) return data
  const out = new Float32Array(length)
  out.set(data)
  return out
}
