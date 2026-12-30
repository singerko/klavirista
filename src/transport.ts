import { Diagnostics } from './diagnostics.ts'
import {lower,slot,soundingAt,type Song} from './score.ts'
import type {Piano} from './audio.ts'
export class Transport {
  diagnostics = new Diagnostics()
  song: Song
  audio: Piano
  state: 'ready' | 'playing' | 'paused' | 'stepping' | 'ended' | 'counting' = 'ready'
  rate = 1
  position = 0
  anchor = 0
  cursor = 0
  cycle = 0
  loop = false
  a = 0
  b = 0
  every = 0
  ceiling = 1
  // A loop stops at its end instead of wrapping, so the player can rest before the next round.
  pauseAtEnd = false
  metro = false
  count = 1
  origin = 0
  countBeats = 0
  revision = 0
  // Wait mode: playback holds at gate until confirm() reports the expected chord.
  waitFor?: (from: number, inclusive: boolean) => number | null
  gate: number | null = null
  private pendingRebuild = false
  // Gate to restore after hold(); undefined while not held mid-note.
  private heldGate: number | null | undefined = undefined
  get holding() {
    return this.heldGate !== undefined
  }
  // Retain previous anchors for visuals delayed by the output device.
  history: { anchor: number; position: number; cycle: number; rate: number; gate: number | null }[] = []
  snapshot() {
    const { anchor, position, cycle, rate, gate } = this
    this.history.push({ anchor, position, cycle, rate, gate })
    if (this.history.length > 64) this.history.shift()
  }
  constructor(song: Song, audio: Piano) {
    this.song = song
    this.audio = audio
    this.b = song.seconds
  }
  get running() {
    return this.state === 'playing' || this.state === 'counting'
  }
  // True while playback holds at the gate and waits for the player.
  waiting(pos = this.at().pos) {
    return this.running && this.gate !== null && pos >= this.gate - 1e-9
  }
  // Recompute the gate after wait settings change, without a jump in position.
  regate() {
    if (!this.running) {
      this.gate = null
      return
    }
    const now = this.audio.now
    const point = this.at(now)
    const held = this.waiting(point.pos)
    this.snapshot()
    this.position = point.pos
    this.cycle = point.cycle
    this.rate = point.rate
    this.anchor = this.cursor = now
    this.heldGate = undefined
    this.gate = this.waitFor?.(point.pos, true) ?? null
    this.audio.clear(true)
    this.fill(false, !held)
  }
  // Hold at the current position, e.g. when the player released a key too early.
  hold() {
    if (!this.running || this.holding || this.waiting()) return false
    const now = this.audio.now,
      point = this.at(now)
    this.snapshot()
    this.position = point.pos
    this.cycle = point.cycle
    this.rate = point.rate
    this.anchor = this.cursor = now
    this.heldGate = this.gate
    this.gate = point.pos
    this.audio.clear(true)
    this.fill(false, true)
    return true
  }
  release() {
    if (!this.running || !this.holding) return false
    const now = this.audio.now,
      point = this.at(now)
    this.snapshot()
    this.position = point.pos
    this.cycle = point.cycle
    this.rate = point.rate
    this.anchor = this.cursor = now
    this.gate = this.heldGate!
    this.heldGate = undefined
    this.fill(false, true)
    return true
  }
  // External confirmation of the expected chord, e.g. from a MIDI keyboard.
  confirm() {
    if (!this.running || this.gate === null || this.holding) return false
    const gate = this.gate,
      now = this.audio.now,
      point = this.at(now)
    if (point.pos >= gate - 1e-9) {
      this.snapshot()
      this.position = gate
      this.cycle = point.cycle
      this.rate = point.rate
      this.anchor = this.cursor = now
      this.gate = this.waitFor?.(gate, false) ?? null
      this.fill()
    } else this.gate = this.waitFor?.(gate, false) ?? null
    return true
  }
  next(rate: number, cycle: number) {
    return this.every && cycle % this.every === 0 && rate < this.ceiling
      ? Math.min(this.ceiling, Math.round(rate * 100 + 5) / 100)
      : rate
  }
  at(t = this.audio.now) {
    let pos = this.position,
      cycle = this.cycle,
      rate = this.rate
    if (this.running) {
      let anchor = this.anchor,
        gate = this.gate
      for (let i = this.history.length - 1; i >= 0 && t < anchor; i--) {
        const past = this.history[i]
        pos = past.position
        cycle = past.cycle
        rate = past.rate
        anchor = past.anchor
        gate = past.gate
      }
      pos += (t - anchor) * rate
      if (gate !== null && pos > gate) pos = gate
      else if (this.loop && pos >= this.b && this.pauseAtEnd) pos = this.b
      else if (this.loop && pos >= this.b) {
        let rest = (pos - this.b) / rate
        rate = this.next(rate, ++cycle)
        const next = this.waitFor?.(this.a, true) ?? null
        if (next !== null) return { pos: Math.min(this.a + rest * rate, next), cycle, rate }
        while (rest >= (this.b - this.a) / rate) {
          rest -= (this.b - this.a) / rate
          rate = this.next(rate, ++cycle)
        }
        pos = this.a + rest * rate
      }
    }
    return { pos: Math.min(pos, this.song.seconds), cycle, rate }
  }
  // Header and canvas must sample the same presentation time.
  frame(delayMs: number) {
    const time = this.running ? this.audio.heard() - delayMs / 1000 : this.audio.now
    const point = this.at(time)
    const counting =
      this.running && this.countBeats > 0 && point.cycle === this.startCycle && point.pos < this.origin
    return { ...point, time, counting }
  }
  startCycle = 0
  pause() {
    const { pos, cycle, rate } = this.at()
    this.position =
      this.state === 'counting' || (this.running && this.audio.now < this.anchor)
        ? this.origin
        : Math.max(0, pos)
    this.cycle = cycle
    this.rate = rate
    this.state = 'paused'
    this.audio.clear()
    this.revision++
  }
  seek(pos: number) {
    const run = this.running
    this.pause()
    this.position = Math.max(0, Math.min(this.song.seconds, pos))
    if (this.loop && (pos < this.a || pos >= this.b)) this.loop = false
    if (this.position === this.song.seconds) this.state = 'ended'
    else if (run) this.start(0)
  }
  start(count = this.count) {
    if (this.running) return
    this.audio.clear()
    if (this.position >= this.song.seconds) this.position = 0
    if (this.loop && (this.position < this.a || this.position >= this.b)) this.position = this.a
    const s = slot(this.song, this.position)
    this.history = []
    this.origin = this.position
    this.countBeats = count * this.song.piece.meter[0]
    this.startCycle = this.cycle
    this.position -= this.countBeats * s.beat
    this.anchor = this.cursor = this.audio.now + 0.025
    this.state = count ? 'counting' : 'playing'
    this.gate = this.waitFor?.(this.origin, true) ?? null
    this.heldGate = undefined
    this.pendingRebuild = false
    this.revision++
    this.fill(true)
  }
  speed(rate: number) {
    this.replan(rate, false)
  }
  cancelLoop() {
    if (this.loop) this.replan(undefined, true)
  }
  private replan(rate: number | undefined, cancelLoop: boolean) {
    // Before the first scheduled attack we must rebuild even tied voices.
    const pending = this.running && this.audio.now < this.anchor
    const time = pending ? this.anchor : this.audio.now
    const point = this.at(time)
    if (cancelLoop) {
      this.history = []
      this.loop = false
    } else if (this.running && !pending) this.snapshot()
    this.position = point.pos
    this.cycle = point.cycle
    this.rate = rate ?? point.rate
    this.anchor = this.cursor = time
    if (this.running) {
      this.audio.clear(!pending)
      this.fill(pending, !pending)
    }
  }
  step(dir: number) {
    const first = this.state === 'ready'
    this.pause()
    const notes = this.song.notes
    let i = lower(notes, this.position + (dir > 0 && !first ? 1e-8 : -1e-8), n => n.on)
    if (dir < 0) i--
    let pos = notes[i]?.on
    if (this.loop && (pos == null || pos < this.a || pos >= this.b)) {
      pos = notes[lower(notes, dir > 0 ? this.a : this.b, n => n.on) + (dir > 0 ? 0 : -1)]?.on
      if (pos < this.a || pos >= this.b) return
    }
    if (pos == null) {
      this.state = 'stepping'
      return
    }
    this.position = pos
    this.state = 'stepping'
    const t = this.audio.now
    for (let j = lower(notes, pos, n => n.on); notes[j]?.on === pos; j++) {
      this.audio.play(notes[j], t, 0, pos, this.cycle)
    }
    for (const v of this.audio.voices) this.audio.finish(v, this.audio.now + 0.27, 0.08)
  }
  fill(rebuild = false, skipStart = false) {
    this.audio.collect()
    if (!this.running) return
    const audio = this.audio,
      now = audio.now,
      song = this.song
    const current = this.at(now)
    if (this.state === 'counting' && current.pos >= this.origin) this.state = 'playing'
    if (!this.loop && current.pos >= song.seconds) {
      this.pause()
      this.state = 'ended'
      return
    }
    if (current.cycle !== this.cycle) {
      this.snapshot()
      this.position = current.pos
      this.rate = current.rate
      this.anchor = now
      this.cycle = current.cycle
      this.gate = this.waitFor?.(this.a, true) ?? null
    }
    // Recover after a blocked main thread without replaying stale attacks.
    if (this.cursor < now - 0.03) {
      this.diagnostics.recoveries++
      audio.clear()
      this.cursor = now
      rebuild = true
    }
    let t = this.cursor
    const horizon = now + 0.11
    let { pos, cycle, rate } = this.at(t)
    const stop = this.loop ? this.b : song.seconds
    let gate = this.gate
    while (t < horizon - 1e-10) {
      const until = Math.min(stop, gate ?? Infinity, pos + (horizon - t) * rate)
      const when = (s: number) => Math.max(now, t + (s - pos) / rate)
      const start = this.state === 'counting' ? Math.max(pos, this.origin) : pos
      if (pos < start) {
        const beat = slot(song, this.origin).beat
        for (let i = Math.round((this.origin - pos) / beat + 0.5); i > 0; i--) {
          const beatPos = this.origin - i * beat
          if (beatPos >= pos - 1e-9 && beatPos < until - 1e-9)
            audio.play(null, when(beatPos), 0, 0, cycle, i % song.piece.meter[0] === 0)
        }
      }
      if (start < until) {
        const lo = start + (skipStart && start === pos ? 1e-9 : -1e-9)
        const firstBeat = this.state === 'counting' && Math.abs(start - this.origin) < 1e-9
        const wrap = this.loop && Math.abs(pos - this.a) < 1e-9 && !skipStart
        if (rebuild || wrap || firstBeat || this.pendingRebuild) {
          this.pendingRebuild = false
          for (const n of soundingAt(song, start))
            audio.play(n, when(start), (start - n.on) / rate, n.end, cycle)
        }
        for (let i = lower(song.notes, lo, n => n.on); i < song.notes.length; i++) {
          const n = song.notes[i]
          if (n.on >= until - 1e-9) break
          audio.play(n, when(n.on), 0, n.end, cycle)
        }
        if (this.metro)
          for (let i = slot(song, start).index; i < song.slots.length; i++) {
            const s = song.slots[i]
            if (s.sec >= until) break
            for (let j = Math.max(0, Math.ceil((lo - s.sec) / s.beat)); j < s.beats; j++) {
              const beat = s.sec + j * s.beat
              if (beat >= until - 1e-9) break
              audio.play(null, when(beat), 0, 0, cycle, j === 0)
            }
          }
      }
      // Held at the gate: tied voices are rebuilt once playback resumes.
      if (start >= until && rebuild) this.pendingRebuild = true
      for (const v of audio.voices) {
        if (v.cycle !== cycle || !v.end) continue
        if (v.end <= until && v.end < stop)
          audio.finish(v, when(v.end), Math.min(0.16, Math.max(0.003, (stop - v.end) / rate)))
        if (until === stop) audio.finish(v, Math.max(now, when(stop) - 0.009), 0.009)
      }
      t += (until - pos) / rate
      if (until !== stop || !this.loop || this.pauseAtEnd) break
      pos = this.a
      rate = this.next(rate, ++cycle)
      gate = this.waitFor?.(this.a, true) ?? null
      rebuild = true
      skipStart = false
    }
    this.cursor = horizon
  }
}
