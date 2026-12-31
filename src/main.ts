import { newMidiDialog } from './new-midi.ts'
import { exportScore, exportTake } from './export.ts'
import { Diagnostics } from './diagnostics.ts'
import {forgetPractice,getPractice,rememberPractice,resumePractice} from './practice.ts'
import sample from './piano.ogg?inline'
import demo from '../klavir/examples/valcik.piano.json?raw'
import transcription from './prepis.md?raw'
import {read,limit,slot,lower,visible} from './score.ts'
import {prefs as p,defaults,save,rangeFor} from './settings.ts'
import {Piano} from './audio.ts'
import {Transport} from './transport.ts'
import {Scene,stepGuide,pitchName} from './scene.ts'
import {library,add,remove,restore,findImport} from './storage.ts'
import {Midi} from './midi.ts'
import {Sheet,rowAt,type Row} from './sheet.ts'
import {assignFingers,applyEdits,conflicts,fingerOf,loadEdits,noteKey,saveEdits,FINGER_COLORS,FINGER_NAMES,type Edits} from './fingering.ts'
import {Recorder,compare,problemBars,takeSong,loadTakes,saveTake,deleteTake,onTime,type Take,type Comparison} from './takes.ts'
const el = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T
const input = (id: string) => el<HTMLInputElement>(id)
const on = (id: string, fn: () => void) => (el(id).onclick = fn)
const text = (id: string, value: string) => {
  if (el(id).textContent !== value) el(id).textContent = value
}
const panel = document.querySelector('aside')!,
  section = document.querySelector('section')!
const audio = new Piano(sample),
  scene = new Scene(),
  midi = new Midi(),
  sheet = new Sheet()
scene.played = midi.held
let tr = new Transport(read(demo), audio),
  id = '',
  token = 0,
  alarm = 0,
  dirty = true
let active = '',
  beatKey = '',
  lastSave = 0
const fmt = (s: number) => Math.floor(s / 60) + ':' + String(Math.floor(s % 60)).padStart(2, '0')
function dismissMessage() {
  clearTimeout(alarm)
  el('alert').hidden = true
}
document.addEventListener('keydown',dismissMessage)
document.addEventListener('pointerdown',dismissMessage)
function message(error: unknown) {
  text('alert', error instanceof Error ? error.message : String(error))
  el('alert').hidden = false
  clearTimeout(alarm)
  alarm = window.setTimeout(() => (el('alert').hidden = true), 5500)
}
// Recording of the player's take and playback of a take compared with the score.
// End of the rest between loop rounds (performance.now() ms), 0 when not resting.
let restUntil = 0
// Fingers the player chose for the current song and notes that collide because of them.
let edits: Edits = {},
  clashes: ReturnType<typeof conflicts>['pairs'] = []
let restSeconds = 0
let composition: ReturnType<typeof newMidiDialog> | undefined
let recorder: Recorder | null = null,
  recordCycle = 0,
  reviewing: { take: Take; result: Comparison; original: Transport } | null = null
