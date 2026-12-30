// Recording of the player's own performance and its comparison with the score.
// Positions are song seconds at 100 %, the same axis as Note.on and Note.off.
import { slot, type Note, type Song } from './score.ts'
type Hand = 'L' | 'R'
export interface TakeNote {
  midi: number
  velocity: number
  on: number
  off: number
}
export interface Take {
  id: string
  date: number
  from: number
  to: number
  rate: number
  hands: Hand[]
  notes: TakeNote[]
  pedals: { down: number; up: number }[]
}

export class Recorder {
  take: Take
  private open = new Map<number, TakeNote>()
  private pedalDown: number | null = null
  constructor(from: number, to: number, rate: number, hands: Hand[]) {
    this.take = { id: crypto.randomUUID(), date: Date.now(), from, to, rate, hands, notes: [], pedals: [] }
  }
  // Presses during the count-in shortly before the start still belong to the take.
  private inside(pos: number) {
    return pos >= this.take.from - 0.5 && pos <= this.take.to
  }
  noteOn(midi: number, velocity: number, pos: number) {
    this.noteOff(midi, pos)
    if (!this.inside(pos)) return
    const note = { midi, velocity, on: pos, off: pos }
    this.open.set(midi, note)
    this.take.notes.push(note)
  }
  noteOff(midi: number, pos: number) {
    const note = this.open.get(midi)
    if (!note) return
    note.off = Math.max(note.on + 1e-3, pos)
    this.open.delete(midi)
  }
  pedal(down: boolean, pos: number) {
    if (down && this.pedalDown === null) this.pedalDown = pos
    else if (!down && this.pedalDown !== null) {
      if (pos > this.pedalDown) this.take.pedals.push({ down: this.pedalDown, up: pos })
      this.pedalDown = null
    }
  }
  // A take stopped early only covers the part that was actually played.
  stop(pos: number) {
    this.take.to = Math.max(this.take.from, Math.min(this.take.to, pos))
    for (const midi of [...this.open.keys()]) this.noteOff(midi, pos)
    this.pedal(false, pos)
    this.take.notes.sort((a, b) => a.on - b.on || a.midi - b.midi)
    return this.take
  }
}

export type Verdict = 'ok' | 'timing' | 'extra'
export interface Comparison {
  // Expected notes of the played hands inside the take range.
  expected: Note[]
  matched: Map<Note, { mine: TakeNote; late: number; verdict: Verdict }>
  missed: Note[]
  extra: TakeNote[]
  verdicts: Map<TakeNote, Verdict>
}
// Timing tolerance in real seconds and the matching window in beats.
export const onTime = 0.12
const window = 0.5

export function compare(song: Song, take: Take): Comparison {
  const hands: readonly string[] = take.hands
  const expected = song.notes.filter(
    n => hands.includes(n.hand) && n.on >= take.from - 1e-9 && n.on < take.to - 1e-9
  )
  const pairs: { orig: Note; mine: TakeNote; dt: number }[] = []
  for (const orig of expected) {
    const limit = slot(song, orig.on).beat * window
    for (const mine of take.notes) {
      if (mine.midi !== orig.midi) continue
      const dt = mine.on - orig.on
      if (Math.abs(dt) <= limit) pairs.push({ orig, mine, dt })
    }
  }
  // Greedy matching by the smallest time difference keeps each note in one pair.
  pairs.sort((a, b) => Math.abs(a.dt) - Math.abs(b.dt))
  const matched: Comparison['matched'] = new Map()
  const verdicts = new Map<TakeNote, Verdict>()
  for (const { orig, mine, dt } of pairs) {
    if (matched.has(orig) || verdicts.has(mine)) continue
    const late = dt / take.rate
    const verdict: Verdict = Math.abs(late) <= onTime ? 'ok' : 'timing'
    matched.set(orig, { mine, late, verdict })
    verdicts.set(mine, verdict)
  }
  const extra = take.notes.filter(n => !verdicts.has(n))
  for (const n of extra) verdicts.set(n, 'extra')
  const missed = expected.filter(n => !matched.has(n))
  return { expected, matched, missed, extra, verdicts }
}

