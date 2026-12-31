import { midi, PPQ, type Attack, type Piece } from '../klavir/starter/timeline.ts'
import { fingerKey, type Edits } from './fingering.ts'
import { lower, read, type Note, type Song } from './score.ts'
import type { Comparison, Take, TakeNote } from './takes.ts'

// Validate the exact bytes that will be opened on the student's device.
function encode(piece: Piece) {
  const raw = JSON.stringify(piece)
  read(raw)
  return raw
}

export function exportScore(raw: string, edits: Edits) {
  if (!Object.keys(edits).length) return raw
  const { piece } = read(raw)
  for (const bar of piece.bars) {
    for (const hand of ['L', 'R'] as const) {
      bar[hand] = bar[hand].flatMap((attack): Attack[] => {
        const [at, len, chord, velocity, hold = len, written] = attack
        const pitches = chord.split(' ')
        const fingers = pitches.map((pitch, i) =>
          edits[fingerKey(bar.id, hand, Math.round(at * PPQ), midi(pitch))] ?? written?.[i])
        if (!fingers.some(Boolean)) return [attack]
        if (fingers.every(f => f !== undefined))
          return [[at, len, chord, velocity, hold, fingers as number[]]]
        // Piano v1 requires a finger for every pitch in a chord or none.
        // Keep unmarked notes simultaneous without making guesses permanent.
        return pitches.map((pitch, i): Attack => {
          const f = fingers[i]
          return f ? [at, len, pitch, velocity, hold, [f]] : [at, len, pitch, velocity, hold]
        })
      })
    }
  }
  return encode(piece)
}

const names = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B']

// Export only the captured performance. Expand repeats because each visit may differ.
export function exportTake(song: Song, take: Take, result: Comparison) {
  const matched = new Map<TakeNote, Note>()
  for (const [orig, pair] of result.matched) matched.set(pair.mine, orig)
  const title = Array.from(song.piece.title).slice(0, 145).join('') + ' · nahrávka'
  return performanceScore(title, song.piece.meter, take, matched, song.slots)
}

export function newMidiScore(title: string, meter: Piece['meter'], bpm: number, take: Take) {
  if (!take.notes.length) throw Error('Nenahrali sa žiadne tóny.')
  if (!(bpm >= 20 && bpm <= 320)) throw Error('Zvoľ tempo od 20 do 320 BPM.')
  const seconds = meter[0] * 4 / meter[1] * 60 / bpm
  const count = Math.ceil(take.to / seconds)
  if (count > 4096) throw Error('Nahrávka presahuje 4096 taktov. Zvoľ nižšie tempo alebo dlhší takt.')
  const slots = Array.from({ length: count }, (_, i) => ({
    sec: i * seconds, until: (i + 1) * seconds, bpm, label: 'MIDI'
  }))
  return performanceScore(title, meter, take, new Map(), slots)
}

function performanceScore(title: string, meter: Piece['meter'], take: Take, matched: Map<TakeNote, Note>,
  slots: Pick<Song['slots'][number], 'sec' | 'until' | 'bpm' | 'label'>[]) {
  const piece: Piece = { version: 1, title, meter, tempos: [], order: [], bars: [] }
  const from = Math.min(take.from, take.notes[0]?.on ?? take.from)
  const spans: { sec: number; tick: number; speed: number }[] = []
  let total = 0
  function addBar(sec: number, until: number, bpm: number, label: string) {
    const id = piece.bars.length + 1
    const tempo = Math.max(20, Math.min(320, bpm * take.rate))
    const speed = tempo * PPQ / (60 * take.rate)
    const ticks = Math.max(1, Math.round((until - sec) * speed))
    spans.push({ sec, tick: total, speed })
    piece.bars.push({ id, length: ticks / PPQ, L: [], R: [] })
    const last = piece.tempos.at(-1)
    if (!last || last[1] !== tempo || last[2] !== label) piece.tempos.push([id, tempo, label])
    total += ticks
  }
  if (from < 0) addBar(from, 0, slots[0].bpm, 'Predtaktie')
  for (const s of slots) {
    if (s.sec >= take.to) break
    if (s.until > from) addBar(Math.max(from, s.sec), Math.min(take.to, s.until), s.bpm, s.label)
  }
  piece.order.push([1, piece.bars.length, 1])
  function tick(sec: number) {
    const s = spans[Math.max(0, lower(spans, sec + 1e-9, b => b.sec) - 1)]
    return Math.max(0, Math.min(total, s.tick + Math.round((sec - s.sec) * s.speed)))
  }
  function position(start: number) {
    const i = lower(spans, start + 1, s => s.tick) - 1
    return { bar: piece.bars[i], at: (start - spans[i].tick) / PPQ }
  }
  for (const n of take.notes) {
    const start = Math.min(total - 1, tick(n.on))
    const { bar, at } = position(start)
    const duration = Math.max(1, tick(n.off) - start) / PPQ
    const orig = matched.get(n)
    const hand = orig?.hand ?? (take.hands.length === 1 ? take.hands[0] : n.midi < 60 ? 'L' : 'R')
    const pitch = orig?.pitch ?? names[n.midi % 12] + (Math.floor(n.midi / 12) - 1)
    const finger = orig?.edit ?? orig?.finger
    bar[hand].push(finger ? [at, duration, pitch, n.velocity, duration, [finger]] : [at, duration, pitch, n.velocity])
  }
  for (const p of take.pedals) {
    const down = tick(p.down), up = tick(p.up)
    if (up <= down) continue
    const { bar, at } = position(down)
    ;(bar.pedal ??= []).push([at, at + (up - down) / PPQ])
  }
  return encode(piece)
}
