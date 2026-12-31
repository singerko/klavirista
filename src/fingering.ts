// Suggested fingering for notes the song does not finger. A shortest path over the attacks
// of each hand: every attack gets an assignment of fingers 1-5 (thumb is 1) and the cost
// follows the usual rules of piano fingering (Parncutt et al. 1997, simplified): spans that
// are comfortable for each pair of fingers, thumb crossings, thumb and little finger on black
// keys, weak fingers, one finger on two keys in a row and fingers still holding a key.
import type { Song, Note } from './score.ts'

export const FINGER_COLORS = ['', '#ff4d6d', '#ffe066', '#4ade80', '#60a5fa', '#c084fc']
export const FINGER_NAMES = ['', 'palec', 'ukazovák', 'prostredník', 'prstenník', 'malíček']

// Semitones from the lower to the higher numbered finger, for the right hand:
// [MinPrac, MinComf, MinRel, MaxRel, MaxComf, MaxPrac]. The thumb may pass under 2, 3 and 4
// farther than in the original table, as it does in arpeggios.
const SPANS: Record<string, number[]> = {
  '12': [-7, -5, 1, 5, 8, 10],
  '13': [-7, -5, 3, 7, 10, 12],
  '14': [-5, -3, 5, 9, 12, 14],
  '15': [-1, 1, 7, 10, 13, 15],
  '23': [1, 1, 1, 2, 3, 5],
  '24': [1, 1, 3, 4, 5, 7],
  '25': [2, 2, 5, 6, 8, 10],
  '34': [1, 1, 1, 2, 2, 4],
  '35': [1, 1, 3, 4, 5, 7],
  '45': [1, 1, 1, 2, 3, 5]
}
const black = (m: number) => [1, 3, 6, 8, 10].includes(m % 12)
// d is measured from the pitch of finger f1 to the pitch of finger f2 in the hand's direction.
export function span(f1: number, f2: number, d: number) {
  if (f1 === f2) return 0
  if (f1 > f2) return span(f2, f1, -d)
  const [minPrac, minComf, minRel, maxRel, maxComf, maxPrac] = SPANS[String(f1) + f2]
  let c = 0
  if (d < minRel) c += minRel - d
  if (d > maxRel) c += d - maxRel
  if (d < minComf) c += (minComf - d) * 2
  if (d > maxComf) c += (d - maxComf) * 2
  if (d < minPrac) c += (minPrac - d) * 10
  if (d > maxPrac) c += (d - maxPrac) * 10
  return c
}
interface Group {
  notes: Note[]
  // Pitch in the direction of the hand: higher means farther from the thumb side.
  q: number[]
  on: number
  end: number
  states: number[][]
}
function combinations(k: number) {
  const out: number[][] = []
  const pick = (from: number, chosen: number[]) => {
    if (chosen.length === k) return void out.push(chosen)
    for (let f = from; f <= 5; f++) pick(f + 1, [...chosen, f])
  }
  pick(1, [])
  return out
}
const COMBOS = [0, 1, 2, 3, 4, 5].map(combinations)
function own(g: Group, s: number[]) {
  let c = 0
  g.notes.forEach((n, i) => {
    const f = s[i]
    if (black(n.midi) && f === 1) c += 2
    if (black(n.midi) && f === 5) c += 1
    // Weak fingers in a melody; in a chord the outer fingers are natural.
    if (f >= 4 && g.notes.length === 1) c += 0.3
  })
  // A chord within reach keeps the thumb on its inner note.
  if (s.length > 1 && s[0] !== 1 && g.q.at(-1)! - g.q[0] <= 9) c += 0.6
  for (let i = 1; i < s.length; i++) {
    const d = g.q[i] - g.q[i - 1]
    c += span(s[i - 1], s[i], d)
    // A third or more in a chord skips a finger (1-3-5), a second takes neighbours.
    if (d >= 3 && s[i] - s[i - 1] === 1) c += s[i - 1] === 1 ? 0.5 : 1
  }
  return c
}
function step(qa: number, fa: number, qb: number, fb: number, chords: boolean) {
  // A leap of a sixth or more moves the whole hand: it leaves with its trailing finger and
  // lands with its leading one (a bass note and the chord above it: 5, then 1).
  if (Math.abs(qb - qa) > 9) return 2 + 0.5 * (qb > qa ? 5 - fb + fa - 1 : fb - 1 + 5 - fa)
  // One finger on two keys in a row breaks legato; chords are struck anew anyway.
  if (fa === fb && qa !== qb) return chords ? 1 : 10
  if (fa === fb) return 0
  // Every crossing (thumb under or a finger over the thumb) costs, so that a scale crosses
  // once instead of alternating thumb and index finger.
  const crossing = (fb - fa) * (qb - qa) < 0 ? 4 : 0
  return span(fa, fb, qb - qa) + crossing
}
type Held = { q: number; finger: number; off: number }[]
function move(a: Group, sa: number[], held: Held, b: Group, sb: number[]) {
  const ends = (g: Group, s: number[]) =>
    g.notes.length === 1 ? [[0, 0]] : [[0, 0], [g.notes.length - 1, s.length - 1]]
  let c = 0
  const chords = a.notes.length > 1 && b.notes.length > 1
  for (const [i, j] of ends(a, sa)) {
    const k = i === 0 ? 0 : b.notes.length - 1
    c += step(a.q[i], sa[j], b.q[k], sb[k], chords)
  }
  // The hand has time to move after a pause.
  if (b.on - a.end > 0.5 && !held.length) c *= 0.2
  // Fingers still holding a key are busy, and the new keys must be within reach. A key far
  // away from the new ones has been let go (the pedal holds it or the hand has jumped).
  for (const h of held) {
    if (b.q.some(q => Math.abs(q - h.q) > 12)) continue
    sb.forEach((f, i) => {
      if (f === h.finger && b.q[i] !== h.q) c += 20
      else if (f !== h.finger) c += 0.5 * span(h.finger, f, b.q[i] - h.q)
    })
  }
  return c
}
// Fingers for one hand. Written fingers are kept and constrain their attacks.
function hand(notes: Note[], left: boolean) {
  const groups: Group[] = []
  for (const n of notes) {
    const g = groups.at(-1)
    if (g && Math.abs(g.on - n.on) < 1e-6) g.notes.push(n)
    else groups.push({ notes: [n], q: [], on: n.on, end: 0, states: [] })
  }
  for (const g of groups) {
    g.notes.sort((a, b) => (left ? b.midi - a.midi : a.midi - b.midi))
    g.q = g.notes.map(n => (left ? -n.midi : n.midi))
    g.end = Math.max(...g.notes.map(n => n.off))
    const all = g.notes.length <= 5 ? COMBOS[g.notes.length] : [[]]
    const fixed = all.filter(s => g.notes.every((n, i) => !n.finger || s[i] === n.finger))
    g.states = fixed.length ? fixed : all
  }
  // Shortest path; each entry also carries the keys still held on its best path.
  let layer: { cost: number; held: Held }[] = []
  const back: number[][] = []
  groups.forEach((g, gi) => {
    const prev = groups[gi - 1]
    const heldBy = layer.map(entry => entry.held.filter(h => h.off > g.on + 0.02))
    const next = g.states.map(s => {
      const base = s.length ? own(g, s) : 0
      if (!gi) return { cost: base, from: -1 }
      let best = Infinity,
        from = 0
      prev.states.forEach((ps, pi) => {
        const c = layer[pi].cost + (s.length && ps.length ? move(prev, ps, heldBy[pi], g, s) : 0)
        if (c < best) {
          best = c
          from = pi
        }
      })
      return { cost: base + best, from }
    })
    back.push(next.map(x => x.from))
    layer = next.map((x, si) => {
      const s = g.states[si]
      const held = (gi ? heldBy[x.from] : []).filter(h => !g.q.includes(h.q))
      g.notes.forEach((n, i) => s[i] && held.push({ q: g.q[i], finger: s[i], off: n.off }))
      return { cost: x.cost, held }
    })
  })
  if (!groups.length) return
  let si = layer.reduce((b, x, i) => (x.cost < layer[b].cost ? i : b), 0)
  for (let gi = groups.length - 1; gi >= 0; gi--) {
    const g = groups[gi],
      s = g.states[si]
    g.notes.forEach((n, i) => {
      if (s[i] && !n.finger) n.guess = s[i]
    })
    si = back[gi][si]
  }
}
export function assignFingers(song: Song) {
  for (const h of ['L', 'R'] as const)
    hand(
      song.notes.filter(n => n.hand === h),
      h === 'L'
    )
  return song
}
// The player's choice wins over the written finger, which wins over the suggestion.
export const fingerOf = (n: Note) => n.edit ?? n.finger ?? n.guess

