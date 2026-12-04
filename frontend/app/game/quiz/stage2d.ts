// QuizStage2D: Brain Battle LIVE as a flat cartoon stage (public/art/quiz/). Plain DOM + CSS, no WebGL,
// so it runs smoothly on any device. The art is one background (stage.webp, 1920×1080, podiums painted in)
// and one picture per character pose (512×768, transparent). Each character stands behind a painted podium:
// its layer is clipped at the podium's top edge (with a notch for the red button), so no cut-out files are needed.
// Like the 3D studio it holds no rules and never sees an answer key: Game.vue tells it what the server said.
import './stage2d.css'
import type { Who } from './cast'
import type { PodiumState, Result, ShowStage, StageHandlers } from './stage'

export const ART_DIR = '/art/quiz/'
type Actor = Who | 'host'
type Pose = 'idle' | 'talking' | 'thinking' | 'happy' | 'sad' | 'presenting'
type Mood = 'idle' | 'thinking' | 'happy' | 'sad' | 'celebrate'
const WHO: Who[] = ['player', 'rookie', 'professor', 'joker']
const ACTORS: Actor[] = ['host', ...WHO]
export const ART_FILE: Record<Actor, string> = { player: 'you', rookie: 'riko', professor: 'vega', joker: 'jax', host: 'lumi' }
export const ART_POSES: Record<Actor, Pose[]> = {
  player: ['idle', 'talking', 'thinking', 'happy', 'sad'], rookie: ['idle', 'talking', 'thinking', 'happy', 'sad'],
  professor: ['idle', 'talking', 'thinking', 'happy', 'sad'], joker: ['idle', 'talking', 'thinking', 'happy', 'sad'],
  host: ['idle', 'talking', 'presenting', 'happy', 'sad'],
}
/** Podium colours in the painted stage: blue, yellow, red, green (left to right) and the host's blue desk. */
export const PODIUM_COLOR: Record<Who, string> = { player: '#2f7dfa', professor: '#f5b70b', rookie: '#ef4444', joker: '#22c55e' }

// Positions in stage pixels (1920×1080), measured on stage.png.
// x: where the character stands · cut: back edge of the podium top · button: the red button (left, right, top)
// plate: the lit strip on the podium front (centre x, centre y, width) · scale: picture size · waist: picture y hidden by the podium
interface Slot { x: number; cut: number; button: [number, number, number]; plate?: [number, number, number]; scale: number; waist: number }
const SLOT: Record<Actor, Slot> = {
  player: { x: 349, cut: 536, button: [316, 396, 511], plate: [384, 577, 150], scale: 0.305, waist: 1000 },
  professor: { x: 640, cut: 529, button: [606, 674, 502], plate: [670, 566, 140], scale: 0.29, waist: 1000 },
  rookie: { x: 1289, cut: 529, button: [1248, 1318, 502], plate: [1256, 566, 140], scale: 0.29, waist: 1000 },
  joker: { x: 1580, cut: 536, button: [1533, 1607, 514], plate: [1545, 577, 150], scale: 0.305, waist: 1000 },
  host: { x: 963, cut: 430, button: [925, 999, 405], scale: 0.29, waist: 980 },
}
const CAP_Y = 529   // highest contestant podium top: the page keeps its panels below this line when it can
const W = 1920, H = 1080, ART_W = 1024, ART_H = 1536

interface Tween { t: number; d: number; fn: (u: number) => void; end?: () => void }
interface Person { el: HTMLElement; poses: Partial<Record<Pose, HTMLImageElement>>; mood: Mood; pose: Pose }
interface Plate { el: HTMLElement; name: HTMLElement; score: HTMLElement; value: number; state: PodiumState }
const ease = (u: number) => u * u * (3 - 2 * u)

export class QuizStage2D implements ShowStage {
  private root: HTMLDivElement
  private stage: HTMLDivElement
  private screenTop!: HTMLElement
  private screenMid!: HTMLElement
  private dimEl!: HTMLElement
  private goldEl!: HTMLElement
  private flashEl!: HTMLElement
  private confettiEl!: HTMLElement
  private people = {} as Record<Actor, Person>
  private plates = {} as Record<Who, Plate>
  private beams = {} as Record<Who, HTMLElement>
  private glows = {} as Record<Who, HTMLElement>
  private on_: Partial<StageHandlers> = {}
  private tweens: Tween[] = []
  private cine = 0
  private raf = 0
  private last = 0
  private running = false
  private reduced: boolean
  private talking: Actor | null = null
  private hostPose: Pose = 'idle'
  private ro: ResizeObserver | null = null

