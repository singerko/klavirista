import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {Piano} from '../src/audio.ts'
import {Transport} from '../src/transport.ts'
import {read} from '../src/score.ts'
const song = read(readFileSync('klavir/examples/valcik.piano.json', 'utf8'))
class Param {
  events = []
  setTargetAtTime(value, t) {
    this.events.push({ value, t })
  }
  cancelScheduledValues(t) {
    this.events = this.events.filter(e => e.t < t)
  }
  setValueAtTime(value, t) {
    this.events.push({ value, t })
    return this
  }
  linearRampToValueAtTime(value, t) {
    this.events.push({ value, t })
  }
}
class AudioNode {
  gain = new Param()
  playbackRate = new Param()
  connect(target) {
    this.target = target
    return target
  }
  start(t, offset) {
    this.attack = { t, offset }
  }
  stop(t) {
    this.stopped = t ?? true
  }
}
class Context {
  currentTime = 0
  createGain() {
    return new AudioNode()
  }
  createBufferSource() {
    return new AudioNode()
  }
  createDynamicsCompressor() {
    return new AudioNode()
  }
  createBuffer(channels, size) {
    return {
      data: new Float32Array(size),
      getChannelData() {
        return this.data
      }
    }
  }
  async decodeAudioData(data) {
    if (!data.byteLength) throw Error()
    return {}
  }
}
async function piano(fallback = false) {
  const original = globalThis.AudioContext
  globalThis.AudioContext = Context
  try {
    const result = new Piano('data:audio/ogg;base64,' + (fallback ? '' : 'AA=='))
    await result.ready
    return result
  } finally {
    globalThis.AudioContext = original
  }
}
test('A4 uses the same sample and rate through tempo changes', async () => {
  const audio = await piano()
  const tr = new Transport(song, audio)
  tr.position = song.slots[16].sec
  tr.start(0)
  const source = [...audio.voices].find(v => v.source.attack.offset === 16 * 8).source
  assert.equal(source.playbackRate.value, 1)
  for (const rate of [0.5, 1.25]) {
    audio.ctx.currentTime += 0.06
    tr.speed(rate)
    assert.equal(source.playbackRate.value, 1)
    assert.deepEqual(
      [...audio.voices].filter(v => v.source.attack.offset === 16 * 8).map(v => v.source),
      [source]
    )
  }
  tr.pause()
  assert.equal(audio.voices.size, 0)
  assert.ok(source.stopped > audio.now)
})
test('pedal release is rescheduled when slowing down, queued notes are cancelled', async () => {
  const audio = await piano()
  const tr = new Transport(song, audio)
  tr.start(0)
  const voice = [...audio.voices][0]
  for (let i = 0; i < 94; i++) {
    audio.ctx.currentTime += 0.022
    tr.fill()
  }
  assert.ok(Number.isFinite(voice.cut))
  const pending = [...audio.voices].filter(v => v.start > audio.now)
  assert.ok(pending.length)
  tr.speed(0.25)
  assert.equal(voice.cut, Infinity)
  assert.deepEqual(voice.gain.gain.events, [])
  for (const v of pending) assert.equal(v.source.stopped, audio.now)
  const release = audio.now + (song.notes[0].end - tr.at().pos) / 0.25
  while (audio.now < release) {
    audio.ctx.currentTime += 0.022
    tr.fill()
  }
  assert.ok(Math.abs(voice.fadeAt - release) < 1e-8)
  assert.equal(voice.source.stopped, undefined)
  audio.ctx.currentTime = release + 0.161
  audio.collect()
  assert.equal(voice.source.stopped, true)
})
test('decode failure produces a decaying waveform and reuses the buffer', async () => {
  const audio = await piano(true)
  for (let i = 0; i < 2; i++) audio.play(song.notes[0], i, 0, 2, 0)
  const [a, b] = [...audio.voices]
  assert.equal(a.source.buffer, b.source.buffer)
  const samples = a.source.buffer.data
  assert.ok(samples.some(x => x > 0.1))
  assert.ok(samples.slice(-2400).every(x => Math.abs(x) < 0.001))
})
test('disabling a loop keeps active sources and replaces queued repeat by following bar', async () => {
  const audio = await piano()
  const tr = new Transport(song, audio)
  tr.loop = true
  tr.a = song.slots[16].sec
  tr.b = song.slots[16].until
  tr.start(0)
  while (tr.at().pos < tr.b - 0.06) {
    audio.ctx.currentTime += 0.022
    tr.fill()
  }
  const voices = [...audio.voices]
  const old = voices.filter(v => v.cycle === 0)
  const future = voices.filter(v => v.cycle === 1)
  assert.equal(future.length, 2)
  const pos = tr.at().pos
  tr.cancelLoop()
  assert.equal(tr.loop, false)
  assert.equal(tr.at().pos, pos)
  assert.equal(tr.running, true)
  for (const v of old) {
    assert.ok(audio.voices.has(v))
    assert.equal(v.cut, Infinity)
  }
  for (const v of future) assert.equal(v.source.stopped, audio.now)
  assert.equal(audio.voices.size, old.length + 1)
})
test('tempo change before the scheduled start retains all ties and the first attack', async () => {
  const audio = await piano()
  const tr = new Transport(song, audio)
  tr.position = song.slots[17].sec
  tr.start(0)
  const old = [...audio.voices]
  tr.speed(0.5)
  assert.equal(audio.voices.size, 5)
  assert.ok(old.every(v => v.source.stopped === 0))
  for (const v of audio.voices) assert.equal(v.start, 0.025)
  tr.pause()
  assert.equal(tr.position, song.slots[17].sec)
})
