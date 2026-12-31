
export const defaults = {
  speed: 100,
  count: 1,
  metro: false,
  volume: 50,
  preview: 626 / 240,
  delay: 0,
  full: false,
  names: true,
  fingers: true,
  letters: false,
  helmholtz: true,
  wait: false,
  waitHold: false,
  midiKeys: true,
  sheet: false,
  scrollSheet: false,
  loopRest: 5,
  L: '#52d6ef',
  R: '#ffb264',
  showL: true,
  showR: true,
  soundL: true,
  soundR: true,
  volumeL: 90,
  volumeR: 90,
  glow: false,
  wave: false,
  sparks: false,
  stars: false,
  radius: 90,
  brightness: 75,
  life: 500,
  width: 4,
  amount: 10,
  velocity: 200,
  gravity: 330,
  size: 12
}
type Preference = keyof typeof defaults
const ranges: Partial<Record<Preference, [number, number, number]>> = {
  speed: [25, 150, 5],
  count: [0, 2, 1],
  loopRest: [0, 30, 1],
  preview: [1, 6, 0.1],
  delay: [-250, 250, 5],
  life: [100, 1800, 50],
  radius: [20, 240, 1],
  width: [1, 12, 1],
  amount: [1, 40, 1],
  velocity: [50, 600, 1],
  gravity: [0, 800, 1],
  size: [4, 30, 1]
}
export function rangeFor(key: Preference): [number, number, number] {
  return ranges[key] ?? [0, 100, 1]
}
export function parseSettings(raw: unknown) {
  const values = { ...defaults }
  if (!raw || typeof raw !== 'object') return values
  for (const key of Object.keys(defaults) as Preference[]) {
    if (!Object.hasOwn(raw, key)) continue
    const value = (raw as Record<string, unknown>)[key]
    if (typeof value !== typeof defaults[key]) continue
    if (typeof value === 'string' && !/^#[a-f0-9]{6}$/i.test(value)) continue
    if (typeof value === 'number') {
      const [min, max, step] = rangeFor(key)
      const ticks = (value - min) / step
      if (
        !Number.isFinite(value) ||
        value < min ||
        value > max ||
        Math.abs(ticks - Math.round(ticks)) > 1e-7
      )
        continue
    }
    Object.assign(values, { [key]: value })
  }
  return values
}
export const prefs = { ...defaults }
try {
  Object.assign(prefs, parseSettings(JSON.parse(localStorage.settings || '{}')))
} catch {}
export function save() {
  try {
    localStorage.settings = JSON.stringify(prefs)
  } catch {}
}
