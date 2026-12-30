import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {read} from '../src/score.ts'
import {Diagnostics} from '../src/diagnostics.ts'
const song = read(readFileSync('klavir/examples/valcik.piano.json', 'utf8'))
const point = (pos, rate = 1, cycle = 0) => ({ pos, rate, cycle, counting: false })

for (const rate of [0.25, 0.5, 1, 1.5]) {
  test('all 390 attacks fit a single simulated 60 Hz frame at ' + rate * 100 + '%', () => {
    const stats = new Diagnostics()
    for (let i = -1; i <= Math.ceil((60 * song.seconds) / rate); i++) {
      stats.measure((i * 1000) / 60, point((i * rate) / 60, rate), 0, song, true, true)
    }
    const result = stats.report()
    assert.equal(result.fps, 60)
    assert.equal(result.intervalsOver25ms, 0)
    assert.equal(result.visibleHandAttacks, 390)
    assert.equal(result.attacksAfterOne60HzFrame, 0)
    assert.equal(result.attacksBetweenFrames, 0)
    assert.ok(result.maxVisualDelayMs <= 16.67)
  })
}
test('count, pause, seek and tempo changes cannot create spurious attack delays', () => {
  const stats = new Diagnostics()
  stats.measure(0, { ...point(-1), counting: true }, 0, song, true, true)
  stats.measure(1000, point(0), 0, song, true, true)
  stats.interrupt()
  stats.measure(9000, point(0.2), 0, song, true, true)
  stats.measure(12000, point(50), 1, song, true, true)
  stats.measure(12016, point(51, 0.5), 1, song, true, true)
  stats.measure(12032, point(12, 0.5, 1), 1, song, true, true)
  const result = stats.report()
  assert.equal(result.frameIntervals, 2)
  assert.equal(result.visibleHandAttacks, 0)
  assert.equal(result.maxVisualDelayMs, null)
  assert.equal(result.intervalsOver25ms, 0)
})
test('slow frames distinguish a delayed strike from a completely skipped one', () => {
  const stats = new Diagnostics()
  stats.measure(0, point(-0.001), 0, song, true, false)
  stats.measure(26, point(0.025), 0, song, true, false)
  stats.measure(1426, point(1.425), 0, song, true, false)
  const result = stats.report()
  assert.equal(result.intervalsOver25ms, 2)
  assert.equal(result.visibleHandAttacks, 3)
  assert.equal(result.attacksAfterOne60HzFrame, 1)
  assert.equal(result.attacksBetweenFrames, 2)
  assert.equal(result.maxVisualDelayMs, 25)
})
test('hidden hands are excluded from the visual statistics', () => {
  const stats = new Diagnostics()
  for (let i = -1; i <= 60 * song.seconds; i++)
    stats.measure((i * 1000) / 60, point(i / 60), 0, song, false, true)
  assert.equal(stats.report().visibleHandAttacks, 152)
})
