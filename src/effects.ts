import {prefs as p} from './settings.ts'
const motion = matchMedia('(prefers-reduced-motion: reduce)')
export const reduced = () => motion.matches
export class Effects {
  particles: { x: number; y: number; color: string; time: number; kind: string; angle: number }[] = []
  reset() {
    this.particles = []
  }
  spawn(x: number, y: number, color: string, time: number, slow = false) {
    if (reduced()) return
    for (const kind of ['glow', 'wave', 'sparks', 'stars'] as const) {
      if (!p[kind]) continue
      const count = kind === 'glow' || kind === 'wave' ? 1 : slow ? 2 : p.amount
      for (let i = 0; i < count && this.particles.length < 300; i++)
        this.particles.push({ x, y, color, time, kind, angle: (Math.random() - 0.5) * 2 })
    }
  }
  draw(c: CanvasRenderingContext2D, now: number) {
    this.particles = this.particles.filter(e => now - e.time < p.life)
    if (reduced()) return
    for (const { x, y, color, time, kind, angle } of this.particles) {
      const f = (now - time) / p.life,
        t = (now - time) / 1000
      c.save()
      c.translate(x, y)
      c.globalAlpha = ((1 - f) * p.brightness) / 100
      c.fillStyle = c.strokeStyle = color
      c.beginPath()
      if (kind === 'glow') {
        const g = c.createRadialGradient(0, 0, 0, 0, 0, p.radius)
        g.addColorStop(0, color)
        g.addColorStop(1, color + '00')
        c.fillStyle = g
        c.fillRect(-p.radius, -p.radius, 2 * p.radius, p.radius)
      } else if (kind === 'wave') {
        c.lineWidth = p.width
        c.arc(0, 0, p.radius * f, Math.PI, 2 * Math.PI)
        c.stroke()
      } else {
        c.translate(
          t * p.velocity * Math.sin(angle),
          -t * p.velocity * Math.cos(angle) + (p.gravity * t * t) / 2
        )
        if (kind === 'stars') {
          c.rotate(t * 6)
          for (let i = 0; i < 10; i++) {
            c.lineTo(i % 2 ? p.size * 0.4 : p.size, 0)
            c.rotate(Math.PI / 5)
          }
        } else c.arc(0, 0, 3, 0, 7)
        c.fill()
      }
      c.restore()
    }
  }
}
