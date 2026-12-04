// Original game sounds, synthesised with the Web Audio API. Background music for the lobby and the classic boards
// is the recorded loop for that world (utils/musicLoop.ts, public/audio/music/).
// Muted by default; nothing plays until the player enables sound. Every event is also shown on screen,
// so sound is never needed to understand the game.
import { loopMusic } from '~/utils/musicLoop'

type Cue =
  | 'click' | 'hover' | 'evidence' | 'step' | 'tick' | 'tickUrgent' | 'correct' | 'wrong'
  | 'victory' | 'failure' | 'reveal' | 'select' | 'error'

type Ambient = 'mystery' | 'kitchen' | 'quiz' | 'lobby' | null

let ctx: AudioContext | null = null
let master: GainNode | null = null
let ambient: { stop: () => void; name: Ambient } | null = null
// The world the layout asks for, and how many game screens have taken the music over. A 2D/3D game plays its
// own track (and its own background sounds) through its engine, so the layout's copy must stay silent there;
// otherwise the same track plays twice, slightly out of step.
let requested: Ambient = null
let claims = 0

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

/** The world's recorded music loop, fading in under the game. */
function startAmbient(name: Exclude<Ambient, null>) {
  const a = audio()
  if (!a || !master) return null
  const loop = loopMusic(a, master, name)
  return { name, stop: () => loop.stop() }
}

export function useSfx() {
  const { settings } = useSettings()
  function play(cue: Cue) {
    if (!settings.value.sound || !import.meta.client) return
    try { CUES[cue]() } catch { /* audio is optional */ }
  }
  function apply() {
    if (!import.meta.client) return
    const want = claims === 0 && settings.value.sound && settings.value.music ? requested : null
    if (ambient?.name === want) return
    ambient?.stop()
    ambient = null
    if (want && !document.hidden) ambient = startAmbient(want)
  }
  /** The layout's background music for a world (null = silence). */
  function music(name: Ambient) { requested = name; apply() }
  /** A game screen takes the music over while it is open; call the returned function when it closes. */
  function claimMusic() {
    claims++; apply()
    let done = false
    return () => { if (done) return; done = true; claims = Math.max(0, claims - 1); apply() }
  }
  return { play, music, claimMusic }
}
