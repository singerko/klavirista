import {slot,visible,type Song,type Note} from './score.ts'
import {prefs as p} from './settings.ts'
import {Effects,reduced} from './effects.ts'
import {FINGER_COLORS,fingerOf} from './fingering.ts'
import type {Transport} from './transport.ts'
const names = 'C C♯ D D♯ E F F♯ G G♯ A B H'.split(' ')
// Slovak (Helmholtz) octaves: middle C is c1, below it c, C, C1 and C2.
export function pitchName(m: number, slovak = p.helmholtz) {
  const name = names[m % 12],
    octave = Math.floor(m / 12) - 1
  if (!slovak) return name + octave
  if (octave >= 3) return name.toLowerCase() + (octave > 3 ? octave - 3 : '')
  return name + (octave < 2 ? 2 - octave : '')
}
export function stepGuide(song: Song, pos: number, hand: 'L' | 'R', fingers: boolean) {
  const press: string[] = []
  const hold: string[] = []
  const original: string[] = []
  for (const n of visible(song, pos, pos + 1e-8)) {
    if (n.hand !== hand || n.on > pos + 1e-9) continue
    const name = pitchName(n.midi)
    const target = Math.abs(n.on - pos) < 1e-9 ? press : hold
    const finger = fingerOf(n)
    target.push(name + (fingers && finger ? ' (' + finger + ')' : ''))
    original.push(n.pitch)
  }
  const lines = []
  if (press.length) lines.push('Stlač ' + press.join(' + '))
  if (hold.length) lines.push('Drž ' + hold.join(' + '))
  return { text: lines.join(' · ') || 'Pauza', original: original.join(' ') }
}
const black = (m: number) => [1, 3, 6, 8, 10].includes(m % 12)
export function keyboard(song: Song) {
  const lo =
    p.full || !song.tracks.length ? 21 : Math.max(21, Math.floor(song.tracks[0][0].midi / 12) * 12)
  const hi =
    p.full || !song.tracks.length
      ? 108
      : Math.min(108, Math.floor(song.tracks.at(-1)![0].midi / 12) * 12 + 11)
  const keys = Array.from({ length: hi - lo + 1 }, (_, i) => lo + i)
  const w = 1848 / keys.filter(m => !black(m)).length
  let left = 36
  return keys.map(m => {
    const dark = black(m),
      x = left + (dark ? 0 : w / 2)
    if (!dark) left += w
    return { m, x, dark, w, name: names[m % 12] }
  })
}
export const edge = (time: number, pos: number, rate: number) =>
  626 - ((time - pos) * 626) / (rate * p.preview)
