// KitchenStage2D: Fridge Wars as a flat cartoon kitchen (public/art/fridge/). Plain DOM + CSS, no WebGL.
// One background (kitchen.webp, 1920×1080) and one picture per character pose (512×768, transparent).
// Three layers: the kitchen, the people (anchored at their feet), and the two counters (sink-counter, stove-island,
// transparent pictures) on top, so the crew stand behind them. The wok and the pot belong to the stove island.
// The waiter walks on the floor (carrying the bowl in waiter_carry); the judge works at a small judge's table panel.
// The bowl shows the real ingredient list, one picture per ingredient (catalog iconOf); the served plate shows a
// finished dish picked by the recipe's carb (catalog dishOf).
// Like the 3D restaurant it holds no rules and only shows what the server said.
import './stage2d.css'
import { dishOf, iconOf } from './catalog'
import { tr } from '~/utils/i18n'
import type { KitchenActor, KitchenHandlers, KitchenView } from './stage'
import type { Category } from './catalog'

export const FW_ART = '/art/fridge/'
type Person = 'waiter' | 'hana' | 'ray' | 'mei' | 'kai'
type Pose = 'idle' | 'talking' | 'happy' | 'sad' | 'walk1' | 'walk2' | 'carry' | 'writing' | 'cooking' | 'checking' | 'tasting'
const POSES: Record<Person, Pose[]> = {
  waiter: ['idle', 'talking', 'happy', 'sad', 'walk1', 'walk2', 'carry'],
  hana: ['idle', 'talking', 'happy', 'sad', 'writing'],
  ray: ['idle', 'talking', 'happy', 'sad', 'cooking'],
  mei: ['idle', 'talking', 'happy', 'sad', 'checking'],
  kai: ['idle', 'talking', 'happy', 'sad', 'tasting'],
}
const W = 1920, H = 1080, ART_W = 1024, ART_H = 1536, FEET = 1496

// Positions in stage pixels, measured on kitchen.png (art pack V3, art-src/fridge/placement_v3.json).
// Every person is anchored at the bottom centre of their picture: (x, feet) is where the feet line (FEET) lands.
// The picture keeps its aspect ratio and the same box for every pose, so changing pose never moves or resizes them.
// counter: the top of the counter in front of them (only used to place the work glow).
interface Slot { x: number; feet: number; scale: number; counter: number }
const SLOT: Record<'hana' | 'ray' | 'mei', Slot> = {
  hana: { x: 719, feet: 827, scale: 0.315, counter: 750 },    // behind the sink counter (the pass)
  ray: { x: 1108, feet: 908, scale: 0.328, counter: 805 },     // behind the stove island; his cooking hand is on the wok
  mei: { x: 1389, feet: 863, scale: 0.328, counter: 805 },     // behind the stove island, by the pot
}
// Foreground layer: the counters, drawn over the crew so they hide their lower bodies (top-left corner, size).
// ray_cooking has no wok of its own (the island's wok fills that gap), so the island must always cover him.
const COUNTERS = [
  { file: 'sink-counter', x: 590, y: 685, w: 300, h: 200 },
  { file: 'stove-island', x: 990, y: 700, w: 560, h: 300 },
] as const
interface Spot { x: number; y: number; s: number }
const WAITER_HOME: Spot = { x: 470, y: 990, s: 0.4 }        // the open floor left of the sink
const WAITER_ISLAND: Spot = { x: 935, y: 975, s: 0.4 }       // in front of the island's free end, by the bowl
const AISLE: Spot = { x: 880, y: 880, s: 0.35 }              // towards the sink, where he fades out
const BOWL_HOME = { x: 1055, y: 808, s: 0.85 }               // the island's free left end
const PASS = { x: 800, y: 740, s: 0.55 }                     // the sink counter in front of Hana
const PLATE = { x: 1280, y: 800 }                            // the front of the island, between the burners
const BAND = [420, 1000]                                     // top of the crew's heads · bottom of the island (stage y)
// The bowl drawn in waiter_carry (picture pixels): rim centre and width. The food pile is drawn into it.
const CARRY_BOWL = { x: 565, y: 755, w: 540 }

