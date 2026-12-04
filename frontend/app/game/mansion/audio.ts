// Mansion soundscape, synthesised with Web Audio (no audio files). Three separate buses: music, ambience
// (rain, fire, clock) and effects (steps, doors, thunder). Silent until the player turns sound on, and every
// sound has an on-screen equivalent (subtitles, prompts), so nothing depends on hearing it.
import type { RoomKey } from './layout'

export interface Volumes { music: number; ambience: number; sfx: number }

export class MansionAudio {
  private ctx: AudioContext | null = null
  private out!: GainNode
  private bus!: Record<keyof Volumes, GainNode>
  private rainGain!: GainNode
  private rainFilter!: BiquadFilterNode
  private fireGain!: GainNode
  private clockGain!: GainNode
  private timers: number[] = []
  private nodes: AudioScheduledSourceNode[] = []
  private enabled = false
  private vols: Volumes = { music: 0.5, ambience: 0.7, sfx: 0.8 }
  private room: RoomKey | 'outside' = 'hall'

  private ensure() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return this.ctx }
    const AC = window.AudioContext || (window as any).webkitAudioContext
    if (!AC) return null
    const c = this.ctx = new AC()
    this.out = c.createGain(); this.out.gain.value = 0.55; this.out.connect(c.destination)
    this.bus = { music: c.createGain(), ambience: c.createGain(), sfx: c.createGain() }
    for (const k of Object.keys(this.bus) as (keyof Volumes)[]) { this.bus[k].gain.value = this.vols[k]; this.bus[k].connect(this.out) }
    // rain: looped noise through a band of filters
    const rain = this.loopNoise(4)
    this.rainFilter = c.createBiquadFilter(); this.rainFilter.type = 'lowpass'; this.rainFilter.frequency.value = 1400
    const hp = c.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 300
    this.rainGain = c.createGain(); this.rainGain.gain.value = 0.35
    rain.connect(hp).connect(this.rainFilter).connect(this.rainGain).connect(this.bus.ambience)
    // fire crackle bed and clock ticks are scheduled; their gains follow the room
    this.fireGain = c.createGain(); this.fireGain.gain.value = 0; this.fireGain.connect(this.bus.ambience)
    this.clockGain = c.createGain(); this.clockGain.gain.value = 0; this.clockGain.connect(this.bus.ambience)
    const fireBed = this.loopNoise(2)
    const fl = c.createBiquadFilter(); fl.type = 'lowpass'; fl.frequency.value = 500
    const fg = c.createGain(); fg.gain.value = 0.25
    fireBed.connect(fl).connect(fg).connect(this.fireGain)
    this.timers.push(window.setInterval(() => this.crackle(), 140))
    this.timers.push(window.setInterval(() => this.tick(), 1000))
    this.music()
    this.setRoom(this.room)
    return c
  }
  private loopNoise(seconds: number) {
    const c = this.ctx!
    const b = c.createBuffer(1, c.sampleRate * seconds, c.sampleRate)
    const d = b.getChannelData(0)
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1
    const s = c.createBufferSource(); s.buffer = b; s.loop = true; s.start()
    this.nodes.push(s)
    return s
  }
  private burst(dest: AudioNode, dur: number, vol: number, freq: number, type: BiquadFilterType = 'bandpass', at = 0) {
    const c = this.ctx!
    const b = c.createBuffer(1, Math.max(1, Math.floor(c.sampleRate * dur)), c.sampleRate)
    const d = b.getChannelData(0)
    for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / d.length, 2)
    const s = c.createBufferSource(); s.buffer = b
    const f = c.createBiquadFilter(); f.type = type; f.frequency.value = freq
    const g = c.createGain(); g.gain.value = vol
    s.connect(f).connect(g).connect(dest)
    s.start(c.currentTime + at)
  }
  private tone(dest: AudioNode, freq: number, dur: number, vol: number, type: OscillatorType = 'sine', at = 0, slide?: number) {
    const c = this.ctx!
    const t = c.currentTime + at
    const o = c.createOscillator(), g = c.createGain()
    o.type = type; o.frequency.setValueAtTime(freq, t)
    if (slide) o.frequency.exponentialRampToValueAtTime(slide, t + dur)
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + dur)
    o.connect(g).connect(dest); o.start(t); o.stop(t + dur + 0.05)
  }
  private crackle() { if (this.enabled && this.ctx && this.fireGain.gain.value > 0.01 && Math.random() < 0.35) this.burst(this.fireGain, 0.03 + Math.random() * 0.04, 0.5, 1800 + Math.random() * 2500) }
  private tick() { if (this.enabled && this.ctx && this.clockGain.gain.value > 0.01) this.tone(this.clockGain, 1900, 0.05, 0.25, 'square') }
  /** Slow minor pads: an original, generative score. */
  private music() {
    const c = this.ctx!
    const chords = [[110, 130.81, 164.81], [98, 116.54, 146.83], [87.31, 110, 130.81], [82.41, 98, 123.47]]
    let i = 0
    const filter = c.createBiquadFilter(); filter.type = 'lowpass'; filter.frequency.value = 700; filter.connect(this.bus.music)
    const play = () => {
      if (!this.enabled) return
      const t = c.currentTime
      for (const f of chords[i % chords.length]!) for (const det of [-4, 4]) {
        const o = c.createOscillator(), g = c.createGain()
        o.type = 'sawtooth'; o.frequency.value = f; o.detune.value = det
        g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.025, t + 2.5); g.gain.linearRampToValueAtTime(0.0001, t + 8.5)
        o.connect(g).connect(filter); o.start(t); o.stop(t + 9)
      }
      i++
    }
    play()
    this.timers.push(window.setInterval(play, 8000))
  }

  setEnabled(on: boolean) {
    this.enabled = on
    if (on) this.ensure()
    if (this.ctx) on ? this.ctx.resume() : this.ctx.suspend()
  }
  setVolumes(v: Volumes) {
    this.vols = { ...v }
    if (!this.ctx) return
    for (const k of Object.keys(this.bus) as (keyof Volumes)[]) this.bus[k].gain.setTargetAtTime(v[k], this.ctx.currentTime, 0.1)
  }
  setRoom(room: RoomKey | 'outside') {
    this.room = room
    if (!this.ctx) return
    const t = this.ctx.currentTime
    const outside = room === 'outside', glass = room === 'r3'
    this.rainGain.gain.setTargetAtTime(outside ? 0.9 : glass ? 0.7 : 0.25, t, 0.4)
    this.rainFilter.frequency.setTargetAtTime(outside || glass ? 5000 : 1100, t, 0.4)
    this.fireGain.gain.setTargetAtTime(room === 'r2' ? 1 : room === 'hall' ? 0.08 : 0, t, 0.5)
    this.clockGain.gain.setTargetAtTime(room === 'r1' ? 1 : room === 'hall' ? 0.25 : 0, t, 0.5)
  }
  step() { if (this.enabled && this.ctx) this.burst(this.bus.sfx, 0.09, this.room === 'r3' ? 0.5 : 0.8, this.room === 'r4' ? 900 : 260, 'lowpass') }
  door() {
    if (!this.enabled || !this.ctx) return
    this.tone(this.bus.sfx, 180, 0.9, 0.05, 'sawtooth', 0, 240)
    this.tone(this.bus.sfx, 260, 0.6, 0.03, 'triangle', 0.15, 200)
    this.burst(this.bus.sfx, 0.25, 0.9, 120, 'lowpass', 0.75)
  }
  thunder(strength = 1) {
    if (!this.enabled || !this.ctx) return
    const delay = 0.4 + Math.random() * 1.4
    this.burst(this.bus.sfx, 2.8, 1.4 * strength, 140, 'lowpass', delay)
    this.burst(this.bus.sfx, 0.4, 0.8 * strength, 900, 'lowpass', delay)
  }
  whoosh() { if (this.enabled && this.ctx) this.burst(this.bus.sfx, 0.5, 0.5, 600, 'bandpass') }
  dispose() {
    this.timers.forEach((t) => clearInterval(t))
    this.nodes.forEach((n) => { try { n.stop() } catch { /* already stopped */ } })
    this.ctx?.close()
    this.ctx = null
  }
}
