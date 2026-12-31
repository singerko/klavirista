import { Recorder, type Take } from './takes.ts'
import { newMidiScore } from './export.ts'
import type { Midi } from './midi.ts'

// A separate clock lets a teacher record without playing a reference song.
export function newMidiDialog(midi: Midi, save: (raw: string) => Promise<void>) {
  const template = document.querySelector<HTMLTemplateElement>('#new-midi')!
  const dialog = template.content.querySelector('dialog')!.cloneNode(true) as HTMLDialogElement
  document.body.append(dialog)
  const field = (name: string) => dialog.querySelector<HTMLInputElement | HTMLSelectElement>('[name=' + name + ']')!
  const button = (name: string) => dialog.querySelector<HTMLButtonElement>('[data-action=' + name + ']')!
  const status = dialog.querySelector('output')!
  const error = dialog.querySelector<HTMLElement>('[role=alert]')!
  const start = button('start'), stop = button('stop'), connect = button('connect')
  let recorder: Recorder | undefined
  let first: number | undefined
  let take: Take | undefined
  let timer: number | undefined
  const seconds = (stamp: number) => first === undefined ? 0 : Math.max(0, (stamp - first) / 1000)
  function update() {
    connect.hidden = !!midi.access || !midi.supported
    dialog.querySelector('strong')!.textContent = midi.connected ? 'Pripojené · ' + midi.names.join(', ')
      : !midi.supported ? 'Prehliadač nepodporuje MIDI.'
      : midi.access ? 'Pripoj klavír cez USB a zapni ho.' : 'Klavír nie je pripojený.'
    start.hidden = !!recorder
    start.disabled = !midi.connected
    start.textContent = take ? 'Nahrať znova' : '● Spustiť nahrávanie'
    stop.hidden = !recorder
    button('save').hidden = !take
    status.classList.toggle('recording', !!recorder)
    const count = recorder?.take.notes.length ?? take?.notes.length ?? 0
    const elapsed = take?.to ?? seconds(performance.now())
    status.textContent = recorder && first === undefined ? 'Čakám na prvý tón…'
      : !count ? 'Nahrávanie sa začne prvým tónom.'
      : (recorder ? '● Nahrávam' : 'Nahraté') + ' · ' + Math.floor(elapsed / 60) + ':' +
        String(Math.floor(elapsed % 60)).padStart(2, '0') + ' · Počet tónov: ' + count
  }
  function finish() {
    if (!recorder) return
    clearInterval(timer)
    if (first !== undefined) take = recorder.stop(Math.max(0.001, seconds(performance.now())))
    recorder = undefined
    update()
  }
  const discard = () => !(take || recorder?.take.notes.length) || confirm('Zahodiť neuloženú nahrávku?')
  function cancel() {
    if (button('save').disabled || !discard()) return
    clearInterval(timer)
    dialog.close()
  }
  connect.onclick = async () => {
    error.textContent = ''
    connect.disabled = true
    try { await midi.connect() }
    catch (e) { error.textContent = e instanceof Error ? e.message : String(e) }
    finally {
      connect.disabled = false
      update()
    }
  }
  start.onclick = () => {
    if (!midi.connected || !discard()) return
    error.textContent = ''
    take = undefined
    first = undefined
    recorder = new Recorder(0, Infinity, 1, ['L', 'R'])
    timer = window.setInterval(update, 250)
    update()
    stop.focus()
  }
  stop.onclick = finish
  button('cancel').onclick = cancel
  dialog.oncancel = e => {
    e.preventDefault()
    cancel()
  }
  button('save').onclick = async () => {
    if (!take) return
    const title = field('title').value.trim()
    if (!title) {
      error.textContent = 'Zadaj názov skladby.'
      field('title').focus()
      return
    }
    const [beats, unit] = field('meter').value.split('/').map(Number)
    const hands = field('hands').value
    take.hands = hands === 'L' || hands === 'R' ? [hands] : ['L', 'R']
    try {
      const raw = newMidiScore(title, [beats, unit], Number(field('tempo').value), take)
      button('save').disabled = true
      dialog.inert = true
      await save(raw)
      dialog.close()
    } catch (e) {
      dialog.inert = false
      button('save').disabled = false
      error.textContent = e instanceof Error ? e.message : String(e)
    }
  }
  update()
  dialog.showModal()
  return {
    dialog,
    finish,
    change() {
      if (!midi.connected) finish()
      update()
    },
    note(key: number, velocity: number, stamp: number) {
      if (!recorder) return
      if (key < 21 || key > 108) {
        error.textContent = 'Tóny mimo rozsahu klavíra A0 až C8 sa nezaznamenajú.'
        return
      }
      if (first === undefined) {
        first = stamp
        if (midi.pedal) recorder.pedal(true, 0)
      }
      recorder.noteOn(key, velocity, seconds(stamp))
    },
    release(key: number, stamp: number) {
      recorder?.noteOff(key, seconds(stamp))
    },
    pedal(down: boolean, stamp: number) {
      if (first !== undefined) recorder?.pedal(down, seconds(stamp))
    }
  }
}
