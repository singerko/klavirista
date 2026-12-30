import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {read} from '../src/score.ts'
import {Recorder, compare, problemBars, takeSong} from '../src/takes.ts'
const song = read(readFileSync('klavir/examples/valcik.piano.json', 'utf8'))
const right = song.notes.filter(n => n.hand === 'R')
function perfect(rate = 1, shift = () => 0) {
  const rec = new Recorder(0, song.seconds, rate, ['R'])
  const events = []
  right.forEach((n, i) => {
    events.push([n.on + shift(n, i), 1, n], [n.off - 0.01, 0, n])
  })
  events.sort((a, b) => a[0] - b[0] || a[1] - b[1])
  for (const [pos, down, n] of events) down ? rec.noteOn(n.midi, 70, pos) : rec.noteOff(n.midi, pos)
  return rec.stop(song.seconds)
}
test('a perfect right-hand take matches every expected note', () => {
  const take = perfect()
  const result = compare(song, take)
  assert.equal(result.expected.length, 152)
  assert.equal(result.missed.length, 0)
  assert.equal(result.extra.length, 0)
  assert.ok([...result.matched.values()].every(m => m.verdict === 'ok'))
  assert.equal(problemBars(song, result).length, 0)
})
test('missed, extra and late notes are reported in the right bar', () => {
  const target = song.slots[18]
  const inBar = right.filter(n => n.slot === target.index)
  const take = perfect(1, n => (n === inBar[1] ? 0.2 : 0))
  // Drop the first note of bar 19 and add a wrong key in it.
  take.notes = take.notes.filter(t => !(t.midi === inBar[0].midi && Math.abs(t.on - inBar[0].on) < 1e-9))
  take.notes.push({ midi: 30, velocity: 60, on: target.sec + 0.1, off: target.sec + 0.3 })
  const result = compare(song, take)
  assert.deepEqual(result.missed, [inBar[0]])
  assert.equal(result.extra.length, 1)
  assert.equal(result.matched.get(inBar[1]).verdict, 'timing')
  assert.ok(Math.abs(result.matched.get(inBar[1]).late - 0.2) < 1e-9)
  const bars = problemBars(song, result)
  assert.deepEqual(bars, [[target.index, { missed: 1, extra: 1, timing: 1 }]])
})
test('timing tolerance is measured in real time at the practice rate', () => {
  const shift = 0.1
  assert.ok([...compare(song, perfect(1, () => shift)).matched.values()].every(m => m.verdict === 'ok'))
  assert.ok([...compare(song, perfect(0.5, () => shift)).matched.values()].every(m => m.verdict === 'timing'))
})
test('take song keeps the accompaniment and replaces the played hand', () => {
  const take = perfect()
  take.pedals = [{ down: 0, up: 2 }]
  const result = compare(song, take)
  const replay = takeSong(song, take, result)
  assert.equal(replay.notes.filter(n => n.hand === 'L').length, 238)
  const mine = replay.notes.filter(n => n.id >= 1e6)
  assert.equal(mine.length, 152)
  assert.ok(mine.every(n => n.hand === 'R'))
  for (let i = 1; i < replay.notes.length; i++) assert.ok(replay.notes[i - 1].on <= replay.notes[i].on)
  for (const track of replay.tracks)
    for (let i = 1; i < track.length; i++) assert.ok(track[i - 1].end <= track[i].end)
  assert.equal(replay.pedals.length, 1)
})
test('recorder closes held notes, ignores presses far before the start and repeated keys', () => {
  const rec = new Recorder(10, 20, 1, ['R'])
  rec.noteOn(60, 50, 5)
  rec.noteOn(62, 50, 9.8)
  rec.noteOn(62, 60, 11)
  rec.noteOn(64, 50, 12)
  rec.pedal(true, 12)
  const take = rec.stop(15)
  assert.deepEqual(take.notes.map(n => [n.midi, n.on, n.off]), [[62, 9.8, 11], [62, 11, 15], [64, 12, 15]])
  assert.deepEqual(take.pedals, [{ down: 12, up: 15 }])
  assert.equal(take.to, 15)
})
test('a take stopped early compares only the played part', () => {
  const rec = new Recorder(0, song.seconds, 1, ['R'])
  const stop = song.slots[4].sec
  for (const n of right) if (n.on < stop) {
    rec.noteOn(n.midi, 70, n.on)
    rec.noteOff(n.midi, Math.min(stop, n.off))
  }
  const result = compare(song, rec.stop(stop))
  assert.equal(result.missed.length, 0)
  assert.equal(result.expected.length, right.filter(n => n.on < stop).length)
})
test('presses during the count-in before the song start do not break playback', () => {
  const rec = new Recorder(0, song.seconds, 1, ['R'])
  rec.noteOn(76, 70, -0.3)
  rec.noteOff(76, -0.1)
  const take = rec.stop(2)
  const replay = takeSong(song, take, compare(song, take))
  assert.equal(replay.notes.filter(n => n.id >= 1e6).length, 1)
})
