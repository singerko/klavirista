import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { limit, read } from '../src/score.ts'
const inputs = process.argv.slice(2)
const files = new Set()
function fail(path, error) {
  console.error(
    'CHYBA · %s · %s',
    path,
    error.code ? 'Súbor sa nedá načítať (' + error.code + ').' : error.message
  )
  process.exitCode = 1
}
for (const path of inputs.length ? inputs : ['hudba']) {
  try {
    if (!statSync(path).isDirectory()) files.add(path)
    else {
      for (const entry of readdirSync(path, { withFileTypes: true })) {
        if (entry.isFile() && entry.name.endsWith('.piano.json')) files.add(join(path, entry.name))
      }
    }
  } catch (error) {
    fail(path, error)
  }
}
if (!files.size && !process.exitCode) console.log('Nenašli sa žiadne súbory .piano.json.')
for (const file of files) {
  try {
    const stat = statSync(file)
    if (!stat.isFile()) throw Error('Očakáva sa bežný súbor.')
    if (stat.size > limit) throw Error('Súbor presahuje 2 MiB.')
    const raw = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(readFileSync(file))
    const { piece, slots, notes, seconds } = read(raw)
    const review = piece.review ?? []
    console.log('OK · %s · %s', file, piece.title)
    console.log(
      'Takty %d · výskyty %d · údery %d · dĺžka pri 100 %% %s s · upozornenia %d',
      piece.bars.length,
      slots.length,
      notes.length,
      seconds.toFixed(3).replace('.', ','),
      review.length
    )
    for (const w of review)
      console.log('  Takt %d · %s ruka · %s', w.bar, w.hand === 'L' ? 'ľavá' : 'pravá', w.message)
  } catch (error) {
    fail(file, error)
  }
}
