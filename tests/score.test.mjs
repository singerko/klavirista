import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {read,visible} from '../src/score.ts'
const load = n => read(readFileSync('klavir/examples/' + n + '.piano.json', 'utf8'))
test('examples and half-open keys', () => {
  const t = load('valcik')
  assert.equal(t.notes.filter(n => n.hand === 'R').length, 152)
  assert.equal((t.seconds / 0.5).toFixed(3), '197.143')
  assert.equal(load('test').seconds, 12)
  assert.equal(visible(t, 0, 0.001).length, 1)
  assert.equal(visible(t, t.notes[0].off, 0.7).length, 0)
})
test('untrusted input', () => {
  const piece = load('test').piece
  for (const change of [
    p => (p.version = 2),
    p => (p.bars[0].L[0][2] = 'H4'),
    p => (p.bars[0].L[0][2] = 'C0'),
    p => (p.bars[0].pedal = [[1, 0.5]]),
    p => (p.bars[0].R[0][2] = 'C#3'),
    p => (p.order = Array(200).fill([1, 2, 32]))
  ]) {
    const p = structuredClone(piece)
    change(p)
    assert.throws(() => read(JSON.stringify(p)))
  }
  assert.throws(() => read(' '.repeat(2097153)), /2 MiB/)
  assert.throws(() => read('{'))
  assert.equal(read(JSON.stringify({ ...piece, title: '<i>iné</i>' })).piece.title, '<i>iné</i>')
})
test('independent score, pickup and different denominator', () => {
  const raw = JSON.stringify({
    version: 1,
    title: 'Predtaktie',
    meter: [6, 8],
    tempos: [[1, 90, 'Voľne']],
    order: [[1, 2, 1]],
    bars: [
      { id: 1, length: 0.5, L: [], R: [] },
      { id: 2, L: [[0, 1, 'A0', 52]], R: [[1, 2, 'C8', 60]] }
    ]
  })
  const s = read(raw)
  assert.deepEqual(
    s.slots.map(x => x.beats),
    [1, 6]
  )
  assert.equal(s.notes[0].on, 1 / 3)
  assert.equal(s.notes[1].on, 1)
  assert.equal(s.raw, raw)
})
test('UTF-8 BOM is accepted and preserved for export', () => {
  const raw = '\uFEFF' + load('test').raw
  assert.equal(read(raw).raw, raw)
})
test('import error points to the exact missing hand and bad velocity', () => {
  const s = load('test').piece
  s.bars[1].R[0][3] = 128
  assert.throws(() => read(JSON.stringify(s)), /bars\[1\]\.R\[0\]\[3\].*takt 2.*pravá.*127/)
  delete s.bars[1].R
  assert.throws(() => read(JSON.stringify(s)), /bars\[1\]\.R.*takt 2.*pravá.*Chýba/)
})
test('indexed pedal and tie lookup matches all sounding voices at every boundary', async () => {
  const { soundingAt } = await import('../src/score.ts')
  for (const song of [load('valcik'), load('test')]) {
    const ids = notes => notes.map(n => n.id).sort((a, b) => a - b)
    const boundaries = new Set(song.notes.flatMap(n => [n.on, n.off, n.end, (n.on + n.end) / 2]))
    for (const time of boundaries) {
      const expected = song.notes.filter(n => n.on < time - 1e-9 && n.end > time + 1e-9)
      assert.deepEqual(ids(soundingAt(song, time)), ids(expected))
    }
  }
})