  constructor(private host: HTMLElement, opts: { reducedMotion: boolean }) {
    this.reduced = opts.reducedMotion
    this.root = document.createElement('div')
    this.root.className = 'q2'
    this.stage = document.createElement('div')
    this.stage.className = 'q2-stage'
    this.root.appendChild(this.stage)
    this.host.appendChild(this.root)
    this.root.classList.toggle('reduced', this.reduced)
  }
  on<K extends keyof StageHandlers>(k: K, fn: StageHandlers[K]) { this.on_[k] = fn }
  private emit<K extends keyof StageHandlers>(k: K, ...a: Parameters<StageHandlers[K]>) { (this.on_[k] as any)?.(...a) }

  /** Loads every picture first; rejects if any is missing so the page can fall back to another view. */
  async init(names: Record<Who, string>) {
    const load = (src: string, cls: string) => new Promise<HTMLImageElement>((res, rej) => {
      const img = new Image()
      img.className = cls; img.alt = ''; img.draggable = false; img.decoding = 'async'
      img.onload = () => res(img); img.onerror = () => rej(new Error(`Missing picture: ${src}`))
      img.src = src
    })
    const bg = load(`${ART_DIR}stage.webp`, 'q2-bg')
    const poses = ACTORS.flatMap((a) => ART_POSES[a].map((p) => load(`${ART_DIR}${ART_FILE[a]}_${p}.webp`, 'q2-pose').then((img) => ({ a, p, img }))))
    const [bgImg, list] = await Promise.all([bg, Promise.all(poses)])
    await Promise.all([bgImg, ...list.map((x) => x.img)].map((i) => i.decode?.().catch(() => {})))

    const div = (cls: string, parent: HTMLElement = this.stage) => { const d = document.createElement('div'); d.className = cls; parent.appendChild(d); return d }
    this.stage.appendChild(bgImg)
    // the LED wall's own text, behind the host
    const screen = div('q2-screen')
    this.screenTop = div('q2-screen-top', screen); this.screenMid = div('q2-screen-mid', screen)
    for (const w of WHO) {
      const s = SLOT[w]
      const b = div('q2-beam'); b.style.left = `${s.x - 150}px`; b.style.height = `${s.cut + 40}px`; this.beams[w] = b
    }
    for (const a of ACTORS) {
      const s = SLOT[a]
      const slot = div(`q2-slot q2-${a}`)
      slot.style.clipPath = clipAbove(s.cut, s.button)
      if (a !== 'host') { const g = div('q2-glow', slot); g.style.left = `${s.x - 170}px`; g.style.top = `${s.cut - 330}px`; this.glows[a] = g }
      const who = div('q2-who', slot)
      const w = ART_W * s.scale, h = ART_H * s.scale
      Object.assign(who.style, { left: `${s.x - w / 2}px`, top: `${s.cut - s.waist * s.scale}px`, width: `${w}px`, height: `${h}px`, animationDelay: `${-(ACTORS.indexOf(a) * 0.73)}s` })
      const person: Person = { el: who, poses: {}, mood: 'idle', pose: 'idle' }
      for (const x of list.filter((x) => x.a === a)) { x.img.dataset.pose = x.p; who.appendChild(x.img); person.poses[x.p] = x.img }
      this.people[a] = person
    }
    for (const w of WHO) {
      const [px, py, pw] = SLOT[w].plate!
      const p = div('q2-plate'); Object.assign(p.style, { left: `${px - pw / 2}px`, top: `${py - 24}px`, width: `${pw}px` })
      p.style.setProperty('--c', PODIUM_COLOR[w])
      const name = div('q2-name', p), score = div('q2-score', p)
      this.plates[w] = { el: p, name, score, value: 0, state: 'idle' }
    }
    this.flashEl = div('q2-flash')
    const [bl, br, bt] = SLOT.player.button
    Object.assign(this.flashEl.style, { left: `${bl - 20}px`, top: `${bt - 20}px`, width: `${br - bl + 40}px`, height: `${SLOT.player.cut - bt + 40}px` })
    this.goldEl = div('q2-gold')
    this.dimEl = div('q2-dim')
    this.confettiEl = div('q2-confetti')
    for (const w of WHO) this.setPodium(w, { name: names[w], score: 0, state: 'idle' })
    for (const a of ACTORS) this.show(a)

    this.ro = new ResizeObserver(() => this.layout())
    this.ro.observe(this.host)
    this.layout()
    this.running = true
    this.last = performance.now()
    this.raf = requestAnimationFrame(this.loop)
  }