interface Tween { t: number; d: number; fn: (u: number) => void; end?: () => void }
const ease = (u: number) => u * u * (3 - 2 * u)
const lerp = (a: number, b: number, u: number) => a + (b - a) * u
const hash = (s: string) => [...s].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7)
/** One ingredient picture for the bowl or the plate. */
const foodImg = (id: string) => { const b = document.createElement('img'); b.src = iconOf(id); b.alt = ''; b.draggable = false; return b }

export class KitchenStage2D implements KitchenView {
  private root: HTMLDivElement
  private stage: HTMLDivElement
  private on_: Partial<KitchenHandlers> = {}
  private tweens: Tween[] = []
  private raf = 0
  private last = 0
  private running = false
  private reduced: boolean
  private cine = 0
  private interactive = false
  private poses = {} as Record<Person, Partial<Record<Pose, HTMLImageElement>>>
  private els = {} as Record<Person, HTMLElement>
  private glows = {} as Record<'hana' | 'ray' | 'mei', HTMLElement>
  private waiter: Spot & { flip: boolean; o: number; bob: number } = { ...WAITER_HOME, flip: false, o: 1, bob: 0 }
  private bowl!: HTMLElement
  private bowlPile!: HTMLElement
  private bowlAt = { ...BOWL_HOME }
  private carried = false
  private items: string[] = []
  private plate!: HTMLElement
  private scan!: HTMLElement
  private fade!: HTMLElement
  private judge!: HTMLElement
  private judgeDish!: HTMLElement
  private walkT = 0
  private walking = false
  private ro: ResizeObserver | null = null

  constructor(private host: HTMLElement, opts: { reducedMotion: boolean }) {
    this.reduced = opts.reducedMotion
    this.root = document.createElement('div'); this.root.className = 'k2'
    this.stage = document.createElement('div'); this.stage.className = 'k2-stage'
    this.root.appendChild(this.stage)
    this.host.appendChild(this.root)
    this.root.classList.toggle('reduced', this.reduced)
  }
  on<K extends keyof KitchenHandlers>(k: K, fn: KitchenHandlers[K]) { this.on_[k] = fn }
  private emit<K extends keyof KitchenHandlers>(k: K, ...a: Parameters<KitchenHandlers[K]>) { (this.on_[k] as any)?.(...a) }
  private sound(c: string) { this.emit('sound', c) }

