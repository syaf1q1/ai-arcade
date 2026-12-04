// Background music: the recorded loops in public/audio/music/ (OGG), played through Web Audio so they loop
// without a gap and go through each game's own music volume. Each track is downloaded and decoded once per
// audio context. If a file cannot load, the game simply stays without music; nothing else depends on it.
export const MUSIC = {
  lobby: '/audio/music/arcade_menu_bgm.ogg',
  mystery: '/audio/music/midnight_mansion_bgm.ogg',
  kitchen: '/audio/music/fridge_wars_bgm.ogg',
  quiz: '/audio/music/quiz_showdown_bgm.ogg',
} as const
export type MusicWorld = keyof typeof MUSIC

// The tracks were mixed at different loudness (RMS 0.13 to 0.24); these bring them to the same level.
const LEVEL: Record<MusicWorld, number> = { lobby: 0.55, mystery: 0.73, kitchen: 1, quiz: 1 }

const cache = new WeakMap<BaseAudioContext, Map<string, Promise<AudioBuffer | null>>>()
function load(ctx: BaseAudioContext, url: string) {
  let byUrl = cache.get(ctx)
  if (!byUrl) cache.set(ctx, (byUrl = new Map()))
  let p = byUrl.get(url)
  if (!p) {
    p = fetch(url)
      .then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(`HTTP ${r.status}`))))
      .then((b) => ctx.decodeAudioData(b))
      .catch((e) => { console.warn('[music] could not load', url, e); return null })
    byUrl.set(url, p)
  }
  return p
}

export interface MusicLoop {
  /** Fade the loop in or out (it keeps its place, so turning music back on carries on). */
  setOn(on: boolean): void
  /** Fade out and release the loop. */
  stop(): void
}

/** Loop a world's track into `dest`. `gain` scales the balanced level (1 = the shared default). */
export function loopMusic(ctx: AudioContext, dest: AudioNode, world: MusicWorld, opts: { gain?: number; on?: boolean; fadeIn?: number } = {}): MusicLoop {
  const level = LEVEL[world] * (opts.gain ?? 1)
  const fade = opts.fadeIn ?? 1.5
  const out = ctx.createGain()
  out.gain.value = 0
  out.connect(dest)
  let on = opts.on ?? true
  let src: AudioBufferSourceNode | null = null
  let stopped = false
  const ramp = (to: number, secs: number) => {
    const t = ctx.currentTime
    out.gain.cancelScheduledValues(t)
    out.gain.setValueAtTime(out.gain.value, t)
    out.gain.linearRampToValueAtTime(to, t + secs)
  }
  load(ctx, MUSIC[world]).then((buf) => {
    if (!buf || stopped) return
    src = ctx.createBufferSource()
    src.buffer = buf
    src.loop = true
    src.connect(out)
    src.start()
    if (on) ramp(level, fade)
  })
  return {
    setOn(v: boolean) { on = v; if (src) ramp(v ? level : 0, v ? 1 : 0.6) },
    stop() {
      stopped = true
      ramp(0, 0.8)
      const s = src
      setTimeout(() => { try { s?.stop() } catch { /* already stopped */ } out.disconnect() }, 900)
    },
  }
}
