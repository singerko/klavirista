import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {read} from '../src/score.ts'
import {layout, rowAt, split, inferKey, parsePitch} from '../src/sheet.ts'
import {PPQ} from '../klavir/starter/timeline.ts'
const valcik = read(readFileSync('klavir/examples/valcik.piano.json', 'utf8'))
function piece(bars, extra = {}) {
  return read(JSON.stringify({
    version: 1, title: 'T', meter: [3, 4], tempos: [[1, 60, '♩ = 60']],
    order: [[1, bars.length, 1]], bars: bars.map((b, i) => ({id: i + 1, L: [], R: [], ...b})), ...extra
  }))
}

test('pitch steps and note values', () => {
  assert.equal(parsePitch('C4').step, 28)
  assert.equal(parsePitch('F#5').alter, 1)
  assert.deepEqual(split(3), [3])
  assert.deepEqual(split(2.5), [2, 0.5])
  assert.deepEqual(split(1.75), [1.5, 0.25])
  // A septuplet value gets one head with the nearest value, not a chain of tiny ties.
  assert.deepEqual(split(8 / 7), [1])
})

test('key signature comes from the spelling of the pitches', () => {
  assert.equal(inferKey(piece([{R: [[0, 1, 'F#4 C#5 G#5', 60]]}])), 3)
  assert.equal(inferKey(valcik), 0)
  assert.equal(inferKey(piece([{R: [[0, 1, 'Bb4 Eb5', 60], [1, 1, 'Bb4', 60]]}])), -2)
})

test('lines hold four bars, cover the song and a cadenza is cut into pieces', () => {
  const longBar = piece([{}, { length: 22.5, R: [[0, 22.5, 'D5', 60]] }, {}])
  for (const song of [valcik, longBar]) {
    const {rows, maxBeats} = layout(song)
    assert.equal(rows[0].start, 0)
    assert.equal(rows.at(-1).end, song.total)
    assert.ok(rows.at(-1).final)
    rows.forEach((r, i) => {
      assert.ok(r.beats <= maxBeats + 1e-9)
      if (i) assert.equal(r.start, rows[i - 1].end)
    })
  }
  const {rows} = layout(longBar)
  const slot = longBar.slots[1]
  const parts = rows.filter(r => r.start >= slot.start && r.end <= slot.end)
  assert.equal(parts.length, 2)
  assert.equal(rows[rowAt(rows, slot.start + 1)].first.bar, 2)
})

test('repeats start a new line at the jump', () => {
  const song = piece([{}, {}, {}], {order: [[1, 3, 1], [2, 3, 1]]})
  const {rows} = layout(song)
  assert.deepEqual(rows.map(r => r.first.bar), [1, 2])
  assert.equal(rows[1].first.visit, 2)
})

test('accidentals follow the key and the bar, ties carry none', () => {
  const song = piece([
    {R: [[0, 1, 'F#4', 60], [1, 1, 'F4', 60], [2, 1, 'F4', 60]]},
    {R: [[0, 1, 'F#4', 60], [1, 2.5, 'C#5', 60]]},
    {R: [[0.5, 0.5, 'C#5', 60]]}
  ])
  const glyphs = layout(song).rows[0].glyphs.filter(g => !g.rest)
  const acc = glyphs.map(g => g.heads[0].acc)
  // No key (one sharp of each kind is not a majority): ♯, ♮, nothing; next bar ♯ again,
  // C♯ tied over the bar line shows its sharp once; in bar 3 the tie keeps C♯ for the bar.
  assert.deepEqual(acc, ['♯', '♮', '', '♯', '♯', '', ''])
  assert.ok(glyphs[4].tie && glyphs[4].heads[0].tie)
})

test('eighths in one beat share a beam, a held voice turns stems apart', () => {
  const song = piece([
    {R: Array.from({length: 6}, (_, i) => [i / 2, 0.5, 'B4', 60]),
     L: [[2, 0.5, 'E3', 50], [2.5, 1, 'C3', 50]]},
    {R: [[0, 3, 'C4 E4', 55], [0, 0.5, 'A4', 60], [0.5, 0.5, 'B4', 60]]}
  ])
  const {rows} = layout(song)
  const bar1 = rows[0].glyphs.filter(g => g.hand === 'R' && !g.rest && g.t < 3)
  assert.equal(bar1.length, 6)
  const beams = new Set(bar1.map(g => g.beam))
  assert.equal(beams.size, 3)
  // Melody eighths above a held chord.
  const r = rows[rowAt(rows, song.slots[1].start)]
  const t0 = (song.slots[1].start - r.start) / PPQ
  const held = r.glyphs.find(g => g.hand === 'R' && g.t === t0 && g.value === 3)
  const melody = r.glyphs.find(g => g.hand === 'R' && g.t === t0 && g.value === 0.5)
  assert.equal(held.up, false)
  assert.equal(melody.up, true)
  // The left hand beam ends on a tied note.
  const firstRow = rows[rowAt(rows, song.slots[0].start)]
  const start = (song.slots[0].start - firstRow.start) / PPQ
  const l = firstRow.glyphs.filter(g => g.hand === 'L' && !g.rest && g.base === 0.5 && g.t >= start + 2 && g.t < start + 3)
  assert.equal(l.length, 2)
  assert.equal(l[0].beam, l[1].beam)
})

test('rests fill what a hand does not play', () => {
  const song = piece([{R: [[1, 1, 'C5', 60]]}, {}])
  const g = layout(song).rows[0].glyphs.filter(g => g.hand === 'R')
  const rests = g.filter(x => x.rest)
  assert.deepEqual(rests.map(x => [x.t, x.value]), [[0, 1], [2, 1], [4.25, 3]])
  assert.equal(rests[2].base, 4)
  assert.equal(g.filter(x => x.hand === 'R' && !x.rest).length, 1)
})