// Fingers the player chose, per song. The key is the bar, the hand, the start inside the bar
// and the key, so every repeat of a bar shares the choice.
export type Edits = Record<string, number>
export function noteKey(song: Song, n: Note) {
  const s = song.slots[n.slot]
  return fingerKey(s.bar, n.hand, n.start - s.start, n.midi)
}
export function fingerKey(bar: number, hand: Note['hand'], tick: number, midi: number) {
  return bar + hand + tick + ':' + midi
}
const STORE = 'klavirista.fingers.'
export function loadEdits(id: string): Edits {
  try {
    const raw = JSON.parse(localStorage[STORE + id] || '{}')
    const edits: Edits = {}
    for (const [k, f] of Object.entries(raw)) if (Number.isInteger(f) && +f! >= 1 && +f! <= 5) edits[k] = +f!
    return edits
  } catch {
    return {}
  }
}
export function saveEdits(id: string, edits: Edits) {
  try {
    if (Object.keys(edits).length) localStorage[STORE + id] = JSON.stringify(edits)
    else localStorage.removeItem(STORE + id)
  } catch {}
}
export function applyEdits(song: Song, edits: Edits) {
  for (const n of song.notes) n.edit = edits[noteKey(song, n)]
  return song
}
// Two keys of one hand held at the same time by the same finger cannot be played.
export function conflicts(song: Song) {
  const pairs: [Note, Note][] = []
  for (const hand of ['L', 'R'] as const) {
    let active: Note[] = []
    for (const n of song.notes) {
      if (n.hand !== hand) continue
      active = active.filter(a => a.off > n.on + 1e-6)
      const f = fingerOf(n)
      if (f) for (const a of active) if (a.midi !== n.midi && fingerOf(a) === f) pairs.push([a, n])
      active.push(n)
    }
  }
  const ids = new Set(pairs.flatMap(([a, b]) => [a.id, b.id]))
  return { pairs, ids }
}