// Per source bar visit: how many notes were missed, extra or out of time.
export function problemBars(song: Song, result: Comparison) {
  const bars = new Map<number, { missed: number; extra: number; timing: number }>()
  const entry = (pos: number) => {
    const index = slot(song, pos).index
    if (!bars.has(index)) bars.set(index, { missed: 0, extra: 0, timing: 0 })
    return bars.get(index)!
  }
  for (const n of result.missed) entry(n.on).missed++
  for (const n of result.extra) entry(n.on).extra++
  for (const [orig, m] of result.matched) if (m.verdict === 'timing') entry(orig.on).timing++
  return [...bars.entries()].sort((a, b) => a[0] - b[0])
}

// A song whose played hands are replaced by the take, for playback through the transport.
export function takeSong(song: Song, take: Take, result: Comparison): Song {
  const hands: readonly string[] = take.hands
  // Presses during the count-in may lie slightly before the start of the song.
  const tickAt = (pos: number) => song.tickAt(Math.max(0, Math.min(song.seconds, pos)))
  const pedals = take.pedals.map(p => ({ down: tickAt(p.down), up: tickAt(p.up) }))
  const pedalEnd = (off: number) => {
    for (const p of take.pedals) if (p.down <= off && off < p.up) return p.up
    return off
  }
  const handOf = (n: TakeNote): Hand => {
    for (const [orig, m] of result.matched) if (m.mine === n) return orig.hand
    // Unmatched notes take the hand of the nearest expected note, else split at middle C.
    let best: Note | undefined
    for (const e of result.expected)
      if (!best || Math.abs(e.on - n.on) + Math.abs(e.midi - n.midi) / 12 < Math.abs(best.on - n.on) + Math.abs(best.midi - n.midi) / 12)
        best = e
    return best?.hand ?? (n.midi < 60 ? 'L' : 'R')
  }
  const lastEnd = new Map<number, number>()
  const mine: Note[] = take.notes.map((n, i) => {
    const hand = handOf(n)
    const end = Math.max(pedalEnd(n.off), lastEnd.get(n.midi) ?? 0)
    lastEnd.set(n.midi, end)
    return {
      id: 1e6 + i,
      slot: slot(song, Math.max(0, n.on)).index,
      hand,
      pitch: '',
      midi: n.midi,
      velocity: n.velocity,
      start: tickAt(n.on),
      keyUp: tickAt(n.off),
      writtenEnd: tickAt(n.off),
      release: tickAt(end),
      on: n.on,
      off: n.off,
      end
    }
  })
  const notes = song.notes
    .filter(n => !hands.includes(n.hand))
    .concat(mine)
    .sort((a, b) => a.on - b.on || a.midi - b.midi)
  const keys = Array.from({ length: 88 }, (): Note[] => [])
  for (const note of notes) keys[note.midi - 21].push(note)
  return {
    ...song,
    notes,
    tracks: keys.filter(track => track.length),
    pedals: take.pedals.length ? pedals : song.pedals
  }
}

const prefix = 'klavirista.takes.'
const memory = new Map<string, Take[]>()
export const keepTakes = 5
export function loadTakes(song: string): Take[] {
  if (memory.has(song)) return memory.get(song)!
  let takes: Take[] = []
  try {
    const value = JSON.parse(localStorage.getItem(prefix + song) || '[]')
    if (Array.isArray(value)) takes = value.filter(t => t && Array.isArray(t.notes) && Array.isArray(t.hands))
  } catch {}
  memory.set(song, takes)
  return takes
}
function storeTakes(song: string, takes: Take[]) {
  memory.set(song, takes)
  try {
    localStorage.setItem(prefix + song, JSON.stringify(takes))
  } catch {}
}
export function saveTake(song: string, take: Take) {
  storeTakes(song, [take, ...loadTakes(song)].slice(0, keepTakes))
}
export function deleteTake(song: string, id: string) {
  storeTakes(song, loadTakes(song).filter(t => t.id !== id))
}