  /** Scale the 1920×1080 stage to the page: fill it, but always keep all four podiums in view. */
  private layout() {
    const cw = this.host.clientWidth || innerWidth, ch = this.host.clientHeight || innerHeight
    const s = Math.min(Math.max(cw / W, ch / H), cw / 1500)
    const left = (cw - W * s) / 2
    const top = H * s > ch ? -Math.min(H * s - ch, 100 * s) : 0          // crop a little of the lighting rig first
    this.stage.style.transform = `translate(${left}px, ${top}px) scale(${s})`
    const page = this.host.parentElement
    if (!page) return
    page.style.setProperty('--q2-cap', `${Math.round(top + CAP_Y * s)}px`)
    page.style.setProperty('--q2-bub-x', `${Math.round(left + 1085 * s)}px`)
    page.style.setProperty('--q2-bub-y', `${Math.round(top + 170 * s)}px`)
    page.style.setProperty('--q2-bottom', `${Math.round(top + H * s)}px`)
  }

  // ── animation clock (stops while paused) ──
  private loop = (now: number) => {
    if (!this.running) return
    this.raf = requestAnimationFrame(this.loop)
    const dt = Math.min((now - this.last) / 1000, 0.05); this.last = now
    for (const tw of [...this.tweens]) {
      tw.t += dt
      const u = Math.min(1, tw.t / tw.d)
      tw.fn(u)
      if (u >= 1) { const i = this.tweens.indexOf(tw); if (i >= 0) this.tweens.splice(i, 1); tw.end?.() }
    }
  }
  private anim(d: number, fn: (u: number) => void) {
    if (this.reduced) d = Math.min(d, 0.05)
    return new Promise<void>((res) => this.tweens.push({ t: 0, d: Math.max(0.001, d), fn, end: res }))
  }
  private wait(d: number) { return this.anim(d, () => {}) }
  private sound(c: string) { this.emit('sound', c) }

  // ── people ──
  private show(a: Actor) {
    const p = this.people[a]; if (!p) return
    let pose: Pose
    if (a === 'host') pose = this.hostPose === 'idle' && this.talking === 'host' ? 'talking' : this.hostPose
    else pose = p.mood === 'thinking' ? 'thinking' : p.mood === 'happy' || p.mood === 'celebrate' ? 'happy' : p.mood === 'sad' ? 'sad' : this.talking === a ? 'talking' : 'idle'
    if (!p.poses[pose]) pose = 'idle'
    if (pose !== p.pose) {
      p.el.classList.remove('swap'); void p.el.offsetWidth; p.el.classList.add('swap')   // a small squash on every change
    }
    p.pose = pose
    for (const [k, img] of Object.entries(p.poses)) img!.classList.toggle('on', k === pose)
    p.el.dataset.mood = a === 'host' ? pose : p.mood
  }
  private setMood(w: Who, m: Mood) { this.people[w].mood = m; this.show(w) }
  private setHost(p: Pose) { this.hostPose = p; this.show('host') }
  setTalking(who: Actor | null) {
    const prev = this.talking
    this.talking = who
    if (prev) this.show(prev)
    if (who) this.show(who)
  }
  thinking(on: boolean) { for (const w of WHO) this.setMood(w, on ? 'thinking' : 'idle') }