  /** Loads every picture first; rejects if any is missing so the page can fall back to another view. */
  async init() {
    const load = (src: string, cls: string) => new Promise<HTMLImageElement>((res, rej) => {
      const img = new Image(); img.className = cls; img.alt = ''; img.draggable = false; img.decoding = 'async'
      img.onload = () => res(img); img.onerror = () => rej(new Error(`Missing picture: ${src}`)); img.src = src
    })
    const people = Object.keys(POSES) as Person[]
    const [bg, counters, list] = await Promise.all([
      load(`${FW_ART}kitchen.webp`, 'k2-bg'),
      Promise.all(COUNTERS.map((c) => load(`${FW_ART}${c.file}.webp`, 'k2-front'))),
      Promise.all(people.flatMap((p) => POSES[p].map((pose) => load(`${FW_ART}${p}_${pose}.webp`, 'k2-pose').then((img) => ({ p, pose, img }))))),
    ])
    await Promise.all([bg, ...counters, ...list.map((x) => x.img)].map((i) => i.decode?.().catch(() => {})))
    const div = (cls: string, parent: HTMLElement = this.stage) => { const d = document.createElement('div'); d.className = cls; parent.appendChild(d); return d }
    this.stage.appendChild(bg)
    const person = (p: Person, parent: HTMLElement) => {
      const el = div(`k2-who k2-${p}`, parent)
      this.poses[p] = {}
      for (const x of list.filter((x) => x.p === p)) { x.img.dataset.pose = x.pose; el.appendChild(x.img); this.poses[p][x.pose] = x.img }
      this.els[p] = el
      return el
    }
    // layers, back to front: kitchen · Hana · sink counter · Mei and Ray · stove island · bowl, plate, waiter
    const front = (i: number) => {
      const c = COUNTERS[i], f = counters[i]
      Object.assign(f.style, { left: `${c.x}px`, top: `${c.y}px`, width: `${c.w}px`, height: `${c.h}px` })
      this.stage.appendChild(f)
    }
    const crewAt = (k: 'hana' | 'ray' | 'mei') => {
      const s = SLOT[k]
      const g = div('k2-glow'); g.style.left = `${s.x - 160 * s.scale / 0.3}px`; g.style.top = `${s.counter - 300 * s.scale / 0.3}px`
      g.style.width = g.style.height = `${320 * s.scale / 0.3}px`; this.glows[k] = g
      const el = person(k, this.stage)
      const w = ART_W * s.scale, h = ART_H * s.scale
      Object.assign(el.style, { left: `${s.x - w / 2}px`, top: `${s.feet - FEET * s.scale}px`, width: `${w}px`, height: `${h}px`, animationDelay: `${-hash(k) % 3}s` })
    }
    crewAt('hana'); front(0)
    crewAt('mei'); crewAt('ray'); front(1)
    this.scan = div('k2-scan')
    Object.assign(this.scan.style, { left: `${PASS.x - 70}px`, top: `${PASS.y - 70}px` })
    // the player's bowl and the served plate
    this.bowl = div('k2-bowl')
    this.bowlPile = div('k2-pile', this.bowl)
    div('k2-bowlbody', this.bowl)
    this.bowl.addEventListener('click', () => { if (this.interactive) this.emit('give') })
    this.bowl.addEventListener('pointerenter', () => this.interactive && this.emit('hover', tr('Give the bowl to the waiter')))
    this.bowl.addEventListener('pointerleave', () => this.emit('hover', null))
    this.plate = div('k2-plate')
    Object.assign(this.plate.style, { left: `${PLATE.x - 90}px`, top: `${PLATE.y - 52}px` })
    // the waiter walks on the floor in front of everything
    const wEl = person('waiter', this.stage)
    wEl.addEventListener('click', () => { if (this.interactive) this.emit('give') })
    wEl.addEventListener('pointerenter', () => this.interactive && this.emit('hover', tr('Give the bowl to the waiter')))
    wEl.addEventListener('pointerleave', () => this.emit('hover', null))
    this.stage.appendChild(this.bowl)                                       // a carried bowl sits in front of the waiter
    this.fade = div('k2-fade')
    // the judge's table (outside the scaled stage so it stays readable)
    this.judge = document.createElement('div'); this.judge.className = 'k2-judge'; this.judge.setAttribute('aria-hidden', 'true')
    this.root.appendChild(this.judge)
    div('k2-jwall', this.judge)
    const kai = person('kai', this.judge)
    kai.classList.add('k2-kai')
    div('k2-table', this.judge)
    this.judgeDish = div('k2-jdish', this.judge)

    this.setPose('waiter', 'idle'); this.setPose('hana', 'idle'); this.setPose('ray', 'idle'); this.setPose('mei', 'idle'); this.setPose('kai', 'idle')
    this.placeBowl(BOWL_HOME)
    this.drawBowl(false)
    this.placeWaiter()
    this.ro = new ResizeObserver(() => this.layout()); this.ro.observe(this.host); this.layout()
    this.running = true; this.last = performance.now(); this.raf = requestAnimationFrame(this.loop)
  }

