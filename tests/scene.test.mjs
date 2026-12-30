import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {read} from '../src/score.ts'
globalThis.matchMedia = () => ({ matches: false })
const { keyboard, edge } = await import('../src/scene.ts')
const { prefs } = await import('../src/settings.ts')
const song = read(readFileSync('klavir/examples/valcik.piano.json', 'utf8'))
test('keyboard alignment, preview and full range', () => {
  const keys = keyboard(song)
  assert.equal(keys.length, 48)
  assert.equal(keys.filter(k => !k.dark).length, 28)
  assert.equal(keys[0].x, 69)
  assert.equal(keys[1].x, 102)
  assert.equal(keys[24].m, 60)
  for (const rate of [0.25, 0.5, 1, 1.5]) {
    assert.equal(edge(3, 3, rate), 626)
    assert.ok(Math.abs(edge(3 + rate * prefs.preview, 3, rate)) < 1e-8)
  }
  prefs.full = true
  assert.equal(keyboard(song).length, 88)
  prefs.full = false
})
test('strike, key release, device scale and a single effect per attack', async () => {
  const { Scene } = await import('../src/scene.ts')
  const { Transport } = await import('../src/transport.ts')
  const scene = new Scene()
  const audio = {
    now: 0,
    heard() {
      return this.now
    }
  }
  const tr = new Transport(song, audio)
  tr.state = 'playing'
  const boxes = []
  let transform
  const context = new Proxy(
    {
      createLinearGradient: () => ({ addColorStop() {} }),
      roundRect: (x, y, w, h) => boxes.push({ x, y, w, h }),
      setTransform: (...args) => {
        transform = args
      }
    },
    { get: (target, key) => target[key] ?? (() => {}) }
  )
  const canvas = { clientWidth: 1366, clientHeight: 650, getContext: () => context }
  let hits = 0
  scene.fx.spawn = () => hits++
  const render = t => {
    boxes.length = 0
    audio.now = t
    scene.draw(canvas, tr, t * 1000)
    return boxes.filter(b => b.y === 623 && b.h === 7)
  }
  globalThis.devicePixelRatio = 2
  const before = render(-1 / 60)
  assert.equal(before.length, 0)
  const falling = boxes.find(b => Math.abs(b.y + b.h - 622) < 1e-6)
  assert.ok(falling)
  const [key] = render(0)
  assert.equal(key.x + key.w / 2, falling.x + falling.w / 2)
  assert.equal(transform[0], 2732 / 1920)
  assert.equal(render(0.01).length, 1)
  assert.equal(hits, 1)
  assert.equal(render(song.notes[0].off).length, 0)
  assert.ok(song.notes[0].end > audio.now)
  globalThis.devicePixelRatio = 1
  canvas.clientWidth = 2560
  assert.equal(render(song.notes[1].on).length, 2)
  assert.equal(transform[0], 2560 / 1920)
})
test('keyboard layer is reused until release, resize or theme change', async () => {
  const { Scene } = await import('../src/scene.ts')
  const { Transport } = await import('../src/transport.ts')
  const scene = new Scene()
  const tr = new Transport(song, { now: 0 })
  tr.state = 'paused'
  let repaints = 0,
    composites = 0
  const ctx = new Proxy(
    {
      createLinearGradient: () => ({ addColorStop() {} }),
      clearRect: () => repaints++,
      drawImage: (layer, sx, sy, width, rows, x, y) => {
        assert.equal(rows, composites > 0 && composites < 30 ? 4 : layer.height)
        assert.equal(layer.height + y, canvas.height)
        assert.equal(x, 0)
        composites++
      }
    },
    { get: (target, key) => target[key] ?? (() => {}) }
  )
  const canvas = { clientWidth: 1920, clientHeight: 956, getContext: () => ctx }
  const original = globalThis.OffscreenCanvas
  globalThis.OffscreenCanvas = class {
    constructor(w, h) {
      this.width = w
      this.height = h
    }
    getContext() {
      return ctx
    }
  }
  const color = prefs.L
  try {
    for (let i = 0; i < 30; i++) {
      tr.position = i / 60
      scene.draw(canvas, tr, (i * 1000) / 60)
    }
    assert.equal(repaints, 1)
    assert.equal(composites, 30)
    tr.position = song.notes[0].off
    scene.draw(canvas, tr, 550)
    assert.equal(repaints, 2)
    canvas.clientHeight = 643
    scene.draw(canvas, tr, 570)
    assert.equal(repaints, 3)
    prefs.L = '#111111'
    scene.draw(canvas, tr, 580)
    assert.equal(repaints, 4)
  } finally {
    globalThis.OffscreenCanvas = original
    prefs.L = color
  }
})
test('step guide separates finger holds from new attacks and ignores the pedal', async () => {
  prefs.helmholtz = false
  const { stepGuide } = await import('../src/scene.ts')
  const bar = song.slots[17].sec
  assert.equal(stepGuide(song, bar, 'R', true).text, 'Drž A4 (1) + C5 (2) + F5 (5)')
  assert.equal(stepGuide(song, bar, 'L', true).text, 'Stlač F3')
  assert.equal(stepGuide(song, song.notes[0].off, 'L', true).text, 'Pauza')
  const prev = song.slots[16]
  assert.equal(stepGuide(song, prev.sec + prev.beat, 'R', true).text, 'Stlač C5 (2) · Drž A4 (1)')
  prefs.helmholtz = true
})
test('step guide uses physical Slovak keys, retains spelling and optional fingering', async () => {
  prefs.helmholtz = false
  const { stepGuide } = await import('../src/scene.ts')
  const tech = read(readFileSync('klavir/examples/test.piano.json', 'utf8'))
  assert.equal(stepGuide(tech, 0, 'L', true).text, 'Stlač C♯3 (5) + G♯3 (1)')
  assert.equal(stepGuide(tech, 0, 'L', false).text, 'Stlač C♯3 + G♯3')
  assert.equal(stepGuide(tech, 0, 'R', true).text, 'Stlač H4')
  assert.deepEqual(stepGuide(tech, 3, 'R', true), { text: 'Stlač F5', original: 'E#5' })
  assert.equal(stepGuide(tech, 4, 'R', true).text, 'Drž F5')
  prefs.helmholtz = true
  assert.equal(stepGuide(tech, 0, 'L', true).text, 'Stlač c♯ (5) + g♯ (1)')
  assert.deepEqual(stepGuide(tech, 3, 'R', true), { text: 'Stlač f2', original: 'E#5' })
})
test('Slovak and scientific octave names', async () => {
  const { pitchName } = await import('../src/scene.ts')
  const cases = [[21, 'A2', 'A0'], [24, 'C1', 'C1'], [36, 'C', 'C2'], [48, 'c', 'C3'], [60, 'c1', 'C4'], [70, 'b1', 'B4'], [71, 'h1', 'H4'], [72, 'c2', 'C5'], [108, 'c5', 'C8']]
  for (const [m, slovak, scientific] of cases) {
    assert.equal(pitchName(m, true), slovak)
    assert.equal(pitchName(m, false), scientific)
  }
})
