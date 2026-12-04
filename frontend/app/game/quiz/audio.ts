// Brain Battle LIVE soundscape, synthesised with Web Audio (original, no audio files). Three buses:
// music (show theme), audience (applause, cheers, murmur) and effects. Silent until sound is turned on.
// There is no recorded or synthesised voice: all host lines are subtitles.
export interface Volumes { music: number; audience: number; sfx: number }
export type Cue = 'whoosh' | 'applause' | 'cheer' | 'press' | 'lock' | 'drum' | 'step' | 'sting' | 'select' | 'tick' | 'urgent'
  | 'correct' | 'wrong' | 'round' | 'fanfare' | 'timeup' | 'error'

export class QuizAudio {
  private ctx: AudioContext | null = null
  private out!: GainNode
  private bus!: Record<keyof Volumes, GainNode>
  private murmur!: GainNode
  private timers: number[] = []
  private nodes: AudioScheduledSourceNode[] = []
  private enabled = false
  private musicOn = true
  private vols: Volumes = { music: 0.4, audience: 0.6, sfx: 0.8 }
  private noise: AudioBuffer | null = null

  private ensure() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return this.ctx }
    const AC = window.AudioContext || (window as any).webkitAudioContext
    if (!AC) return null
    const c = this.ctx = new AC()
    this.out = c.createGain(); this.out.gain.value = 0.55; this.out.connect(c.destination)
    this.bus = { music: c.createGain(), audience: c.createGain(), sfx: c.createGain() }
    for (const k of Object.keys(this.bus) as (keyof Volumes)[]) { this.bus[k].gain.value = this.vols[k]; this.bus[k].connect(this.out) }
    this.noise = c.createBuffer(1, c.sampleRate * 2, c.sampleRate)
    const d = this.noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1
    const s = c.createBufferSource(); s.buffer = this.noise; s.loop = true
    const bp = c.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 700; bp.Q.value = 0.6
    this.murmur = c.createGain(); this.murmur.gain.value = 0.05
    s.connect(bp).connect(this.murmur).connect(this.bus.audience); s.start(); this.nodes.push(s)
    this.theme()
    return c
  }
  private burst(dest: AudioNode, dur: number, vol: number, freq: number, type: BiquadFilterType = 'bandpass', at = 0) {
    const c = this.ctx!
    const s = c.createBufferSource(); s.buffer = this.noise
    const f = c.createBiquadFilter(); f.type = type; f.frequency.value = freq
    const g = c.createGain(); const t = c.currentTime + at
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur)
    s.connect(f).connect(g).connect(dest); s.start(t, Math.random()); s.stop(t + dur + 0.05)
  }
  private tone(dest: AudioNode, freq: number, dur: number, vol: number, type: OscillatorType = 'sine', at = 0, slide?: number) {
    const c = this.ctx!
    const t = c.currentTime + at
    const o = c.createOscillator(), g = c.createGain()
    o.type = type; o.frequency.setValueAtTime(freq, t)
    if (slide) o.frequency.exponentialRampToValueAtTime(slide, t + dur)
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.015); g.gain.exponentialRampToValueAtTime(0.0001, t + dur)
    o.connect(g).connect(dest); o.start(t); o.stop(t + dur + 0.05)
  }
  /** An original, upbeat synth theme: bass pulse + arpeggio. */
  private theme() {
    const bars = [[220, 277.18, 329.63], [196, 246.94, 293.66], [174.61, 220, 261.63], [196, 246.94, 329.63]]
    let i = 0
    const play = () => {
      if (!this.enabled || !this.musicOn || !this.ctx) return
      const ch = bars[i % bars.length]!
      for (let n = 0; n < 8; n++) {
        this.tone(this.bus.music, ch[0]! / 2, 0.18, 0.06, 'square', n * 0.25)
        this.tone(this.bus.music, ch[n % 3]! * 2, 0.16, 0.025, 'sawtooth', n * 0.25 + 0.125)
      }
      i++
    }
    this.timers.push(window.setInterval(play, 2000))
  }
  setEnabled(on: boolean) {
    this.enabled = on
    if (on) this.ensure()
    if (this.ctx) on ? this.ctx.resume() : this.ctx.suspend()
  }
  setMusic(on: boolean) { this.musicOn = on }
  setVolumes(v: Volumes) {
    this.vols = { ...v }
    if (!this.ctx) return
    for (const k of Object.keys(this.bus) as (keyof Volumes)[]) this.bus[k].gain.setTargetAtTime(v[k], this.ctx.currentTime, 0.1)
  }
  /** Audience murmur level: 0 = hushed (while a question is open), 1 = buzzing. */
  setCrowd(level: number) { if (this.ctx) this.murmur.gain.setTargetAtTime(0.01 + level * 0.07, this.ctx.currentTime, 0.4) }
  play(cue: Cue) {
    if (!this.enabled || !this.ctx) return
    const s = this.bus.sfx, a = this.bus.audience
    switch (cue) {
      case 'applause': for (let k = 0; k < 40; k++) this.burst(a, 0.05, 0.35, 1800 + Math.random() * 2000, 'bandpass', k * 0.06 + Math.random() * 0.04); break
      case 'cheer': this.burst(a, 1.4, 0.4, 900, 'bandpass'); for (let k = 0; k < 16; k++) this.burst(a, 0.05, 0.3, 2200, 'bandpass', k * 0.07); break
      case 'whoosh': this.burst(s, 0.6, 0.5, 600, 'bandpass'); break
      case 'press': this.tone(s, 300, 0.08, 0.1, 'square'); this.burst(s, 0.05, 0.4, 200, 'lowpass'); break
      case 'select': this.tone(s, 660, 0.12, 0.08, 'triangle'); this.tone(s, 990, 0.1, 0.05, 'triangle', 0.06); break
      case 'lock': this.tone(s, 520, 0.2, 0.08, 'square'); this.tone(s, 780, 0.25, 0.06, 'square', 0.1); break
      case 'tick': this.tone(s, 1200, 0.04, 0.04, 'square'); break
      case 'urgent': this.tone(s, 1500, 0.08, 0.07, 'square'); this.tone(s, 1500, 0.08, 0.05, 'square', 0.12); break
      case 'drum': for (let k = 0; k < 12; k++) this.burst(s, 0.08, 0.35 + k * 0.04, 180, 'lowpass', k * 0.08); break
      case 'correct': [523, 659, 784].forEach((f, k) => this.tone(s, f, 0.3, 0.09, 'triangle', k * 0.09)); break
      case 'wrong': this.tone(s, 196, 0.45, 0.08, 'sawtooth', 0, 130); break
      case 'timeup': this.tone(s, 880, 0.5, 0.07, 'square', 0, 440); break
      case 'round': this.burst(s, 0.5, 0.4, 900, 'bandpass'); this.tone(s, 440, 0.3, 0.05, 'triangle', 0.15, 880); break
      case 'sting': [392, 523, 659, 784].forEach((f, k) => this.tone(s, f, 0.25, 0.07, 'sawtooth', k * 0.07)); break
      case 'fanfare': [523, 523, 659, 784, 1047].forEach((f, k) => this.tone(s, f, k === 4 ? 0.9 : 0.22, 0.09, 'triangle', [0, 0.15, 0.3, 0.45, 0.65][k])); break
      case 'step': this.burst(s, 0.07, 0.3, 300, 'lowpass'); break
      case 'error': this.tone(s, 220, 0.25, 0.06, 'sawtooth'); break
    }
  }
  dispose() {
    this.timers.forEach((t) => clearInterval(t))
    this.nodes.forEach((n) => { try { n.stop() } catch { /* stopped */ } })
    this.ctx?.close(); this.ctx = null
  }
}
