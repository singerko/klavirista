import { slot } from './score.ts'
import type { Transport } from './transport.ts'
export interface Practice {
  pos: number
  speed?: number
  stepping?: boolean
  loop?: { first: number; last: number; rounds: number; every: number; ceiling: number }
}

export function capture(tr: Transport): Practice {
  const { pos, rate, cycle } = tr.at()
  const current = tr.state === 'counting' ? tr.origin : Math.max(0, pos)
  const state: Practice = {
    pos: current,
    speed: Math.round(rate * 100),
    stepping: tr.state === 'stepping'
  }
  if (tr.loop) {
    state.loop = {
      first: slot(tr.song, tr.a).index,
      last: slot(tr.song, tr.b - 1e-7).index,
      rounds: cycle,
      every: tr.every,
      ceiling: Math.round(tr.ceiling * 100)
    }
    if (current < tr.a || current >= tr.b) state.pos = tr.a
  }
  return state
}

function speed(value: unknown): value is number {
  return typeof value === 'number' && value >= 25 && value <= 150 && value % 5 === 0
}

// Called only on a fresh transport. Restoring a practice session never starts audio.
export function resumePractice(tr: Transport, saved?: Practice) {
  if (!saved) return
  const { pos, loop } = saved
  if (speed(saved.speed)) tr.rate = saved.speed / 100
  if (!Number.isFinite(pos) || pos < 0 || pos >= tr.song.seconds) return
  tr.position = pos
  if (loop) {
    const { first, last, rounds, every, ceiling } = loop
    const slots = tr.song.slots
    if (
      Number.isInteger(first) &&
      Number.isInteger(last) &&
      first >= 0 &&
      last >= first &&
      last < slots.length &&
      pos >= slots[first].sec &&
      pos < slots[last].until
    ) {
      tr.loop = true
      tr.a = slots[first].sec
      tr.b = slots[last].until
      tr.cycle = Number.isSafeInteger(rounds) && rounds >= 0 ? rounds : 0
      tr.every = Number.isInteger(every) && every >= 0 && every <= 100 ? every : 0
      tr.ceiling = speed(ceiling) ? ceiling / 100 : 1
    }
  }
  if (saved.stepping === true) tr.state = 'stepping'
  else if (pos > 0 || tr.loop) tr.state = 'paused'
}

const prefix = 'klavirista.practice.'
const memory = new Map<string, Practice>()

export function rememberPractice(id: string, tr: Transport) {
  const state = capture(tr)
  memory.set(id, state)
  try {
    localStorage.setItem(prefix + id, JSON.stringify(state))
    localStorage.session = JSON.stringify({ id, pos: state.pos })
  } catch {}
}

export function getPractice(id: string): Practice | undefined {
  if (memory.has(id)) return memory.get(id)
  try {
    const value = localStorage.getItem(prefix + id)
    if (value) return JSON.parse(value)
    const previous = JSON.parse(localStorage.session || '{}')
    if (previous?.id === id) return { pos: previous.pos }
  } catch {}
}

export function forgetPractice(id: string) {
  memory.delete(id)
  try {
    localStorage.removeItem(prefix + id)
  } catch {}
}