  // ── podiums ──
  setPodium(who: Who, o: { score?: number; state?: PodiumState; name?: string }) {
    const p = this.plates[who]; if (!p) return
    if (o.name !== undefined) p.name.textContent = o.name
    if (o.score !== undefined) { p.value = o.score; p.score.textContent = String(o.score) }
    if (o.state) {
      p.state = o.state
      p.el.dataset.state = o.state
      this.glows[who].dataset.state = o.state
      this.beams[who].classList.toggle('on', o.state === 'spotlight' || o.state === 'winner')
      this.beams[who].dataset.state = o.state
    }
  }
  private countScores(to: Record<Who, number>, d = 1.2) {
    const from = Object.fromEntries(WHO.map((w) => [w, this.plates[w].value])) as Record<Who, number>
    if (WHO.every((w) => from[w] === to[w])) return Promise.resolve()
    for (const w of WHO) if (from[w] !== to[w]) this.plates[w].el.classList.add('counting')
    return this.anim(d, (u) => { for (const w of WHO) if (from[w] !== to[w]) this.setPodium(w, { score: Math.round(from[w] + (to[w] - from[w]) * ease(u)) }) })
      .then(() => { for (const w of WHO) { this.setPodium(w, { score: to[w] }); this.plates[w].el.classList.remove('counting') } })
  }
  setScreen(top: string, mid: string, _bottom: string) {
    if (!this.screenTop) return
    this.screenTop.textContent = top
    this.screenMid.textContent = mid
  }
  private dim(v: number, d = 0.5) {
    const from = Number(this.dimEl.style.opacity || 0)
    return this.anim(d, (u) => { this.dimEl.style.opacity = String(from + (v - from) * u) })
  }