  /** Scale the stage to the page; keep the counters and the crew in view above the ingredient dock. */
  private layout() {
    const cw = this.host.clientWidth || innerWidth, ch = this.host.clientHeight || innerHeight
    // Must stay in view: the crew's heads (BAND[0]) down to the front of the island (BAND[1]), above the ingredient
    // dock that covers the bottom of the view. Below the picture the floor colour runs on (stage2d.css).
    const room = ch - Math.max(ch * 0.2, 190)
    const s = Math.min(Math.max(cw / W, ch / H), cw / 1100, room / (BAND[1] - BAND[0]))
    const left = cw > W * s ? (cw - W * s) / 2 : Math.min(0, Math.max(cw - W * s, cw / 2 - 1050 * s))  // centred on the crew
    const t = Math.min(0, room - BAND[1] * s)
    this.stage.style.transform = `translate(${left}px, ${t}px) scale(${s})`
    this.root.style.setProperty('--zx', `${Math.round(left + PLATE.x * s)}px`)
    this.root.style.setProperty('--zy', `${Math.round(t + PLATE.y * s)}px`)
  }

  // ── animation clock ──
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
    if (this.walking) {
      this.walkT += dt
      const f = Math.floor(this.walkT / 0.22) % 2
      if (this.poses.waiter.walk1) this.setPose('waiter', f ? 'walk2' : 'walk1')
    }
  }
  private anim(d: number, fn: (u: number) => void) {
    if (this.reduced) d = Math.min(d, 0.05)
    return new Promise<void>((res) => this.tweens.push({ t: 0, d: Math.max(0.001, d), fn, end: res }))
  }
  private wait(d: number) { return this.anim(d, () => {}) }

  // ── people ──
  private setPose(p: Person, pose: Pose) {
    const imgs = this.poses[p]; if (!imgs) return
    if (!imgs[pose]) pose = 'idle'
    const el = this.els[p]
    el.dataset.pose = pose
    for (const [k, img] of Object.entries(imgs)) img!.classList.toggle('on', k === pose)
  }
  private talkTimer = 0
  /** The waiter talks for a moment while his line is on screen (only when standing still and idle). */
  setTalking(who: string | null) {
    if (who !== 'waiter' || this.els.waiter?.dataset.pose !== 'idle' || this.walking) return
    this.setPose('waiter', 'talking')
    clearTimeout(this.talkTimer)
    this.talkTimer = window.setTimeout(() => { if (this.els.waiter.dataset.pose === 'talking' && !this.walking) this.setPose('waiter', 'idle') }, 2600)
  }
  private placeWaiter() {
    const w = this.waiter, el = this.els.waiter
    const sw = ART_W * w.s, sh = ART_H * w.s
    Object.assign(el.style, {
      width: `${sw}px`, height: `${sh}px`, left: `${w.x - sw / 2}px`, top: `${w.y - FEET * w.s - w.bob}px`, opacity: String(w.o),
    })
    el.classList.toggle('flip', w.flip)
    this.bowl.classList.toggle('carried', this.carried)
    if (this.carried) {
      // the CSS bowl hides; its food pile sits in the bowl the waiter holds (rim at box y 47, see stage2d.css)
      const sc = CARRY_BOWL.w * w.s / 128
      const rimY = w.y - (FEET - CARRY_BOWL.y) * w.s - w.bob
      this.placeBowl({ x: w.x + (w.flip ? -1 : 1) * (CARRY_BOWL.x - ART_W / 2) * w.s, y: rimY + 5 * sc, s: sc }, w.o)
    }
  }
  /** Walk the waiter to a spot (walking frames when `frames`, otherwise a stepping bob). */
  private async walkTo(to: Spot, d: number, opts: { frames?: boolean; fadeTo?: number } = {}) {
    const w = this.waiter, from = { x: w.x, y: w.y, s: w.s, o: w.o }
    if (Math.abs(to.x - from.x) > 4) w.flip = to.x < from.x
    this.walking = !!opts.frames; this.walkT = 0
    let step = -1
    await this.anim(d, (u) => {
      const e = ease(u)
      w.x = lerp(from.x, to.x, e); w.y = lerp(from.y, to.y, e); w.s = lerp(from.s, to.s, e)
      if (opts.fadeTo !== undefined) w.o = lerp(from.o, opts.fadeTo, u)
      w.bob = this.reduced ? 0 : Math.abs(Math.sin(u * d * 9)) * 7
      const n = Math.floor(u * d * 3); if (n !== step) { step = n; this.sound('step') }
      this.placeWaiter()
    })
    this.walking = false; w.bob = 0
    this.setPose('waiter', this.carried ? 'carry' : 'idle'); w.flip = false; this.placeWaiter()
  }
  private resetWaiter() {
    this.walking = false
    Object.assign(this.waiter, WAITER_HOME, { flip: false, o: 1, bob: 0 })
    this.setPose('waiter', 'idle'); this.placeWaiter()
  }
  private crew(p: 'idle' | 'happy' | 'sad') { for (const k of ['hana', 'ray', 'mei'] as const) this.setPose(k, p) }
  private light(actor: 'hana' | 'ray' | 'mei' | null) { for (const k of ['hana', 'ray', 'mei'] as const) this.glows[k].classList.toggle('on', k === actor) }

  // ── bowl & plate ──
  private placeBowl(p: { x: number; y: number; s: number }, o = 1) {
    this.bowlAt = { ...p }
    Object.assign(this.bowl.style, { transform: `translate(${p.x - 70}px, ${p.y - 52}px) scale(${p.s})`, opacity: String(o) })
  }
  /** Show exactly `list` in the bowl (newest pops in). */
  setBowl(list: string[], _from?: any, instant = false) {
    const added = list.filter((x) => !this.items.includes(x))
    this.items = [...list]
    this.drawBowl(!instant && added.length > 0)
    if (added.length && !instant) { this.sound('drop'); this.bowl.classList.remove('bump'); void this.bowl.offsetWidth; this.bowl.classList.add('bump') }
  }
  private drawBowl(popLast: boolean) {
    this.bowlPile.replaceChildren()
    this.items.forEach((id, i) => {
      const b = foodImg(id)
      const row = i < 5 ? 0 : i < 9 ? 1 : 2, inRow = row === 0 ? i : row === 1 ? i - 5 : i - 9, n = row === 0 ? 5 : row === 1 ? 4 : 3
      Object.assign(b.style, { left: `${70 + (inRow - (n - 1) / 2) * 20 - 11}px`, top: `${38 - row * 12}px`, zIndex: String(3 - row) })
      if (popLast && i === this.items.length - 1) b.className = 'pop'
      this.bowlPile.appendChild(b)
    })
    this.bowl.classList.toggle('empty', !this.items.length)
  }
  /** The covered plate; with a recipe, the finished dish (its own plate in the picture) under the cover. */
  private drawPlate(el: HTMLElement, ingredients: string[]) {
    el.replaceChildren()
    el.classList.toggle('dish', ingredients.length > 0)
    const food = document.createElement('div'); food.className = 'k2-food'
    if (ingredients.length) {
      const d = document.createElement('img'); d.className = 'k2-dishimg'; d.src = dishOf(ingredients); d.alt = ''; d.draggable = false
      food.appendChild(d)
    }
    const cloche = document.createElement('div'); cloche.className = 'k2-cloche'
    const steam = document.createElement('div'); steam.className = 'k2-steam'; steam.innerHTML = '<i></i><i></i><i></i>'
    el.append(food, steam, cloche)
  }

  // ── the order, following the server ──
  async playIntro() {
    const tok = ++this.cine
    const live = () => tok === this.cine
    this.resetWaiter(); this.bowl.style.opacity = '0'; this.light(null); this.crew('idle')
    this.fade.style.opacity = '1'
    this.emit('intro', 'outside')
    await this.wait(2.2); if (!live()) return
    this.sound('whoosh')
    this.emit('intro', 'inside')
    await this.anim(1.0, (u) => (this.fade.style.opacity = String(1 - u))); if (!live()) return
    this.emit('intro', 'welcome')
    this.setPose('waiter', 'happy')
    await this.wait(1.2); if (!live()) return
    this.setPose('waiter', 'talking')
    await this.wait(2.0); if (!live()) return
    this.setPose('waiter', 'idle')
    this.sound('bowl')
    this.placeBowl(BOWL_HOME)
    await this.anim(0.4, (u) => { this.bowl.style.opacity = String(u); this.placeBowl({ ...BOWL_HOME, s: BOWL_HOME.s * (0.6 + 0.4 * ease(u)) }) }); if (!live()) return
    this.emit('intro', 'bowl')
    this.emit('intro', 'done')
  }
  skipIntro() {
    this.cine++
    this.tweens = []
    this.fade.style.opacity = '0'
    this.home()
    this.emit('intro', 'done')
  }
  private home() {
    this.resetWaiter()
    this.carried = false
    this.placeBowl(BOWL_HOME); this.bowl.style.opacity = '1'; this.bowl.classList.remove('gone')
    this.plate.classList.remove('on', 'open'); this.scan.classList.remove('on')
    this.judge.classList.remove('on'); this.light(null); this.crew('idle'); this.setPose('kai', 'idle')
    this.zoom(false)
  }
  setInteractive(on: boolean) { this.interactive = on; this.root.classList.toggle('interactive', on); if (!on) this.emit('hover', null) }
  setCategory(_cat: Category) { /* the ingredient dock lists the foods; the kitchen picture stays the same */ }

  /** The server accepted the order: the waiter takes the bowl to the pass. */
  async collect() {
    const tok = ++this.cine
    this.setInteractive(false)
    this.setPose('waiter', 'talking')
    await this.wait(0.5)
    await this.walkTo(WAITER_ISLAND, 0.7)
    this.sound('bowl')
    this.carried = true; this.setPose('waiter', 'carry'); this.placeWaiter()
    await this.walkTo(AISLE, 1.1, { fadeTo: 0 })
    this.carried = false
    // the bowl arrives at the pass in front of Inspector Hana
    this.placeBowl({ ...PASS, s: PASS.s * 0.6 }, 0)
    await this.anim(0.35, (u) => this.placeBowl({ ...PASS, s: PASS.s * (0.6 + 0.4 * ease(u)) }, u))
    this.sound('bowl')
    Object.assign(this.waiter, WAITER_HOME, { o: 0 }); this.setPose('waiter', 'idle'); this.placeWaiter()
    await this.anim(0.4, (u) => { this.waiter.o = u; this.placeWaiter() })
    if (tok !== this.cine) return
    this.emit('done', 'collect')
  }
  /** Restoring a job after a page refresh: the bowl is already at the pass. */
  atPass() {
    this.cine++; this.tweens = []
    this.fade.style.opacity = '0'
    this.setInteractive(false)
    this.resetWaiter(); this.carried = false
    this.placeBowl(PASS); this.bowl.style.opacity = '1'
  }
  /** Live crew stage, following the server's job status. */
  focus(actor: KitchenActor) {
    this.judge.classList.remove('on')
    this.scan.classList.toggle('on', actor === 'safety')
    if (actor === 'safety') { this.light(null); this.crew('idle'); this.sound('scan'); return }
    this.light(actor)
    for (const k of ['hana', 'ray', 'mei'] as const) this.setPose(k, k !== actor ? 'idle' : k === 'hana' ? 'writing' : k === 'ray' ? 'cooking' : 'checking')
    if (actor === 'ray') this.sound('sizzle')
    if (actor === 'hana') this.sound('chop')
  }
  /** The judge is working (the server has not decided yet): a covered plate, the judge looking it over. */
  judging() {
    this.light(null); this.crew('idle'); this.scan.classList.remove('on')
    this.drawPlate(this.judgeDish, [])
    this.judgeDish.classList.remove('open')
    this.setPose('kai', 'talking')
    this.judge.classList.add('on')
  }
  /** A redo: the judge shakes his head, the chef goes back to the stove. */
  async redo() {
    this.judging()
    this.setPose('kai', 'sad')
    this.judge.classList.add('shake')
    await this.wait(1.3)
    this.judge.classList.remove('shake', 'on')
    this.setPose('kai', 'idle')
    this.focus('ray')
  }
  /** Served: the waiter brings the covered plate from the pass and lifts the cover. */
  async reveal(_title: string, ingredients: string[]) {
    const tok = ++this.cine
    this.light(null); this.scan.classList.remove('on'); this.judge.classList.remove('on')
    this.crew('happy')
    this.bowl.style.opacity = '0'
    this.drawPlate(this.plate, ingredients)
    Object.assign(this.waiter, AISLE, { o: 0, flip: false }); this.placeWaiter()
    await this.walkTo(WAITER_ISLAND, 1.3, { frames: true, fadeTo: 1 })
    if (tok !== this.cine) return
    this.plate.classList.add('on'); this.sound('plate')
    await this.wait(0.5)
    this.plate.classList.add('open')
    await this.walkTo(WAITER_HOME, 0.6)
    this.setPose('waiter', 'happy')
    this.crew('idle')
    this.zoom(true)
    await this.wait(0.8)
    this.emit('done', 'reveal')
  }
  /** Close-up on the plate while the player looks at the dish. */
  private zoom(on: boolean) { this.root.classList.toggle('zoom', on) }
  /** Presentation of the verdict the server already gave: the plate goes to the judge, he tastes, reacts. */
  async tasting(passed: boolean) {
    const tok = ++this.cine
    this.zoom(false)
    this.setPose('waiter', 'idle')
    this.plate.classList.remove('on')
    this.judgeDish.replaceChildren(...[...this.plate.childNodes].map((n) => n.cloneNode(true)))
    this.judgeDish.classList.toggle('dish', this.plate.classList.contains('dish'))
    this.judgeDish.classList.add('open')
    this.setPose('kai', 'idle')
    this.judge.classList.add('on')
    this.sound('plate')
    await this.wait(1.0); if (tok !== this.cine) return
    this.setPose('kai', 'tasting')
    await this.wait(1.6); if (tok !== this.cine) return
    this.setPose('kai', 'talking')
    await this.wait(0.9); if (tok !== this.cine) return
    this.setPose('kai', passed ? 'happy' : 'sad')
    this.setPose('waiter', passed ? 'happy' : 'sad')
    await this.wait(0.6)
    this.emit('done', 'tasting')
  }
  /** Refused or failed: nothing is plated. The crew are disappointed. */
  async refused() {
    this.cine++
    this.light(null); this.scan.classList.remove('on'); this.judge.classList.remove('on'); this.plate.classList.remove('on')
    this.crew('sad'); this.setPose('waiter', 'sad')
    await this.wait(1.2)
  }
  /** Reset for a new order: empty bowl back on the counter. */
  newOrder() { this.cine++; this.tweens = []; this.setBowl([], undefined, true); this.home(); this.setInteractive(true) }

  pause() { this.running = false; cancelAnimationFrame(this.raf); this.root.classList.add('paused') }
  resume() {
    this.root.classList.remove('paused')
    if (this.running) return
    this.running = true; this.last = performance.now(); this.raf = requestAnimationFrame(this.loop)
  }
  setOptions(o: { reducedMotion?: boolean }) {
    if (o.reducedMotion === undefined) return
    this.reduced = o.reducedMotion; this.root.classList.toggle('reduced', this.reduced)
  }
  dispose() { clearTimeout(this.talkTimer); this.running = false; cancelAnimationFrame(this.raf); this.ro?.disconnect(); this.tweens = []; this.root.remove() }
}

