// Notation above the falling notes, paged or scrolling.
// The notation is engraved from the song data: grand staff, note values, beams, ties,
// accidentals and a key signature inferred from the spelling of the pitches.
import { PPQ } from '../klavir/starter/timeline.ts'
import type { Song } from './score.ts'

type Hand = 'L' | 'R'
export interface Head {
  step: number
  alter: number
  acc: string
  shift: boolean
  tie?: boolean
}
export interface Glyph {
  hand: Hand
  // Onset and written value in quarters from the start of the row.
  t: number
  value: number
  base: number
  dots: number
  heads: Head[]
  rest: boolean
  up: boolean
  beam: number
  tie: boolean
  on: number
  off: number
}
export interface Row {
  index: number
  start: number
  end: number
  beats: number
  first: { bar: number; visit: number }
  bars: number[]
  glyphs: Glyph[]
  final: boolean
}
export interface Layout {
  rows: Row[]
  key: number
  maxBeats: number
}

const LETTERS = 'CDEFGAB'
const SHARPS = 'FCGDAEB'
const FLATS = 'BEADGCF'
const VALUES = [4, 3, 2, 1.5, 1, 0.75, 0.5, 0.375, 0.25, 0.1875, 0.125]
const MIDDLE = { R: 34, L: 22 }
// Staff positions of the key signature, treble then bass.
const SHARP_STEPS = [[38, 35, 39, 36, 33, 37, 34], [24, 21, 25, 22, 19, 23, 20]]
const FLAT_STEPS = [[34, 37, 33, 36, 32, 35, 31], [20, 23, 19, 22, 18, 21, 17]]