  // ── the show ──
  /** Lights up, a sweep of the spotlights, the title. */
  async playOpening() {
    const tok = ++this.cine
    const live = () => tok === this.cine
    this.dimEl.classList.add('black'); this.dimEl.style.opacity = '1'
    this.emit('intro', 'outside')
    await this.wait(0.6); if (!live()) return
    this.sound('whoosh')
    this.emit('intro', 'inside'); this.sound('applause')
    await this.dim(0, 1.2); if (!live()) return
    this.dimEl.classList.remove('black')
    this.root.classList.add('sweep')
    this.emit('intro', 'podiums')
    await this.wait(1.6); if (!live()) return
    this.root.classList.remove('sweep')
    this.emit('intro', 'title')
    this.sound('sting')
    await this.wait(2.2); if (!live()) return
    this.emit('intro', 'done')
  }
  /** Lumi introduces each contestant under a spotlight. */
  async introduceContestants() {
    const tok = ++this.cine
    const live = () => tok === this.cine
    this.setHost('presenting'); this.setTalking('host')
    this.emit('intro', 'host', 'host')
    await this.wait(1.6); if (!live()) return
    for (const who of WHO) {
      this.setPodium(who, { state: 'spotlight' })
      this.setMood(who, 'happy')
      this.emit('intro', who, who)
      this.sound('cheer')
      await this.wait(2.2); if (!live()) return
      this.setPodium(who, { state: 'idle' })
      this.setMood(who, 'idle')
    }
    this.setHost('presenting')
    this.emit('intro', 'welcome', 'host')
    await this.wait(3.6); if (!live()) return
    this.setHost('idle'); this.setTalking(null)
    this.emit('intro', 'done')
  }
  /** End any cinematic now. */
  skip() {
    this.cine++
    const list = this.tweens; this.tweens = []
    for (const t of list) { t.fn(1); t.end?.() }
    this.dimEl.classList.remove('black'); this.dimEl.style.opacity = '0'
    this.root.classList.remove('sweep')
    for (const w of WHO) { if (this.plates[w].state === 'spotlight') this.setPodium(w, { state: 'idle' }); this.setMood(w, 'idle') }
    this.setHost('idle'); this.setTalking(null)
    this.emit('intro', 'done')
  }
  /** The player's button goes down. */
  async press(who: Who) {
    if (who !== 'player') return
    this.sound('press')
    this.flashEl.classList.remove('on'); void this.flashEl.offsetWidth; this.flashEl.classList.add('on')
    this.people.player.el.classList.remove('nod'); void this.people.player.el.offsetWidth; this.people.player.el.classList.add('nod')
    await this.wait(0.3)
  }
  /** The round is already decided on the server: lights down, Lumi, then each podium shows the server's result. */
  async reveal(results: Record<Who, Result>, scores: Record<Who, number>, beforeReveal?: () => void) {
    const tok = ++this.cine
    this.thinking(false)
    for (const w of WHO) this.setPodium(w, { state: 'locked' })
    this.sound('lock')
    await this.dim(0.55, 0.6)
    this.sound('drum')
    this.setHost('presenting'); this.setTalking('host')
    await this.wait(1.3)
    if (tok !== this.cine) return
    beforeReveal?.()
    await this.dim(0, 0.4)
    this.setHost('idle'); this.setTalking(null)
    for (const w of WHO) { this.setPodium(w, { state: results[w] }); this.setMood(w, results[w] === 'correct' ? 'happy' : 'sad') }
    const right = WHO.filter((w) => results[w] === 'correct').length
    this.sound(right ? 'applause' : 'sting')
    this.setHost(right ? 'happy' : 'sad')
    await this.countScores(scores, 1.3)
  }
  /** Back to neutral for the next question. */
  resetRound() {
    this.cine++
    this.dimEl.style.opacity = '0'
    for (const w of WHO) { this.setPodium(w, { state: 'idle' }); this.setMood(w, 'idle') }
    this.setHost('idle')
  }
  /** Final ceremony. `winners` comes from the server's final scores (several on a tie). */
  async final(winners: Who[], scores: Record<Who, number>) {
    const tok = ++this.cine
    this.thinking(false)
    for (const w of WHO) this.setPodium(w, { score: scores[w], state: winners.includes(w) ? 'winner' : 'idle' })
    this.setHost('presenting'); this.setTalking('host')
    this.sound('drum')
    await this.dim(0.4, 0.5); if (tok !== this.cine) return
    await this.wait(1.0); if (tok !== this.cine) return
    this.root.classList.add('gold')
    await this.dim(0, 0.5); if (tok !== this.cine) return
    this.sound('applause')
    for (const w of WHO) this.setMood(w, winners.includes(w) ? 'celebrate' : 'sad')
    this.setHost('happy'); this.setTalking(null)
    if (winners.includes('player') && !this.reduced) this.confetti()
    await this.wait(1.4)
  }
  private confetti() {
    if (this.confettiEl.childElementCount) return
    const colors = ['#facc15', '#a855f7', '#22d3ee', '#ec4899', '#22c55e', '#ffffff']
    for (let i = 0; i < 90; i++) {
      const c = document.createElement('i')
      Object.assign(c.style, {
        left: `${Math.random() * W}px`, background: colors[i % colors.length],
        animationDuration: `${2.6 + Math.random() * 2.4}s`, animationDelay: `${-Math.random() * 4}s`,
        transform: `rotate(${Math.random() * 360}deg)`,
      })
      this.confettiEl.appendChild(c)
    }
  }
  /** A fresh show: everyone back in place, scores zero. */
  newShow(names?: Partial<Record<Who, string>>) {
    this.cine++
    this.tweens = []
    this.root.classList.remove('gold', 'sweep')
    this.confettiEl?.replaceChildren()
    if (this.dimEl) { this.dimEl.classList.remove('black'); this.dimEl.style.opacity = '0' }
    for (const w of WHO) { this.setPodium(w, { score: 0, state: 'idle', name: names?.[w] }); if (this.people[w]) this.setMood(w, 'idle') }
    if (this.people.host) { this.setHost('idle'); this.setTalking(null) }
  }
  pause() { this.running = false; cancelAnimationFrame(this.raf); this.root.classList.add('paused') }
  resume() {
    this.root.classList.remove('paused')
    if (this.running) return
    this.running = true; this.last = performance.now(); this.raf = requestAnimationFrame(this.loop)
  }
  setOptions(o: { reducedMotion?: boolean }) {
    if (o.reducedMotion === undefined) return
    this.reduced = o.reducedMotion
    this.root.classList.toggle('reduced', this.reduced)
    if (this.reduced) this.confettiEl?.replaceChildren()
  }
  dispose() {
    this.running = false
    cancelAnimationFrame(this.raf)
    this.ro?.disconnect()
    this.tweens = []
    this.root.remove()
  }
}

/** Everything above the podium's top edge, minus a rounded notch where the red button sticks up in front. */
function clipAbove(cut: number, [l, r, t]: [number, number, number]) {
  const pts: string[] = ['0 0', `${W}px 0`, `${W}px ${cut}px`]
  const cx = (l + r) / 2, rx = (r - l) / 2, ry = cut - t
  for (let i = 0; i <= 10; i++) {           // right → left over the top of the dome
    const a = (i / 10) * Math.PI
    pts.push(`${(cx + Math.cos(a) * rx).toFixed(1)}px ${(cut - Math.sin(a) * ry).toFixed(1)}px`)
  }
  pts.push(`0 ${cut}px`)
  return `polygon(${pts.join(', ')})`
}
