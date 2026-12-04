// Original game sounds, synthesised with the Web Audio API (no audio files, nothing to license).
// Muted by default; nothing plays until the player enables sound. Every event is also shown on screen,
// so sound is never needed to understand the game.
type Cue =
  | 'click' | 'hover' | 'evidence' | 'step' | 'tick' | 'tickUrgent' | 'correct' | 'wrong'
  | 'victory' | 'failure' | 'reveal' | 'select' | 'error'

type Ambient = 'mystery' | 'kitchen' | 'quiz' | 'lobby' | null

let ctx: AudioContext | null = null
let master: GainNode | null = null
let ambient: { stop: () => void; name: Ambient } | null = null

function audio() {
  if (!import.meta.client) return null
  if (!ctx) {
    const AC = window.AudioContext || (window as any).webkitAudioContext
    if (!AC) return null
    ctx = new AC()
    master = ctx.createGain()
    master.gain.value = 0.5
    master.connect(ctx.destination)
  }
  if (ctx.state === 'suspended') ctx.resume()
  return ctx
}

function tone(freq: number, start: number, dur: number, type: OscillatorType = 'sine', vol = 0.2, slideTo?: number) {
  const a = audio()
  if (!a || !master) return
  const t = a.currentTime + start
  const o = a.createOscillator()
  const g = a.createGain()
  o.type = type
  o.frequency.setValueAtTime(freq, t)
  if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t + dur)
  g.gain.setValueAtTime(0.0001, t)
  g.gain.exponentialRampToValueAtTime(vol, t + 0.012)
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur)
  o.connect(g).connect(master)
  o.start(t)
  o.stop(t + dur + 0.05)
}

function noise(start: number, dur: number, vol = 0.08, filterFreq = 2000) {
  const a = audio()
  if (!a || !master) return
  const buf = a.createBuffer(1, Math.max(1, Math.floor(a.sampleRate * dur)), a.sampleRate)
  const d = buf.getChannelData(0)
  for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length)
  const src = a.createBufferSource()
  src.buffer = buf
  const f = a.createBiquadFilter()
  f.type = 'bandpass'
  f.frequency.value = filterFreq
  const g = a.createGain()
  g.gain.value = vol
  src.connect(f).connect(g).connect(master)
  src.start(a.currentTime + start)
}

const CUES: Record<Cue, () => void> = {
  click: () => tone(660, 0, 0.06, 'triangle', 0.12),
  hover: () => tone(1200, 0, 0.03, 'sine', 0.03),
  select: () => { tone(520, 0, 0.07, 'triangle', 0.12); tone(780, 0.05, 0.08, 'triangle', 0.1) },
  evidence: () => { [523, 659, 784, 1046].forEach((f, i) => tone(f, i * 0.07, 0.35, 'sine', 0.12)); noise(0, 0.25, 0.03, 6000) },
  step: () => { noise(0, 0.18, 0.06, 900); tone(330, 0.02, 0.12, 'triangle', 0.06) },
  tick: () => tone(900, 0, 0.04, 'square', 0.04),
  tickUrgent: () => tone(1250, 0, 0.07, 'square', 0.08),
  correct: () => { tone(660, 0, 0.12, 'triangle', 0.16); tone(990, 0.1, 0.25, 'triangle', 0.16) },
  wrong: () => tone(220, 0, 0.35, 'sawtooth', 0.08, 140),
  reveal: () => { noise(0, 0.6, 0.05, 3000); tone(392, 0.1, 0.5, 'sine', 0.1, 784) },
  victory: () => [523, 659, 784, 1046, 1318].forEach((f, i) => tone(f, i * 0.11, 0.5, 'triangle', 0.14)),
  failure: () => [392, 330, 262, 196].forEach((f, i) => tone(f, i * 0.16, 0.5, 'sine', 0.12)),
  error: () => { tone(300, 0, 0.1, 'square', 0.06); tone(240, 0.1, 0.16, 'square', 0.06) },
}

/** Soft generated loops: a low drone with slow movement, quiet enough to sit under the game. */
function startAmbient(name: Exclude<Ambient, null>) {
  const a = audio()
  if (!a || !master) return null
  const out = a.createGain()
  out.gain.value = 0
  out.gain.linearRampToValueAtTime(0.06, a.currentTime + 2)
  out.connect(master)
  const notes = { mystery: [55, 82.4, 110], kitchen: [98, 146.8, 196], quiz: [73.4, 110, 146.8], lobby: [65.4, 98, 130.8] }[name]
  const oscs = notes.map((f, i) => {
    const o = a.createOscillator()
    o.type = i === 0 ? 'sine' : 'triangle'
    o.frequency.value = f
    const lfo = a.createOscillator()
    const lg = a.createGain()
    lfo.frequency.value = 0.07 + i * 0.05
    lg.gain.value = f * 0.01
    lfo.connect(lg).connect(o.frequency)
    const g = a.createGain()
    g.gain.value = 0.33 / (i + 1)
    o.connect(g).connect(out)
    o.start(); lfo.start()
    return [o, lfo]
  }).flat()
  return {
    name,
    stop: () => {
      const t = a.currentTime
      out.gain.cancelScheduledValues(t)
      out.gain.setValueAtTime(out.gain.value, t)
      out.gain.linearRampToValueAtTime(0, t + 0.8)
      setTimeout(() => oscs.forEach((o) => { try { o.stop() } catch { /* already */ } }), 900)
    },
  }
}

export function useSfx() {
  const { settings } = useSettings()
  function play(cue: Cue) {
    if (!settings.value.sound || !import.meta.client) return
    try { CUES[cue]() } catch { /* audio is optional */ }
  }
  function music(name: Ambient) {
    if (!import.meta.client) return
    const want = settings.value.sound && settings.value.music ? name : null
    if (ambient?.name === want) return
    ambient?.stop()
    ambient = null
    if (want && !document.hidden) ambient = startAmbient(want)
  }
  return { play, music }
}