export function parsePitch(pitch: string) {
  const letter = pitch[0],
    sign = pitch.length === 3 ? pitch[1] : '',
    octave = Number(pitch.at(-1))
  return {
    letter,
    step: octave * 7 + LETTERS.indexOf(letter),
    alter: sign === '#' ? 1 : sign === 'b' ? -1 : 0
  }
}
// Key signature from the spelling: the longest run of the sharp or flat order whose
// letters are mostly written with that accidental. Positive is sharps, negative flats.
export function inferKey(song: Song) {
  const count = new Map<string, number[]>()
  for (const bar of song.piece.bars)
    for (const hand of ['L', 'R'] as const)
      for (const a of bar[hand])
        for (const pitch of a[2].split(' ')) {
          const { letter, alter } = parsePitch(pitch)
          const c = count.get(letter) ?? [0, 0, 0]
          c[alter + 1]++
          count.set(letter, c)
        }
  const run = (order: string, i: number) => {
    let n = 0
    for (const letter of order) {
      const c = count.get(letter) ?? [0, 0, 0]
      if (c[i] > 0 && c[i] > c[1]) n++
      else break
    }
    return n
  }
  const sharps = run(SHARPS, 2),
    flats = run(FLATS, 0)
  return sharps >= flats ? sharps : -flats
}
function keyAlter(key: number, letter: string) {
  if (key > 0) return SHARPS.slice(0, key).includes(letter) ? 1 : 0
  if (key < 0) return FLATS.slice(0, -key).includes(letter) ? -1 : 0
  return 0
}
export function split(q: number) {
  // A value off the sixteenth-of-a-quarter grid is a tuplet: one head with the nearest value.
  if (Math.abs(q * 16 - Math.round(q * 16)) > 0.02) {
    let best = VALUES[0]
    for (const v of VALUES.filter(v => v >= 0.25))
      if (Math.abs(Math.log(v / q)) < Math.abs(Math.log(best / q))) best = v
    return [best]
  }
  const out: number[] = []
  let r = q
  for (const v of VALUES)
    while (r >= v - 1e-6) {
      out.push(v)
      r -= v
    }
  return out.length ? out : [0.125]
}
function noteValue(v: number) {
  const dotted = [3, 1.5, 0.75, 0.375, 0.1875]
  return dotted.includes(v) ? { base: (v * 2) / 3, dots: 1 } : { base: v, dots: 0 }
}
interface Written {
  start: number
  end: number
  pitches: ReturnType<typeof parsePitch>[]
}
function written(song: Song) {
  const out: Record<Hand, Written[]> = { L: [], R: [] }
  for (const sl of song.slots) {
    const bar = song.piece.bars[sl.bar - 1]
    for (const hand of ['L', 'R'] as const)
      for (const [at, len, pitches] of bar[hand]) {
        const start = sl.start + Math.round(at * PPQ)
        out[hand].push({ start, end: start + Math.round(len * PPQ), pitches: pitches.split(' ').map(parsePitch) })
      }
  }
  for (const hand of ['L', 'R'] as const) out[hand].sort((a, b) => a.start - b.start)
  const longest = (list: Written[]) => list.reduce((m, w) => Math.max(m, w.end - w.start), 0)
  return { events: out, longest: { L: longest(out.L), R: longest(out.R) } }
}
// Parts of written notes inside one bar (or one piece of a long bar) for one hand.
interface Part {
  a: number
  b: number
  heads: { step: number; alter: number; fresh: boolean; tie: boolean }[]
  up: boolean
  multi: boolean
}
function partsIn(list: Written[], longest: number, from: number, to: number) {
  let lo = 0,
    hi = list.length
  while (lo < hi) {
    const m = (lo + hi) >>> 1
    if (list[m].start < from - longest) lo = m + 1
    else hi = m
  }
  const parts: Part[] = []
  for (let i = lo; i < list.length && list[i].start < to; i++) {
    const w = list[i]
    if (w.end <= from) continue
    const a = Math.max(w.start, from),
      b = Math.min(w.end, to)
    const heads = w.pitches.map(p => ({ step: p.step, alter: p.alter, fresh: w.start >= from, tie: w.end > to }))
    // Notes of one chord written as separate events (other strength) join one stem.
    const same = parts.find(x => x.a === a && x.b === b)
    if (same) same.heads.push(...heads)
    else parts.push({ a, b, heads, up: true, multi: false })
  }
  // Overlapping parts are separate voices: the higher one has stems up.
  const mean = (x: Part) => x.heads.reduce((s, h) => s + h.step, 0) / x.heads.length
  for (const x of parts) {
    const others = parts.filter(y => y !== x && y.a < x.b && x.a < y.b)
    if (!others.length) continue
    x.multi = true
    x.up = mean(x) >= others.reduce((s, y) => s + mean(y), 0) / others.length
  }
  return parts
}
export function layout(song: Song, barsPerRow = 4): Layout {
  const meter = song.piece.meter,
    barBeats = (meter[0] * 4) / meter[1],
    maxBeats = barBeats * barsPerRow,
    maxTicks = Math.round(maxBeats * PPQ),
    beatGroup = meter[1] === 8 && meter[0] % 3 === 0 ? 1.5 : meter[1] === 2 ? 2 : 1
  const key = inferKey(song)
  const { events, longest } = written(song)
  // Pieces of slots: a bar longer than a whole line (a cadenza) is cut into several.
  const pieces: { slot: number; from: number; to: number }[] = []
  for (const sl of song.slots)
    for (let from = sl.start; from < sl.end; from += maxTicks)
      pieces.push({ slot: sl.index, from, to: Math.min(sl.end, from + maxTicks) })
  const groups: (typeof pieces)[] = []
  for (const piece of pieces) {
    const row = groups.at(-1),
      sl = song.slots[piece.slot]
    const prev = row?.at(-1)
    const jump = prev && piece.from === sl.start && song.slots[prev.slot].bar + 1 !== sl.bar
    if (!row || jump || piece.to - row[0].from > maxTicks) groups.push([piece])
    else row.push(piece)
  }
  let beamId = 0
  const rows = groups.map((group, index): Row => {
    const start = group[0].from,
      end = group.at(-1)!.to
    const glyphs: Glyph[] = []
    const bars: number[] = []
    for (const piece of group) {
      const sl = song.slots[piece.slot]
      const barStart = piece.from === sl.start
      if (barStart && piece.from !== start) bars.push((piece.from - start) / PPQ)
      for (const hand of ['L', 'R'] as const) {
        const state = new Map<number, number>()
        const mine: Glyph[] = []
        const cover: [number, number][] = []
        for (const part of partsIn(events[hand], longest[hand], piece.from, piece.to)) {
          const { a, b } = part
          cover.push([a, b])
          let t = a
          const values = split((b - a) / PPQ)
          values.forEach((v, i) => {
            const { base, dots } = noteValue(v)
            const on = t,
              off = i === values.length - 1 ? b : t + Math.round(v * PPQ)
            const last = i === values.length - 1
            mine.push({
              hand,
              t: (on - start) / PPQ,
              value: v,
              base,
              dots,
              heads: part.heads.map(h => ({
                step: h.step,
                alter: h.alter,
                // Tied continuations carry no accidental; filled in below.
                acc: i === 0 && h.fresh ? '?' : '',
                shift: false,
                tie: !last || h.tie
              })),
              rest: false,
              up: part.up,
              beam: part.multi ? (part.up ? -1 : -2) : -3,
              tie: !last || part.heads.some(h => h.tie),
              on,
              off
            })
            t = off
          })
          // Register accidentals of tied continuations in the bar state.
          for (const h of part.heads) if (!h.fresh) state.set(h.step, h.alter)
        }
        // Rests where the hand plays nothing.
        cover.sort((x, y) => x[0] - y[0])
        const gaps: [number, number][] = []
        let at = piece.from
        for (const [a, b] of cover) {
          if (a > at) gaps.push([at, a])
          at = Math.max(at, b)
        }
        if (at < piece.to) gaps.push([at, piece.to])
        for (const [a, b] of gaps) {
          if (b - a < PPQ / 4 - 1) continue
          const whole = a === sl.start && b === sl.end && !cover.length
          const parts = whole ? [Math.min(4, (b - a) / PPQ)] : split((b - a) / PPQ)
          let t = a
          for (const v of parts) {
            const { base, dots } = noteValue(v)
            mine.push({
              hand,
              t: (t - start) / PPQ + (whole ? (b - a) / PPQ / 2 - 0.25 : 0),
              value: v,
              base: whole ? 4 : base,
              dots: whole ? 0 : dots,
              heads: [{ step: MIDDLE[hand], alter: 0, acc: '', shift: false }],
              rest: true,
              up: true,
              beam: -4,
              tie: false,
              on: t,
              off: t + Math.round(v * PPQ)
            })
            t += Math.round(v * PPQ)
          }
        }
        mine.sort((x, y) => x.t - y.t)
        // Accidentals in time order, against the key signature and earlier notes in the bar.
        for (const g of mine) {
          if (g.rest) continue
          g.heads.sort((x, y) => x.step - y.step)
          for (const h of g.heads) {
            const current = state.get(h.step) ?? keyAlter(key, LETTERS[h.step % 7])
            if (h.acc === '?') h.acc = h.alter === current ? '' : ['♭', '♮', '♯'][h.alter + 1]
            state.set(h.step, h.alter)
          }
          // A second in a chord puts one head on the other side of the stem.
          for (let i = 1; i < g.heads.length; i++)
            if (g.heads[i].step - g.heads[i - 1].step === 1 && !g.heads[i - 1].shift) g.heads[i].shift = true
        }
        // Beams: eighths and shorter of one voice, without gaps, inside one beat.
        const voiceOf = (g: Glyph) => g.beam
        let group: Glyph[] = []
        const close = () => {
          if (group.length > 1) {
            const id = beamId++
            const multi = group[0].beam > -3
            const mean =
              group.reduce((s, g) => s + g.heads.reduce((a, h) => a + h.step, 0) / g.heads.length, 0) /
              group.length
            const up = multi ? group[0].up : mean < MIDDLE[hand]
            for (const g of group) {
              g.beam = id
              g.up = up
            }
          }
          group = []
        }
        const voices = new Map<number, Glyph[]>()
        for (const g of mine) {
          if (g.rest) continue
          const v = voiceOf(g)
          if (!voices.has(v)) voices.set(v, [])
          voices.get(v)!.push(g)
        }
        for (const list of voices.values()) {
          for (const g of list) {
            const prev = group.at(-1)
            const beat = Math.floor(((g.on - sl.start) / PPQ + 1e-6) / beatGroup)
            const prevBeat = prev && Math.floor(((prev.on - sl.start) / PPQ + 1e-6) / beatGroup)
            const ok =
              g.base <= 0.5 &&
              (!prev || (prev.off === g.on && prevBeat === beat))
            if (!ok) close()
            if (g.base <= 0.5) group.push(g)
          }
          close()
        }
        for (const g of mine) {
          if (g.beam >= 0 || g.rest) continue
          const mean = g.heads.reduce((a, h) => a + h.step, 0) / g.heads.length
          if (g.beam === -3) g.up = mean < MIDDLE[hand]
          g.beam = -1
        }
        glyphs.push(...mine)
      }
    }
    const sl = song.slots[group[0].slot]
    return {
      index,
      start,
      end,
      beats: (end - start) / PPQ,
      first: { bar: sl.bar, visit: sl.visit },
      bars,
      glyphs,
      final: false
    }
  })
  if (rows.length) rows[rows.length - 1].final = true
  return { rows, key, maxBeats }
}
export function rowAt(rows: { start: number }[], tick: number) {
  let a = 0,
    b = rows.length - 1
  while (a < b) {
    const m = (a + b + 1) >>> 1
    if (rows[m].start <= tick) a = m
    else b = m - 1
  }
  return a
}