function remember() {
  if (id && !reviewing) rememberPractice(id, tr)
}
function sync() {
  dirty = true
  tr.pauseAtEnd = p.loopRest > 0 && !reviewing
  tr.count = p.count
  tr.metro = p.metro
  for (const h of ['L', 'R'] as const) {
    const left = h === 'L'
    const badge = el(left ? 'left' : 'right')
    badge.style.setProperty('--color', p[h])
    // A take is always audible, including the hand the player recorded.
    const audible = !!reviewing || p[left ? 'soundL' : 'soundR']
    badge.style.opacity = audible ? '1' : '.5'
    audio.buses[h].gain.setTargetAtTime(
      audible ? p[left ? 'volumeL' : 'volumeR'] / 100 : 0,
      audio.now,
      0.006
    )
  }
  audio.buses.click.gain.setTargetAtTime(p.volume / 100, audio.now, 0.006)
  conflictBanner()
  // Finger colours beside the hands, in the order the fingers lie on the keyboard.
  for (const h of ['L', 'R'] as const) {
    const dots = el(h === 'L' ? 'dotsL' : 'dotsR')
    dots.hidden = !p.fingers
    if (!dots.childElementCount)
      for (const f of h === 'L' ? [5, 4, 3, 2, 1] : [1, 2, 3, 4, 5]) {
        const dot = node('i', String(f), dots)
        dot.style.background = FINGER_COLORS[f]
        dot.title = f + ' · ' + FINGER_NAMES[f]
      }
    dots.title = (h === 'L' ? 'Ľavá' : 'Pravá') + ' ruka · farby prstov, palec je 1'
  }
  save()
}
function speed(value: number) {
  p.speed = Math.max(25, Math.min(150, Math.round(value / 5) * 5))
  tr.speed(p.speed / 100)
  remember()
  sync()
  if (active === 'speed') speedPanel()
}
function close() {
  panel.hidden = true
  active = ''
}
function show(key: string, title: string) {
  panel.scrollTop = 0
  active = key
  panel.hidden = false
  section.replaceChildren()
  document.querySelector('h2')!.textContent = title
}
function node<K extends keyof HTMLElementTagNameMap>(tag: K, value = '', parent: HTMLElement = section) {
  const item = document.createElement(tag)
  item.textContent = value
  parent.append(item)
  return item
}
function row() {
  const r = node('div')
  r.className = 'row'
  return r
}
function button(title: string, fn: () => void, parent: HTMLElement = section) {
  const btn = node('button', title, parent)
  btn.onclick = fn
  return btn
}
function control(key: keyof typeof p, title: string) {
  const [min, max, step] = rangeFor(key)
  const label = node('label'),
    name = node('span', title, label),
    v = node('input', '', label)
  v.type = typeof p[key] === 'boolean' ? 'checkbox' : typeof p[key] === 'string' ? 'color' : 'range'
  v.min = String(min)
  v.max = String(max)
  v.step = String(step)
  v.checked = !!p[key]
  v.value = String(p[key])
  function update() {
    if (v.type === 'range') name.textContent = title + ' · ' + v.value
  }
  update()
  v.oninput = () => {
    Object.assign(p, {
      [key]: v.type === 'checkbox' ? v.checked : v.type === 'range' ? +v.value : v.value
    })
    update()
    if (key === 'loopRest' && restUntil) restUntil = performance.now() + p.loopRest * 1000
    if (key === 'delay' || key === 'showL' || key === 'showR') tr.diagnostics.interrupt()
    sync()
    if (['wait', 'showL', 'showR', 'soundL', 'soundR'].includes(key)) regate()
    if (key === 'speed') {
      tr.speed(p.speed / 100)
      remember()
    }
  }
  return v
}
// The player plays the visible hands that the app keeps silent, otherwise all visible hands.
function playerHands() {
  const shown = (['L', 'R'] as const).filter(h => p[h === 'L' ? 'showL' : 'showR'])
  const silent = shown.filter(h => !p[h === 'L' ? 'soundL' : 'soundR'])
  return silent.length ? silent : shown
}
function waitFor(from: number, inclusive: boolean) {
  if (!p.wait || !midi.connected) return null
  const hands: readonly string[] = playerHands()
  if (!hands.length) return null
  const notes = tr.song.notes,
    stop = tr.loop ? tr.b : tr.song.seconds
  for (let i = lower(notes, from + (inclusive ? -1e-9 : 1e-9), n => n.on); i < notes.length; i++) {
    if (notes[i].on >= stop - 1e-9) break
    if (hands.includes(notes[i].hand)) return notes[i].on
  }
  return null
}
// Notes the player must strike at the gate. Extra or wrong keys are ignored, never scored.
function expected(at: number) {
  const hands: readonly string[] = playerHands()
  const result = new Set<number>()
  const notes = tr.song.notes
  for (let i = lower(notes, at - 1e-9, n => n.on); notes[i] && notes[i].on < at + 1e-9; i++)
    if (hands.includes(notes[i].hand)) result.add(notes[i].midi)
  return result
}
// Presses count from shortly before the gate, so a slightly early chord is accepted.
const struck = new Set<number>()
let struckGate: number | null = null
// Song position the player saw and heard when the MIDI event happened.
function posAt(stamp: number) {
  const lag = Math.max(0, (performance.now() - stamp) / 1000)
  return tr.at(audio.heard() - p.delay / 1000 - lag).pos
}
// Hold mode: keys that must stay down now. Releasing slightly before the end is fine.
const holdSlack = 0.15
function checkHold() {
  if (!p.wait || !p.waitHold || !midi.connected || reviewing || tr.state !== 'playing') return
  const { pos, rate } = tr.at()
  const hands: readonly string[] = playerHands()
  let ok = true
  for (const n of visible(tr.song, pos, pos + 1e-8))
    if (hands.includes(n.hand) && n.on < pos - 1e-9 && n.off - pos > holdSlack * rate && !midi.held.has(n.midi))
      ok = false
  if (tr.holding) {
    if (ok && tr.release()) dirty = true
  } else if (!ok && !tr.waiting(pos) && tr.hold()) dirty = true
}
midi.onRelease = (key, stamp) => {
  if (composition) return composition.release(key, stamp)
  if (recorder && tr.running) recorder.noteOff(key, posAt(stamp))
  checkHold()
}
midi.onPedal = (down, stamp) => {
  if (composition) return composition.pedal(down, stamp)
  if (recorder && tr.running) recorder.pedal(down, posAt(stamp))
}
midi.onNote = (key, velocity, stamp) => {
  if (composition) return composition.note(key, velocity, stamp)
  dirty = true
  if (recorder && tr.running) recorder.noteOn(key, velocity, posAt(stamp))
  if (tr.holding) return checkHold()
  if (!p.wait || !tr.running || tr.gate === null) return
  const gate = tr.gate
  if (struckGate !== gate) {
    struck.clear()
    struckGate = gate
  }
  const { pos, rate } = tr.at()
  if ((gate - pos) / rate > 0.35) return
  struck.add(key)
  for (const m of expected(gate)) if (!struck.has(m)) return
  struck.clear()
  tr.confirm()
}
let connected = false
midi.onChange = () => {
  if (connected !== midi.connected) {
    connected = midi.connected
    if (!connected && (recorder || (p.wait && tr.running))) pause()
    if (p.wait && !reviewing) regate()
  }
  dirty = true
  composition?.change()
  if (active === 'midi') midiStatus()
}
function startRecording() {
  if (!midi.connected) return message('Najprv pripoj klavír cez MIDI.')
  if (reviewing) closeReview()
  if (tr.running || restUntil) pause()
  close()
  if (tr.state === 'ended' || tr.state === 'ready') tr.position = 0
  sound(() => {
    const from = tr.loop ? tr.a : tr.position
    recorder = new Recorder(from, tr.loop ? tr.b : tr.song.seconds, tr.rate, [...playerHands()])
    recordCycle = tr.cycle
    tr.start(p.count)
  })
}
function finishRecording(end: number) {
  if (!recorder) return
  const take = recorder.stop(end)
  recorder = null
  if (tr.running) {
    token++
    tr.pause()
  }
  if (tr.loop) tr.position = tr.a
  dirty = true
  if (take.to <= take.from || !take.notes.length) return message('Nenahrali sa žiadne tóny.')
  saveTake(id, take)
  openReview(take)
}
const verdictColor = { ok: undefined, timing: '#ffd166', extra: '#ff5d73' }
function openReview(take: Take) {
  if (reviewing) closeReview()
  if (tr.running || restUntil) pause()
  const original = tr
  const result = compare(original.song, take)
  const replay = new Transport(takeSong(original.song, take, result), audio)
  replay.rate = take.rate
  replay.loop = true
  replay.a = take.from
  replay.b = take.to
  replay.position = take.from
  replay.state = 'paused'
  const colors = new Map<number, string>()
  take.notes.forEach((n, i) => {
    const color = verdictColor[result.verdicts.get(n) ?? 'extra']
    if (color) colors.set(1e6 + i, color)
  })
  scene.review = { colors, ghosts: result.expected.map(n => ({ n, missed: !result.matched.has(n) })) }
  reviewing = { take, result, original }
  tr = replay
  sync()
  takePanel()
}
function closeReview() {
  if (!reviewing) return
  token++
  tr.pause()
  tr = reviewing.original
  reviewing = null
  scene.review = undefined
  if (active === 'take') close()
  sync()
}
function score(result: Comparison) {
  const ok = [...result.matched.values()].filter(m => m.verdict === 'ok').length
  return { ok, total: result.expected.length, percent: Math.round((100 * ok) / Math.max(1, result.expected.length)) }
}
function takeTitle(take: Take) {
  const d = new Date(take.date)
  return d.toLocaleDateString('sk') + ' ' + d.toLocaleTimeString('sk', { hour: '2-digit', minute: '2-digit' }) + ' · ' + Math.round(take.rate * 100) + ' %'
}
function takePanel() {
  if (!reviewing) return
  const { take, result, original } = reviewing
  show('take', 'Moja hra')
  const { ok, total, percent } = score(result)
  const timing = [...result.matched.values()].filter(m => m.verdict === 'timing')
  const summary = node('p')
  summary.className = 'score'
  node('b', percent + ' %', summary)
  node('span', ' · správne ' + ok + ' z ' + total + ' tónov', summary)
  node(
    'p',
    'Nepresne v čase ' + timing.length + ' · vynechané ' + result.missed.length + ' · navyše ' + result.extra.length
  )
  const legend = node('p')
  legend.className = 'legend-take hint'
  for (const [color, title, dashed] of [
    [p.R, 'presne', false],
    ['#ffd166', 'skoro alebo neskoro o viac než ' + Math.round(onTime * 1000) + ' ms', false],
    ['#ff5d73', 'tón navyše', false],
    ['#ff5d73', 'vynechaný tón (obrys)', true]
  ] as const) {
    const item = node('span', '', legend)
    const swatch = node('i', '', item)
    if (dashed) swatch.style.border = '2px dashed ' + color
    else swatch.style.background = color
    item.append(title)
  }
  const r = row()
  button('▶ Prehrať moju hru', () => {
    close()
    sound(() => tr.start(0))
  }, r)
  button('● Nahrať znova', () => {
    closeReview()
    startRecording()
  }, r)
  button('Späť na predlohu', closeReview, r)
  button('Exportovať nahrávku ako skladbu', () =>
    downloadScore(original.song.piece.title + ' - nahrávka', () => exportTake(original.song, take, result)))
  node('p', 'Súbor obsahuje iba tvoju hru a pedál. Pri zhodných tónoch preberie aj zapísaný a upravený prstoklad.').className = 'hint'
  const bars = problemBars(tr.song, result)
  node('h3', bars.length ? 'Kde boli chyby' : 'Bez chýb, výborne!')
  for (const [index, e] of bars) {
    const s = tr.song.slots[index]
    const parts = [
      e.missed && 'vynechané ' + e.missed,
      e.extra && 'navyše ' + e.extra,
      e.timing && 'nepresne ' + e.timing
    ].filter(Boolean)
    button('Takt ' + s.bar + (s.visit > 1 ? ' · ' + s.visit + '. raz' : '') + ' · ' + parts.join(' · '), () => {
      tr.seek(Math.max(take.from, s.sec))
      dirty = true
      close()
    })
  }
}
function regate() {
  struck.clear()
  tr.regate()
  dirty = true
}
const demoId = 'demo-svetlusky-v1'
function load(raw: string, key = demoId) {
  const song = assignFingers(read(raw))
  edits = loadEdits(key)
  applyEdits(song, edits)
  restUntil = 0
  struck.clear()
  recorder = null
  if (reviewing) {
    tr.pause()
    tr = reviewing.original
    reviewing = null
    scene.review = undefined
  }
  dismissMessage()
  token++
  remember()
  tr.pause()
  tr = new Transport(song, audio)
  tr.waitFor = waitFor
  tr.rate = p.speed / 100
  resumePractice(tr, getPractice(key))
  p.speed = Math.round(tr.rate * 100)
  id = key
  text('title', song.piece.title)
  document.title = song.piece.title + ' · Klavír na doma'
  input('seek').max = String(song.seconds)
  const warnings = song.piece.review || []
  el('review').setAttribute('aria-label', 'Upozornenia k prepisu · ' + warnings.length)
  el('review').hidden = !warnings.length
  el('review').title = warnings.map(w => 'Takt ' + w.bar + ' · ' + w.message).join('\n')
  close()
  refreshConflicts()
  sync()
  remember()
}
// Fingers chosen by the player: a click on a falling note opens the choice of finger.
const handName = (h: 'L' | 'R') => (h === 'L' ? 'ľavá ruka' : 'pravá ruka')
function refreshConflicts() {
  const found = conflicts(tr.song)
  clashes = found.pairs
  scene.conflicts = found.ids
  conflictBanner()
  dirty = true
}
function conflictBanner() {
  const banner = el('conflict')
  banner.hidden = !p.fingers || !clashes.length || !!reviewing
  if (banner.hidden) return
  const [a, b] = clashes[0]
  const f = fingerOf(a)!
  banner.querySelector('span')!.textContent =
    '⚠ Prst ' + f + ' (' + FINGER_NAMES[f] + ') je naraz na dvoch tónoch · takt ' +
    tr.song.slots[b.slot].bar + ' · ' + handName(a.hand) + ' · ' + pitchName(a.midi) + ' a ' + pitchName(b.midi) +
    (clashes.length > 1 ? ' · ďalšie konflikty: ' + (clashes.length - 1) : '') +
    '. Klikni na červený tón a vyber iný prst.'
}
on('conflictShow', () => {
  const [a, b] = clashes[0] ?? []
  if (!a) return
  if (tr.running) pause()
  // Both notes sit a little above the keyboard.
  jump(Math.max(0, Math.min(a.on, b.on) - 0.25 * p.preview * tr.rate))
})
el('scene').addEventListener('click', e => {
  if (!p.fingers || reviewing) return
  const canvas = e.currentTarget as HTMLCanvasElement
  const x = (e.offsetX / canvas.clientWidth) * 1920,
    y = (e.offsetY / canvas.clientHeight) * 956
  const pad = 6
  const hit = [...scene.blocks]
    .reverse()
    .find(b => x >= b.x - pad && x <= b.x + b.w + pad && y >= b.y - pad && y <= b.y + b.h + pad)
  if (hit) fingerPicker(hit.n)
})
function fingerPicker(n: (typeof tr.song.notes)[number]) {
  if (tr.running) pause()
  const song = tr.song,
    key = noteKey(song, n)
  const original = n.finger ?? n.guess
  show('finger', 'Prst pre tón')
  node('p', handName(n.hand) + ' · takt ' + song.slots[n.slot].bar + ' · ' + pitchName(n.midi)).className = 'finger-note'
  node(
    'p',
    n.edit
      ? 'Teraz tvoja voľba ' + n.edit + '. Pôvodne ' + (n.finger ? 'zapísaný v skladbe ' : 'odhad aplikácie ') + (original ?? '—') + '.'
      : n.finger
        ? 'Zapísaný v skladbe: ' + n.finger + '.'
        : 'Odhad aplikácie: ' + (original ?? '—') + '.'
  ).className = 'hint'
  const choices = node('div')
  choices.className = 'finger-choice'
  for (let f = 1; f <= 5; f++) {
    const b = button('', () => choose(f), choices)
    b.style.background = FINGER_COLORS[f]
    b.classList.toggle('current', fingerOf(n) === f)
    node('b', String(f), b)
    b.title = f + ' · ' + FINGER_NAMES[f]
    b.setAttribute('aria-label', 'Prst ' + f + ' · ' + FINGER_NAMES[f])
  }
  node('p', [1, 2, 3, 4, 5].map(f => f + ' ' + FINGER_NAMES[f]).join(' · ')).className = 'finger-names'
  if (n.edit) button('Vrátiť pôvodný prst' + (original ? ' (' + original + ')' : ''), () => choose(0))
  const clash = clashes.find(([a, b]) => a.id === n.id || b.id === n.id)
  if (clash) {
    const other = clash[0].id === n.id ? clash[1] : clash[0]
    node('p', '⚠ Prst ' + fingerOf(n) + ' má zároveň aj ' + pitchName(other.midi) + '. Vyber iný prst pre jeden z nich.').className = 'finger-warning'
  }
  node('p', 'Voľba platí vo všetkých opakovaniach taktu. Uloží sa v prehliadači aj do súboru cez Skladby → Exportovať.').className = 'hint'
  function choose(f: number) {
    // Confirming a suggestion makes it an explicit choice for export.
    if (!f || f === n.finger) delete edits[key]
    else edits[key] = f
    saveEdits(id, edits)
    applyEdits(song, edits)
    refreshConflicts()
    close()
  }
}
// Text copied from a chat often wraps the JSON in a code block.
function unwrap(text: string) {
  const fenced = /```(?:json)?\s*\n([\s\S]*?)```/.exec(text)
  return fenced ? fenced[1] : text
}
async function copy(text: string, done: string) {
  try {
    await navigator.clipboard.writeText(text)
  } catch {
    // Fallback for browsers without the asynchronous clipboard.
    const area = document.createElement('textarea')
    area.value = text
    document.body.append(area)
    area.select()
    const ok = document.execCommand('copy')
    area.remove()
    if (!ok) return message('Kopírovanie zlyhalo. Použi Stiahnuť zadanie.')
  }
  message(done)
}
function fixRequest(error: unknown) {
  return (
    'Aplikácia Klavír na doma odmietla vytvorený súbor s touto chybou:\n\n' +
    (error instanceof Error ? error.message : String(error)) +
    '\n\nNájdi príčinu, oprav ju aj podobné chyby na iných miestach, znova spusti kontrolný skript a vráť celý opravený súbor .piano.json.'
  )
}
let importError: unknown = null
function importRaw(raw: string) {
  importError = null
  try {
    const existing = findImport(raw)
    load(raw, existing?.id ?? crypto.randomUUID())
    if (existing) message('Táto skladba už je v knižnici. Obnovil sa uložený nácvik.')
    else
      add({ id, title: tr.song.piece.title, raw }).catch(() => message('Skladba ostáva len v pamäti.'))
    if (tr.song.piece.review?.length) review()
  } catch (e) {
    importError = e
    message(e)
    if (active === 'library') libraryPanel()
  }
}
async function file(f?: File) {
  if (!f) return
  if (f.size > limit) return message('Súbor presahuje 2 MiB.')
  try {
    const bytes = await f.arrayBuffer()
    importRaw(new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(bytes))
  } catch {
    message('Súbor sa nedá načítať. Skontrolujte kódovanie UTF-8.')
  }
}
function download(name: string, raw: string, type = 'application/json') {
  const link = document.createElement('a')
  link.download = name
  link.href = URL.createObjectURL(new Blob([raw], { type }))
  link.click()
  setTimeout(() => URL.revokeObjectURL(link.href), 1000)
}
function downloadScore(title: string, generate: () => string) {
  try {
    download(title + '.piano.json', generate())
  } catch (e) {
    message('Export sa nepodaril. ' + (e instanceof Error ? e.message : String(e)))
  }
}
function exportButtons(key: string, title: string, raw: string, parent: HTMLElement) {
  const choices = key === id ? edits : loadEdits(key)
  const modified = Object.keys(choices).length > 0
  button(modified ? 'Exportovať s prstokladom' : 'Exportovať', () =>
    downloadScore(title + (modified ? ' - prstoklad' : ''), () => exportScore(raw, choices)), parent)
  if (modified) button('Stiahnuť originál', () => download(title + '.piano.json', raw), parent)
}
function compose() {
  if (recorder) return message('Najprv ukonči nahrávanie cez Stop.')
  if (reviewing) closeReview()
  pause()
  close()
  composition = newMidiDialog(midi, async raw => {
    const key = crypto.randomUUID()
    const title = JSON.parse(raw).title
    const saved = await add({ id: key, title, raw }).then(() => true, () => false)
    load(raw, key)
    speed(100)
    message(saved
      ? 'Skladba je v knižnici. Stlač Hrať alebo klikni na názov skladby a vyber Exportovať.'
      : 'Skladba ostáva len v pamäti. Ulož si ju cez Skladby → Exportovať.')
  })
  const { dialog } = composition
  dialog.onclose = () => {
    composition = undefined
    dialog.remove()
  }
}
function libraryPanel() {
  show('library', 'Skladby')
  const picker = node('input')
  picker.type = 'file'
  picker.accept = '.json'
  picker.hidden = true
  picker.onchange = () => file(picker.files?.[0])
  button('Otvoriť súbor .piano.json', () => picker.click())
  const area = node('textarea')
  area.placeholder = 'Sem vlož JSON alebo presuň súbor do okna'
  button('Načítať vložený JSON', () => importRaw(unwrap(area.value)))
  if (importError) {
    const box = node('p', 'Import zlyhal · ' + (importError instanceof Error ? importError.message : String(importError)))
    box.className = 'import-error'
    button('Kopírovať opravu pre model', () =>
      copy(fixRequest(importError), 'Skopírované. Vlož to do toho istého chatu s modelom.')
    )
  }
  node('h3', 'Nová skladba z MIDI')
  const reason = midi.unavailableReason
  if (reason) node('p', reason).className = 'hint'
  button('Nahrať z klavíra', compose, row()).disabled = !!reason
  node('h3', 'Nová skladba z nôt')
  node(
    'p',
    '1. Skopíruj zadanie a otvor nový chat v Claude alebo ChatGPT. 2. Vlož zadanie a prilož fotky alebo PDF s notami. 3. Stiahni vytvorený súbor .piano.json a otvor ho tu.'
  ).className = 'hint'
  const share = row()
  if (navigator.share)
    button('Zdieľať zadanie', () =>
      navigator.share({ title: 'Prepis nôt pre Klavír na doma', text: transcription }).catch(() => {}),
    share)
  button('Kopírovať zadanie', () => copy(transcription, 'Zadanie je v schránke.'), share)
  button('Stiahnuť zadanie', () => download('prepis-not.md', transcription, 'text/markdown'), share)
  const open = row()
  for (const [title, url] of [
    ['Kopírovať a otvoriť Claude', 'https://claude.ai/new'],
    ['Kopírovať a otvoriť ChatGPT', 'https://chatgpt.com/']
  ])
    button(title, () => {
      copy(transcription, 'Zadanie je v schránke. Vlož ho do nového chatu a prilož noty.')
      window.open(url, '_blank', 'noopener')
    }, open)
  node('h3', 'Moje skladby')
  node('p', 'Exportovať uloží skladbu aj s tvojimi úpravami prstokladu. Žiak otvorí súbor .piano.json cez Otvoriť súbor. MIDI nahrávku vyber v časti Moje nahrávky.').className = 'hint'
  button('Valčík svetlušiek · ukážka', () => load(demo))
  exportButtons(demoId, 'Valčík svetlušiek', demo, row())
  for (const item of library.values()) {
    button(item.title, () => {
      try {
        load(item.raw, item.id)
      } catch (e) {
        message(e)
      }
    })
    const r = row()
    exportButtons(item.id, item.title, item.raw, r)
    const deleteButton = button(
      'Odstrániť',
      async () => {
        if (!confirm('Odstrániť skladbu z tohto zariadenia?')) return
        deleteButton.disabled = true
        try {
          await remove(item.id)
        } catch {
          deleteButton.disabled = false
          message('Odstránenie z úložiska zlyhalo.')
          return
        }
        const refresh = active === 'library'
        if (item.id === id) load(demo)
        forgetPractice(item.id)
        if (refresh) libraryPanel()
      },
      r
    )
  }
  if (tr.song.piece.review?.length) button('Upozornenia k prepisu', review)
}
function review() {
  show('review', 'Na kontrolu')
  for (const w of tr.song.piece.review || [])
    button('Takt ' + w.bar + ' · ' + (w.hand === 'L' ? 'ľavá' : 'pravá') + ' · ' + w.message, () => {
      const s = tr.song.slots.find(s => s.bar === w.bar)!
      jump(s.sec + ((Math.round(w.at * 960) / 960) * 60) / s.bpm)
      close()
    })
}
function jump(pos: number) {
  sheetCenter = undefined
  struck.clear()
  restUntil = 0
  tr.seek(pos)
  dirty = true
  remember()
}
function move(dir: number) {
  if (tr.state === 'stepping') return step(dir)
  const s = slot(tr.song, tr.state === 'counting' ? tr.origin : tr.at().pos)
  jump(tr.song.slots[Math.max(0, Math.min(tr.song.slots.length - 1, s.index + dir))].sec)
}
async function sound(fn: () => void) {
  const current = ++token
  try {
    await audio.ctx.resume()
    await audio.ready
    if (current === token && !document.hidden) {
      fn()
      dirty = true
    }
  } catch {
    message('Zvuk sa nepodarilo spustiť.')
  }
}
function pause() {
  struck.clear()
  restUntil = 0
  token++
  if (recorder) return finishRecording(tr.at().pos)
  tr.pause()
  dirty = true
  remember()
}
function play() {
  if (tr.running) return pause()
  if (restUntil) return nextRound()
  sound(() => tr.start(tr.state === 'paused' || tr.state === 'stepping' ? 0 : p.count))
}
function step(dir: number) {
  sheetCenter = undefined
  if (recorder) return pause()
  restUntil = 0
  dirty = true
  sound(() => {
    tr.step(dir)
    remember()
  })
}
function speedPanel() {
  show('speed', 'Rýchlosť')
  control('speed', 'Tempo (%)')
  const r = row()
  for (const n of [25, 50, 75, 100]) button(n + ' %', () => speed(n), r)
}
function hands() {
  show('hands', 'Ruky')
  for (const [i, title] of ['Obe', 'Len ľavá', 'Len pravá', 'Hráš pravú', 'Hráš ľavú'].entries())
    button(title, () => {
      p.showL = i !== 2
      p.showR = i !== 1
      p.soundL = i !== 2 && i !== 4
      p.soundR = i !== 1 && i !== 3
      sync()
      regate()
      hands()
    })
  for (const left of [true, false]) {
    node('h3', left ? 'Ľavá ruka' : 'Pravá ruka')
    control(left ? 'showL' : 'showR', 'Zobraziť')
    control(left ? 'soundL' : 'soundR', 'Zvuk')
    control(left ? 'volumeL' : 'volumeR', 'Hlasitosť')
  }
  if (midi.connected) {
    node('h3', 'Klavír cez MIDI')
    control('wait', 'Čakať na moju hru')
  }
}
function midiStatus() {
  const status = document.getElementById('midiStatus')
  if (status)
    status.textContent = midi.connected
      ? 'Pripojené · ' + midi.names.join(', ')
      : midi.access
      ? 'Klavír sa nenašiel. Skontroluj kábel USB a zapnutie piana.'
      : midi.unavailableReason || 'Nepripojené'
}
function midiPanel() {
  show('midi', 'Nácvik s klavírom')
  node('p', '').id = 'midiStatus'
  midiStatus()
  if (!midi.access && !midi.unavailableReason)
    button('Pripojiť klavír', () =>
      midi
        .connect()
        .then(() => midiPanel())
        .catch(message)
    )
  node('h3', 'Ako má predloha čakať')
  const modes = row()
  const current = !p.wait ? 0 : p.waitHold ? 2 : 1
  for (const [i, title] of ['Nečakať', 'Čakať na tóny', 'Držať správne'].entries())
    button(title, () => {
      p.wait = i > 0
      p.waitHold = i === 2
      sync()
      regate()
      midiPanel()
    }, modes).classList.toggle('mode-on', i === current)
  node(
    'p',
    [
      'Predloha hrá v tempe bez ohľadu na tvoju hru.',
      'Predloha sa zastaví pred každým tónom ruky, ktorú hráš, a pokračuje, keď ho zahráš.',
      'Ako čakanie na tóny. Navyše sa predloha zastaví, keď pustíš kláves skôr, než má, a pokračuje, keď ho znova držíš.'
    ][current] +
      ' Hráš tú ruku, ktorá je zobrazená a stlmená, napríklad pri voľbe Hráš pravú. Inak hráš obe zobrazené ruky.'
  ).className = 'hint'
  node('h3', 'Nahrávanie')
  node(
    'p',
    'Zahraj skladbu alebo vybranú slučku. Potom si vypočuješ svoju hru a uvidíš rozdiely oproti predlohe.'
  ).className = 'hint'
  const record = button('● Nahrať moju hru', startRecording)
  record.disabled = !midi.connected
  const takes = id ? loadTakes(id) : []
  if (takes.length) node('h3', 'Moje nahrávky')
  for (const take of takes) {
    const r = row()
    button(takeTitle(take) + ' · ' + score(compare((reviewing?.original ?? tr).song, take)).percent + ' %', () => openReview(take), r)
    button('Odstrániť', () => {
      if (reviewing?.take.id === take.id) closeReview()
      deleteTake(id, take.id)
      midiPanel()
    }, r)
  }
  control('midiKeys', 'Ukázať moje klávesy')
  button('Späť na nastavenia', settings)
}
function loops() {
  show('loop', 'Takty a slučka')
  const slots = tr.song.slots
  const current = slot(tr.song, tr.state === 'counting' ? tr.origin : tr.at().pos).index
  let a = tr.loop ? slot(tr.song, tr.a).index : current
  let b = tr.loop ? slot(tr.song, tr.b - 1e-7).index : current
  let selecting = false
  const selectors = ['A · prvý takt', 'B · posledný takt'].map((title, i) => {
    const select = node('select', '', node('label', title))
    for (const s of slots) node('option', s.bar + ' · ' + s.visit + '. raz', select)
    select.selectedIndex = i ? b : a
    select.onchange = () => {
      if (i) {
        b = select.selectedIndex
        a = Math.min(a, b)
      } else {
        a = select.selectedIndex
        b = Math.max(a, b)
      }
      refresh()
    }
    return select
  })
  const summary = node('p')
  summary.className = 'loop-info'
  const grid = node('div')
  grid.id = 'grid'
  const items = slots.map(s =>
    button(
      String(s.bar),
      () => {
        if (!selecting) {
          a = b = s.index
          selecting = true
        } else {
          b = Math.max(a, s.index)
          a = Math.min(a, s.index)
          selecting = false
        }
        refresh()
      },
      grid
    )
  )
  items.forEach((v, i) => {
    node('small', '·' + slots[i].visit, v)
    v.title = 'Takt ' + slots[i].bar + ' · ' + slots[i].visit + '. raz'
    v.setAttribute('aria-label', v.title)
    if (i === current) v.setAttribute('aria-current', 'true')
  })
  function refresh() {
    const duration = (slots[b].until - slots[a].sec) / tr.rate
    summary.textContent =
      'Výber A–B · ' +
      (b - a + 1) +
      ' ' +
      (b === a ? 'takt' : b - a < 4 ? 'takty' : 'taktov') +
      ' · ' +
      duration.toFixed(1).replace('.', ',') +
      ' s'
    selectors[0].selectedIndex = a
    selectors[1].selectedIndex = b
    items.forEach((it, i) => it.classList.toggle('active', i >= a && i <= b))
  }
  refresh()
  grid.scrollTop = Math.max(0, items[a].offsetTop - grid.offsetTop - 48)
  const r = row()
  button(
    'Prejsť na A',
    () => {
      tr.loop = false
      jump(slots[a].sec)
      close()
    },
    r
  )
  button(
    'Ďalší výskyt',
    () => {
      const i = slots.findIndex(s => s.index > a && s.bar === slots[a].bar)
      if (i < 0) return message('Ďalší výskyt už nie je.')
      b = Math.min(slots.length - 1, i + b - a)
      a = i
      refresh()
      items[a].scrollIntoView({ block: 'nearest' })
    },
    r
  )
  function number(title: string, val: number, max: number, step = 1) {
    const v = node('input', '', node('label', title))
    v.type = 'number'
    v.min = '0'
    v.max = String(max)
    v.step = String(step)
    v.value = String(val)
    return v
  }
  control('loopRest', 'Prestávka po kole (s, 0 vypne)')
  const every = number('+5 % po N kolách (0 vypne)', tr.every, 100),
    cap = number('Strop (%)', Math.round(tr.ceiling * 100), 150, 5)
  cap.min = '25'
  every.required = cap.required = true
  button('Spustiť slučku', () => {
    if (!every.reportValidity() || !cap.reportValidity()) return
    pause()
    tr.a = slots[a].sec
    tr.b = slots[b].until
    tr.loop = true
    tr.cycle = 0
    tr.every = Math.max(0, Math.round(+every.value))
    tr.ceiling = Math.min(1.5, Math.round(+cap.value / 5) * 0.05)
    jump(tr.a)
    close()
    sound(() => tr.start())
  })
  if (tr.loop)
    button('Zrušiť slučku', () => {
      tr.cancelLoop()
      dirty = true
      remember()
      close()
    })
}
function effects() {
  show('effects', 'Efekty úderu')
  control('L', 'Ľavá ruka')
  control('R', 'Pravá ruka')
  const r = row()
  button(
    'Náhľad',
    () => {
      scene.fx.spawn(930, 626, p.L, performance.now())
      scene.fx.spawn(1190, 626, p.R, performance.now())
    },
    r
  )
  button(
    'Bez dekorácií',
    () => {
      p.glow = p.wave = p.sparks = p.stars = false
      scene.fx.reset()
      sync()
      effects()
    },
    r
  )
  for (const [key, title] of [
    ['glow', 'Žiara'],
    ['wave', 'Vlna'],
    ['sparks', 'Iskry'],
    ['stars', 'Hviezdičky']
  ] as const)
    control(key, title)
  control('brightness', 'Intenzita')
  control('life', 'Trvanie (ms)')
  control('radius', 'Polomer')
  control('width', 'Hrúbka')
  control('amount', 'Počet')
  control('velocity', 'Rýchlosť')
  control('gravity', 'Gravitácia')
  control('size', 'Veľkosť')
  button('Obnoviť pôvodné', () => {
    for (const key of Object.keys(defaults)
      .slice(Object.keys(defaults).indexOf('glow'))
      .concat('L', 'R'))
      Object.assign(p, { [key]: defaults[key as keyof typeof p] })
    sync()
    effects()
  })
}
function screen() {
  if (document.fullscreenElement) document.exitFullscreen()
  else document.documentElement.requestFullscreen().catch(message)
}
function diagnostics() {
  show('diagnostics', 'Plynulosť a zvuk')
  const description = node(
    'p',
    'Spusti hru a po chvíli ju pozastav. Výsledky zostanú dostupné až do zmeny skladby alebo vynulovania.'
  )
  description.className = 'hint'
  const list = node('dl')
  list.id = 'diagnostics'
  const fields = [
    ['fps', 'Priemerné FPS'],
    ['elapsed', 'Čas hry'],
    ['slow', 'Intervaly nad 25 ms'],
    ['longest', 'Najdlhší interval'],
    ['lag', 'Najväčšie oneskorenie úderu'],
    ['delayed', 'Údery po viac ako 16,7 ms'],
    ['missed', 'Údery medzi snímkami'],
    ['audio', 'Zdroj zvuku'],
    ['recovery', 'Obnovenia plánovania zvuku']
  ]
  for (const [key, title] of fields) {
    node('dt', title, list)
    node('dd', '', list).id = 'stat-' + key
  }
  node(
    'p',
    'Oneskorenie sa počíta voči časovej osi obrazu. Fyzickú latenciu reproduktora nemeriame.'
  ).className = 'hint'
  const r = row()
  button(
    'Vynulovať',
    () => {
      tr.diagnostics = new Diagnostics()
      updateStats()
    },
    r
  )
  button(
    'Uložiť výsledky',
    () => {
      const canvas = el<HTMLCanvasElement>('scene')
      const report = {
        ...tr.diagnostics.report(),
        audio: audio.mode,
        sampleRateHz: audio.ctx.sampleRate,
        canvasWidth: canvas.width,
        canvasHeight: canvas.height,
        manualDelayMs: p.delay
      }
      download('klavir-meranie.json', JSON.stringify(report, null, 2))
    },
    r
  )
  button('Späť na nastavenia', settings)
  updateStats()
}
function updateStats() {
  if (active !== 'diagnostics') return
  const data = tr.diagnostics.report()
  const format = (n: number | null, unit = '') => (n === null ? '—' : String(n).replace('.', ',') + unit)
  text('stat-fps', format(data.fps))
  text('stat-elapsed', format(data.seconds, ' s'))
  text('stat-slow', data.intervalsOver25ms + ' / ' + data.frameIntervals)
  text('stat-longest', format(data.longestIntervalMs, ' ms'))
  text('stat-lag', format(data.maxVisualDelayMs, ' ms'))
  text('stat-delayed', data.attacksAfterOne60HzFrame + ' / ' + data.visibleHandAttacks)
  text('stat-missed', String(data.attacksBetweenFrames))
  text(
    'stat-audio',
    { loading: 'Načítava sa', samples: 'Klavírne vzorky', synthesis: 'Náhradná syntéza' }[audio.mode]
  )
  text('stat-recovery', String(data.schedulerRecoveries))
}
setInterval(updateStats, 500)
// The fingering switch with a legend of the strip colours on the falling notes.
function fingerControl() {
  control('fingers', 'Prstoklad (farebný pásik na tóne)')
  const legend = node('div')
  legend.className = 'finger-legend'
  for (let f = 1; f <= 5; f++) {
    const chip = node('span', '', legend)
    chip.style.background = FINGER_COLORS[f]
    node('b', String(f), chip)
    node('i', FINGER_NAMES[f], chip)
  }
  const notes = tr.song.notes
  const written = notes.filter(n => n.finger).length
  node(
    'p',
    'Rovnako pre obe ruky, palec je 1. Pásik je na spodku padajúceho tónu, číslo prstu je v ňom. ' +
      (written === notes.length
        ? 'Prstoklad je zapísaný v skladbe.'
        : (written ? 'Časť prstokladu je zapísaná v skladbe, zvyšok' : 'Skladba prstoklad nemá zapísaný, aplikácia ho') +
          ' odhaduje podľa pravidiel pohodlného hrania. Pri ťažších miestach ho over s učiteľom alebo v notách.') +
      ' Prst zmeníš kliknutím na padajúci tón.'
  ).className = 'hint'
  const count = Object.keys(edits).length
  if (count)
    button('Zrušiť moje úpravy prstov (' + count + ')', () => {
      edits = {}
      saveEdits(id, edits)
      applyEdits(tr.song, edits)
      refreshConflicts()
      settings()
    })
}
function settings() {
  show('settings', 'Nastavenia')
  const r = row()
  button('Ruky', hands, r)
  button('Slučka', loops, r)
  button('Efekty', effects, r)
  button('Krok za krokom', () => {
    close()
    step(1)
  })
  const nav = row()
  button('Predchádzajúci', () => move(-1), nav)
  button('Nasledujúci', () => move(1), nav)
  button('Od začiatku', home)
  button('Celá obrazovka', screen)
  button('Plynulosť a zvuk', diagnostics)
  button('Nácvik s klavírom', midiPanel)
  control('count', 'Odpočet (takty)')
  control('metro', 'Metronóm')
  control('volume', 'Hlasitosť kliku')
  control('names', 'Názvy tónov')
  control('helmholtz', 'Slovenské oktávy (stredné C = c1)')
  fingerControl()
  control('letters', 'Označenie Ľ / P')
  control('full', 'Všetkých 88 klávesov')
  const showSheet = control('sheet', 'Noty nad padajúcimi tónmi')
  const scrolling = control('scrollSheet', 'Posuvný riadok nôt')
  scrolling.onchange = () => {
    if (scrolling.checked && !showSheet.checked) showSheet.click()
  }
  control('loopRest', 'Prestávka po kole slučky (s, 0 vypne)')
  control('preview', 'Predstih (s)')
  control('delay', 'Oneskorenie obrazu (ms)')
}
function home() {
  tr.loop = false
  jump(0)
  if (!tr.running) tr.state = 'ready'
}
on('close', close)
on('play', play)
on('prev', () => move(-1))
on('next', () => move(1))
on('home', home)
on('step', () => step(1))
on('normalSpeed', () => speed(100))
on('screen', screen)
on('review', review)
on('record', () => (recorder ? pause() : startRecording()))
on('mode', () => (recorder ? pause() : closeReview()))
for (const [key, fn] of Object.entries({
  library: libraryPanel,
  settings,
  hands,
  speed: speedPanel,
  loop: loops,
  bar: loops
}))
  on(key, () => (active === key ? close() : fn()))
