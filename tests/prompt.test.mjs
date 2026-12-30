import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync, writeFileSync, mkdtempSync} from 'node:fs'
import {execFileSync} from 'node:child_process'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {read} from '../src/score.ts'
const prompt = readFileSync('src/prepis.md', 'utf8')
const script = /```python\n([\s\S]*?)```/.exec(prompt)[1]
const dir = mkdtempSync(join(tmpdir(), 'klavir-prompt-'))
writeFileSync(join(dir, 'check.py'), script)
let python = true
try {
  execFileSync('python3', ['--version'])
} catch {
  python = false
}
function check(piece) {
  const file = join(dir, 'song.json')
  writeFileSync(file, JSON.stringify(piece))
  return execFileSync('python3', [join(dir, 'check.py'), file], { encoding: 'utf8' })
}
test('the prompt example is valid Piano v1', () => {
  const example = /## Formát Piano v1\n\n```json\n([\s\S]*?)```/.exec(prompt)[1]
  assert.equal(read(example).notes.length, 8)
})
test('the checker in the prompt agrees with the app on the examples', { skip: !python }, () => {
  for (const path of ['klavir/examples/valcik.piano.json', 'klavir/examples/test.piano.json']) {
    const raw = readFileSync(path, 'utf8')
    const song = read(raw)
    const out = check(JSON.parse(raw))
    assert.match(out, /^OK /m)
    assert.match(out, new RegExp('po rozbalení ' + song.slots.length + ' · údery ' + song.notes.length))
  }
})
test('the checker in the prompt rejects what the app rejects', { skip: !python }, () => {
  const base = JSON.parse(readFileSync('klavir/examples/valcik.piano.json', 'utf8'))
  const broken = [
    p => (p.bars[2].R[0][2] = 'H4'),
    p => (p.bars[2].R[0][0] = 3),
    p => p.bars[2].R.push([0, 2, p.bars[2].R[0][2], 60]),
    p => p.order.pop(),
    p => (p.bars[0].pedal = [[2, 1]]),
    p => p.bars[25].R.push([0, 9, 'C5', 60]),
    p => (p.tempos[0][0] = 2),
    p => (p.bars[3].id = 7)
  ]
  for (const change of broken) {
    const piece = structuredClone(base)
    change(piece)
    assert.throws(() => read(JSON.stringify(piece)))
    assert.match(check(piece), /^CHYBA /m)
  }
})
