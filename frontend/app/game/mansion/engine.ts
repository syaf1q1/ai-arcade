// MansionEngine: the first-person 3D view of Vale Manor. It owns the renderer, the camera, movement and
// collision, interaction ray-casts, doors, weather, cinematic cameras and the close-up inspection stage.
// It holds NO game rules: every action is sent to the server by the Vue layer, and the engine only shows
// what the server's public view contains.
import * as THREE from 'three'
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'
import { makeMaterials, stormWindow, type Mats } from './materials'
import { buildMansion, type Mansion, type Interactable, type RoomKey, type CaseShape, type Kind } from './layout'
import { modelsForText } from './evidence'
import { loadAvatars, type Avatar, type Look } from '../avatars'

// Rigged models (CC0, public/models/people), recoloured to each suspect's existing palette. Every suspect gets the
// same kind of model and the same idle animation, so nothing in look or motion hints at guilt.
const PEOPLE: Record<string, Look> = {
  s1: { file: 'Formal', height: 1.66, colors: { Skin: '#e9c3a6', LimeGreen: '#5c2f61', Red: '#5a2014' } },
  s2: { file: 'Man_Farmer', height: 1.8, colors: { Skin: '#c29068', LightBlue: '#56683c' } },
  s3: { file: 'Man_Suit', height: 1.83, colors: { Skin: '#e3bfa0', Suit: '#1b2333', Hair: '#1d1b22' } },
  s4: { file: 'Casual', height: 1.64, colors: { Skin: '#a8714f', White: '#2f3b4f', Orange: '#f4f1ea', Hair_Brown: '#2a1a14', Hair_Blond: '#2a1a14' } },
  s5: { file: 'Man_Casual_2', height: 1.76, colors: { Skin: '#f0cfb4', Hair: '#8a5a2c' } },
  victim: { file: 'Man_Suit', height: 1.74, colors: { Skin: '#d9b89a', Suit: '#1a1a1f', Hair: '#b9b9b4' } },
}

export type Quality = 'low' | 'medium' | 'high'
export interface EngineOptions { quality: Quality; reducedMotion: boolean; sensitivity: number; invertY: boolean }
export interface Target { kind: Kind; id: string; label: string; room: RoomKey; examined?: boolean; distance?: number }
export type Cue = 'step' | 'door' | 'thunder' | 'room'
type Handlers = {
  prompt: (t: Target | null) => void
  room: (k: RoomKey, name: string) => void
  interact: (t: Target) => void
  nearby: (list: Target[]) => void
  lock: (locked: boolean) => void
  sound: (cue: Cue, strength?: number) => void
  intro: (phase: 'exterior' | 'door' | 'inside' | 'done') => void
}
interface Key { t: number; pos: THREE.Vector3; look: THREE.Vector3 }

const EYE = 1.62
const RADIUS = 0.28
const REACH = 3.2
const v3 = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z)
const smooth = (x: number) => x * x * (3 - 2 * x)

export class MansionEngine {
  readonly canvas: HTMLCanvasElement
  private renderer: THREE.WebGLRenderer
  private scene = new THREE.Scene()
  private camera = new THREE.PerspectiveCamera(68, 1, 0.05, 220)
  private clock = new THREE.Clock()
  private raf = 0
  private running = false
  private opts: EngineOptions
  private handlers: Partial<Handlers> = {}
  private disposers: (() => void)[] = []

  private M!: Mats
  private storm = stormWindow()
  private house!: Mansion
  private avatars: Record<string, Avatar> = {}
  private gone = false
  private env: THREE.Texture | null = null
  private key = new THREE.SpotLight(0xffd9a8, 60, 26, 0.75, 0.6, 1.4)
  private flash = new THREE.DirectionalLight(0xb8ccff, 0)
  private hemi = new THREE.HemisphereLight(0x8090b8, 0x1a120c, 0.35)
  private rain: THREE.LineSegments | null = null
  private dust: THREE.Points | null = null

  // player
  private pos = v3(4, 0, 4.6)
  private yaw = 0
  private pitch = 0
  private keys = new Set<string>()
  private touch = new THREE.Vector2()
  private walk = 0
  private stepSide = 0
  private locked = false
  private enabled = false
  mode: 'idle' | 'explore' | 'focus' | 'cinematic' | 'inspect' = 'idle'

  // state
  private room: RoomKey = 'hall'
  private examined = new Set<string>()
  private target: Interactable | null = null
  private nearbyKey = ''
  private nearbyAt = 0
  private talking: string | null = null
  private frame = 0
  private nextFlash = 6
  private flashT = -1
  private outdoor = false
  private ray = new THREE.Raycaster()
  private hits: THREE.Object3D[] = []

  // camera moves
  private path: Key[] | null = null
  private pathT = 0
  private pathEnd: (() => void) | null = null
  private pathEvents: { t: number; fn: () => void; done?: boolean }[] = []
  private saved: { pos: THREE.Vector3; yaw: number; pitch: number } | null = null
  private dim = 1

  // inspection stage
  private stage = new THREE.Scene()
  private stageCam = new THREE.PerspectiveCamera(35, 1, 0.01, 50)
  private stageObj = new THREE.Group()
  private stageRot = new THREE.Vector2(0.3, 0)
  private stageZoom = 3
  private stageShift = 0.55

