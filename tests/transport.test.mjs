import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {read} from '../src/score.ts'
import {Transport} from '../src/transport.ts'
const song = read(readFileSync('klavir/examples/valcik.piano.json', 'utf8'))
function setup() {
  const audio = {
    now: 0,
    log: [],
    voices: new Set(),
    play(n, start, offset, end, cycle) {
      const v = { n, start, offset, end, cycle, cut: Infinity }
      this.log.push(v)
      this.voices.add(v)
    },
    finish(v, t, tail) {
      v.cut = Math.min(v.cut, t + tail)
    },
    clear(keep) {
      for (const v of this.voices) if (!keep || v.start > this.now) this.voices.delete(v)
    },
    collect() {
      for (const v of this.voices) if (v.cut <= this.now) this.voices.delete(v)
    }
  }
  return new Transport(song, audio)
}
for (const [a, b] of [
  [17, 17],
  [42, 45],
  [2, 2]
])
  test('20 loops ' + a + '-' + b, () => {
    const tr = setup(),
      audio = tr.audio
    tr.loop = true
    tr.a = song.slots[a].sec
    tr.b = song.slots[b].until
    tr.position = tr.a
    tr.start(0)
    for (let i = 0; i < 10000 && tr.at().cycle < 20; i++) {
      audio.now += 0.022
      tr.fill()
      assert.ok(audio.voices.size < 25)
    }
    const notes = song.notes.filter(n => n.on >= tr.a && n.on < tr.b)
    for (let i = 0; i < 20; i++) {
      const events = audio.log.filter(v => v.cycle === i)
      assert.deepEqual(
        events.filter(v => !v.offset).map(v => v.n.id),
        notes.map(n => n.id)
      )
      if (a === 17) assert.equal(events.filter(v => v.offset && v.n.hand === 'R').length, 3)
      assert.ok(Math.abs(events[0].start - 0.025 - i * (tr.b - tr.a)) < 1e-7)
    }
  })
