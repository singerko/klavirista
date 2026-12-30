import Ajv from 'ajv/dist/2020.js'
import schema from '../klavir/piano.schema.json' with {type:'json'}
import {compile,midi,PPQ,type Piece} from '../klavir/starter/timeline.ts'
const validate = new Ajv({ strictTuples: false }).compile<Piece>(schema)
export const limit = 2 * 1024 * 1024
function invalid(path: string, reason: string): never {
  const match = /bars\[(\d+)\](?:\.([LR]))?/.exec(path)
  const context = match
    ? ' · takt ' + (+match[1] + 1) + (match[2] ? (match[2] === 'L' ? ' · ľavá' : ' · pravá') : '')
    : ''
  throw Error(path + context + ' — ' + reason)
}
export function read(raw: string) {
  if (new TextEncoder().encode(raw).length > limit) invalid('$', 'Súbor presahuje 2 MiB.')
  let piece: unknown
  try {
    piece = JSON.parse(raw.replace(/^\uFEFF/, ''))
  } catch {
    invalid('$', 'Neplatný zápis JSON.')
  }
  if (!validate(piece)) {
    const e = validate.errors![0]
    const path = '$' + e.instancePath.replace(/\/(\d+)/g, '[$1]').replaceAll('/', '.')
    if (e.keyword === 'required')
      invalid(path + '.' + e.params.missingProperty, 'Chýba povinná hodnota.')
    if (e.keyword === 'additionalProperties')
      invalid(path + '.' + e.params.additionalProperty, 'Neznáma položka.')
    if (path === '$.version') invalid(path, 'Podporovaná je verzia 1.')
    if (e.keyword === 'minimum' || e.keyword === 'maximum') {
      invalid(
        path,
        'Hodnota musí byť ' + (e.keyword === 'minimum' ? 'aspoň ' : 'najviac ') + e.params.limit + '.'
      )
    }
    invalid(
      path,
      e.keyword === 'pattern' ? 'Neplatný názov tónu.' : 'Hodnota nezodpovedá formátu Piano v1.'
    )
  }
  piece.bars.forEach((b, i) => {
    for (const hand of ['L', 'R'] as const)
      b[hand].forEach((a, j) => {
        for (const pitch of a[2].split(' '))
          try {
            midi(pitch)
          } catch {
            invalid('$.bars[' + i + '].' + hand + '[' + j + '][2]', 'Tón mimo A0 až C8.')
          }
      })
  })
  const map = checked(piece)
  // guess is the suggested finger when the song gives none (see fingering.ts).
  type Timed = (typeof map.notes)[number] & { on: number; off: number; end: number; guess?: number; edit?: number }
  const notes = map.notes.map(
    (n): Timed => ({
      ...n,
      on: map.timeAt(n.start),
      off: map.timeAt(n.keyUp),
      end: map.timeAt(n.release)
    })
  )
  const unit = (PPQ * 4) / piece.meter[1]
  const slots = map.slots.map(s => ({
    ...s,
    until: map.timeAt(s.end),
    beat: ((60 / s.bpm) * 4) / piece.meter[1],
    beats: Math.ceil((s.end - s.start) / unit)
  }))
  const keys = Array.from({ length: 88 }, (): typeof notes => [])
  for (const note of notes) keys[note.midi - 21].push(note)
  const tracks = keys.filter(track => track.length)
  return { ...map, slots, notes, tracks, piece, raw }
}
function checked(p: Piece) {
  try {
    return compile(p)
  } catch (err) {
    const msg = (err as Error).message
    if (msg === 'Missing bar in order') invalid('$.order', 'V poradí prehrávania chýba niektorý takt.')
    if (msg === 'Too many pedals')
      invalid('$.bars', 'Po rozbalení je viac ako 100 000 intervalov pedála.')
    if (msg === 'Too many notes') invalid('$.bars', 'Po rozbalení je viac ako 100 000 tónov.')
    if (msg === 'order') invalid('$.order', 'Skontrolujte rozsah taktov a limit 10 000 výskytov.')
    if (msg.startsWith('tempos'))
      invalid('$.' + msg, 'Tempa musia začínať taktom 1 a pokračovať vzostupne po existujúcich taktoch.')
    if (msg === 'review') invalid('$.review', 'Upozornenie musí odkazovať na platnú pozíciu v skladbe.')
    const pedal = /pedal.* (\d+)/.exec(msg)
    if (pedal)
      invalid('$.bars[' + (+pedal[1] - 1) + '].pedal', 'Neplatný alebo prekrývajúci sa interval pedála.')
    const key = /Overlapping key (\S+) bar (\d+)/.exec(msg)
    if (key) invalid('$.bars[' + (+key[2] - 1) + ']', 'Súčasné držanie klávesu ' + key[1])
    invalid(
      '$.' + msg.split(' ')[0],
      msg.includes('fingers')
        ? 'Prstoklad nezodpovedá akordu.'
        : 'Skontrolujte trvanie, poradie a limity skladby.'
    )
  }
}
export type Song = ReturnType<typeof read>
export type Note = Song['notes'][number]
export function lower<T>(list: T[], v: number, key: (n: T) => number) {
  let a = 0,
    b = list.length
  while (a < b) {
    const m = (a + b) >>> 1
    if (key(list[m]) < v) a = m + 1
    else b = m
  }
  return a
}
export function slot(song: Song, pos: number) {
  return song.slots[Math.max(0, lower(song.slots, pos + 1e-9, x => x.sec) - 1)]
}
export function visible(song: Song, a: number, b: number) {
  const result: Note[] = []
  for (const track of song.tracks) {
    for (let i = lower(track, a + 1e-9, n => n.off); i < track.length && track[i].on < b; i++)
      result.push(track[i])
  }
  return result
}

// Releases on one key are nondecreasing. Pedal may give several notes the same end.
// Only reconstruct older voices; attacks exactly at the cursor are scheduled separately.
export function soundingAt(song: Song, pos: number) {
  const voices: Note[] = []
  for (const track of song.tracks) {
    for (
      let i = lower(track, pos + 1e-9, n => n.end);
      i < track.length && track[i].on < pos - 1e-9;
      i++
    ) {
      voices.push(track[i])
    }
  }
  return voices
}
