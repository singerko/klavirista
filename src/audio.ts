import type {Note} from './score.ts'
export class Piano {
  ctx = new AudioContext()
  master = this.ctx.createGain()
  buses = { L: this.ctx.createGain(), R: this.ctx.createGain(), click: this.ctx.createGain() }
  bank?: AudioBuffer
  mode: 'loading' | 'samples' | 'synthesis' = 'loading'
  private fallback = new Map<number, AudioBuffer>()
  ready: Promise<void>
  voices = new Set<{
    source: AudioScheduledSourceNode
    gain: GainNode
    fadeAt: number
    cut: number
    start: number
    end: number
    cycle: number
  }>()
  constructor(sample: string) {
    const limiter = this.ctx.createDynamicsCompressor()
    this.master.gain.value = 0.78
    this.master.connect(limiter).connect(this.ctx.destination)
    for (const bus of Object.values(this.buses)) bus.connect(this.master)
    this.ready = fetch(sample)
      .then(r => r.arrayBuffer())
      .then(b => this.ctx.decodeAudioData(b))
      .then(b => {
        this.bank = b
        this.mode = 'samples'
      })
      .catch(() => {
        this.mode = 'synthesis'
      })
  }
  get now() {
    return this.ctx.currentTime
  }
  heard() {
    const stamp = this.ctx.getOutputTimestamp?.()
    return stamp?.performanceTime
      ? Math.min(this.now, stamp.contextTime! + (performance.now() - stamp.performanceTime) / 1000)
      : this.now - (this.ctx.outputLatency || this.ctx.baseLatency || 0)
  }
  play(note: Note | null, t: number, offset: number, end: number, cycle: number, accent = false) {
    const c = this.ctx,
      g = c.createGain()
    const src = c.createBufferSource()
    let duration = 0.05,
      from = 0
    if (note && this.bank) {
      const index = Math.round((note.midi - 21) / 3)
      const ratio = 2 ** ((note.midi - 21 - index * 3) / 12)
      src.buffer = this.bank
      src.playbackRate.value = ratio
      from = index * 8 + Math.min(7.7, offset * ratio)
      src.loop = true
      src.loopStart = index * 8 + 7
      src.loopEnd = index * 8 + 7.98
      duration = Infinity
    } else {
      const f = note ? 440 * 2 ** ((note.midi - 69) / 12) : accent ? 1350 : 880
      duration = note ? 8 : 0.05
      let buf = this.fallback.get(f)
      if (!buf) {
        buf = c.createBuffer(1, Math.ceil(duration * 24000), 24000)
        const data = buf.getChannelData(0)
        for (let i = 0; i < data.length; i++) {
          const s = i / 24000,
            x = 2 * Math.PI * f * s
          data[i] = note
            ? 0.22 *
              Math.exp(-s * 0.95) *
              (Math.sin(x) +
                0.32 * Math.sin(2.002 * x) * Math.exp(-2 * s) +
                0.17 * Math.sin(3.008 * x) +
                0.13 * Math.sin(x * 1.004) +
                (Math.random() - 0.5) * Math.exp(-90 * s))
            : 0.22 * Math.sin(x) * Math.exp(-85 * s)
        }
        this.fallback.set(f, buf)
      }
      src.buffer = buf
      from = Math.min(offset, duration - 0.01)
    }
    const fade = c.createGain()
    src
      .connect(g)
      .connect(fade)
      .connect(this.buses[note?.hand ?? 'click'])
    g.gain
      .setValueAtTime(0, t)
      .linearRampToValueAtTime(
        note ? note.velocity / (this.bank ? 9 : 52) : 1,
        t + (offset ? 0.015 : 0.002)
      )
    const v = { source: src, gain: fade, fadeAt: Infinity, cut: Infinity, start: t, end, cycle }
    this.voices.add(v)
    src.onended = () => {
      this.voices.delete(v)
      g.disconnect()
    }
    src.start(t, from)
    if (!note) src.stop(t + duration)
  }
  finish(v: Parameters<typeof this.voices.delete>[0], t: number, tail: number) {
    const a = v.gain.gain
    if (t + tail >= v.cut) return
    a.cancelScheduledValues(t)
    a.setTargetAtTime(0, t, tail / 5)
    v.cut = t + tail
    v.fadeAt = t
  }
  collect() {
    for (const v of this.voices)
      if (v.cut <= this.now) {
        v.source.stop()
        this.voices.delete(v)
      }
  }
  clear(keep = false) {
    const now = this.now
    for (const v of this.voices) {
      if (keep && v.start <= now) {
        if (v.fadeAt >= now) {
          v.gain.gain.cancelScheduledValues(now)
          v.cut = Infinity
        }
        continue
      }
      if (v.start > now) v.source.stop(now)
      else {
        this.finish(v, now, 0.008)
        v.source.stop(now + 0.008)
      }
      this.voices.delete(v)
    }
  }
}