input('seek').oninput = () => jump(+input('seek').value)
document.ondragover = e => e.preventDefault()
document.ondrop = e => {
  e.preventDefault()
  if (!composition) file(e.dataTransfer?.files[0])
}
document.onkeydown = e => {
  if (composition) return
  if (e.key === 'Escape') close()
  if (
    e.ctrlKey ||
    e.altKey ||
    e.metaKey ||
    (e.target as Element).matches('input,textarea,select,[contenteditable]')
  )
    return
  if (e.key === ' ') {
    if (panel.contains(e.target as Node)) return
    if (!e.repeat) play()
  } else if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') move(e.key === 'ArrowRight' ? 1 : -1)
  else if (['+', '=', '-'].includes(e.key)) speed(p.speed + (e.key === '-' ? -5 : 5))
  else return
  e.preventDefault()
}
document.onvisibilitychange = () => {
  if (document.hidden) {
    composition?.finish()
    token++
    if (tr.running || restUntil) pause()
  }
}
audio.ctx.onstatechange = () => {
  if (audio.ctx.state !== 'running' && (tr.running || restUntil)) pause()
}
window.onpagehide = remember
window.onresize = () => (dirty = true)
function updateStepGuide(pos: number) {
  const guide = el('stepGuide')
  const stepping = tr.state === 'stepping'
  const waiting = tr.waiting(pos)
  document.body.classList.toggle('stepping', stepping)
  if ((!stepping && !waiting) || !p.names) {
    if (guide.childElementCount) guide.replaceChildren()
    return
  }
  const at = waiting ? tr.gate! : pos
  const hands: readonly string[] = waiting ? playerHands() : ['L', 'R']
  const key = at + '/' + hands.join('') + '/' + p.fingers + '/' + p.showL + p.showR + p.helmholtz
  if (guide.dataset.key === key && guide.childElementCount) return
  guide.dataset.key = key
  guide.replaceChildren()
  if (waiting) node('b', 'Čakám na teba', guide)
  for (const hand of ['L', 'R'] as const) {
    const left = hand === 'L'
    if (!(left ? p.showL : p.showR) || !hands.includes(hand)) continue
    const info = stepGuide(tr.song, at, hand, p.fingers)
    const group = node('div', '', guide)
    node('b', left ? 'Ľavá ruka' : 'Pravá ruka', group).style.color = p[hand]
    node('span', info.text, group)
    if (info.original) group.title = 'Zápis v súbore · ' + info.original
  }
}
let lastControls = ''
let lastProgress = -Infinity
const progress = document.querySelector<HTMLElement>('#line div')!
function render(now: number) {
  if (tr.running || dirty || scene.fx.particles.length) {
    const refresh = dirty
    dirty = false
    const frame = tr.frame(p.delay)
    const { pos, rate, cycle, counting } = frame
    const s = slot(tr.song, counting ? tr.origin : pos)
    if (tr.running && p.speed !== Math.round(tr.rate * 100)) {
      p.speed = Math.round(tr.rate * 100)
      save()
    }
    updateStepGuide(pos)
    drawSheet(counting ? tr.origin : pos)
    scene.draw(el<HTMLCanvasElement>('scene'), tr, now, frame)
    if (tr.running) tr.diagnostics.measure(now, frame, tr.revision, tr.song, p.showL, p.showR)
    else tr.diagnostics.interrupt()
    // Update labels and accessibility attributes only when their inputs change.
    const stepping = tr.state === 'stepping'
    const controls = [s.index, rate, cycle, tr.state, tr.loop, tr.a, tr.b, p.speed].join('/')
    if (refresh || controls !== lastControls) {
      lastControls = controls
      text('tempo', s.label)
      text(
        'bar',
        'Takt ' +
          s.bar +
          ' / ' +
          tr.song.piece.bars.length +
          (s.visit > 1 ? ' · ' + s.visit + '. raz' : '')
      )
      text('play', tr.running ? 'Ⅱ　Pauza' : '▶　Hrať')
      el('rest').hidden = !restUntil
      restSeconds = Math.max(1, Math.ceil((restUntil - performance.now()) / 1000))
      if (restUntil)
        el('rest').querySelector('b')!.textContent =
          'Ďalšie kolo o ' + restSeconds + ' s'
      el('mode').hidden = !recorder && !reviewing
      text('mode', recorder ? '● Nahrávam · stop' : reviewing ? 'Moja hra · späť na predlohu ×' : '')
      el('mode').classList.toggle('review', !!reviewing)
      el('record').hidden = !midi.connected
      text('record', recorder ? '■ Stop' : '● Nahrať')
      el('record').classList.toggle('active', !!recorder)
      text('speed', p.speed + ' % · ' + Math.round(rate * s.bpm) + ' BPM')
      el('normalSpeed').hidden = p.speed === 100
      text('loop', tr.loop ? 'Slučka · ' + cycle : 'Slučka')
      const range = el('loopRange')
      range.hidden = !tr.loop
      if (tr.loop) {
        range.style.left = (100 * tr.a) / tr.song.seconds + '%'
        range.style.width = (100 * (tr.b - tr.a)) / tr.song.seconds + '%'
        const first = slot(tr.song, tr.a)
        const last = slot(tr.song, tr.b - 1e-7)
        el('loop').title =
          'Takty ' + first.bar + '–' + last.bar + ' · ' + first.visit + '. raz · dokončené kolá ' + cycle
      } else el('loop').title = 'Vybrať takty na opakovanie'
      el('loop').classList.toggle('active', tr.loop)
      el('step').classList.toggle('active', stepping)
      el('step').setAttribute('aria-pressed', String(stepping))
      el('prev').title = stepping ? 'Predchádzajúci úder' : 'Predchádzajúci takt'
      el('next').title = stepping ? 'Nasledujúci úder' : 'Nasledujúci takt'
    }
    const safe = Math.max(0, counting ? tr.origin : pos)
    const tick = tr.song.tickAt(safe)
    const pedal = tr.song.pedals[lower(tr.song.pedals, tick + 1e-8, v => v.down) - 1]
    el('pedal').classList.toggle(
      'active',
      !counting && tr.state !== 'ready' && !!pedal && tick < pedal.up
    )
    const beat = Math.min(s.beats, Math.max(1, Math.floor((safe - s.sec) / s.beat + 1e-8) + 1))
    const key = beat + '/' + s.beats
    if (key !== beatKey) {
      beatKey = key
      el('beats').replaceChildren()
      if (s.beats > 6) node('b', key, el('beats'))
      else
        for (let j = 1; j <= s.beats; j++)
          node('span', String(j), el('beats')).className = j === beat ? 'on' : ''
    }
    if (refresh || !tr.running || now - lastProgress >= 50) {
      lastProgress = now
      input('seek').value = String(safe)
      progress.style.transform = 'scaleX(' + safe / tr.song.seconds + ')'
    }
    text('clock', fmt(safe / rate))
    text('total', fmt(tr.song.seconds / rate))
    if (now - lastSave > 1000) {
      remember()
      lastSave = now
    }
  }
  requestAnimationFrame(render)
}
// Notation above the falling notes: the line being played and the next one. A click on a
// line repeats it; a click on the neighbouring line adds it, a click on a repeated line drops it.
function sheetLoop() {
  if (!tr.loop || !sheet.layout) return null
  const rows = sheet.layout.rows,
    a = tr.song.tickAt(tr.a),
    b = tr.song.tickAt(tr.b)
  const first = rowAt(rows, a + 1),
    last = rowAt(rows, b - 1)
  const exact = Math.abs(rows[first].start - a) < 2 && Math.abs(rows[last].end - b) < 2
  return { a, b, first, last, exact }
}
const notation = el<HTMLCanvasElement>('sheet')
const rowHint = notation.title
const stripHint = 'Posúvaj noty ťahaním alebo kolieskom. Klikni na prvý a posledný takt. Kliknutím na výber ho zrušíš.'
let sheetCenter: number | undefined
let drag: { id: number; x: number; center: number; moved: boolean } | undefined
function drawSheet(pos: number) {
  const scrolling = p.sheet && p.scrollSheet
  if (tr.running || sheet.song !== tr.song || !scrolling) sheetCenter = undefined
  if (sheet.song !== tr.song || !scrolling) drag = undefined
  if (document.body.classList.contains('sheet-scroll') !== scrolling) {
    document.body.classList.toggle('sheet-scroll', scrolling)
    notation.title = scrolling ? stripHint : rowHint
    notation.setAttribute('aria-label', 'Noty · ' + notation.title)
  }
  document.body.classList.toggle('sheet', p.sheet)
  if (!p.sheet) {
    document.body.classList.toggle('sheet-one', false)
    return
  }
  const rows = sheet.update(tr.song).rows
  const tick = tr.song.tickAt(Math.max(0, Math.min(tr.song.seconds, pos)))
  const current = rowAt(rows, tick)
  const loop = sheetLoop()
  let next = current + 1,
    wrap = false
  // In a loop of two lines the last one is followed by the first. A single repeated line
  // shows the line after it, so that it can be added.
  if (loop && loop.first !== loop.last && current === loop.last && rows[current].end >= loop.b - 1) {
    next = loop.first
    wrap = true
  }
  // While a single repeated line plays, the next line is not needed: the notation shrinks to
  // one line and the falling notes get the room.
  const alone = !!loop && loop.first === loop.last && tr.running
  document.body.classList.toggle('sheet-one', scrolling || alone)
  sheet.draw(notation, {
    center: scrolling ? sheetCenter ?? tick : undefined,
    current: rows[current],
    next: alone ? undefined : rows[next],
    wrap,
    tick,
    loop: loop ? [loop.a, loop.b] : undefined,
    colors: { L: p.showL ? p.L : '#5d7088', R: p.showR ? p.R : '#5d7088' }
  })
}
function practiceRange(start: number, end: number) {
  pause()
  tr.a = tr.song.timeAt(start)
  tr.b = tr.song.timeAt(end)
  tr.loop = true
  tr.cycle = 0
  jump(tr.a)
}
function practiceRows(first: Row, last: Row) {
  const run = tr.running
  practiceRange(first.start, last.end)
  if (run) sound(() => tr.start(0))
  const bar = (t: number) => slot(tr.song, t).bar
  message(
    'Opakujem takty ' + bar(tr.a) + '–' + bar(tr.b - 1e-7) +
      (first === last ? ' · klikom na susedný riadok ho pridáš' : '') +
      ' · klikom na označený riadok ho zrušíš'
  )
}
// Panning changes only the preview. Keep the clicked bar under the pointer while
// seeking to the loop start, then follow the transport again when playback starts.
function selectBar(index: number) {
  const slots = tr.song.slots
  let first = index, last = index
  if (tr.loop) {
    const a = slot(tr.song, tr.a).index, b = slot(tr.song, tr.b - 1e-7).index
    if (index >= a && index <= b) {
      restUntil = 0
      tr.cancelLoop()
      dirty = true
      remember()
      return message('Opakovanie zrušené.')
    }
    if (a === b || index === a - 1 || index === b + 1) {
      first = Math.min(index, a)
      last = Math.max(index, b)
    }
  }
  practiceRange(slots[first].start, slots[last].end)
  sheetCenter = sheet.center
  message(first === last
    ? 'Takt ' + slots[first].bar + ' · klikni na druhý koniec pasáže alebo stlač Hrať.'
    : 'Takty ' + slots[first].bar + '–' + slots[last].bar + ' · stlač Hrať.')
}
function panSheet(center: number, pixels: number) {
  if (tr.running || restUntil) pause()
  sheetCenter = sheet.pan(center, pixels)
  dirty = true
}
notation.addEventListener('pointerdown', e => {
  if (!p.scrollSheet || recorder || !e.isPrimary || e.button !== 0) return
  notation.setPointerCapture(e.pointerId)
  drag = { id: e.pointerId, x: e.clientX, center: sheet.center, moved: false }
})
notation.addEventListener('pointermove', e => {
  if (!drag || drag.id !== e.pointerId) return
  const dx = drag.x - e.clientX
  if (!drag.moved && Math.abs(dx) < 5) return
  drag.moved = true
  panSheet(drag.center, dx)
})
notation.addEventListener('lostpointercapture', e => {
  if (drag?.id === e.pointerId) drag = undefined
})
notation.addEventListener('pointerup', e => {
  if (!drag || drag.id !== e.pointerId) return
  const moved = drag.moved
  drag = undefined
  if (moved || recorder) return
  const index = sheet.hitBar(e.offsetX)
  if (index !== undefined) selectBar(index)
})
notation.addEventListener('wheel', e => {
  if (!p.scrollSheet || recorder || e.ctrlKey || drag) return
  e.preventDefault()
  const delta = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY
  const scale = e.deltaMode === 1 ? 20 : e.deltaMode === 2 ? notation.clientWidth : 1
  panSheet(sheetCenter ?? sheet.center, delta * scale)
}, { passive: false })
notation.addEventListener('click', e => {
  if (p.scrollSheet) return
  const row = sheet.hit(e.offsetY)
  if (!row || !sheet.layout) return
  const rows = sheet.layout.rows
  const loop = sheetLoop()
  if (loop?.exact) {
    if (row.index >= loop.first && row.index <= loop.last) {
      if (loop.first === loop.last) {
        tr.cancelLoop()
        dirty = true
        remember()
        return message('Opakovanie zrušené.')
      }
      const keep = rows[row.index === loop.first ? loop.last : loop.first]
      return practiceRows(keep, keep)
    }
    if (loop.first === loop.last && Math.abs(row.index - loop.first) === 1)
      return practiceRows(rows[Math.min(row.index, loop.first)], rows[Math.max(row.index, loop.first)])
  }
  practiceRows(row, row)
})
async function init() {
  await restore()
  let session
  try {
    session = JSON.parse(localStorage.session)
  } catch {}
  if (id || tr.running) return
  const item = library.get(session?.id)
  try {
    load(item?.raw ?? demo, item?.id)
  } catch {
    load(demo)
  }
}
if (location.search.includes('scene')) document.body.classList.add('scene')
setInterval(() => {
  const run = tr.running
  tr.fill()
  if (run && !tr.running) dirty = true
  if (recorder && !tr.running && tr.state !== 'paused') finishRecording(tr.at().pos)
  else if (recorder && tr.loop && tr.at().cycle !== recordCycle) finishRecording(tr.b)
  // A take plays once; the loop only limits playback to the recorded range.
  if (reviewing && tr.running && tr.at().cycle > 0) {
    tr.pause()
    tr.cycle = 0
    tr.position = tr.a
    dirty = true
  }
  checkHold()
  if (tr.loop && tr.pauseAtEnd && tr.running && tr.at().pos >= tr.b - 1e-9) endRound()
  if (restUntil && (!tr.loop || tr.running)) {
    restUntil = 0
    dirty = true
  }
  if (restUntil) {
    const remaining = restUntil - performance.now()
    if (remaining <= 0) nextRound()
    else if (Math.ceil(remaining / 1000) !== restSeconds) dirty = true
  }
}, 22)
// A loop round has ended: back to its start, rest and then count in again.
function endRound() {
  if (recorder) return finishRecording(tr.b)
  const { rate, cycle } = tr.at()
  token++
  tr.pause()
  tr.cycle = cycle + 1
  tr.rate = tr.next(rate, tr.cycle)
  tr.position = tr.a
  restUntil = performance.now() + p.loopRest * 1000
  dirty = true
  remember()
}
function nextRound() {
  restUntil = 0
  dirty = true
  sound(() => tr.start(p.count))
}
midi.reconnect()
init().finally(() => requestAnimationFrame(render))