test('continuous rate, no repeated attack', () => {
  const tr = setup(),
    audio = tr.audio
  tr.position = song.slots[17].sec
  tr.start(0)
  for (const rate of [0.5, 1.25]) {
    audio.now += 0.07
    const before = tr.at().pos
    tr.speed(rate)
    assert.equal(tr.at().pos, before)
  }
  assert.equal(audio.log.length, 5) // Three ties, sustained F2, new F3
  tr.pause()
  assert.equal(audio.voices.size, 0)
})
test('count and step', () => {
  const tr = setup()
  tr.start()
  for (let i = 0; i < 110; i++) {
    tr.audio.now += 0.022
    tr.fill()
  }
  assert.equal(tr.audio.log.filter(v => !v.n).length, 3)
  assert.equal(tr.audio.log.filter(v => v.n).length, 1)
  tr.pause()
  tr.step(1)
  assert.equal(tr.position, song.slots[0].beat)
  tr.step(-1)
  assert.equal(tr.position, 0)
})
test('automatic tempo cap and delayed visuals across loop boundary', () => {
  const tr = setup()
  tr.loop = true
  tr.a = song.slots[42].sec
  tr.b = song.slots[42].until
  tr.every = 2
  tr.rate = 0.5
  tr.ceiling = 0.6
  tr.start(0)
  const boundary = 0.025 + (tr.b - tr.a) / 0.5
  for (let i = 0; i < 1200; i++) {
    tr.audio.now += 0.022
    tr.fill()
    if (tr.audio.now > boundary && tr.audio.now < boundary + 0.022)
      assert.equal(tr.at(boundary - 0.02).cycle, 0)
  }
  assert.ok(tr.cycle >= 6)
  assert.equal(tr.rate, 0.6)
})
test('repeated seeks drop previous voices', () => {
  const tr = setup()
  tr.start(0)
  for (let i = 0; i < 50; i++) {
    const t = song.slots[i].sec
    tr.seek(t)
    for (const v of tr.audio.voices) assert.ok(v.n.end > t && v.n.on < t + 0.11)
  }
})
test('display offset keeps the full count-in on the selected bar', () => {
  const tr = setup()
  tr.audio.heard = () => tr.audio.now
  tr.position = song.slots[42].sec
  tr.start(1)
  const firstBeat = tr.anchor + 3 * song.slots[42].beat
  tr.audio.now = firstBeat + 0.05
  tr.fill()
  assert.equal(tr.state, 'playing')
  assert.equal(tr.frame(200).counting, true)
  assert.equal(tr.frame(0).counting, false)
  assert.ok(Math.abs(tr.frame(-100).pos - tr.origin - 0.15) < 1e-8)
})
test('a scheduler interruption counts one recovery and skips stale attacks', () => {
  const tr = setup()
  tr.start(0)
  tr.audio.now = tr.anchor + song.slots[2].sec + 0.21
  tr.fill()
  assert.equal(tr.diagnostics.report().schedulerRecoveries, 1)
  assert.equal(tr.audio.voices.size, 2)
  for (const voice of tr.audio.voices) {
    assert.ok(voice.offset > 0)
    assert.equal(voice.start, tr.audio.now)
  }
  tr.audio.now += 0.022
  tr.fill()
  assert.equal(tr.diagnostics.report().schedulerRecoveries, 1)
})
test('dragging to the last instant ends playback until explicit restart', () => {
  const tr = setup()
  tr.start(0)
  tr.seek(song.seconds)
  assert.equal(tr.state, 'ended')
  assert.equal(tr.position, song.seconds)
  assert.equal(tr.audio.voices.size, 0)
  tr.start(0)
  assert.equal(tr.position, 0)
  assert.equal(tr.state, 'playing')
})
function waitRight(tr) {
  tr.waitFor = (from, inclusive) => {
    const stop = tr.loop ? tr.b : tr.song.seconds
    const n = tr.song.notes.find(
      n => n.hand === 'R' && (inclusive ? n.on >= from - 1e-9 : n.on > from + 1e-9) && n.on < stop - 1e-9
    )
    return n ? n.on : null
  }
}
function run(tr, seconds) {
  for (let t = 0; t < seconds; t += 0.022) {
    tr.audio.now += 0.022
    tr.fill()
  }
}
test('wait mode holds at the next right-hand onset until confirmed', () => {
  const tr = setup(),
    audio = tr.audio
  waitRight(tr)
  tr.start(0)
  const gate = tr.gate
  assert.equal(gate, song.notes.find(n => n.hand === 'R').on)
  run(tr, 5)
  assert.equal(tr.at().pos, gate)
  assert.ok(tr.waiting())
  assert.ok(audio.log.every(v => !v.n || v.n.on < gate - 1e-9 || v.offset))
  const before = audio.log.length
  assert.ok(tr.confirm())
  const started = audio.log.slice(before).filter(v => !v.offset)
  const atGate = song.notes.filter(n => Math.abs(n.on - gate) < 1e-9).map(n => n.id)
  assert.deepEqual(started.filter(v => Math.abs(v.n.on - gate) < 1e-9).map(v => v.n.id), atGate)
  assert.ok(started.every(v => Math.abs(v.start - audio.now) < 0.12))
  assert.ok(tr.gate > gate)
  audio.now += 0.05
  assert.ok(Math.abs(tr.at().pos - gate - 0.05) < 1e-9)
})
test('disabling wait while held resumes from the gate without a jump', () => {
  const tr = setup(),
    audio = tr.audio
  waitRight(tr)
  tr.start(0)
  const gate = tr.gate
  run(tr, 6)
  assert.ok(tr.waiting())
  const before = audio.log.length
  tr.waitFor = undefined
  tr.regate()
  assert.equal(tr.gate, null)
  assert.equal(tr.at().pos, gate)
  run(tr, 0.05)
  const attacks = audio.log.slice(before).filter(v => v.n && !v.offset)
  assert.ok(attacks.some(v => Math.abs(v.n.on - gate) < 1e-9))
  assert.equal(new Set(attacks.map(v => v.n.id)).size, attacks.length)
})
function playRounds(tr, rounds) {
  for (let round = 0; round < rounds; round++) {
    const cycle = tr.at().cycle
    for (let i = 0; i < 2000 && tr.at().cycle === cycle; i++) {
      if (tr.waiting()) tr.confirm()
      run(tr, 0.1)
    }
    assert.equal(tr.at().cycle, cycle + 1)
  }
}
test('wait mode in a loop of bars 18-19 rebuilds tied voices once per round', () => {
  const tr = setup(),
    audio = tr.audio
  waitRight(tr)
  tr.loop = true
  tr.a = song.slots[17].sec
  tr.b = song.slots[18].until
  tr.position = tr.a
  tr.start(0)
  run(tr, 10)
  assert.ok(tr.waiting())
  assert.equal(tr.at().pos, song.slots[18].sec)
  playRounds(tr, 3)
  run(tr, 10)
  assert.equal(tr.at().pos, song.slots[18].sec)
  for (let c = 0; c < 4; c++) {
    const tied = audio.log.filter(v => v.cycle === c && v.offset && v.n?.hand === 'R')
    assert.equal(tied.length, 3)
  }
  const loopNotes = song.notes.filter(n => n.on >= tr.a && n.on < tr.b).map(n => n.id)
  for (let c = 0; c < 3; c++)
    assert.deepEqual(
      audio.log.filter(v => v.cycle === c && v.n && !v.offset).map(v => v.n.id),
      loopNotes
    )
})
test('wait mode holds at A when the loop starts with a right-hand note', () => {
  const tr = setup()
  waitRight(tr)
  tr.loop = true
  tr.a = song.slots[18].sec
  tr.b = song.slots[18].until
  tr.position = tr.a
  tr.start(0)
  run(tr, 2)
  assert.equal(tr.at().pos, tr.a)
  playRounds(tr, 2)
  run(tr, 2)
  assert.ok(tr.waiting())
  assert.equal(tr.at().pos, tr.a)
  assert.equal(tr.at().cycle, 2)
})
test('hold freezes mid-note without new attacks and release continues in time', () => {
  const tr = setup(),
    audio = tr.audio
  tr.start(0)
  run(tr, 1)
  const pos = tr.at().pos
  assert.ok(tr.hold())
  assert.ok(tr.holding && tr.waiting())
  const before = audio.log.length
  run(tr, 3)
  assert.ok(Math.abs(tr.at().pos - pos) < 1e-9)
  assert.equal(audio.log.slice(before).filter(v => v.n && v.start > audio.now - 3 + 0.2).length, 0)
  assert.equal(tr.confirm(), false)
  assert.ok(tr.release())
  assert.ok(!tr.holding)
  run(tr, 2)
  assert.ok(Math.abs(tr.at().pos - pos - 2.0) < 0.05)
  const ids = audio.log.filter(v => v.n && !v.offset).map(v => v.n.id)
  assert.equal(new Set(ids).size, ids.length)
})
test('pause at the loop end: holds at B, nothing from A is scheduled', () => {
  const tr = setup(),
    audio = tr.audio
  tr.loop = true
  tr.pauseAtEnd = true
  tr.a = song.slots[2].sec
  tr.b = song.slots[4].until
  tr.position = tr.a
  tr.start(0)
  for (let i = 0; i < 400; i++) {
    audio.now += 0.022
    tr.fill()
  }
  const point = tr.at()
  assert.equal(point.pos, tr.b)
  assert.equal(point.cycle, 0)
  assert.ok(audio.log.every(v => v.cycle === 0))
  const notes = song.notes.filter(n => n.on >= tr.a && n.on < tr.b).map(n => n.id)
  assert.deepEqual(audio.log.filter(v => !v.offset && v.n).map(v => v.n.id), notes)
  // Every voice is cut at B.
  const end = 0.025 + (tr.b - tr.a)
  for (const v of audio.log) if (v.n) assert.ok(v.cut <= end + 1e-6)
})