export interface SheetView {
  center?: number
  current?: Row
  next?: Row
  wrap: boolean
  tick: number
  loop?: [number, number]
  colors: Record<Hand, string>
}
type Ctx = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D
export class Sheet {
  layout?: Layout
  song?: Song
  private strip?: Geometry
  center = 0
  pan(center: number, pixels: number) {
    return Math.max(0, Math.min(this.song!.total, center + pixels * PPQ / this.strip!.ppb))
  }
  hitBar(x: number) {
    const geo = this.strip
    if (!geo || !this.song || x < geo.left || x >= geo.width) return
    const tick = this.center + (x - geo.width / 2 + geo.pad) * PPQ / geo.ppb
    if (tick >= 0 && tick < this.song.total) return rowAt(this.song.slots, tick)
  }
  private cache?: OffscreenCanvas
  private cacheKey = ''
  private bands: { y: number; h: number; row?: Row; geo?: Geometry }[] = []
  update(song: Song) {
    if (song !== this.song) {
      this.strip = undefined
      this.song = song
      this.layout = layout(song)
      this.cacheKey = ''
    }
    return this.layout!
  }
  // Which shown line a point at y (CSS pixels) falls into: 0 current, 1 next.
  hit(y: number) {
    const band = this.bands.findIndex(b => y >= b.y && y < b.y + b.h)
    return band < 0 ? null : (this.bands[band].row ?? null)
  }
  draw(canvas: HTMLCanvasElement, view: SheetView) {
    const css = { w: canvas.clientWidth, h: canvas.clientHeight }
    const ratio = devicePixelRatio || 1
    const w = Math.round(css.w * ratio),
      h = Math.round(css.h * ratio)
    if (!w || !h || !this.layout) return
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w
      canvas.height = h
    }
    if (view.center !== undefined) {
      this.center = view.center
      if (this.strip?.width !== css.w || this.strip.band.h !== css.h)
        this.strip = geometry(this.layout.rows, this.layout, 0, css.h, css.w, true)
      const ctx = canvas.getContext('2d')!
      ctx.setTransform(ratio, 0, 0, ratio, 0, 0)
      drawStrip(ctx, this.song!, this.layout, this.strip, view, this.center)
      return
    }
    const big = view.next ? Math.round(css.h * 0.6) : css.h
    this.bands = [
      { y: 0, h: big, row: view.current },
      { y: big, h: css.h - big, row: view.next }
    ]
    for (const band of this.bands)
      if (band.row) band.geo = geometry([band.row], this.layout, band.y, band.h, css.w)
    const key = [
      w,
      h,
      view.current?.index,
      view.next?.index,
      view.wrap,
      view.loop?.join('-'),
      view.colors.L,
      view.colors.R
    ].join('/')
    const ctx = canvas.getContext('2d')!
    const paint = (c: Ctx) => {
      c.setTransform(ratio, 0, 0, ratio, 0, 0)
      c.clearRect(0, 0, css.w, css.h)
      c.fillStyle = '#0d1522'
      c.fillRect(0, 0, css.w, css.h)
      if (big < css.h) {
        c.fillStyle = '#142033'
        c.fillRect(0, big, css.w, css.h - big)
        c.fillStyle = '#26364b'
        c.fillRect(0, big, css.w, 1)
      }
      for (const band of this.bands) {
        if (!band.row || !band.geo) continue
        drawRow(c, band.row, band.geo, view, band === this.bands[1] && view.wrap, this.layout!.key)
      }
    }
    if (typeof OffscreenCanvas !== 'undefined') {
      if (!this.cache || this.cache.width !== w || this.cache.height !== h) {
        this.cache = new OffscreenCanvas(w, h)
        this.cacheKey = ''
      }
      if (key !== this.cacheKey) {
        paint(this.cache.getContext('2d')!)
        this.cacheKey = key
      }
      ctx.setTransform(1, 0, 0, 1, 0, 0)
      ctx.drawImage(this.cache, 0, 0)
    } else paint(ctx)
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0)
    const band = this.bands[0]
    if (band.row && band.geo) cursor(ctx, band.row, band.geo, view)
  }
}

