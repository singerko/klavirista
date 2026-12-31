import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {read} from '../src/score.ts'
import {applyEdits, noteKey} from '../src/fingering.ts'
import {Recorder, compare} from '../src/takes.ts'
import {exportScore, exportTake, newMidiScore} from '../src/export.ts'

const raw = readFileSync('klavir/examples/test.piano.json', 'utf8')

test('unchanged export preserves the complete original file', () => {
  assert.equal(exportScore(raw, {}), raw)
})

test('edited chord survives import on both visits without modifying the source', () => {
  const song = read(raw)
  const copy = read(exportScore(raw, {[noteKey(song, song.notes[0])]: 4}))
  assert.deepEqual(copy.piece.bars[0].L, [[0, 4, 'Db3 Ab3', 55, 1, [4, 1]]])
  assert.deepEqual(copy.notes.filter(n => n.pitch === 'Db3').map(n => n.finger), [4, 4])
  assert.equal(song.notes[0].finger, 5)
  assert.deepEqual(copy.pedals, song.pedals)
  assert.deepEqual(copy.slots, song.slots)
})

test('partially marked unsorted chord keeps duration, spelling and unmarked notes', () => {
  const piece = JSON.parse(raw)
  piece.bars[0].L = [[0.5, 2, 'Ab3 Db3', 55]]
  const src = JSON.stringify(piece)
  const song = read(src)
  const n = song.notes.find(n => n.pitch === 'Db3')
  const copy = read(exportScore(src, {[noteKey(song,n)]: 3}))
  assert.deepEqual(copy.notes, song.notes.map(n => n.pitch === 'Db3' ? {...n, finger:3} : n))
})

test('recorded passage retains playing speed, key durations and pedal across a tempo change', () => {
  const song = read(raw)
  const n = song.notes.find(n => n.pitch === 'E#5')
  applyEdits(song, {[noteKey(song,n)]: 2})
  const rec = new Recorder(2.5, 6, 0.5, ['R'])
  rec.noteOn(n.midi, 93, 3)
  rec.pedal(true, 3.25)
  rec.noteOff(n.midi, 4.25)
  rec.pedal(false, 4.5)
  rec.noteOn(36, 80, 4.75)
  const take = rec.stop(5)
  const out = read(exportTake(song, take, compare(song,take)))
  assert.equal(out.seconds, 5)
  assert.deepEqual(out.notes.map(n => [n.pitch,n.hand,n.on,n.off,n.end,n.velocity,n.finger]), [
    ['E#5','R',1,3.5,4,93,2], ['C2','R',4.5,5,5,80,undefined]
  ])
})

test('performance exports separate repeat visits, including a count-in pickup', () => {
  const song = read(raw)
  const rec = new Recorder(0, song.seconds, 1, ['L','R'])
  rec.noteOn(48, 71, -0.25)
  rec.noteOff(48, 0)
  rec.noteOn(60, 80, 6.5)
  const take = rec.stop(7)
  const out = read(exportTake(song, take, compare(song,take)))
  assert.equal(out.seconds, 7.25)
  assert.deepEqual(out.notes.map(n => [n.midi,n.on,n.off]), [[48,0,0.25],[60,6.75,7.25]])
})

test('free MIDI song uses real time and the selected hand across bar lines', () => {
  const recorder = new Recorder(0, Infinity, 1, ['R'])
  recorder.noteOn(48, 80, 0)
  recorder.noteOff(48, 2.5)
  recorder.noteOn(65, 92, 3)
  const take = recorder.stop(3.75)
  const song = read(newMidiScore('Lekcia', [3,4], 90, take))
  assert.equal(song.piece.title, 'Lekcia')
  assert.equal(song.slots.length, 2)
  assert.equal(song.seconds, 3.75)
  assert.deepEqual(song.notes.map(n => [n.hand,n.on,n.off]), [['R',0,2.5],['R',3,3.75]])
  assert.throws(() => newMidiScore('Lekcia', [3,4], 0, take), /tempo/)
})
