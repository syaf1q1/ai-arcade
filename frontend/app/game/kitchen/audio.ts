// Fridge Wars soundscape, synthesised with Web Audio (no audio files to license). Three buses: music,
// ambience (restaurant murmur, kitchen hum) and effects. Silent until the player turns sound on; every
// cue also has an on-screen equivalent, so nothing depends on hearing it.
export interface Volumes { music: number; ambience: number; sfx: number }
export type Cue = 'drop' | 'lift' | 'step' | 'plate' | 'sizzle' | 'chop' | 'scan' | 'whoosh' | 'bowl' | 'boil'
  | 'suspense' | 'reveal' | 'victory' | 'fail' | 'bell' | 'click' | 'error'

export class KitchenAudio {
  private ctx: AudioContext | null = null
  private out!: GainNode
  private bus!: Record<keyof Volumes, GainNode>
  private kitchenGain!: GainNode
  private sizzleGain!: GainNode
  private timers: number[] = []
  private nodes: AudioScheduledSourceNode[] = []
  private enabled = false
  private musicOn = true
  private vols: Volumes = { music: 0.4, ambience: 0.6, sfx: 0.8 }

  private ensure() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return this.ctx }
    const AC = window.AudioContext || (window as any).webkitAudioContext
    if (!AC) return null
    const c = this.ctx = new AC()
    this.out = c.createGain(); this.out.gain.value = 0.55; this.out.connect(c.destination)
    this.bus = { music: c.createGain(), ambience: c.createGain(), sfx: c.createGain() }
    for (const k of Object.keys(this.bus) as (keyof Volumes)[]) { this.bus[k].gain.value = this.vols[k]; this.bus[k].connect(this.out) }
    // dining-room murmur: band-limited noise with a slow wobble
    const room = this.loopNoise(3)
    const bp = c.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 520; bp.Q.value = 0.7
    const rg = c.createGain(); rg.gain.value = 0.12
    const lfo = c.createOscillator(), lg = c.createGain(); lfo.frequency.value = 0.3; lg.gain.value = 0.05
    lfo.connect(lg).connect(rg.gain); lfo.start(); this.nodes.push(lfo)
    room.connect(bp).connect(rg).connect(this.bus.ambience)
    // kitchen hum (extractor fan), louder while the crew works
    const hum = this.loopNoise(2)
    const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 220
    this.kitchenGain = c.createGain(); this.kitchenGain.gain.value = 0.08
    hum.connect(lp).connect(this.kitchenGain).connect(this.bus.ambience)
    // sizzle bed: bright crackly noise, on only while Ray cooks
    const sz = this.loopNoise(2)
    const hp = c.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 3000
    this.sizzleGain = c.createGain(); this.sizzleGain.gain.value = 0
    sz.connect(hp).connect(this.sizzleGain).connect(this.bus.sfx)
    // occasional cutlery clinks in the dining room
    this.timers.push(window.setInterval(() => { if (this.enabled && Math.random() < 0.3) this.tone(this.bus.ambience, 2400 + Math.random() * 1800, 0.12, 0.03, 'sine') }, 1700))
    this.music()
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
  /** A light, bouncy original loop (major-key plucks over a walking bass). */
  private music() {
    const c = this.ctx!
    const bars = [[261.63, 329.63, 392], [220, 261.63, 329.63], [174.61, 220, 261.63], [196, 246.94, 293.66]]
    let i = 0
    const play = () => {
      if (!this.enabled || !this.musicOn) return
      const chord = bars[i % bars.length]!
      for (let n = 0; n < 8; n++) this.tone(this.bus.music, chord[n % 3]! * (n % 4 === 3 ? 2 : 1), 0.22, 0.035, 'triangle', n * 0.25)
      this.tone(this.bus.music, chord[0]! / 2, 0.9, 0.05, 'sine', 0); this.tone(this.bus.music, chord[1]! / 2, 0.9, 0.04, 'sine', 1)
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
  /** Busy kitchen sounds while a stage is running; quiet otherwise. */
  setKitchen(stage: 'idle' | 'busy' | 'cooking') {
    if (!this.ctx) return
    const t = this.ctx.currentTime
    this.kitchenGain.gain.setTargetAtTime(stage === 'idle' ? 0.08 : 0.2, t, 0.5)
    this.sizzleGain.gain.setTargetAtTime(stage === 'cooking' ? 0.05 : 0, t, 0.4)
  }
  play(cue: Cue) {
    if (!this.enabled || !this.ctx) return
    const s = this.bus.sfx
    switch (cue) {
      case 'drop': this.tone(s, 520, 0.12, 0.12, 'sine', 0, 220); this.burst(s, 0.06, 0.4, 1800); break
      case 'lift': this.tone(s, 380, 0.15, 0.05, 'sine', 0, 720); break
      case 'step': this.burst(s, 0.08, 0.5, 300, 'lowpass'); break
      case 'plate': this.tone(s, 1320, 0.5, 0.08, 'sine'); this.tone(s, 1980, 0.35, 0.04, 'sine', 0.01); break
      case 'bowl': this.tone(s, 880, 0.6, 0.07, 'sine'); this.tone(s, 1175, 0.4, 0.03, 'sine'); break
      case 'sizzle': this.burst(s, 1.2, 0.35, 5000, 'highpass'); break
      case 'chop': for (let k = 0; k < 4; k++) this.burst(s, 0.04, 0.6, 1400, 'bandpass', k * 0.16); break
      case 'boil': for (let k = 0; k < 6; k++) this.tone(s, 200 + Math.random() * 200, 0.08, 0.04, 'sine', k * 0.12, 500); break
      case 'scan': this.tone(s, 600, 0.8, 0.05, 'sine', 0, 1400); this.tone(s, 1400, 0.5, 0.03, 'square', 0.8, 600); break
      case 'whoosh': this.burst(s, 0.5, 0.5, 700, 'bandpass'); break
      case 'suspense': for (let k = 0; k < 8; k++) this.burst(s, 0.07, 0.6 + k * 0.05, 160, 'lowpass', k * 0.12); break
      case 'reveal': this.burst(s, 0.3, 0.8, 150, 'lowpass'); this.tone(s, 523, 0.5, 0.08, 'triangle', 0.05); break
      case 'victory': [523, 659, 784, 1047].forEach((f, k) => this.tone(s, f, 0.35, 0.09, 'triangle', k * 0.12)); break
      case 'fail': [392, 330, 262].forEach((f, k) => this.tone(s, f, 0.4, 0.07, 'triangle', k * 0.18)); break
      case 'bell': this.tone(s, 1760, 0.9, 0.08, 'sine'); this.tone(s, 2637, 0.6, 0.03, 'sine'); break
      case 'click': this.tone(s, 900, 0.05, 0.04, 'square'); break
      case 'error': this.tone(s, 220, 0.25, 0.06, 'sawtooth'); break
    }
  }
  dispose() {
    this.timers.forEach((t) => clearInterval(t))
    this.nodes.forEach((n) => { try { n.stop() } catch { /* already stopped */ } })
    this.ctx?.close()
    this.ctx = null
  }
}