export class Scene {
  fx = new Effects()
  song?: Song
  keys: ReturnType<typeof keyboard> = []
  last = 0
  revision = -1
  full = false
  hits = new Set<string>()
  // Keys currently held on a connected MIDI piano.
  played: ReadonlySet<number> = new Set()
  // Playback of a recorded take: colors of the player's notes and outlines of the score.
  review?: { colors: Map<number, string>; ghosts: { n: Note; missed: boolean }[] }
  // Notes whose finger collides with another held note: drawn red until resolved.
  conflicts: ReadonlySet<number> = new Set()
  // Falling notes drawn in the last frame, in the 1920 × 956 scene units, for clicks.
  blocks: { n: Note; x: number; y: number; w: number; h: number }[] = []
  private keyboardLayer?: OffscreenCanvas
  private keyboardState = ''
  draw(canvas: HTMLCanvasElement, tr: Transport, now: number, frame = tr.frame(p.delay)) {
    const main = canvas.getContext('2d', { alpha: false })!
    let c: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D = main
    const song = tr.song
    const w = Math.round(canvas.clientWidth * devicePixelRatio),
      h = Math.round(canvas.clientHeight * devicePixelRatio)
    if (!w || !h) return
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w
      canvas.height = h
    }
    if (song !== this.song || this.full !== p.full) {
      if (this.song !== song) this.revision = -1
      this.song = song
      this.keys = keyboard(song)
      this.keyboardState = ''
      this.full = p.full
    }
    c.setTransform(w / 1920, 0, 0, h / 956, 0, 0)
    function box(
      x: number,
      y: number,
      width: number,
      height: number,
      r: number,
      color: string | CanvasGradient,
      border = ''
    ) {
      c.beginPath()
      c.roundRect(x, y, width, height, r)
      c.fillStyle = color
      c.fill()
      if (border) {
        c.strokeStyle = border
        c.lineWidth = 2
        c.stroke()
      }
    }
    function grad(y: number, len: number, ...colors: string[]) {
      const g = c.createLinearGradient(0, y, 0, y + len)
      colors.forEach((v, i) => g.addColorStop(i / (colors.length - 1), v))
      return g
    }
    function label(
      text: string,
      x: number,
      y: number,
      size: number,
      color: string,
      bold = true,
      max = 200
    ) {
      c.fillStyle = color
      c.font = (bold ? 'bold ' : '') + size + 'px Arial,sans-serif'
      c.textAlign = 'center'
      c.fillText(text, x, y, max)
    }
    const { time, counting } = frame
    let { pos, cycle, rate } = frame
    if (tr.state === 'ready') pos = -0.14 * rate
    const held = new Map<number, Note>()
    const fresh = new Set<string>()
    const blocks: typeof this.blocks = []
    if (this.revision !== tr.revision) {
      this.fx.reset()
      this.hits.clear()
      this.revision = tr.revision
    }
    c.fillStyle = '#101824'
    c.fillRect(0, 0, 1920, 626)
    for (const k of this.keys)
      if (!k.dark) {
        c.fillStyle = Math.floor(k.m / 12) % 2 ? '#152132' : '#172435'
        c.fillRect(k.x - k.w / 2, 0, k.w + 1, 626)
        c.fillStyle = k.m % 12 ? '#ffffff08' : '#ffffff21'
        c.fillRect(k.x - k.w / 2, 0, k.m % 12 ? 1 : 2, 626)
      }
    c.save()
    c.beginPath()
    c.rect(0, 0, 1920, 626)
    c.clip()
    let from = pos,
      elapsed = 0
    const end = tr.loop ? tr.b : song.seconds
    for (let turn = 0; turn < 64 && elapsed < p.preview; turn++) {
      const start = Math.max(0, from, counting && !turn ? tr.origin : tr.loop ? tr.a : 0)
      const until = Math.min(end, from + (p.preview - elapsed) * rate)
      const y = (s: number) => edge(s, from - elapsed * rate, rate)
      for (let i = slot(song, start).index; i < song.slots.length; i++) {
        const s = song.slots[i]
        if (s.sec >= until) break
        for (let j = Math.max(0, Math.floor((start - s.sec) / s.beat)); j < s.beats; j++) {
          const beat = s.sec + j * s.beat
          if (beat >= until) break
          if (beat < start - 1e-8) continue
          c.fillStyle = j ? '#ffffff0c' : '#afc6e644'
          c.fillRect(36, y(beat), 1848, j ? 1 : 2)
          if (!j) label(String(s.bar), 63, y(beat) - 15, 22, '#8599b3')
        }
      }
      for (const { n, missed } of this.review?.ghosts ?? []) {
        if (n.on >= until || n.off <= start || !p[n.hand === 'L' ? 'showL' : 'showR']) continue
        const k = this.keys[n.midi - this.keys[0].m]
        if (!k) continue
        const bw = k.w * (k.dark ? 0.59 : 0.82) + 6
        const bottom = y(Math.max(start, n.on)) + 3,
          top = y(Math.min(end, n.off)) - 3
        if (bottom <= top) continue
        c.save()
        c.setLineDash(missed ? [8, 6] : [])
        c.globalAlpha = missed ? 0.95 : 0.5
        box(k.x - bw / 2, top, bw, bottom - top, 10, '#00000000', missed ? '#ff5d73' : p[n.hand])
        c.restore()
      }
      for (const n of visible(song, start, until)) {
        if (!p[n.hand === 'L' ? 'showL' : 'showR']) continue
        const k = this.keys[n.midi - this.keys[0].m],
          clash = p.fingers && this.conflicts.has(n.id),
          color = clash ? '#ff2d55' : this.review?.colors.get(n.id) ?? p[n.hand]
        const bw = k.w * (k.dark ? 0.59 : 0.82)
        const bottom = y(turn || counting ? Math.max(start, n.on) : n.on),
          top = y(Math.min(end, n.off))
        const height = bottom - top
        if (height > 0) {
          blocks.push({ n, x: k.x - bw / 2, y: top, w: bw, h: height })
          box(k.x - bw / 2, top, bw, height, 8, color, clash ? '#ffffff' : color)
          box(
            k.x - bw / 2,
            top,
            bw,
            height,
            8,
            grad(top, height, clash ? '#b0002855' : n.hand === 'L' ? '#188cc962' : '#e96b3d69', '#ffffff20'),
            '#ffffff70'
          )
          // Finger strip at the leading edge of the block: colour and a small number.
          const finger = p.fingers ? fingerOf(n) : undefined
          const strip = finger ? Math.min(22, Math.max(8, height * 0.45)) : 0
          if (strip && bottom - strip < 626) {
            c.save()
            c.beginPath()
            c.roundRect(k.x - bw / 2, top, bw, height, 8)
            c.clip()
            c.fillStyle = FINGER_COLORS[finger!]
            c.fillRect(k.x - bw / 2, bottom - strip, bw, strip)
            c.fillStyle = '#0b1220aa'
            c.fillRect(k.x - bw / 2, bottom - strip - 2, bw, 2)
            c.restore()
            if (strip >= 13)
              label(String(finger), k.x, bottom - strip / 2 + strip * 0.27, Math.min(17, strip * 0.8), '#0b1220', true, bw - 2)
          }
          const text = (p.letters ? (n.hand === 'L' ? 'Ľ ' : 'P ') : '') + (p.names ? k.name : '')
          if (height - strip > 22 && bottom <= 626)
            label(
              text,
              k.x,
              bottom - strip - 10,
              Math.min(27, (height - strip) * 0.6),
              clash ? '#ffffff' : n.hand === 'L' ? '#063449' : '#56240e',
              true,
              bw - 5
            )
        }
        // In wait mode notes at the gate light up only after the player confirms them.
        const pending = tr.waiting(pos) && Math.abs(n.on - tr.gate!) < 1e-9
        if (!turn && !pending && n.on <= pos + 1e-9 && pos < n.off && pos >= start) {
          held.set(n.midi, n)
          const id = cycle + '-' + n.id
          fresh.add(id)
          if (
            tr.running &&
            !this.hits.has(id) &&
            pos - n.on < 0.06 * rate &&
            time >= (tr.history[0]?.anchor ?? tr.anchor) - 0.001
          )
            this.fx.spawn(k.x, 626, color, now, now - this.last > 30)
        }
      }
      if (!tr.loop || tr.pauseAtEnd || until < end) break
      elapsed += (end - from) / rate
      from = tr.a
      rate = tr.next(rate, ++cycle)
    }
    this.last = now
    this.hits = fresh
    this.blocks = blocks
    this.fx.draw(main, now)
    c.restore()
    // The roll moves every frame. Repaint key faces only when their appearance changes.
    const drawKeys = () => {
      for (const dark of [false, true])
        for (const k of this.keys) {
          if (k.dark !== dark) continue
          const n = held.get(k.m),
            color = n ? this.review?.colors.get(n.id) ?? p[n.hand] : '',
            mine = p.midiKeys && this.played.has(k.m)
          const len = (dark ? 192 : 308) - ((n || mine) && !reduced() ? 5 : 0),
            width = dark ? k.w * 0.62 : k.w - 2,
            x = k.x - width / 2
          box(x, 632, width, len, 5, dark ? '#020611' : '#8090a2')
          box(
            x,
            626,
            width,
            len,
            5,
            n
              ? grad(626, len, color, color, '#fff')
              : mine
              ? grad(626, len, '#4fd8c8', '#8cebe0', '#e6fffb')
              : dark
              ? grad(626, len, '#17202b', '#090f19', '#192232', '#080e18')
              : grad(626, len, '#bac8d6', '#eef2f6', '#fffef9')
          )
          if (n) {
            box(x, 626, width, len, 4, grad(626, len, '#0003', '#fff1', color + 'aa'))
            box(x, 623, width, 7, 2, '#fff')
            if (!dark) box(k.x - 8, 834, 16, 16, 8, '#122333')
          }
          // A key the player holds lights up whole. A key that is also lit by the song keeps
          // the hand colour and gets the player marker at the bottom.
          if (mine && !n) box(x, 623, width, 7, 2, '#fff')
          if (mine && n) {
            box(x + 3, 626 + len - 46, width - 6, 30, 6, '#8cebe0e6')
            box(x + 3, 626 + len - 46, width - 6, 30, 6, '#00000000', '#063449')
          }
          const middle = k.m === 60
          if (middle && !n) box(k.x - 5, 850, 10, 10, 5, '#7590ad')
          if ((!dark || n || mine) && (p.names || k.m % 12 === 0))
            label(
              k.m % 12 === 0 ? pitchName(k.m) : k.name,
              k.x,
              dark ? 785 : 903,
              Math.min(27, width * 0.55),
              n || mine || k.m % 12 === 0 ? '#142239' : '#556578',
              !!n || mine || k.m % 12 === 0,
              width - 4
            )
        }
    }
    const offset = Math.floor((h * 623) / 956)
    const uncached = () => {
      c.fillStyle = '#101824'
      c.fillRect(0, 626, 1920, 330)
      drawKeys()
    }
    if (typeof OffscreenCanvas !== 'undefined') {
      if (
        !this.keyboardLayer ||
        this.keyboardLayer.width !== w ||
        this.keyboardLayer.height !== h - offset
      ) {
        this.keyboardLayer = new OffscreenCanvas(w, h - offset)
        this.keyboardState = ''
      }
      const layer = this.keyboardLayer
      const context = layer.getContext('2d')
      if (context) {
        const state = [
          h,
          p.names,
          p.helmholtz,
          p.L,
          p.R,
          reduced(),
          p.midiKeys,
          ...Array.from(held.values(), n => n.midi + n.hand + (this.review?.colors.get(n.id) ?? '')),
          'played',
          ...this.played
        ].join('/')
        const changed = state !== this.keyboardState
        if (changed) {
          context.setTransform(1, 0, 0, 1, 0, 0)
          context.clearRect(0, 0, w, h - offset)
          context.setTransform(w / 1920, 0, 0, h / 956, 0, -offset)
          c = context
          drawKeys()
          c = main
          this.keyboardState = state
        }
        main.save()
        main.setTransform(1, 0, 0, 1, 0, 0)
        // The roll overlaps only the strike line. Keep unchanged keys on the canvas.
        const rows = changed ? h - offset : Math.ceil(h * 627 / 956) - offset
        main.fillStyle = '#101824'
        const boundary = Math.ceil(h * 626 / 956)
        main.fillRect(0, boundary, w, offset + rows - boundary)
        main.drawImage(layer, 0, 0, w, rows, 0, offset, w, rows)
        main.restore()
      } else uncached()
    } else uncached()
    c.fillStyle = '#e2f1ff99'
    c.fillRect(36, 624, 1848, 3)
    if (counting && tr.origin > pos) {
      box(898, 190, 124, 124, 62, '#101824ed', '#8cebe0')
      label(
        String(Math.min(tr.countBeats, Math.ceil((tr.origin - pos) / slot(song, tr.origin).beat))),
        960,
        277,
        72,
        'white'
      )
    }
  }
}
