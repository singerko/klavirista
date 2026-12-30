import { lower, type Song } from './score.ts'
interface Point {
  pos: number
  rate: number
  cycle: number
  counting: boolean
}

export const frameLimitMs = 25
const round = (value: number) => Math.round(value * 100) / 100

// Keep only aggregate timing data. No titles, pitches or history of user actions.
export class Diagnostics {
  private previous?: Point
  private previousTime = 0
  private revision = -1
  private frames = 0
  private duration = 0
  private slow = 0
  private longest = 0
  private attacks = 0
  private missed = 0
  private delayed = 0
  private maxDelay = 0
  recoveries = 0

  interrupt() {
    this.previous = undefined
  }

  measure(
    now: number,
    point: Point,
    revision: number,
    song: Song,
    showLeft: boolean,
    showRight: boolean
  ) {
    if (point.counting) {
      this.interrupt()
      return
    }
    const last = this.previous
    const elapsed = now - this.previousTime
    const continuous = revision === this.revision
    this.previous = point
    this.previousTime = now
    this.revision = revision
    if (!last || !continuous || elapsed <= 0) return
    this.frames++
    this.duration += elapsed
    this.longest = Math.max(this.longest, elapsed)
    if (elapsed > frameLimitMs) this.slow++

    // Compare the first frame after each onset to its nominal presentation time.
    // Avoid interpolating across changes of tempo, loop wraps and seeks.
    if (last.cycle !== point.cycle || last.rate !== point.rate || point.pos <= last.pos) return
    const notes = song.notes
    for (let i = lower(notes, last.pos + 1e-9, n => n.on); i < notes.length; i++) {
      const n = notes[i]
      if (n.on > point.pos + 1e-9) break
      if (!(n.hand === 'L' ? showLeft : showRight)) continue
      this.attacks++
      if (n.off <= point.pos) {
        this.missed++
        continue
      }
      const lag = ((point.pos - n.on) * 1000) / point.rate
      if (lag > 1000 / 60 + 1e-6) this.delayed++
      this.maxDelay = Math.max(this.maxDelay, lag)
    }
  }

  report() {
    return {
      seconds: round(this.duration / 1000),
      frameIntervals: this.frames,
      fps: this.duration ? round((1000 * this.frames) / this.duration) : null,
      intervalsOver25ms: this.slow,
      longestIntervalMs: this.frames ? round(this.longest) : null,
      visibleHandAttacks: this.attacks,
      attacksAfterOne60HzFrame: this.delayed,
      attacksBetweenFrames: this.missed,
      maxVisualDelayMs: this.attacks > this.missed ? round(this.maxDelay) : null,
      schedulerRecoveries: this.recoveries
    }
  }
}
