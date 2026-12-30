// Web MIDI input from a digital piano. Only notes and the sustain pedal are used.
export class Midi {
  access?: MIDIAccess
  held = new Set<number>()
  pedal = false
  names: string[] = []
  // stamp is the event time on the performance.now() clock.
  onNote?: (midi: number, velocity: number, stamp: number) => void
  onRelease?: (midi: number, stamp: number) => void
  onPedal?: (down: boolean, stamp: number) => void
  onChange?: () => void
  get supported() {
    return typeof navigator !== 'undefined' && 'requestMIDIAccess' in navigator
  }
  get connected() {
    return this.names.length > 0
  }
  async connect() {
    if (!this.supported) throw Error('Tento prehliadač nepodporuje MIDI. Použi Chrome, Edge alebo Firefox.')
    if (!isSecureContext) throw Error('MIDI vyžaduje HTTPS alebo localhost.')
    try {
      this.access = await navigator.requestMIDIAccess()
    } catch {
      throw Error('Prístup k MIDI bol odmietnutý.')
    }
    this.access.onstatechange = () => this.refresh()
    this.refresh()
  }
  // Connect without a prompt only when the user already allowed MIDI for this site.
  async reconnect() {
    if (!this.supported) return
    try {
      const status = await navigator.permissions.query({ name: 'midi' as PermissionName })
      if (status.state === 'granted') await this.connect()
    } catch {}
  }
  private refresh() {
    const inputs = [...(this.access?.inputs.values() ?? [])].filter(
      port => port.state === 'connected' && !/through/i.test(port.name ?? '')
    )
    for (const port of inputs) port.onmidimessage = e => this.handle(e.data, e.timeStamp)
    this.names = inputs.map(port => port.name ?? 'MIDI')
    if (!this.connected) {
      this.held.clear()
      this.pedal = false
    }
    this.onChange?.()
  }
  handle(data: Uint8Array | null, stamp = performance.now()) {
    if (!data || data.length < 3) return
    const [status, a, b] = data
    const type = status & 0xf0
    if (type === 0x90 && b > 0) {
      this.held.add(a)
      this.onNote?.(a, b, stamp)
    } else if (type === 0x80 || type === 0x90) {
      this.held.delete(a)
      this.onRelease?.(a, stamp)
    } else if (type === 0xb0 && a === 64) {
      if (this.pedal !== b >= 64) this.onPedal?.(b >= 64, stamp)
      this.pedal = b >= 64
    } else return
    this.onChange?.()
  }
}
