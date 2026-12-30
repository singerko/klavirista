import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {read} from '../src/score.ts'
import {assignFingers, fingerOf, span, noteKey, applyEdits, conflicts} from '../src/fingering.ts'
function fingers(hand, events, step = 0.5) {
  const bar = {id: 1, length: events.length * step, L: [], R: []}
  bar[hand] = events.map((p, i) => [i * step, step, p, 60])
  const song = assignFingers(read(JSON.stringify({
    version: 1, title: 'T', meter: [4, 4], tempos: [[1, 100, '♩ = 100']], order: [[1, 1, 1]], bars: [bar]
  })))
  const groups = new Map()
  for (const n of song.notes) groups.set(n.on, [...(groups.get(n.on) ?? []), fingerOf(n)])
  return [...groups.values()].map(g => g.join('')).join(' ')
}
const C = 'C D E F G A B'.split(' ')
const scale = o => [...C.map(l => l + o), 'C' + (o + 1)]

test('spans of finger pairs are symmetric', () => {
  assert.equal(span(1, 2, 3), 0)
  assert.equal(span(2, 1, -3), 0)
  assert.ok(span(3, 4, 7) > 20)
})
test('C major scale in both hands as taught', () => {
  const up = scale(4), down = up.slice(0, -1).reverse()
  assert.equal(fingers('R', [...up, ...down]), '1 2 3 1 2 3 4 5 4 3 2 1 3 2 1')
  const upL = scale(3), downL = upL.slice(0, -1).reverse()
  assert.equal(fingers('L', [...upL, ...downL]), '5 4 3 2 1 3 2 1 2 3 1 2 3 4 5')
})
test('arpeggio passes the thumb under once per octave', () => {
  assert.equal(fingers('R', 'C4 E4 G4 C5 E5 G5 C6'.split(' ')), '1 2 3 1 2 3 5')
})
test('triads skip fingers, a bass leap lands on the little finger', () => {
  const chords = fingers('R', ['C4 E4 G4', 'C4 F4 A4', 'B3 D4 G4', 'C4 E4 G4'], 1).split(' ')
  assert.deepEqual(chords.slice(1), ['135', '125', '135'])
  // Bass and chord above it, as in a waltz.
  assert.equal(fingers('L', ['A2', 'C4 E4', 'C4 E4', 'A2', 'C4 E4', 'C4 E4'], 1).split(' ').slice(3).join(' '), '5 31 31')
})
test('written fingers are kept and every played note gets a finger', () => {
  const song = assignFingers(read(readFileSync('klavir/examples/valcik.piano.json', 'utf8')))
  for (const n of song.notes) {
    const f = fingerOf(n)
    assert.ok(f >= 1 && f <= 5)
    if (n.finger) assert.equal(n.guess, undefined)
  }
  const bar = {id: 1, L: [], R: [[0, 1, 'C4', 60, 1, [3]], [1, 1, 'D4', 60], [2, 1, 'E4', 60], [3, 1, 'F4', 60]]}
  const s = assignFingers(read(JSON.stringify({version: 1, title: 'T', meter: [4, 4], tempos: [[1, 100, '♩ = 100']], order: [[1, 1, 1]], bars: [bar]})))
  // The written 3 on C4 stays; the thumb passes under for D4 and the line goes on: 3 1 2 3.
  assert.equal(fingerOf(s.notes[0]), 3)
  assert.equal(s.notes[0].guess, undefined)
  assert.deepEqual(s.notes.map(fingerOf), [3, 1, 2, 3])
})

test('the player\'s finger wins and applies to every repeat of the bar', () => {
  const bar = {id: 1, L: [], R: [[0, 1, 'C4 E4', 60], [1, 2, 'G4', 60]]}
  const song = assignFingers(read(JSON.stringify({
    version: 1, title: 'T', meter: [3, 4], tempos: [[1, 100, '♩ = 100']], order: [[1, 1, 2]], bars: [bar]
  })))
  const g = song.notes.filter(n => n.pitch === 'G4')
  assert.equal(g.length, 2)
  assert.equal(noteKey(song, g[0]), noteKey(song, g[1]))
  applyEdits(song, {[noteKey(song, g[0])]: 4})
  assert.deepEqual(g.map(fingerOf), [4, 4])
  assert.equal(conflicts(song).pairs.length, 0)
  applyEdits(song, {})
  assert.deepEqual(g.map(n => n.edit), [undefined, undefined])
})
test('one finger on two keys held together is a conflict until resolved', () => {
  const bar = {id: 1, L: [], R: [[0, 3, 'C4', 60], [1, 1, 'E4', 60], [2, 1, 'G4', 60]]}
  const song = assignFingers(read(JSON.stringify({
    version: 1, title: 'T', meter: [3, 4], tempos: [[1, 100, '♩ = 100']], order: [[1, 1, 1]], bars: [bar]
  })))
  assert.equal(conflicts(song).pairs.length, 0)
  const [c, e, gg] = song.notes
  const edits = {[noteKey(song, e)]: fingerOf(c)}
  applyEdits(song, edits)
  const found = conflicts(song)
  assert.equal(found.pairs.length, 1)
  assert.deepEqual([...found.ids].sort(), [c.id, e.id].sort())
  // G4 comes after E4 has been released: the same finger there is no conflict.
  edits[noteKey(song, gg)] = fingerOf(e) === 2 ? 3 : 2
  edits[noteKey(song, e)] = fingerOf(gg)
  applyEdits(song, edits)
  assert.equal(conflicts(song).pairs.length, 0)
})