interface Geometry {
  hs: number
  left: number
  ppb: number
  pad: number
  y: (step: number, hand: Hand) => number
  x: (t: number) => number
  top: number
  bottom: number
  band: { y: number; h: number }
  width: number
}
function geometry(rows: Row[], lay: Layout, y0: number, height: number, width: number, scrolling = false): Geometry {
  // Treble staff for the right hand, bass staff for the left, each with its own ledger lines.
  let hiR = 38,
    loR = 30,
    hiL = 26,
    loL = 18
  for (const row of rows) for (const g of row.glyphs)
    if (!g.rest)
      for (const h of g.heads)
        if (g.hand === 'R') {
          hiR = Math.max(hiR, h.step)
          loR = Math.min(loR, h.step)
        } else {
          hiL = Math.max(hiL, h.step)
          loL = Math.min(loL, h.step)
        }
  const topR = hiR + 4,
    bottomR = Math.min(26, loR - 2),
    topL = Math.max(30, hiL + 2),
    bottomL = loL - 4
  const span = topR - bottomR + topL - bottomL
  const label = 14
  const left0 = 16
  const sig = Math.abs(lay.key)
  // Vertical fit first, then limit by horizontal room for eighths.
  let hs = (height - label - 4) / span
  const ppbGuess = (width - left0 - 60 - sig * 12 - 24) / lay.maxBeats
  hs = Math.max(2.2, Math.min(hs, scrolling ? width / (32 + sig * 5) : ppbGuess * 0.13, 9))
  const left = left0 + hs * 9 + sig * hs * 2.1 + hs * 2
  const ppb = scrolling ? Math.max(48, hs * 10, width / 12) : (width - left - hs * 2) / lay.maxBeats
  const pad = hs * 2.6
  const used = span * hs
  const top = y0 + label + Math.max(0, (height - label - used) / 2)
  const bass = top + (topR - bottomR) * hs
  return {
    hs,
    left,
    ppb,
    pad,
    y: (step, hand) => (hand === 'R' ? top + (topR - step) * hs : bass + (topL - step) * hs),
    x: t => left + t * ppb + pad,
    top,
    bottom: top + used,
    band: { y: y0, h: height },
    width
  }
}
function drawRow(c: Ctx, row: Row, geo: Geometry, view: SheetView, wrap: boolean, sigKey: number) {
  const { hs, x } = geo
  const right = geo.left + row.beats * geo.ppb + hs * 1.2
  // Practised range.
  if (view.loop) {
    const a = Math.max(view.loop[0], row.start),
      b = Math.min(view.loop[1], row.end)
    if (b > a) {
      const xa = a === row.start ? geo.left - hs * 2 : x((a - row.start) / PPQ) - geo.pad * 0.6
      const xb = b === row.end ? right : x((b - row.start) / PPQ) - geo.pad * 0.6
      c.fillStyle = '#ffb26410'
      c.fillRect(xa, geo.band.y + 2, xb - xa, geo.band.h - 4)
      c.fillStyle = '#ffb264'
      c.fillRect(xa, geo.band.y + 2, xb - xa, 3)
    }
  }
  drawStaff(c, geo, sigKey, row.bars.map(t => geo.left + t * geo.ppb), right, row.final)
  // Bar number.
  c.fillStyle = '#8ea3ba'
  c.font = '600 ' + Math.max(10, hs * 2.2) + 'px Arial,sans-serif'
  c.textBaseline = 'alphabetic'
  c.fillText(
    (wrap ? '↺ ' : '') + 'Takt ' + row.first.bar + (row.first.visit > 1 ? ' · ' + row.first.visit + '. raz' : ''),
    16,
    geo.band.y + 13
  )
  drawGlyphs(c, row, geo, view)
}
function drawStaff(c: Ctx, geo: Geometry, sigKey: number, bars: number[], right: number, final: boolean) {
  const { hs } = geo
  const yR = (s: number) => geo.y(s, 'R'),
    yL = (s: number) => geo.y(s, 'L')
  const staffColor = '#5d7088'
  c.strokeStyle = staffColor
  c.lineWidth = Math.max(1, hs * 0.12)
  c.beginPath()
  for (const s of [30, 32, 34, 36, 38]) {
    c.moveTo(16, yR(s))
    c.lineTo(right, yR(s))
  }
  for (const s of [18, 20, 22, 24, 26]) {
    c.moveTo(16, yL(s))
    c.lineTo(right, yL(s))
  }
  // System line, bar lines and the end of the line.
  c.moveTo(16, yR(38))
  c.lineTo(16, yL(18))
  for (const bx of bars) {
    c.moveTo(bx, yR(38))
    c.lineTo(bx, yL(18))
  }
  c.moveTo(right, yR(38))
  c.lineTo(right, yL(18))
  c.stroke()
  if (final) {
    c.fillStyle = staffColor
    c.fillRect(right - hs * 0.9, yR(38), hs * 0.6, yL(18) - yR(38))
  }
  // Clefs and key signature.
  c.fillStyle = '#9fb2c8'
  c.textAlign = 'center'
  c.textBaseline = 'alphabetic'
  const clef = (glyph: string, size: number, x: number, baseline: number) => {
    c.font = size + 'px "Noto Music","Bravura","Segoe UI Symbol","DejaVu Sans",serif'
    const m = c.measureText(glyph)
    // Center the ink of the glyph whatever its side bearings are.
    c.fillText(glyph, x + (m.actualBoundingBoxLeft - m.actualBoundingBoxRight) / 2, baseline)
  }
  clef('𝄞', hs * 7.6, 16 + hs * 4.2, yR(30) + hs * 1.6)
  clef('𝄢', hs * 7, 16 + hs * 4.2, yL(26) + hs * 4.4)
  c.textAlign = 'left'
  c.font = hs * 3.4 + 'px "DejaVu Sans",Arial,sans-serif'
  c.textBaseline = 'middle'
  const steps = sigKey > 0 ? SHARP_STEPS : FLAT_STEPS
  for (let i = 0; i < Math.abs(sigKey); i++)
    for (const staff of [0, 1]) {
      const sy = staff ? yL(steps[1][i]) : yR(steps[0][i])
      c.fillText(sigKey > 0 ? '♯' : '♭', 16 + hs * 9 + i * hs * 2.1, sy + (sigKey > 0 ? 0 : -hs * 0.5))
    }
}