  constructor(canvas: HTMLCanvasElement, opts: EngineOptions) {
    this.canvas = canvas
    this.opts = { ...opts }
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: opts.quality !== 'low', powerPreference: 'high-performance' })
    this.renderer.outputColorSpace = THREE.SRGBColorSpace
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping
    this.renderer.toneMappingExposure = 1.05
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap
    this.camera.rotation.order = 'YXZ'
  }

  on<K extends keyof Handlers>(name: K, fn: Handlers[K]) { this.handlers[name] = fn }
  private emit<K extends keyof Handlers>(name: K, ...args: Parameters<Handlers[K]>) { (this.handlers[name] as any)?.(...args) }

  /** Build the world. Heavy (procedural textures), so the Vue layer shows a loading card meanwhile. */
  async init(data: CaseShape, examined: string[] = []) {
    const pmrem = new THREE.PMREMGenerator(this.renderer)
    this.env = pmrem.fromScene(new RoomEnvironment(), 0.04).texture
    pmrem.dispose()
    await new Promise((r) => setTimeout(r, 0))
    this.M = makeMaterials(this.env)
    // the studio environment is neutral and bright; keep reflections subtle for a night-time mood
    for (const m of Object.values(this.M)) if ((m as any).envMapIntensity !== undefined) (m as any).envMapIntensity *= 0.45
    await new Promise((r) => setTimeout(r, 0))
    this.house = buildMansion(this.M, this.storm.texture, data)
    this.scene.add(this.house.root)
    this.scene.background = new THREE.Color(0x04060b)
    this.scene.fog = new THREE.FogExp2(0x070a12, 0.028)
    this.scene.add(this.hemi, this.flash, this.key, this.key.target)
    this.flash.position.set(20, 30, 20)
    this.key.shadow.bias = -0.0004
    this.key.shadow.normalBias = 0.02
    this.hits = this.house.items.map((i) => i.hit)
    for (const d of this.house.doors) this.doorBoxes.set(d.id, d.collider.clone()) // so a closed door blocks again
    this.setExamined(examined)
    this.buildRain()
    this.buildStage()
    this.applyQuality()
    this.enterRoom('hall', true)
    this.listen()
    this.resize()
    await this.loadOverrides()
    // wait a little for the people (so portraits show them); if slow, they swap in when ready
    await Promise.race([this.loadPeople(), new Promise((r) => setTimeout(r, 15000))])
    // compile shaders up front so the first frames do not stutter
    this.renderer.compile(this.scene, this.camera)
    this.running = true
    this.clock.start()
    this.loop()
  }

  // ───────────────────────── settings ─────────────────────────
  setOptions(o: Partial<EngineOptions>) {
    const q = o.quality && o.quality !== this.opts.quality
    Object.assign(this.opts, o)
    if (q) this.applyQuality()
    if (this.dust) this.dust.visible = this.opts.quality === 'high' && !this.opts.reducedMotion
  }
  private applyQuality() {
    const q = this.opts.quality
    const dpr = window.devicePixelRatio || 1
    this.renderer.setPixelRatio(q === 'high' ? Math.min(dpr, 2) : q === 'medium' ? Math.min(dpr, 1.25) : Math.min(dpr, 1) * 0.8)
    const shadows = q !== 'low'
    if (this.renderer.shadowMap.enabled !== shadows) {
      this.renderer.shadowMap.enabled = shadows
      this.scene.traverse((o) => { const m = (o as THREE.Mesh).material as THREE.Material | THREE.Material[]; if (m) (Array.isArray(m) ? m : [m]).forEach((x) => (x.needsUpdate = true)) })
    }
    this.key.castShadow = shadows
    const size = q === 'high' ? 2048 : 1024
    if (this.key.shadow.mapSize.x !== size) { this.key.shadow.mapSize.set(size, size); this.key.shadow.map?.dispose(); (this.key.shadow as any).map = null }
    this.key.shadow.autoUpdate = q === 'high'
    this.key.shadow.needsUpdate = true
    if (this.rain) (this.rain.geometry as THREE.BufferGeometry).setDrawRange(0, (q === 'high' ? 1800 : q === 'medium' ? 900 : 350) * 2)
    this.buildDust()
    this.resize()
  }

  // ───────────────────────── input ─────────────────────────
  private listen() {
    const add = <K extends keyof WindowEventMap>(t: any, ev: K | string, fn: any, o?: any) => { t.addEventListener(ev, fn, o); this.disposers.push(() => t.removeEventListener(ev, fn, o)) }
    const typing = (e: Event) => { const el = e.target as HTMLElement; return el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.isContentEditable) }
    add(window, 'keydown', (e: KeyboardEvent) => {
      if (typing(e) || !this.enabled) return
      this.keys.add(e.code)
      if (e.code === 'KeyE' || e.code === 'KeyF') { if (this.mode === 'explore' && this.target) { e.preventDefault(); this.use(this.target) } }
      if (e.code.startsWith('Arrow') || e.code === 'Space') e.preventDefault()
    })
    add(window, 'keyup', (e: KeyboardEvent) => this.keys.delete(e.code))
    add(window, 'blur', () => this.keys.clear())
    add(document, 'pointerlockchange', () => {
      this.locked = document.pointerLockElement === this.canvas
      this.emit('lock', this.locked)
    })
    add(document, 'mousemove', (e: MouseEvent) => {
      if (!this.locked || !this.enabled || this.mode !== 'explore') return
      this.look(e.movementX, e.movementY)
    })
    // drag to look (mouse when not locked, and touch); a short tap/click interacts
    let down: { x: number; y: number; id: number; moved: number; t: number } | null = null
    add(this.canvas, 'pointerdown', (e: PointerEvent) => {
      if (this.locked) return
      down = { x: e.clientX, y: e.clientY, id: e.pointerId, moved: 0, t: performance.now() }
    })
    add(window, 'pointermove', (e: PointerEvent) => {
      if (!down || e.pointerId !== down.id) return
      const dx = e.clientX - down.x, dy = e.clientY - down.y
      down.x = e.clientX; down.y = e.clientY; down.moved += Math.abs(dx) + Math.abs(dy)
      if (this.mode === 'inspect') { this.stageRot.y += dx * 0.01; this.stageRot.x = THREE.MathUtils.clamp(this.stageRot.x + dy * 0.01, -1.2, 1.2); return }
      if (this.enabled && this.mode === 'explore') this.look(dx * 1.6, dy * 1.6)
    })
    add(window, 'pointerup', (e: PointerEvent) => {
      if (!down || e.pointerId !== down.id) return
      const tap = down.moved < 8 && performance.now() - down.t < 500
      down = null
      if (!tap || !this.enabled || this.mode !== 'explore') return
      const t = this.pick(e.clientX, e.clientY)
      if (t) this.use(t)
      else if (e.pointerType === 'mouse') this.lock()
    })
    add(this.canvas, 'wheel', (e: WheelEvent) => {
      if (this.mode !== 'inspect') return
      e.preventDefault()
      this.stageZoom = THREE.MathUtils.clamp(this.stageZoom + e.deltaY * 0.003, 1.4, 6)
    }, { passive: false })
    add(document, 'visibilitychange', () => {
      if (document.hidden) this.pause()
      else this.resume()
    })
    const ro = new ResizeObserver(() => this.resize())
    ro.observe(this.canvas.parentElement || this.canvas)
    this.disposers.push(() => ro.disconnect())
  }
  look(dx: number, dy: number) {
    const s = 0.0022 * this.opts.sensitivity
    this.yaw -= dx * s
    this.pitch = THREE.MathUtils.clamp(this.pitch - dy * s * (this.opts.invertY ? -1 : 1), -1.3, 1.3)
  }
  setMove(x: number, y: number) { this.touch.set(x, y) }
  lock() {
    if (!this.enabled || this.mode !== 'explore' || this.locked) return
    try { const p = this.canvas.requestPointerLock() as any; p?.catch?.(() => {}) } catch { /* not supported */ }
  }
  unlock() { if (document.pointerLockElement) document.exitPointerLock() }
  /** Overlays (notebook, dialogue, menus) switch movement off. */
  setEnabled(on: boolean) {
    this.enabled = on
    if (!on) { this.keys.clear(); this.touch.set(0, 0); this.unlock() }
  }
  get isLocked() { return this.locked }

  // ───────────────────────── interaction ─────────────────────────
  private toTarget(i: Interactable, distance?: number): Target {
    return { kind: i.kind, id: i.id, label: i.label, room: i.room, examined: i.kind === 'object' ? this.examined.has(i.id) : undefined, distance }
  }
  private reachable(i: Interactable) {
    if (i.kind === 'door') { const d = this.house.doors.find((x) => x.id === i.id)!; return d.rooms.includes(this.room) }
    return i.room === this.room
  }
  private castFrom(ndc: THREE.Vector2, reach = REACH) {
    this.ray.setFromCamera(ndc, this.camera)
    this.ray.far = reach + 1.2
    for (const h of this.ray.intersectObjects(this.hits, false)) {
      const item = this.house.items.find((i) => i.hit === h.object)
      if (!item || !this.reachable(item)) continue
      const limit = item.kind === 'suspect' ? reach + 1.2 : reach
      if (h.distance <= limit) return item
      return null
    }
    return null
  }
  private pick(cx: number, cy: number) {
    const r = this.canvas.getBoundingClientRect()
    const item = this.castFrom(new THREE.Vector2(((cx - r.left) / r.width) * 2 - 1, -((cy - r.top) / r.height) * 2 + 1), REACH + 1.5)
    return item
  }
  private use(i: Interactable) {
    if (i.kind === 'door') { this.toggleDoor(i.id); return }
    this.emit('interact', this.toTarget(i))
  }
  /** Interact with something by id (used by the accessible "nearby" list and touch buttons). */
  useById(kind: Kind, id: string) {
    const i = this.house.items.find((x) => x.kind === kind && x.id === id)
    if (i) this.use(i)
  }
  interactCenter() { if (this.target && this.mode === 'explore') this.use(this.target) }
  setExamined(ids: string[]) { this.examined = new Set(ids); if (this.target) this.emit('prompt', this.toTarget(this.target)) }
  setTalking(id: string | null) { this.talking = id }

  toggleDoor(id: string, open?: boolean) {
    const d = this.house.doors.find((x) => x.id === id)
    if (!d) return
    const next = open ?? d.target < 0.5
    if ((d.target > 0.5) === next) return
    if (!next) { // never close a door on the player
      const b = this.doorBoxes.get(d.id)
      if (b && this.pos.x + RADIUS > b.min.x && this.pos.x - RADIUS < b.max.x && this.pos.z + RADIUS > b.min.y && this.pos.z - RADIUS < b.max.y) return
    }
    d.target = next ? 1 : 0
    this.emit('sound', 'door')
  }

  // ───────────────────────── rooms & travel ─────────────────────────
  private roomAt(x: number, z: number): RoomKey | null {
    for (const k of ['r1', 'r2', 'r3', 'r4', 'hall'] as RoomKey[]) {
      const r = this.house.rooms[k]
      if (x > r.min.x + 0.08 && x < r.max.x - 0.08 && z > r.min.y + 0.08 && z < r.max.y - 0.08) return k
    }
    return null
  }
  private enterRoom(k: RoomKey, force = false) {
    if (k === this.room && !force) return
    this.room = k
    for (const r of Object.values(this.house.rooms)) r.group.visible = r.key === k || r.key === 'hall' || k === 'hall'
    const room = this.house.rooms[k]
    this.key.position.copy(room.key_light[0])
    this.key.target.position.copy(room.key_light[1])
    this.key.intensity = k === 'r3' ? 35 : 55
    this.key.color.set(k === 'r3' ? 0xbcd0ff : 0xffd9a8)
    this.key.shadow.needsUpdate = true
    this.buildDust()
    this.emit('room', k, room.name)
  }
  /** Fast travel (map): open the door and walk the player to the room's entrance. */
  teleport(k: RoomKey) {
    const r = this.house.rooms[k]
    if (!r) return
    const d = this.house.doors.find((x) => x.rooms[1] === k)
    if (d) { d.target = 1; d.open = 1; d.collider.makeEmpty(); d.pivot.rotation.y = d.base + d.swing * Math.PI * 0.45 }
    this.pos.copy(r.spawn)
    this.yaw = r.spawnYaw; this.pitch = -0.05
    this.enterRoom(k)
    this.emit('sound', 'room')
  }
  get currentRoom() { return this.room }
  get roomName() { return this.house.rooms[this.room].name }
  get playerPosition() { return { x: this.pos.x, z: this.pos.z, yaw: this.yaw } }

  // ───────────────────────── cinematics ─────────────────────────
  private play(keys: Key[], done?: () => void, events: { t: number; fn: () => void }[] = []) {
    this.path = keys; this.pathT = 0; this.pathEnd = done || null
    this.pathEvents = events.map((e) => ({ ...e }))
    this.mode = 'cinematic'
    this.unlock()
  }
  private stepPath(dt: number) {
    if (!this.path) return
    this.pathT += dt
    const k = this.path
    for (const e of this.pathEvents) if (!e.done && this.pathT >= e.t) { e.done = true; e.fn() }
    const last = k[k.length - 1]!
    let pos: THREE.Vector3, look: THREE.Vector3
    if (this.pathT >= last.t) { pos = last.pos; look = last.look }
    else {
      let i = 0
      while (i < k.length - 2 && this.pathT > k[i + 1]!.t) i++
      const a = k[i]!, b = k[i + 1]!
      const u = smooth(THREE.MathUtils.clamp((this.pathT - a.t) / (b.t - a.t), 0, 1))
      pos = a.pos.clone().lerp(b.pos, u); look = a.look.clone().lerp(b.look, u)
    }
    this.camera.position.copy(pos)
    this.camera.lookAt(look)
    if (this.pathT >= last.t) {
      const end = this.pathEnd
      this.path = null; this.pathEnd = null
      end?.()
    }
  }
  /** Opening shot: the manor in the storm, up the drive, through the front doors. */
  playIntro() {
    this.setOutdoor(true)
    const look = (x: number, y: number, z: number) => v3(x, y, z)
    this.play([
      { t: 0, pos: v3(-10, 10, 52), look: look(2, 5, 0) },
      { t: 6, pos: v3(2, 4.5, 26), look: look(4, 4, 4) },
      { t: 10, pos: v3(4, 1.75, 10.5), look: look(4, 2, 6) },
      { t: 12.5, pos: v3(4, 1.7, 8.4), look: look(4, 1.8, 5) },
      { t: 16, pos: v3(4, 1.65, 4.4), look: look(-1.5, 1.5, -1) },
    ], () => this.finishIntro(), [
      { t: 0.2, fn: () => this.emit('intro', 'exterior') },
      { t: 2.5, fn: () => this.strike(1) },
      { t: 10.6, fn: () => { for (const d of this.house.doors) if (d.front) d.target = 1; this.emit('sound', 'door'); this.emit('intro', 'door') } },
      { t: 13.6, fn: () => { this.setOutdoor(false); this.emit('intro', 'inside') } },
    ])
  }
  skipIntro() { if (this.mode === 'cinematic' && this.path) { this.path = null; this.pathEnd = null; this.finishIntro() } }
  private finishIntro() {
    this.setOutdoor(false)
    for (const d of this.house.doors) if (d.front) d.target = 0
    this.pos.copy(this.house.rooms.hall.spawn)
    this.yaw = Math.atan2(4 - -1.5, 4.6 - -1) // face the five guests
    this.pitch = -0.04
    this.enterRoom('hall', true)
    this.mode = 'explore'
    this.emit('intro', 'done')
  }
  /** Start without the opening shot (resumed case, reduced motion). */
  startExploring() {
    this.setOutdoor(false)
    for (const d of this.house.doors) if (d.front) { d.target = 0; d.open = 0 }
    if (this.mode === 'idle' || this.mode === 'cinematic') {
      this.pos.copy(this.house.rooms.hall.spawn)
      this.yaw = Math.atan2(4 - -1.5, 4.6 - -1); this.pitch = -0.04
      this.enterRoom('hall', true)
    }
    this.path = null
    this.mode = 'explore'
  }
  private setOutdoor(on: boolean) {
    this.outdoor = on
    this.house.exterior.visible = on
    if (this.rain) this.rain.visible = on
    ;(this.scene.fog as THREE.FogExp2).density = on ? 0.018 : 0.028
    for (const r of Object.values(this.house.rooms)) r.group.visible = on ? r.key === 'hall' : (r.key === this.room || r.key === 'hall' || this.room === 'hall')
  }

  /** Face-to-face interrogation: walk the camera up to the suspect, at eye level. */
  focusSuspect(id: string) {
    const s = this.house.suspects[id]
    if (!s) return
    if (this.mode === 'explore') this.saved = { pos: this.pos.clone(), yaw: this.yaw, pitch: this.pitch }
    const head = new THREE.Vector3(); s.head.getWorldPosition(head)
    const dir = v3(Math.sin(s.yaw), 0, Math.cos(s.yaw))
    const to = head.clone().addScaledVector(dir, 1.45).add(v3(0.2, 0.04, 0))
    const look = head.clone().add(v3(0.12, -0.04, 0))
    const from = this.camera.position.clone()
    const fromLook = from.clone().add(this.camera.getWorldDirection(new THREE.Vector3()))
    if (this.opts.reducedMotion) this.play([{ t: 0, pos: to, look }], () => (this.mode = 'focus'))
    else this.play([{ t: 0, pos: from, look: fromLook }, { t: 0.9, pos: to, look }], () => (this.mode = 'focus'))
  }
  releaseFocus() {
    if (!this.saved) { this.mode = 'explore'; return }
    const s = this.saved
    this.saved = null
    this.pos.copy(s.pos); this.yaw = s.yaw; this.pitch = s.pitch
    this.path = null
    this.mode = 'explore'
  }

  /** Ending shot. Presentation only: the outcome and the accused come from the server's verdict. */
  playEnding(outcome: 'won' | 'lost', accused?: string | null) {
    this.setOutdoor(false)
    this.enterRoom('hall', true)
    const s = accused ? this.house.suspects[accused] : null
    const centre = v3(-1.5, 1.5, 0)
    if (outcome === 'won' && s) {
      const head = new THREE.Vector3(); s.head.getWorldPosition(head)
      const dir = v3(Math.sin(s.yaw), 0, Math.cos(s.yaw))
      this.play([
        { t: 0, pos: head.clone().addScaledVector(dir, 4.2).setY(2.2), look: head },
        { t: this.opts.reducedMotion ? 0.01 : 6, pos: head.clone().addScaledVector(dir, 1.6).setY(head.y + 0.05), look: head },
      ])
    } else {
      this.dim = 0.45
      this.play([
        { t: 0, pos: v3(-1.5, 1.7, 3.5), look: centre },
        { t: this.opts.reducedMotion ? 0.01 : 8, pos: v3(-1.5, 5.2, 5.4), look: v3(-1.5, 0.8, -0.5) },
      ], () => this.strike(0.8))
    }
  }
  endEnding() { this.dim = 1; this.startExploring() }
  private strike(strength = 1) {
    if (this.opts.reducedMotion) { this.emit('sound', 'thunder', strength * 0.6); return }
    this.flashT = 0
    this.flashStrength = strength
    this.emit('sound', 'thunder', strength)
  }
  private flashStrength = 1

  // ───────────────────────── inspection stage ─────────────────────────
  private buildStage() {
    this.stage.background = new THREE.Color(0x0c0907)
    const keyL = new THREE.SpotLight(0xffe2b8, 40, 12, 0.6, 0.5, 1.2); keyL.position.set(2, 3, 3)
    const rim = new THREE.DirectionalLight(0x8fb0ff, 1.6); rim.position.set(-3, 2, -3)
    const fill = new THREE.HemisphereLight(0xfff0d8, 0x140c08, 0.6)
    this.stage.add(keyL, keyL.target, rim, fill, this.stageObj)
    const plinth = new THREE.Mesh(new THREE.CircleGeometry(2.2, 48), new THREE.MeshStandardMaterial({ color: 0x1a120c, roughness: 0.6 }))
    plinth.rotation.x = -Math.PI / 2; plinth.position.y = -0.75
    this.stage.add(plinth)
  }
  /** Show an object close up. `text` is what the server returned for it (decides extra close-up models). */
  inspect(id: string | null, text: string, wideLayout = true) {
    this.clearStage()
    const holder = new THREE.Group()
    const item = id ? this.house.items.find((i) => i.kind === 'object' && i.id === id) : null
    const parts: THREE.Object3D[] = []
    if (item && id !== 'g_victim') {
      const c = item.root.clone(true)
      c.position.set(0, 0, 0); c.rotation.set(0, 0, 0)
      parts.push(c)
    }
    parts.push(...modelsForText(this.M, text))
    parts.forEach((p, i) => {
      const box = new THREE.Box3().setFromObject(p)
      const size = box.getSize(new THREE.Vector3()), c = box.getCenter(new THREE.Vector3())
      // side by side: what you examined, then the close-up of what the server said you found
      const n = parts.length
      const s = (n === 1 ? 1.4 : 1.05) / Math.max(size.x, size.y, size.z, 0.01)
      const wrap = new THREE.Group()
      p.position.sub(c)
      wrap.add(p); wrap.scale.setScalar(s)
      wrap.position.set(n === 1 ? 0 : (i - (n - 1) / 2) * 1.25, 0, 0)
      holder.add(wrap)
    })
    this.stageObj.add(holder)
    this.stageRot.set(0.25, 0.4)
    this.stageZoom = parts.length > 1 ? 3.8 : 3.2
    this.stageShift = wideLayout ? 0.55 : 0
    this.mode = 'inspect'
    this.unlock()
  }
  endInspect() { this.clearStage(); this.mode = 'explore' }
  private clearStage() {
    // clones share geometry/materials with the world; only dispose what the stage created itself
    for (const c of [...this.stageObj.children]) this.stageObj.remove(c)
  }

  // ───────────────────────── portraits ─────────────────────────
  /** Render a head-and-shoulders portrait of each suspect from the actual 3D models. */
  portraits(): Record<string, string> {
    const out: Record<string, string> = {}
    const cam = new THREE.PerspectiveCamera(26, 0.86, 0.05, 20)
    const W = 172, H = 200
    const pr = this.renderer.getPixelRatio()
    const c = document.createElement('canvas'); c.width = W; c.height = H
    const g = c.getContext('2d')!
    const wasOutdoor = this.outdoor
    if (wasOutdoor) this.setOutdoor(false)
    const vis = Object.values(this.house.rooms).map((r) => r.group.visible)
    this.house.rooms.hall.group.visible = true
    for (const [id, s] of Object.entries(this.house.suspects)) {
      const head = new THREE.Vector3(); s.head.getWorldPosition(head)
      const dir = v3(Math.sin(s.yaw), 0, Math.cos(s.yaw))
      cam.position.copy(head).addScaledVector(dir, 1.25).add(v3(0, 0.02, 0))
      cam.lookAt(head.clone().add(v3(0, -0.1, 0)))
      s.update(0, 0.016, cam.position, false)
      this.renderer.setScissorTest(true)
      this.renderer.setViewport(0, 0, W / pr, H / pr); this.renderer.setScissor(0, 0, W / pr, H / pr)
      this.renderer.render(this.scene, cam)
      const ch = this.canvas.height
      g.clearRect(0, 0, W, H)
      g.drawImage(this.canvas, 0, ch - H, W, H, 0, 0, W, H)
      out[id] = c.toDataURL('image/webp', 0.85)
    }
    this.renderer.setScissorTest(false)
    Object.values(this.house.rooms).forEach((r, i) => (r.group.visible = vis[i]!))
    if (wasOutdoor) this.setOutdoor(true)
    this.resize()
    return out
  }

  // ───────────────────────── loop ─────────────────────────
  pause() { this.running = false; cancelAnimationFrame(this.raf) }
  resume() { if (this.running || !this.house) return; this.running = true; this.clock.getDelta(); this.loop() }
  private loop = () => {
    if (!this.running) return
    this.raf = requestAnimationFrame(this.loop)
    const dt = Math.min(this.clock.getDelta(), 0.05)
    const t = this.clock.elapsedTime
    this.frame++
    if (this.mode === 'inspect') { this.renderStage(dt, t); return }
    if (this.mode === 'explore') this.move(dt)
    if (this.mode === 'cinematic') this.stepPath(dt)
    if (this.mode === 'explore' || this.mode === 'focus' || this.mode === 'idle') {
      if (this.mode !== 'focus') {
        this.camera.position.set(this.pos.x, EYE + (this.opts.reducedMotion ? 0 : Math.sin(this.walk * 2) * 0.03), this.pos.z)
        this.camera.rotation.set(this.pitch, this.yaw, 0)
      }
    }
    this.animate(dt, t)
    if (this.mode === 'explore') this.updateTarget(t)
    if (this.opts.quality === 'medium' && this.frame % 4 === 0) this.key.shadow.needsUpdate = true
    this.renderer.render(this.scene, this.camera)
  }
  private move(dt: number) {
    if (!this.enabled) return
    const k = this.keys
    let fx = (k.has('KeyW') || k.has('ArrowUp') ? 1 : 0) - (k.has('KeyS') || k.has('ArrowDown') ? 1 : 0) + -this.touch.y
    let sx = (k.has('KeyD') ? 1 : 0) - (k.has('KeyA') ? 1 : 0) + this.touch.x
    if (!this.locked) { // without pointer lock, the arrow keys turn instead of strafing
      if (k.has('ArrowLeft')) this.yaw += dt * 1.8
      if (k.has('ArrowRight')) this.yaw -= dt * 1.8
    } else { sx += (k.has('ArrowRight') ? 1 : 0) - (k.has('ArrowLeft') ? 1 : 0) }
    const len = Math.hypot(fx, sx)
    if (len < 0.05) { this.walk *= 0.9; return }
    if (len > 1) { fx /= len; sx /= len }
    const speed = (k.has('ShiftLeft') || k.has('ShiftRight') ? 4.6 : 2.7) * dt
    const f = v3(-Math.sin(this.yaw), 0, -Math.cos(this.yaw)), r = v3(Math.cos(this.yaw), 0, -Math.sin(this.yaw))
    const dx = (f.x * fx + r.x * sx) * speed, dz = (f.z * fx + r.z * sx) * speed
    if (!this.blocked(this.pos.x + dx, this.pos.z)) this.pos.x += dx
    if (!this.blocked(this.pos.x, this.pos.z + dz)) this.pos.z += dz
    const before = Math.floor(this.walk / Math.PI)
    this.walk += speed * 3.2
    if (Math.floor(this.walk / Math.PI) !== before) { this.stepSide ^= 1; this.emit('sound', 'step') }
    const r2 = this.roomAt(this.pos.x, this.pos.z)
    if (r2 && r2 !== this.room) this.enterRoom(r2)
  }
  private blocked(x: number, z: number) {
    for (const c of this.house.colliders) {
      if (x + RADIUS > c.min.x && x - RADIUS < c.max.x && z + RADIUS > c.min.y && z - RADIUS < c.max.y) return true
    }
    return false
  }
  private animate(dt: number, t: number) {
    const H = this.house
    // doors
    for (const d of H.doors) {
      if (Math.abs(d.open - d.target) > 0.001) {
        d.open += (d.target - d.open) * Math.min(1, dt * (this.opts.reducedMotion ? 30 : 3.2))
        d.pivot.rotation.y = d.base + d.swing * d.open * Math.PI * 0.45
        if (!d.front) {
          if (d.open > 0.35) d.collider.makeEmpty()
          else if (d.collider.isEmpty()) this.restoreDoorCollider(d)
        }
        this.key.shadow.needsUpdate = true
      }
    }
    // people
    const look = this.camera.position
    for (const [id, s] of Object.entries(H.suspects)) {
      const near = s.home.distanceTo(look) < 7.5
      s.update(t, dt, near ? look : null, this.talking === id)
      const av = this.avatars[id]
      if (av) {
        av.mixer.update(dt)          // identical idle for every suspect
        if (this.talking === id && !this.opts.reducedMotion) av.nod(Math.sin(t * 9) * 0.04)
      }
    }
    // fire, candles, clock pendulum
    const still = this.opts.reducedMotion
    for (const f of H.fires) {
      const n = still ? 1 : 0.8 + Math.sin(t * 11) * 0.08 + Math.sin(t * 23.7) * 0.06 + Math.random() * 0.08
      f.light.intensity = 10 * n * this.dim
      f.mesh.scale.y = 0.45 * n
    }
    if (!still) for (let i = 0; i < H.flames.length; i++) { const f = H.flames[i]!; f.scale.y = 1 + Math.sin(t * 9 + i * 1.3) * 0.12 + Math.random() * 0.05 }
    for (const p of H.pendulums) p.rotation.z = Math.sin(t * Math.PI * 0.95) * (still ? 0.05 : 0.12)
    // dimming for the failed-case ending
    for (const r of Object.values(H.rooms)) r.lights.forEach((l, i) => { if (!H.fires.some((f) => f.light === l)) l.intensity += (r.base[i]! * this.dim - l.intensity) * Math.min(1, dt * 2) })
    // storm
    if (this.frame % 2 === 0) this.storm.draw()
    this.nextFlash -= dt
    if (this.nextFlash < 0 && !this.opts.reducedMotion) { this.nextFlash = (this.outdoor ? 5 : 14) + Math.random() * 16; this.strike(0.5 + Math.random() * 0.5) }
    if (this.flashT >= 0) {
      this.flashT += dt
      const f = this.flashT < 0.08 ? 1 : this.flashT < 0.16 ? 0.2 : this.flashT < 0.26 ? 0.8 : Math.max(0, 1 - (this.flashT - 0.26) * 3)
      this.flash.intensity = f * (this.outdoor ? 3.2 : 1.1) * this.flashStrength
      this.storm.setFlash(f * this.flashStrength)
      if (this.flashT > 0.7) { this.flashT = -1; this.flash.intensity = 0; this.storm.setFlash(0) }
    }
    if (this.rain?.visible) {
      const pos = this.rain.geometry.attributes.position as THREE.BufferAttribute
      const a = pos.array as Float32Array
      const cx = this.camera.position.x, cz = this.camera.position.z
      for (let i = 0; i < a.length; i += 6) {
        a[i + 1]! -= dt * 22; a[i + 4]! -= dt * 22
        if (a[i + 4]! < 0) { const x = cx + (Math.random() - 0.5) * 40, z = cz + (Math.random() - 0.5) * 40, y = 14 + Math.random() * 6; a[i] = x; a[i + 1] = y; a[i + 2] = z; a[i + 3] = x - 0.04; a[i + 4] = y - 0.55; a[i + 5] = z }
      }
      pos.needsUpdate = true
    }
    if (this.dust?.visible) {
      this.dust.rotation.y += dt * 0.01
      ;(this.dust.material as THREE.PointsMaterial).opacity = 0.35 + Math.sin(t * 0.5) * 0.08
    }
  }
  private doorBoxes = new Map<string, THREE.Box2>()
  private restoreDoorCollider(d: Mansion['doors'][number]) {
    const b = this.doorBoxes.get(d.id)
    if (b) d.collider.copy(b)
  }
  private updateTarget(t: number) {
    const item = this.castFrom(new THREE.Vector2(0, 0))
    if (item !== this.target) {
      this.target = item
      this.emit('prompt', item ? this.toTarget(item) : null)
    }
    if (t - this.nearbyAt > 0.3) {
      this.nearbyAt = t
      const list = this.house.items
        .filter((i) => this.reachable(i))
        .map((i) => ({ i, d: Math.hypot(i.pos.x - this.pos.x, i.pos.z - this.pos.z) }))
        .filter((x) => x.d < (x.i.kind === 'suspect' ? 5 : 4.2))
        .sort((a, b) => a.d - b.d).slice(0, 6)
      const key = list.map((x) => x.i.id + (this.examined.has(x.i.id) ? '*' : '')).join(',')
      if (key !== this.nearbyKey) { this.nearbyKey = key; this.emit('nearby', list.map((x) => this.toTarget(x.i, x.d))) }
    }
  }
  private renderStage(dt: number, t: number) {
    if (!this.opts.reducedMotion) this.stageRot.y += dt * 0.25
    for (const row of this.stageObj.children) for (const w of row.children) w.rotation.set(this.stageRot.x, this.stageRot.y, 0)
    const z = this.stageZoom
    this.stageCam.position.set(this.stageShift * z * 0.35, 0.35, z)
    this.stageCam.lookAt(this.stageShift * z * 0.35 - this.stageShift * 0.9, 0, 0)
    this.renderer.render(this.stage, this.stageCam)
  }

  // ───────────────────────── particles ─────────────────────────
  private buildRain() {
    const N = 1800
    const a = new Float32Array(N * 6)
    for (let i = 0; i < N; i++) {
      const x = (Math.random() - 0.5) * 40, z = (Math.random() - 0.5) * 40 + 20, y = Math.random() * 20
      a.set([x, y, z, x - 0.04, y - 0.55, z], i * 6)
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(a, 3))
    this.rain = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: 0x9fb4d8, transparent: true, opacity: 0.35 }))
    this.rain.frustumCulled = false
    this.rain.visible = false
    this.scene.add(this.rain)
  }
  private buildDust() {
    if (this.dust) { this.scene.remove(this.dust); this.dust.geometry.dispose(); (this.dust.material as THREE.Material).dispose(); this.dust = null }
    if (!this.house || this.opts.quality !== 'high' || this.opts.reducedMotion) return
    const r = this.house.rooms[this.room]
    const N = 260, a = new Float32Array(N * 3)
    for (let i = 0; i < N; i++) a.set([r.min.x + Math.random() * (r.max.x - r.min.x), Math.random() * r.height, r.min.y + Math.random() * (r.max.y - r.min.y)], i * 3)
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(a, 3))
    this.dust = new THREE.Points(g, new THREE.PointsMaterial({ color: 0xf5c780, size: 0.02, transparent: true, opacity: 0.35, depthWrite: false, blending: THREE.AdditiveBlending }))
    const c = v3((r.min.x + r.max.x) / 2, 0, (r.min.y + r.max.y) / 2)
    this.dust.geometry.translate(-c.x, 0, -c.z); this.dust.position.copy(c)
    this.scene.add(this.dust)
  }

  // ───────────────────────── optional real art ─────────────────────────
  /**
   * Optional production models: public/mansion/models.json maps an object or suspect id to a GLB under
   * /mansion/models/. Each model is scaled into the footprint of the procedural stand-in it replaces.
   * The file ships empty; nothing here invents asset URLs.
   */
  /** Swap the procedural people for rigged models; anyone whose model fails stays procedural. */
  private async loadPeople() {
    let got: Partial<Record<string, Avatar>>
    try { got = await loadAvatars(PEOPLE) } catch (e) { console.warn('[mansion] models not loaded, keeping placeholders', e); return }
    if (this.gone) return
    // all five suspects switch together, or none do, so no one looks different from the rest
    const ids = Object.keys(this.house.suspects)
    if (ids.every((id) => got[id])) {
      for (const id of ids) {
        const h = this.house.suspects[id]!, av = got[id]!
        for (const c of h.group.children) c.visible = false
        h.group.add(av.root); this.avatars[id] = av
      }
    }
    const body = this.house.victim?.children[0]
    if (got.victim && body) {
      for (const c of body.children) c.visible = false
      body.add(got.victim.root)           // the body group is already laid face down; no animation runs on it
    }
    this.key.shadow.needsUpdate = true
  }
  private async loadOverrides() {
    let map: Record<string, string> = {}
    try { const r = await fetch('/mansion/models.json', { cache: 'no-cache' }); if (r.ok) map = await r.json() } catch { return }
    const entries = Object.entries(map).filter(([, url]) => typeof url === 'string' && /^\/mansion\/models\/[\w-]+\.glb$/.test(url))
    if (!entries.length) return
    const { GLTFLoader } = await import('three/examples/jsm/loaders/GLTFLoader.js')
    const loader = new GLTFLoader()
    for (const [id, url] of entries) {
      const item = this.house.items.find((i) => i.id === id && (i.kind === 'object' || i.kind === 'suspect'))
      if (!item) continue
      try {
        const gltf = await loader.loadAsync(url)
        const model = gltf.scene
        const box = new THREE.Box3().setFromObject(item.root)
        const size = box.getSize(new THREE.Vector3())
        const mbox = new THREE.Box3().setFromObject(model), msize = mbox.getSize(new THREE.Vector3())
        model.scale.setScalar(size.y / Math.max(msize.y, 0.001))
        model.traverse((o) => { (o as THREE.Mesh).castShadow = true; (o as THREE.Mesh).receiveShadow = true })
        item.root.children.forEach((c) => (c.visible = false))
        item.root.add(model)
      } catch { /* keep the procedural stand-in */ }
    }
  }

  // ───────────────────────── lifecycle ─────────────────────────
  resize() {
    const p = this.canvas.parentElement
    const w = p?.clientWidth || window.innerWidth, h = p?.clientHeight || window.innerHeight
    if (!w || !h) return
    this.renderer.setSize(w, h, false)
    this.camera.aspect = w / h
    this.camera.fov = w / h < 0.8 ? 80 : 68
    this.camera.updateProjectionMatrix()
    this.stageCam.aspect = w / h
    this.stageCam.updateProjectionMatrix()
  }
  dispose() {
    this.gone = true
    this.pause()
    this.disposers.forEach((d) => d())
    this.unlock()
    const seen = new Set<any>()
    const free = (x: any) => { if (x && !seen.has(x)) { seen.add(x); x.dispose?.() } }
    for (const sc of [this.scene, this.stage]) sc.traverse((o: any) => {
      free(o.geometry)
      const mats = Array.isArray(o.material) ? o.material : o.material ? [o.material] : []
      for (const m of mats) { for (const k of Object.keys(m)) if (m[k]?.isTexture) free(m[k]); free(m) }
    })
    free(this.env)
    free(this.storm.texture)
    this.key.shadow.map?.dispose()
    this.renderer.dispose()
    this.renderer.forceContextLoss()
  }

}

/** True if this browser can run the 3D mode. */
export function webglAvailable() {
  try {
    const c = document.createElement('canvas')
    return !!(c.getContext('webgl2') || c.getContext('webgl'))
  } catch { return false }
}
