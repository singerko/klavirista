import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {read} from '../src/score.ts'
import {Transport} from '../src/transport.ts'
import {capture,resumePractice,getPractice,rememberPractice,forgetPractice} from '../src/practice.ts'
const song = read(readFileSync('klavir/examples/valcik.piano.json', 'utf8'))
const fresh = () => new Transport(song, { now: 0 })
test('second repeat, tempo ramp and step mode survive a silent reload', () => {
  const tr = fresh()
  const saved = {
    pos: song.slots[44].sec,
    speed: 60,
    stepping: true,
    loop: { first: 42, last: 45, rounds: 7, every: 2, ceiling: 85 }
  }
  resumePractice(tr, saved)
  assert.equal(tr.running, false)
  assert.equal(tr.state, 'stepping')
  assert.equal(tr.a, song.slots[42].sec)
  assert.equal(tr.b, song.slots[45].until)
  assert.equal(tr.next(tr.rate, tr.cycle + 1), 0.65)
  assert.deepEqual(capture(tr), saved)
})
test('a count-in saves the target rather than the previous bar', () => {
  const tr = fresh()
  tr.origin = song.slots[42].sec
  tr.position = tr.origin - 1
  tr.state = 'counting'
  const restored = fresh()
  resumePractice(restored, capture(tr))
  assert.equal(restored.position, tr.origin)
  assert.equal(restored.state, 'paused')
})
test('invalid saved ranges and speeds cannot start a broken loop', () => {
  for (const [first, last] of [
    [-1, 0],
    [1, 0],
    [1, 200],
    [0.5, 1],
    [4, 6]
  ]) {
    const tr = fresh()
    resumePractice(tr, { pos: 0, speed: 0, loop: { first, last } })
    assert.equal(tr.loop, false)
    assert.equal(tr.rate, 1)
    assert.equal(tr.state, 'ready')
  }
})
test('practice is independent per piece with unavailable storage', () => {
  const tr = fresh()
  tr.position = 5
  rememberPractice('one', tr)
  tr.position = 11
  rememberPractice('two', tr)
  assert.equal(getPractice('one').pos, 5)
  assert.equal(getPractice('two').pos, 11)
  forgetPractice('one')
  assert.equal(getPractice('one'), undefined)
  assert.equal(getPractice('two').pos, 11)
})
test('a fresh app loads the saved second visit from persistent storage without audio', async () => {
  const values = new Map()
  const descriptor = Object.getOwnPropertyDescriptor(globalThis, 'localStorage')
  const store = {
    getItem: key => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, value),
    removeItem: key => values.delete(key)
  }
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: store })
  try {
    const tr = fresh()
    resumePractice(tr, {
      pos: song.slots[43].sec + 0.1,
      speed: 60,
      loop: { first: 42, last: 45, rounds: 2, every: 0, ceiling: 100 }
    })
    rememberPractice('demo', tr)
    const reloaded = await import('../src/practice.ts?reload')
    const next = fresh()
    reloaded.resumePractice(next, reloaded.getPractice(JSON.parse(store.session).id))
    assert.deepEqual(capture(next), capture(tr))
    assert.equal(next.state, 'paused')
  } finally {
    if (descriptor) Object.defineProperty(globalThis, 'localStorage', descriptor)
    else delete globalThis.localStorage
  }
})
test('identical file reuses its practice id, while a changed file remains separate', async () => {
  const { library, findImport } = await import('../src/storage.ts')
  library.set('a', { id: 'a', title: song.piece.title, raw: song.raw })
  try {
    assert.equal(findImport(song.raw).id, 'a')
    const modified = structuredClone(song.piece)
    modified.tempos[0][1]++
    assert.equal(findImport(JSON.stringify(modified)), undefined)
  } finally {
    library.delete('a')
  }
})
test('invalid saved settings cannot freeze playback or change unknown properties', async () => {
  const { parseSettings, defaults } = await import('../src/settings.ts')
  assert.deepEqual(parseSettings(defaults), defaults)
  const settings = parseSettings({
    count: 10000000,
    speed: 0,
    volumeL: 200,
    volumeR: 60,
    preview: 0,
    L: 'invalid',
    R: '#abcdef',
    delay: 2,
    metro: 'no',
    stars: true,
    other: true
  })
  assert.deepEqual(settings, { ...defaults, volumeR: 60, R: '#abcdef', stars: true })
})