// The strip uses a single vertical scale and a continuous beat axis across row breaks.
// Only the visible measures and their engraved rows are painted.
function drawStrip(c: CanvasRenderingContext2D, song: Song, lay: Layout, geo: Geometry, view: SheetView, center: number) {
  const { width, left, ppb, pad, band: { h } } = geo
  const x = (tick: number) => width / 2 + (tick - center) * ppb / PPQ
  const line = (tick: number) => x(tick) - pad
  const from = center + (left - width / 2) * PPQ / ppb
  const to = center + (width / 2 + pad) * PPQ / ppb
  c.fillStyle = '#0d1522'
  c.fillRect(0, 0, width, h)
  c.save()
  c.beginPath()
  c.rect(left, 0, width - left, h)
  c.clip()
  if (view.loop) {
    const a = line(view.loop[0]), b = line(view.loop[1])
    c.fillStyle = '#ffb2641c'
    c.fillRect(a, 0, b - a, h)
    c.fillStyle = '#ffb264'
    c.fillRect(a, 0, b - a, 3)
  }
  const bars: number[] = []
  c.font = '600 12px Arial,sans-serif'
  c.textBaseline = 'alphabetic'
  c.textAlign = 'left'
  for (let i = rowAt(song.slots, from); i < song.slots.length; i++) {
    const s = song.slots[i]
    if (s.start > to) break
    const bx = line(s.start)
    if (bx >= left) bars.push(bx)
    c.fillStyle = s.start <= view.tick && view.tick < s.end ? '#8cebe0' : '#9fb2c8'
    const label = 'Takt ' + s.bar + (s.visit > 1 ? ' · ' + s.visit + '. raz' : '')
    c.fillText(label, bx + 5, 15, Math.max(1, line(s.end) - bx - 8))
  }
  c.restore()
  const end = line(song.total)
  drawStaff(c, geo, lay.key, bars, Math.min(width, end), end <= width)
  c.save()
  c.beginPath()
  c.rect(left, 0, width - left, h)
  c.clip()
  for (let i = rowAt(lay.rows, from - PPQ); i < lay.rows.length; i++) {
    const row = lay.rows[i]
    if (row.start > to) break
    const local = { ...geo, x: (t: number) => x(row.start) + t * ppb }
    drawGlyphs(c, row, local, view)
    if (row === view.current) cursor(c, row, local, view)
  }
  c.restore()
}
function drawGlyphs(c: Ctx, row: Row, geo: Geometry, view: SheetView) {
  const { hs } = geo
  // Notes, rests, stems, beams and ties.
  const beams = new Map<number, Glyph[]>()
  for (const g of row.glyphs) if (g.beam >= 0) beams.set(g.beam, [...(beams.get(g.beam) ?? []), g])
  const stemEnd = new Map<Glyph, number>()
  for (const group of beams.values()) {
    const up = group[0].up
    const ends = group.map(g => {
      const ys = g.heads.map(h => geo.y(h.step, g.hand))
      return up ? Math.min(...ys) - hs * 7 : Math.max(...ys) + hs * 7
    })
    const x0 = stemX(group[0], geo),
      x1 = stemX(group.at(-1)!, geo)
    let slope = x1 > x0 ? (ends.at(-1)! - ends[0]) / (x1 - x0) : 0
    slope = Math.max(-0.2, Math.min(0.2, slope)) * 0.6
    let base = ends[0]
    group.forEach((g, i) => {
      const at = base + slope * (stemX(g, geo) - x0)
      if (up && at > ends[i]) base -= at - ends[i]
      if (!up && at < ends[i]) base += ends[i] - at
    })
    group.forEach(g => stemEnd.set(g, base + slope * (stemX(g, geo) - x0)))
  }
  for (const g of row.glyphs) {
    const color = view.colors[g.hand]
    if (g.rest) drawRest(c, g, geo, color)
    else drawNote(c, g, geo, color, stemEnd.get(g))
  }
  for (const group of beams.values()) {
    const color = view.colors[group[0].hand]
    c.fillStyle = color
    const up = group[0].up
    const thick = hs * 0.95
    const beamLine = (a: Glyph, b: Glyph, level: number) => {
      const xa = stemX(a, geo),
        xb = stemX(b, geo)
      const off = level * hs * 1.7 * (up ? 1 : -1)
      const ya = stemEnd.get(a)! + off,
        yb = stemEnd.get(b)! + off
      c.beginPath()
      c.moveTo(xa, ya - (up ? 0 : thick))
      c.lineTo(xb, yb - (up ? 0 : thick))
      c.lineTo(xb, yb + (up ? thick : 0))
      c.lineTo(xa, ya + (up ? thick : 0))
      c.closePath()
      c.fill()
    }
    beamLine(group[0], group.at(-1)!, 0)
    for (let level = 1; level < 3; level++) {
      const need = level === 1 ? 0.25 : 0.125
      for (let i = 0; i < group.length; i++) {
        if (group[i].base > need) continue
        const n = group[i + 1]
        if (n && n.base <= need) beamLine(group[i], n, level)
        else if (!(group[i - 1] && group[i - 1].base <= need)) {
          // Stub toward the neighbour.
          const other = n ?? group[i - 1]
          const xs = stemX(group[i], geo),
            xo = stemX(other, geo)
          const len = Math.min(hs * 2.4, Math.abs(xo - xs) / 2) * Math.sign(xo - xs)
          const off = level * hs * 1.7 * (up ? 1 : -1)
          const ys = stemEnd.get(group[i])! + off
          c.fillRect(Math.min(xs, xs + len), up ? ys : ys - thick, Math.abs(len), thick)
        }
      }
    }
  }
}
function stemX(g: Glyph, geo: Geometry) {
  return geo.x(g.t) + (g.up ? geo.hs * 1.18 : -geo.hs * 1.18)
}
function head(c: Ctx, x: number, y: number, hs: number, open: boolean, color: string, whole = false) {
  c.save()
  c.translate(x, y)
  c.rotate(whole ? 0 : -0.35)
  c.beginPath()
  c.ellipse(0, 0, hs * (whole ? 1.5 : 1.28), hs * (whole ? 0.95 : 0.88), 0, 0, Math.PI * 2)
  if (open) {
    c.lineWidth = hs * (whole ? 0.45 : 0.34)
    c.strokeStyle = color
    c.stroke()
  } else {
    c.fillStyle = color
    c.fill()
  }
  c.restore()
}
function drawNote(c: Ctx, g: Glyph, geo: Geometry, color: string, beamEnd?: number) {
  const { hs } = geo
  const y = (s: number) => geo.y(s, g.hand)
  const x = geo.x(g.t)
  const side = g.up ? 1 : -1
  const ys = g.heads.map(h => y(h.step))
  // Ledger lines.
  c.strokeStyle = '#7d90a6'
  c.lineWidth = Math.max(1, hs * 0.14)
  c.beginPath()
  for (const h of g.heads) {
    const hx = x + (h.shift ? side * hs * 2.36 : 0)
    const ledger = (s: number) => {
      c.moveTo(hx - hs * 1.9, y(s))
      c.lineTo(hx + hs * 1.9, y(s))
    }
    if (g.hand === 'R') {
      for (let s = 40; s <= h.step; s += 2) ledger(s)
      for (let s = 28; s >= h.step; s -= 2) ledger(s)
    } else {
      for (let s = 28; s <= h.step; s += 2) ledger(s)
      for (let s = 16; s >= h.step; s -= 2) ledger(s)
    }
  }
  c.stroke()
  const open = g.base >= 2
  for (const h of g.heads) {
    const hx = x + (h.shift ? side * hs * 2.36 : 0)
    head(c, hx, y(h.step), hs, open, color, g.base >= 4)
    if (g.dots) {
      c.fillStyle = color
      c.beginPath()
      const dy = h.step % 2 === 0 ? -hs : 0
      c.arc(x + hs * (g.heads.some(k => k.shift) && side > 0 ? 4.6 : 2.4), y(h.step) + dy, hs * 0.36, 0, Math.PI * 2)
      c.fill()
    }
  }
  // Accidentals, staggered in two columns when they are close.
  c.fillStyle = color
  c.font = hs * 3.3 + 'px "DejaVu Sans",Arial,sans-serif'
  c.textAlign = 'center'
  c.textBaseline = 'middle'
  let col = 0,
    last = -99
  for (const h of [...g.heads].reverse()) {
    if (!h.acc) continue
    col = last - h.step < 6 ? (col + 1) % 2 : 0
    last = h.step
    const shiftLeft = h.shift && side < 0 ? hs * 2.36 : 0
    c.fillText(h.acc, x - hs * 2.7 - col * hs * 1.9 - shiftLeft, y(h.step) + (h.acc === '♭' ? -hs * 0.45 : 0))
  }
  // Stem and flags.
  if (g.base < 4) {
    const sx = x + side * hs * 1.18
    const from = g.up ? Math.max(...ys) : Math.min(...ys)
    const tip = beamEnd ?? (g.up ? Math.min(...ys) - hs * 7 : Math.max(...ys) + hs * 7)
    c.strokeStyle = color
    c.lineWidth = Math.max(1, hs * 0.22)
    c.beginPath()
    c.moveTo(sx, from)
    c.lineTo(sx, tip)
    c.stroke()
    if (beamEnd === undefined && g.base <= 0.5) {
      const flags = g.base === 0.5 ? 1 : g.base === 0.25 ? 2 : 3
      c.lineWidth = hs * 0.5
      for (let i = 0; i < flags; i++) {
        const fy = tip + (g.up ? 1 : -1) * i * hs * 1.7
        c.beginPath()
        c.moveTo(sx, fy)
        c.bezierCurveTo(sx + hs * 0.4, fy + (g.up ? 1 : -1) * hs * 2, sx + hs * 2.6, fy + (g.up ? 1 : -1) * hs * 2.6, sx + hs * 1.8, fy + (g.up ? 1 : -1) * hs * 5)
        c.stroke()
      }
    }
  }
  // Ties to the next note of the same pitches.
  if (g.tie) {
    const x1 = Math.min(geo.x(g.t + g.value), geo.left + (geo.width - geo.left))
    c.strokeStyle = color
    c.lineWidth = Math.max(1, hs * 0.28)
    for (const h of g.heads) {
      if (!h.tie) continue
      const dir = g.up ? 1 : -1
      const ty = y(h.step) + dir * hs * 1.3
      c.beginPath()
      c.moveTo(x + hs * 1.2, ty)
      c.quadraticCurveTo((x + x1) / 2, ty + dir * hs * 1.6, x1 - hs * 1.2, ty)
      c.stroke()
    }
  }
}
function drawRest(c: Ctx, g: Glyph, geo: Geometry, color: string) {
  const { hs } = geo
  const y = (s: number) => geo.y(s, g.hand)
  const x = geo.x(g.t)
  const mid = y(g.heads[0].step)
  c.fillStyle = color
  c.strokeStyle = color
  if (g.base >= 4) c.fillRect(x - hs * 1.3, mid - hs * 2, hs * 2.6, hs)
  else if (g.base >= 2) c.fillRect(x - hs * 1.3, mid - hs, hs * 2.6, hs)
  else if (g.base >= 1) {
    c.lineWidth = hs * 0.55
    c.beginPath()
    c.moveTo(x - hs * 0.6, mid - hs * 3)
    c.lineTo(x + hs * 0.7, mid - hs * 1.4)
    c.lineTo(x - hs * 0.5, mid)
    c.lineTo(x + hs * 0.7, mid + hs * 1.4)
    c.quadraticCurveTo(x - hs * 1.2, mid + hs * 1.2, x - hs * 0.2, mid + hs * 3)
    c.stroke()
  } else {
    const n = g.base === 0.5 ? 1 : g.base === 0.25 ? 2 : 3
    c.lineWidth = Math.max(1, hs * 0.3)
    c.beginPath()
    c.moveTo(x + hs * 0.9, mid - hs * 1.6)
    c.lineTo(x - hs * 0.2, mid + hs * (n * 1.6))
    c.stroke()
    for (let i = 0; i < n; i++) {
      c.beginPath()
      c.arc(x - hs * 0.4 + i * -hs * 0.35, mid - hs * 1.3 + i * hs * 1.6, hs * 0.55, 0, Math.PI * 2)
      c.fill()
    }
  }
  if (g.dots) {
    c.beginPath()
    c.arc(x + hs * 2, mid - hs, hs * 0.36, 0, Math.PI * 2)
    c.fill()
  }
}
function cursor(c: CanvasRenderingContext2D, row: Row, geo: Geometry, view: SheetView) {
  if (view.tick < row.start || view.tick > row.end) return
  const { hs } = geo
  const t = (view.tick - row.start) / PPQ
  const cx = geo.x(t) - geo.pad * 0.15
  c.fillStyle = '#8cebe055'
  c.fillRect(cx - hs * 0.25, geo.y(38, 'R') - hs * 6, hs * 0.5, geo.y(18, 'L') - geo.y(38, 'R') + hs * 12)
  // Notes sounding now are lit.
  c.save()
  c.shadowColor = '#ffffff'
  c.shadowBlur = hs * 1.6
  for (const g of row.glyphs) {
    if (g.rest || g.on > view.tick || g.off <= view.tick) continue
    for (const h of g.heads)
      head(c, geo.x(g.t) + (h.shift ? (g.up ? 1 : -1) * hs * 2.36 : 0), geo.y(h.step, g.hand), hs, g.base >= 2, '#ffffff', g.base >= 4)
  }
  c.restore()
}
