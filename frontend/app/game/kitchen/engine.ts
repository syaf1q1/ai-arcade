// KitchenEngine: the Fridge Wars restaurant in 3D. A fixed-camera scene (no free movement) whose objects are
// the interface: ingredient trays, the bowl, the waiter, the kitchen crew and the judging table.
// It holds no rules. The Vue layer decides what is in the bowl and what the server said; the engine only
// shows it and reports clicks/drags. Scores and outcomes are never computed here.
import * as THREE from 'three'
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'
import { buildHuman, type Human, type HumanSpec } from '../mansion/humans'
import { loadAvatars, type Avatar, type Look } from '../avatars'
import { FOOD, FOODS, type Category } from './catalog'
import { ingredientModel, dishModel, mat } from './food'

export type Quality = 'low' | 'high'
export type Scene = 'intro' | 'counter' | 'collect' | 'kitchen' | 'judging' | 'reveal' | 'tasting' | 'refused' | 'redo'
export type Actor = 'hana' | 'ray' | 'mei' | 'safety'
type Handlers = {
  pick: (id: string, from?: THREE.Vector3) => void
  unpick: (id: string) => void
  give: () => void
  hover: (label: string | null) => void
  intro: (phase: 'outside' | 'inside' | 'welcome' | 'bowl' | 'done') => void
  sound: (cue: 'drop' | 'lift' | 'step' | 'plate' | 'sizzle' | 'chop' | 'scan' | 'whoosh' | 'bowl') => void
  done: (what: 'collect' | 'tasting' | 'reveal') => void
}
interface Tween { t: number; d: number; fn: (u: number) => void; end?: () => void }
interface Tray { id: string; group: THREE.Group; items: THREE.Object3D[]; hit: THREE.Mesh; rim: THREE.Mesh; check: THREE.Mesh; pos: THREE.Vector3 }

const v3 = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z)
const ease = (x: number) => x * x * (3 - 2 * x)
const COUNTER_Y = 0.95
const BOWL = v3(1.05, COUNTER_Y, 0.5)
const CAM_HOME = { pos: v3(-0.25, 2.25, 3.0), look: v3(-0.25, 0.62, 0) }

const LOOKS: Record<string, HumanSpec> = {
  waiter: { skin: 0xe0ac8a, hair: 0x3b2416, hairStyle: 'short', coat: 0x1f1f25, coat2: 0x2c2c33, trousers: 0x1f1f25, shirt: 0xffffff, height: 1.74, build: 'average', extras: ['bowtie', 'vest'] },
  hana: { skin: 0xf1c9a8, hair: 0x1b1410, hairStyle: 'bun', coat: 0x32b8b2, coat2: 0x258f8a, trousers: 0x37474f, shirt: 0xffffff, height: 1.62, build: 'slim', extras: ['apron', 'glasses'] },
  ray: { skin: 0xc68b62, hair: 0x2b1a12, hairStyle: 'short', coat: 0xf7f7f2, coat2: 0xe2e2dc, trousers: 0x263238, shirt: 0xffffff, height: 1.82, build: 'broad', extras: ['scarf'] },
  mei: { skin: 0xf3d2b8, hair: 0x4a2b1a, hairStyle: 'bob', coat: 0x65b741, coat2: 0x4e9a33, trousers: 0x37474f, shirt: 0xf5f5f5, height: 1.64, build: 'slim', extras: ['notebook'] },
  kai: { skin: 0xa8714f, hair: 0x1d1b22, hairStyle: 'slick', coat: 0x38251b, coat2: 0x70452c, trousers: 0x38251b, shirt: 0xfff2dc, height: 1.8, build: 'average', extras: ['glasses', 'tie'] },
  guest1: { skin: 0xd8a07a, hair: 0x6b3a1e, hairStyle: 'bob', coat: 0xef5350, coat2: 0xc62828, trousers: 0x37474f, shirt: 0xffffff, height: 1.66, build: 'slim', extras: [] },
  guest2: { skin: 0x8d5a3c, hair: 0x111111, hairStyle: 'short', coat: 0x5c6bc0, coat2: 0x3f51b5, trousers: 0x263238, shirt: 0xffffff, height: 1.78, build: 'average', extras: [] },
}

// Rigged models (CC0, public/models/people) recoloured per character; the mannequins above stay as fallback.
const MODELS: Record<string, Look> = {
  waiter: { file: 'Suit', height: 1.74, colors: { Skin: '#e0ac8a', Black: '#1f1f25', Hair_Blond: '#3b2416', Hair_Brown: '#3b2416' } },
  hana: { file: 'Casual', height: 1.62, colors: { Skin: '#f1c9a8', White: '#32b8b2', Grey: '#37474f', Hair_Brown: '#1b1410', Hair_Blond: '#1b1410' } },
  ray: { file: 'Adventurer', height: 1.8, colors: { Skin: '#c68b62', Green: '#f7f7f2', LightGreen: '#ffffff', Brown2: '#263238', Brown_02: '#263238', Gold: '#ef5350' } },
  mei: { file: 'Formal', height: 1.64, colors: { Skin: '#f3d2b8', LimeGreen: '#65b741', Red: '#4a2b1a' } },
  kai: { file: 'Suit', height: 1.8, colors: { Skin: '#a8714f', Black: '#70452c', White: '#fff2dc', Hair_Blond: '#1d1b22', Hair_Brown: '#1d1b22' } },
  guest1: { file: 'Punk', height: 1.66, colors: { Skin: '#d8a07a', Pink: '#ef5350' } },
  guest2: { file: 'Casual', height: 1.74, colors: { Skin: '#8d5a3c', White: '#5c6bc0', Hair_Brown: '#111111', Hair_Blond: '#111111' } },
}

function canvasTex(w: number, h: number, draw: (g: CanvasRenderingContext2D) => void, repeat?: [number, number]) {
  const c = document.createElement('canvas'); c.width = w; c.height = h
  draw(c.getContext('2d')!)
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4
  if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(...repeat) }
  return t
}
function mesh(geo: THREE.BufferGeometry, material: THREE.Material, x = 0, y = 0, z = 0, shadow = true) {
  const o = new THREE.Mesh(geo, material); o.position.set(x, y, z); o.castShadow = shadow; o.receiveShadow = true; return o
}
const box = (w: number, h: number, d: number, material: THREE.Material, x = 0, y = 0, z = 0) => mesh(new THREE.BoxGeometry(w, h, d), material, x, y, z)

export class KitchenEngine {
  readonly canvas: HTMLCanvasElement
  private r: THREE.WebGLRenderer
  private scene = new THREE.Scene()
  private cam = new THREE.PerspectiveCamera(50, 1, 0.05, 120)
  private clock = new THREE.Clock()
  private raf = 0
  private running = false
  private quality: Quality
  private reduced: boolean
  private on_: Partial<Handlers> = {}
  private off: (() => void)[] = []
  private tweens: Tween[] = []
  private env: THREE.Texture | null = null

  private camPos = CAM_HOME.pos.clone()
  private camLook = CAM_HOME.look.clone()
  private trays: Tray[] = []
  private trayRoot = new THREE.Group()
  private bowl = new THREE.Group()
  private bowlPieces = new Map<string, THREE.Object3D>()
  private bowlHome = new THREE.Group()
  private people: Record<string, Human> = {}
  private talking: string | null = null
  private avatars: Record<string, Avatar> = {}
  private walking = new Set<Human>()
  private disposed = false
  private props: { hat?: THREE.Object3D; clip?: THREE.Object3D } = {}
  private actor: Actor | null = null
  private steam: THREE.Points | null = null
  private sizzle: THREE.Points | null = null
  private scanBar: THREE.Mesh | null = null
  private plate: THREE.Group | null = null
  private cloche: THREE.Group | null = null
  private fork: THREE.Mesh | null = null
  private exterior = new THREE.Group()
  private hits: THREE.Object3D[] = []
  private hover: Tray | null = null
  private drag: { id: string; ghost: THREE.Object3D; startX: number; startY: number; moved: boolean; pointer: number } | null = null
  private ray = new THREE.Raycaster()
  private interactive = true
  private inspectPlate = false
  private plateSpin = 0
  private sceneName: Scene = 'counter'
  private selected = new Set<string>()

  constructor(canvas: HTMLCanvasElement, opts: { quality: Quality; reducedMotion: boolean }) {
    this.canvas = canvas
    this.quality = opts.quality
    this.reduced = opts.reducedMotion
    this.r = new THREE.WebGLRenderer({ canvas, antialias: opts.quality === 'high', powerPreference: 'high-performance' })
    this.r.outputColorSpace = THREE.SRGBColorSpace
    this.r.toneMapping = THREE.ACESFilmicToneMapping
    this.r.toneMappingExposure = 1.15
    this.r.shadowMap.type = THREE.PCFSoftShadowMap
  }
  on<K extends keyof Handlers>(k: K, fn: Handlers[K]) { this.on_[k] = fn }
  private emit<K extends keyof Handlers>(k: K, ...a: Parameters<Handlers[K]>) { (this.on_[k] as any)?.(...a) }
  private tween(d: number, fn: (u: number) => void, end?: () => void) {
    if (this.reduced) d = Math.min(d, 0.05)
    this.tweens.push({ t: 0, d: Math.max(0.001, d), fn, end })
  }
  private wait(d: number) { return new Promise<void>((res) => this.tween(d, () => {}, res)) }
  private anim(d: number, fn: (u: number) => void) { return new Promise<void>((res) => this.tween(d, fn, res)) }

  async init() {
    const pm = new THREE.PMREMGenerator(this.r)
    this.env = pm.fromScene(new RoomEnvironment(), 0.04).texture
    pm.dispose()
    this.scene.environment = this.env
    this.scene.environmentIntensity = 0.35
    this.scene.background = new THREE.Color(0x2a1a12)
    this.build()
    this.loadModels()
    this.setCategory('veg')
    this.applyQuality()
    this.listen()
    this.resize()
    this.r.compile(this.scene, this.cam)
    this.running = true
    this.clock.start()
    this.loop()
  }

  // ───────────────────────── world ─────────────────────────
  private build() {
    const S = this.scene
    // lights: warm, bright, cheerful
    S.add(new THREE.HemisphereLight(0xfff2dc, 0x70452c, 1.1))
    const sun = new THREE.DirectionalLight(0xffe2b0, 2.4)
    sun.position.set(-3, 7, 5); sun.target.position.set(0.5, 0.5, -1)
    sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048)
    Object.assign(sun.shadow.camera, { left: -6, right: 6, top: 6, bottom: -6, near: 1, far: 20 }); sun.shadow.bias = -0.0005; sun.shadow.normalBias = 0.02
    S.add(sun, sun.target)
    for (const [x, z, c, i] of [[-1, 0.6, 0xffc98a, 6], [1.4, 0.4, 0xffc98a, 5], [-0.5, -4.3, 0xffe0b0, 9], [3.9, -1.2, 0xffd59a, 6], [-3.8, 1.2, 0xffc98a, 4]] as const) {
      const l = new THREE.PointLight(c, i, 7, 1.6); l.position.set(x, 2.6, z); S.add(l)
    }

    // floor + walls
    const tiles = canvasTex(256, 256, (g) => { for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) { g.fillStyle = (x + y) % 2 ? '#2a8f8a' : '#fff2dc'; g.fillRect(x * 64, y * 64, 64, 64); g.strokeStyle = 'rgba(0,0,0,.12)'; g.strokeRect(x * 64, y * 64, 64, 64) } }, [8, 7])
    const floor = mesh(new THREE.PlaneGeometry(16, 14), new THREE.MeshStandardMaterial({ map: tiles, roughness: 0.35 }), 0, 0, 0, false)
    floor.rotation.x = -Math.PI / 2; floor.position.z = 0.5; S.add(floor)
    const wallTex = canvasTex(256, 256, (g) => { g.fillStyle = '#fff2dc'; g.fillRect(0, 0, 256, 256); g.fillStyle = 'rgba(255,184,77,.18)'; for (let i = 0; i < 256; i += 32) g.fillRect(i, 0, 14, 256) }, [6, 2])
    const wallM = new THREE.MeshStandardMaterial({ map: wallTex, roughness: 0.85 })
    const tealM = mat('#32b8b2', 0.5), woodM = this.wood(), creamM = mat('#fff2dc', 0.6), steel = mat('#c5ced6', 0.28, { metalness: 0.85 })
    // back wall with the kitchen service window (opening x -1.7..1.7, y 1.05..2.35)
    for (const [w, x] of [[4.3, -3.85], [4.3, 3.85]] as const) { S.add(box(w, 3.4, 0.2, wallM, x, 1.7, -3)); S.add(box(w, 1.0, 0.22, tealM, x, 0.5, -2.98)) }
    S.add(box(3.4, 1.05, 0.2, wallM, 0, 0.525, -3)); S.add(box(3.4, 1.05, 0.22, tealM, 0, 0.525, -2.98))
    S.add(box(3.4, 1.05, 0.2, wallM, 0, 2.875, -3))
    S.add(box(3.6, 0.08, 0.5, steel, 0, 1.06, -3)) // pass shelf
    for (const x of [-6, 6]) S.add(box(0.2, 3.4, 14, wallM, x, 1.7, 0))
    const ceil = mesh(new THREE.PlaneGeometry(12, 14), mat('#fbe7c6', 0.9), 0, 3.4, 0, false); ceil.rotation.x = Math.PI / 2; S.add(ceil)
    // neon sign above the window
    const sign = canvasTex(1024, 256, (g) => {
      g.fillStyle = '#38251b'; g.fillRect(0, 0, 1024, 256)
      g.font = '900 150px "Arial Black", Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'
      g.shadowColor = '#ffb84d'; g.shadowBlur = 30; g.fillStyle = '#ffb84d'; g.fillText('FRIDGE WARS', 512, 118, 940)
      g.shadowBlur = 0; g.font = 'italic 700 46px Georgia, serif'; g.fillStyle = '#fff2dc'; g.fillText('Leftover Legends', 512, 215)
    })
    const signM = new THREE.MeshStandardMaterial({ map: sign, emissive: 0xffffff, emissiveMap: sign, emissiveIntensity: 0.6, roughness: 0.6 })
    S.add(mesh(new THREE.PlaneGeometry(2.6, 0.65), signM, 0, 2.95, -2.88, false))
    // menu boards
    const menu = (title: string, lines: string[]) => canvasTex(384, 512, (g) => {
      g.fillStyle = '#263238'; g.fillRect(0, 0, 384, 512); g.strokeStyle = '#70452c'; g.lineWidth = 18; g.strokeRect(0, 0, 384, 512)
      g.fillStyle = '#ffb84d'; g.font = '700 40px Georgia, serif'; g.textAlign = 'center'; g.fillText(title, 192, 70)
      g.fillStyle = '#fff2dc'; g.font = '28px Georgia, serif'; lines.forEach((l, i) => g.fillText(l, 192, 140 + i * 56))
    })
    S.add(mesh(new THREE.PlaneGeometry(1.1, 1.45), new THREE.MeshStandardMaterial({ map: menu('TODAY', ['Your leftovers', 'Our imagination', 'One honest judge', '— no menu —']), roughness: 0.8 }), -3.4, 2.0, -2.88, false))
    S.add(mesh(new THREE.PlaneGeometry(1.1, 1.45), new THREE.MeshStandardMaterial({ map: menu('THE RULES', ['Pick up to 12', 'Tell us allergies', 'Judge needs 7/10', 'Two redos max']), roughness: 0.8 }), 3.4, 2.0, -2.88, false))
    // pendant lamps
    for (const x of [-1.2, 0.2, 1.6]) {
      S.add(mesh(new THREE.CylinderGeometry(0.006, 0.006, 1.1, 6), steel, x, 2.85, 0.45))
      S.add(mesh(new THREE.ConeGeometry(0.22, 0.2, 24, 1, true), mat('#ffb84d', 0.4, { side: THREE.DoubleSide }), x, 2.25, 0.45))
      S.add(mesh(new THREE.SphereGeometry(0.07, 12, 8), new THREE.MeshStandardMaterial({ color: 0xfff2dc, emissive: 0xffd59a, emissiveIntensity: 2 }), x, 2.17, 0.45, false))
    }

    // ── the preparation counter ──
    const top = box(5.0, 0.07, 1.0, woodM, 0, COUNTER_Y - 0.035, 0.55); S.add(top)
    S.add(box(4.9, COUNTER_Y - 0.07, 0.9, creamM, 0, (COUNTER_Y - 0.07) / 2, 0.55))
    S.add(box(4.92, 0.12, 0.04, tealM, 0, 0.75, 1.01))
    for (let i = 0; i < 6; i++) S.add(box(0.7, 0.5, 0.02, mat('#ffe7c2', 0.7), -2.0 + i * 0.8, 0.38, 1.005))
    S.add(this.trayRoot)

    // bowl (ceramic, with depth)
    const pts = [v3(0, 0, 0), v3(0.12, 0, 0), v3(0.2, 0.04, 0), v3(0.27, 0.13, 0), v3(0.3, 0.22, 0), v3(0.29, 0.225, 0), v3(0.26, 0.14, 0), v3(0.18, 0.06, 0), v3(0, 0.05, 0)].map((p) => new THREE.Vector2(p.x || 0.0001, p.y))
    const bowlM = new THREE.MeshPhysicalMaterial({ color: 0xfbfaf6, roughness: 0.18, clearcoat: 0.8, clearcoatRoughness: 0.2 })
    const bowlMesh = mesh(new THREE.LatheGeometry(pts, 48), bowlM); bowlMesh.material = bowlM
    const band = mesh(new THREE.TorusGeometry(0.284, 0.012, 8, 48), mat('#32b8b2', 0.4), 0, 0.19, 0); band.rotation.x = Math.PI / 2
    this.bowl.add(bowlMesh, band)
    this.bowl.position.copy(BOWL)
    this.bowl.userData.kind = 'bowl'
    this.bowlHome.position.copy(BOWL)
    S.add(this.bowl)
    const bowlHit = mesh(new THREE.CylinderGeometry(0.34, 0.3, 0.3, 16), new THREE.MeshBasicMaterial({ visible: false }), 0, 0.15, 0)
    bowlHit.userData.kind = 'bowl'
    this.bowl.add(bowlHit)
    this.hits.push(bowlHit)
    // a cutting board + knife + sauce dispensers on the counter for life
    S.add(box(0.5, 0.025, 0.32, this.wood(0xb98a5a), 0.42, COUNTER_Y + 0.012, 0.18))
    S.add(box(0.26, 0.005, 0.03, steel, 0.45, COUNTER_Y + 0.03, 0.15))
    for (const [x, c] of [[2.05, '#ef5350'], [2.2, '#ffb84d'], [2.35, '#65b741']] as const) {
      S.add(mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.18, 14), mat(c, 0.3), x, COUNTER_Y + 0.09, 0.3))
      S.add(mesh(new THREE.ConeGeometry(0.02, 0.06, 10), mat('#ffffff', 0.4), x, COUNTER_Y + 0.21, 0.3))
    }

    // ── people ──
    const add = (key: string, x: number, z: number, yaw: number, y = 0) => {
      const h = buildHuman(LOOKS[key]!, key.length * 3 + Math.round(x * 10))
      h.group.position.set(x, y, z); h.group.rotation.y = yaw
      h.group.userData.kind = key === 'waiter' ? 'waiter' : ''
      S.add(h.group); this.people[key] = h
      return h
    }
    const waiter = add('waiter', 0.55, -0.45, 0)
    const wHit = mesh(new THREE.BoxGeometry(0.7, 1.8, 0.5), new THREE.MeshBasicMaterial({ visible: false }), 0, 0.9, 0)
    wHit.userData.kind = 'waiter'; waiter.group.add(wHit); this.hits.push(wHit)
    const hana = add('hana', 1.25, -4.05, -0.2)
    const ray = add('ray', -0.55, -4.95, 0)
    add('mei', -1.35, -3.72, 0)
    // chef hat + props
    const hat = new THREE.Group(); hat.add(mesh(new THREE.CylinderGeometry(0.1, 0.095, 0.14, 18), mat('#ffffff', 0.8), 0, 0.12, 0)); hat.add(mesh(new THREE.SphereGeometry(0.13, 18, 10), mat('#ffffff', 0.85), 0, 0.22, 0))
    ray.head.add(hat)
    this.props.hat = hat
    const clip = box(0.18, 0.24, 0.015, mat('#70452c', 0.6)); clip.add(box(0.15, 0.2, 0.004, mat('#ffffff', 0.9), 0, -0.01, 0.01)); clip.position.set(0, -0.3, 0.08); clip.rotation.x = -0.6
    hana.arms[0]!.children[1]!.add(clip)
    this.props.clip = clip
    // judge: seated behind a cloth-covered table (cloth reaches the floor)
    const kai = add('kai', 4.35, -1.75, Math.atan2(-0.9, 0.55), -0.42)
    const table = new THREE.Group()
    table.add(mesh(new THREE.CylinderGeometry(0.62, 0.66, 0.78, 32), mat('#fff2dc', 0.8), 0, 0.39, 0))
    table.add(mesh(new THREE.CylinderGeometry(0.64, 0.64, 0.03, 32), mat('#ffffff', 0.6), 0, 0.785, 0))
    table.add(mesh(new THREE.TorusGeometry(0.645, 0.02, 6, 40), mat('#ef5350', 0.5), 0, 0.77, 0)); (table.children[2] as THREE.Mesh).rotation.x = Math.PI / 2
    table.position.set(3.85, 0, -1.3)
    S.add(table)
    const scoreCard = canvasTex(256, 128, (g) => { g.fillStyle = '#38251b'; g.fillRect(0, 0, 256, 128); g.fillStyle = '#ffb84d'; g.font = '700 44px Georgia, serif'; g.textAlign = 'center'; g.fillText('JUDGE', 128, 60); g.fillStyle = '#fff2dc'; g.font = '28px Georgia, serif'; g.fillText('Kai', 128, 100) })
    const plaque = mesh(new THREE.PlaneGeometry(0.3, 0.15), new THREE.MeshStandardMaterial({ map: scoreCard }), 3.39, 0.55, -0.79, false); plaque.rotation.y = Math.atan2(-0.666, 0.746)
    S.add(plaque)
    this.fork = mesh(new THREE.BoxGeometry(0.012, 0.16, 0.006), steel); this.fork.position.set(0, -0.3, 0.06); this.fork.visible = false
    kai.arms[1]!.children[1]!.add(this.fork)
    void kai
    // dining area with background guests
    for (const [x, z, who] of [[-4.2, 0.6, 'guest1'], [-4.4, -1.4, 'guest2']] as const) {
      const t = new THREE.Group()
      t.add(mesh(new THREE.CylinderGeometry(0.45, 0.48, 0.74, 24), mat('#32b8b2', 0.6), 0, 0.37, 0))
      t.add(mesh(new THREE.CylinderGeometry(0.47, 0.47, 0.03, 24), mat('#ffffff', 0.6), 0, 0.75, 0))
      t.add(mesh(new THREE.CylinderGeometry(0.09, 0.08, 0.03, 16), mat('#ffffff', 0.3), 0.1, 0.78, 0.1))
      t.position.set(x + 0.55, 0, z); S.add(t)
      add(who, x, z, Math.PI / 2, -0.42)
    }
    for (const [x, z] of [[-5.4, -2.5], [5.4, 2.4], [-5.4, 3.0]] as const) S.add(this.plant(x, z))

    // ── the kitchen behind the window ──
    const kfloor = mesh(new THREE.PlaneGeometry(12, 4), mat('#c5ced6', 0.4), 0, 0.002, -5, false); kfloor.rotation.x = -Math.PI / 2; S.add(kfloor)
    S.add(box(12, 3.4, 0.2, mat('#e8f6f5', 0.7), 0, 1.7, -6.6))
    for (let i = 0; i < 10; i++) S.add(box(0.6, 0.3, 0.02, mat(i % 2 ? '#ffffff' : '#e0f2f1', 0.3), -2.7 + i * 0.6, 1.6, -6.48))
    // island cooktop with pan + pot
    S.add(box(2.2, 0.9, 0.8, steel, -0.55, 0.45, -4.25))
    S.add(box(2.25, 0.04, 0.85, mat('#9aa6b0', 0.3, { metalness: 0.8 }), -0.55, 0.92, -4.25))
    for (const x of [-1.1, -0.2]) { const ring = mesh(new THREE.TorusGeometry(0.12, 0.012, 6, 24), mat('#222', 0.6), x, 0.945, -4.25); ring.rotation.x = Math.PI / 2; S.add(ring) }
    const pan = new THREE.Group(); pan.add(mesh(new THREE.CylinderGeometry(0.17, 0.14, 0.05, 28), mat('#2b2b2b', 0.4, { metalness: 0.6 }))); pan.add(box(0.26, 0.02, 0.03, mat('#3e2723', 0.6), 0.29, 0.01, 0))
    pan.position.set(-1.1, 0.97, -4.25); S.add(pan)
    const pot = mesh(new THREE.CylinderGeometry(0.15, 0.14, 0.22, 24), steel, -0.2, 1.05, -4.25); S.add(pot)
    // stove + oven + shelves along the back
    S.add(box(1.4, 0.9, 0.7, mat('#455a64', 0.5, { metalness: 0.4 }), 1.9, 0.45, -6.1))
    S.add(box(1.0, 0.5, 0.02, mat('#111', 0.1), 1.9, 0.45, -5.74))
    S.add(box(0.9, 0.55, 0.6, mat('#263238', 0.35, { metalness: 0.5 }), -2.6, 1.3, -6.2))
    for (const y of [2.0, 2.5]) S.add(box(3, 0.04, 0.35, steel, -0.4, y, -6.35))
    for (let i = 0; i < 6; i++) { const j = mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.18, 14), mat(['#ef5350', '#ffb84d', '#65b741', '#32b8b2'][i % 4]!, 0.4), -1.6 + i * 0.45, 2.11, -6.35); S.add(j) }
    // pass table behind the window, Hana's inspection spot
    S.add(box(1.6, 0.9, 0.6, steel, 0.95, 0.45, -3.6))
    // Mei's tablet stand, just inside the service window
    S.add(box(0.5, 0.95, 0.28, mat('#65b741', 0.5), -1.35, 0.475, -3.38))
    const tab = box(0.3, 0.2, 0.015, mat('#263238', 0.3)); tab.position.set(-1.35, 1.0, -3.4); tab.rotation.x = -0.9
    tab.add(box(0.27, 0.17, 0.004, new THREE.MeshStandardMaterial({ color: 0x32b8b2, emissive: 0x32b8b2, emissiveIntensity: 0.8 }), 0, 0, 0.009)); S.add(tab)
    // steam / sizzle particles
    this.steam = this.particles(60, 0xffffff, 0.05, 0.5)
    this.steam.position.set(-0.2, 1.17, -4.25); S.add(this.steam)
    this.sizzle = this.particles(40, 0xffd59a, 0.025, 0.9)
    this.sizzle.position.set(-1.1, 1.0, -4.25); S.add(this.sizzle)
    this.sizzle.visible = false
    // scanner bar for the safety check
    this.scanBar = mesh(new THREE.BoxGeometry(1.7, 0.02, 0.7), new THREE.MeshBasicMaterial({ color: 0x32b8b2, transparent: true, opacity: 0.55 }), 0.95, 1.0, -3.6, false)
    this.scanBar.visible = false; S.add(this.scanBar)
    void ray

    // ── the street front, used only by the opening shot ──
    this.buildExterior()
  }
  private wood(color = 0x70452c) {
    const t = canvasTex(256, 256, (g) => {
      const c = new THREE.Color(color)
      g.fillStyle = `#${c.getHexString()}`; g.fillRect(0, 0, 256, 256)
      for (let i = 0; i < 60; i++) { g.strokeStyle = `rgba(0,0,0,${0.05 + Math.random() * 0.08})`; g.beginPath(); const y = Math.random() * 256; g.moveTo(0, y); g.bezierCurveTo(80, y + 6, 170, y - 6, 256, y + 3); g.stroke() }
    }, [3, 1])
    return new THREE.MeshStandardMaterial({ map: t, roughness: 0.45 })
  }
  private plant(x: number, z: number) {
    const g = new THREE.Group()
    g.add(mesh(new THREE.CylinderGeometry(0.22, 0.17, 0.4, 16), mat('#ef5350', 0.6), 0, 0.2, 0))
    for (let i = 0; i < 9; i++) { const l = mesh(new THREE.SphereGeometry(0.13, 10, 8), mat(i % 2 ? '#65b741' : '#3f8f3a', 0.7), Math.cos(i) * 0.12, 0.6 + (i % 3) * 0.15, Math.sin(i) * 0.12); l.scale.set(0.6, 1.8, 0.4); l.rotation.y = i; g.add(l) }
    g.position.set(x, 0, z); return g
  }
  private particles(n: number, color: number, size: number, opacity: number) {
    const a = new Float32Array(n * 3)
    for (let i = 0; i < n; i++) a.set([(Math.random() - 0.5) * 0.2, Math.random() * 0.6, (Math.random() - 0.5) * 0.2], i * 3)
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(a, 3))
    const dot = canvasTex(32, 32, (c) => { const r = c.createRadialGradient(16, 16, 0, 16, 16, 16); r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = r; c.fillRect(0, 0, 32, 32) })
    const p = new THREE.Points(g, new THREE.PointsMaterial({ color, size, map: dot, transparent: true, opacity, depthWrite: false }))
    p.frustumCulled = false
    return p
  }
  private buildExterior() {
    const g = this.exterior; g.visible = false
    const street = mesh(new THREE.PlaneGeometry(60, 30), mat('#5d6b75', 0.8), 0, -0.01, 18, false); street.rotation.x = -Math.PI / 2; g.add(street)
    const walk = mesh(new THREE.PlaneGeometry(30, 4), mat('#d7ccc8', 0.7), 0, 0.005, 9, false); walk.rotation.x = -Math.PI / 2; g.add(walk)
    g.add(box(16, 5, 0.3, mat('#ef5350', 0.6), 0, 2.5, 7.1))
    g.add(box(16, 0.5, 0.35, mat('#70452c', 0.5), 0, 5.2, 7.1))
    // big lit windows + door
    for (const x of [-4.5, 4.5]) g.add(mesh(new THREE.PlaneGeometry(4, 2.2), new THREE.MeshStandardMaterial({ color: 0xffe0a8, emissive: 0xffc773, emissiveIntensity: 0.9 }), x, 1.6, 7.26, false))
    g.add(mesh(new THREE.PlaneGeometry(1.6, 2.4), new THREE.MeshStandardMaterial({ color: 0xffe9c4, emissive: 0xffd59a, emissiveIntensity: 0.7 }), 0, 1.2, 7.26, false))
    // striped awning
    const aw = canvasTex(256, 64, (c) => { for (let i = 0; i < 16; i++) { c.fillStyle = i % 2 ? '#fff2dc' : '#32b8b2'; c.fillRect(i * 16, 0, 16, 64) } })
    const awning = mesh(new THREE.PlaneGeometry(15, 1.4), new THREE.MeshStandardMaterial({ map: aw, side: THREE.DoubleSide, roughness: 0.8 }), 0, 3.25, 7.8, true); awning.rotation.x = -1.0; g.add(awning)
    // the big sign
    const sign = canvasTex(1024, 256, (c) => { c.fillStyle = '#38251b'; c.fillRect(0, 0, 1024, 256); c.font = '900 160px "Arial Black", Arial, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.shadowColor = '#ffb84d'; c.shadowBlur = 40; c.fillStyle = '#ffb84d'; c.fillText('FRIDGE WARS', 512, 130, 960) })
    g.add(mesh(new THREE.PlaneGeometry(7, 1.75), new THREE.MeshStandardMaterial({ map: sign, emissive: 0xffffff, emissiveMap: sign, emissiveIntensity: 1 }), 0, 4.15, 7.3, false))
    for (const x of [-7, 7]) g.add(this.plant(x, 8.2))
    const lamp = new THREE.PointLight(0xffc773, 25, 14, 1.4); lamp.position.set(0, 4, 10); g.add(lamp)
    this.scene.add(g)
  }

  // ───────────────────────── trays (counter) ─────────────────────────
  setCategory(cat: Category) {
    for (const t of this.trays) { this.trayRoot.remove(t.group); this.hits = this.hits.filter((h) => h !== t.hit) }
    this.trays = []
    const list = FOODS.filter((f) => f.cat === cat)
    const cols = 4
    list.forEach((f, i) => {
      const col = i % cols, row = Math.floor(i / cols)
      const x = -1.95 + col * 0.54, z = 0.2 + row * 0.29
      const g = new THREE.Group(); g.position.set(x, COUNTER_Y, z)
      const tray = box(0.5, 0.05, 0.23, mat('#c5ced6', 0.25, { metalness: 0.85 }), 0, 0.025, 0)
      const inner = box(0.46, 0.012, 0.19, mat('#8b98a3', 0.35, { metalness: 0.6 }), 0, 0.045, 0)
      const rim = box(0.52, 0.012, 0.25, new THREE.MeshStandardMaterial({ color: 0x65b741, emissive: 0x65b741, emissiveIntensity: 0.6 }), 0, 0.003, 0)
      rim.visible = false
      g.add(tray, inner, rim)
      const items: THREE.Object3D[] = []
      for (let k = 0; k < 3; k++) {
        const it = ingredientModel(f.id)
        it.position.set(-0.14 + k * 0.14, 0.05, (k % 2) * 0.03 - 0.015)
        it.rotation.y = k * 1.7
        g.add(it); items.push(it)
      }
      // name label leaning toward the camera
      const label = canvasTex(256, 64, (c) => { c.fillStyle = '#38251b'; c.beginPath(); (c as any).roundRect?.(4, 4, 248, 56, 18); c.fill(); c.fillStyle = '#fff2dc'; c.font = '700 30px Arial, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(f.label, 128, 34) })
      const lm = mesh(new THREE.PlaneGeometry(0.3, 0.075), new THREE.MeshBasicMaterial({ map: label, transparent: true }), 0, 0.075, 0.13, false)
      lm.rotation.x = -0.55; g.add(lm)
      const check = mesh(new THREE.CircleGeometry(0.03, 20), new THREE.MeshBasicMaterial({ map: canvasTex(64, 64, (c) => { c.fillStyle = '#65b741'; c.beginPath(); c.arc(32, 32, 30, 0, 7); c.fill(); c.strokeStyle = '#fff'; c.lineWidth = 8; c.beginPath(); c.moveTo(16, 33); c.lineTo(28, 45); c.lineTo(48, 20); c.stroke() }), transparent: true }), 0.2, 0.08, 0.13, false)
      check.rotation.x = -0.55; check.visible = false; g.add(check)
      const hit = mesh(new THREE.BoxGeometry(0.52, 0.07, 0.25), new THREE.MeshBasicMaterial({ visible: false }), 0, 0.04, 0, false)
      hit.userData = { kind: 'tray', id: f.id }
      g.add(hit)
      this.trayRoot.add(g)
      this.hits.push(hit)
      this.trays.push({ id: f.id, group: g, items, hit, rim, check, pos: v3(x, COUNTER_Y + 0.08, z) })
    })
    this.markSelected()
  }
  private markSelected() { for (const t of this.trays) { t.rim.visible = this.selected.has(t.id); t.check.visible = this.selected.has(t.id) } }

  // ───────────────────────── bowl contents ─────────────────────────
  private slot(i: number) {
    const a = i * 2.4, r = i === 0 ? 0 : 0.07 + (i % 3) * 0.045
    return v3(Math.cos(a) * r, 0.1 + Math.floor(i / 5) * 0.04, Math.sin(a) * r)
  }
  /** Make the bowl show exactly `list`. New items fly in from their tray (or from `from`). */
  setBowl(list: string[], from?: THREE.Vector3, instant = false) {
    this.selected = new Set(list)
    this.markSelected()
    for (const [id, o] of [...this.bowlPieces]) {
      if (list.includes(id)) continue
      this.bowlPieces.delete(id)
      const start = o.position.clone()
      this.tween(0.25, (u) => { o.position.y = start.y + u * 0.25; o.scale.setScalar(1.3 * (1 - u)) }, () => { o.parent?.remove(o); this.hits = this.hits.filter((h) => h.userData.piece !== id) })
    }
    list.forEach((id, i) => {
      const target = this.slot(i)
      const have = this.bowlPieces.get(id)
      if (have) { const s = have.position.clone(); this.tween(0.25, (u) => have.position.lerpVectors(s, target, ease(u))); return }
      const o = ingredientModel(id)
      o.scale.setScalar(1.3)
      const hit = mesh(new THREE.SphereGeometry(0.07, 8, 6), new THREE.MeshBasicMaterial({ visible: false }), 0, 0.03, 0, false)
      hit.userData = { kind: 'piece', piece: id }
      o.add(hit); this.hits.push(hit)
      this.bowl.add(o)
      this.bowlPieces.set(id, o)
      if (instant) { o.position.copy(target); o.rotation.set(0, i, 0); return }
      const tray = this.trays.find((t) => t.id === id)
      const src = (from || tray?.pos || v3(-1, COUNTER_Y + 0.1, 0.4)).clone()
      const local = this.bowl.worldToLocal(src.clone())
      if (tray && !from) this.tween(0.15, (u) => tray.items.forEach((it) => (it.position.y = 0.05 + Math.sin(u * Math.PI) * 0.06)))
      this.emit('sound', 'lift')
      this.tween(0.55, (u) => {
        const e = ease(u)
        o.position.lerpVectors(local, target, e)
        o.position.y += Math.sin(u * Math.PI) * 0.35
        o.rotation.set(u * 4, u * 3, 0)
      }, () => {
        this.emit('sound', 'drop')
        this.tween(0.3, (u) => { o.position.y = target.y + Math.abs(Math.sin(u * Math.PI * 2)) * 0.04 * (1 - u); o.rotation.set(0, i, 0) })
        this.tween(0.25, (u) => this.bowl.scale.set(1 + Math.sin(u * Math.PI) * 0.04, 1 - Math.sin(u * Math.PI) * 0.03, 1 + Math.sin(u * Math.PI) * 0.04))
      })
    })
  }

  // ───────────────────────── input ─────────────────────────
  private listen() {
    const add = (t: any, ev: string, fn: any, o?: any) => { t.addEventListener(ev, fn, o); this.off.push(() => t.removeEventListener(ev, fn, o)) }
    const ndc = (e: PointerEvent) => { const r = this.canvas.getBoundingClientRect(); return new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1) }
    const pick = (e: PointerEvent) => {
      this.ray.setFromCamera(ndc(e), this.cam)
      const hits = this.ray.intersectObjects(this.hits, false)
      // an ingredient inside the bowl wins over the bowl's own (larger) hit volume
      return (hits.find((h) => h.object.userData.kind === 'piece') || hits[0])?.object || null
    }
    const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -(COUNTER_Y + 0.18))
    add(this.canvas, 'pointermove', (e: PointerEvent) => {
      if (this.inspectPlate && this.drag === null && e.buttons) { this.plateSpin += e.movementX * 0.01; return }
      if (this.drag && e.pointerId === this.drag.pointer) {
        if (Math.hypot(e.clientX - this.drag.startX, e.clientY - this.drag.startY) > 6) this.drag.moved = true
        if (this.drag.moved) {
          this.drag.ghost.visible = true
          this.ray.setFromCamera(ndc(e), this.cam)
          const p = new THREE.Vector3(); if (this.ray.ray.intersectPlane(plane, p)) this.drag.ghost.position.copy(p)
        }
        return
      }
      if (!this.interactive) return
      const o = pick(e)
      const tray = o?.userData.kind === 'tray' ? this.trays.find((t) => t.id === o.userData.id) || null : null
      if (tray !== this.hover) {
        if (this.hover) this.hover.items.forEach((it) => it.scale.setScalar(1))
        this.hover = tray
        if (tray) tray.items.forEach((it) => it.scale.setScalar(1.15))
      }
      const label = !o ? null : o.userData.kind === 'tray' ? `Add ${FOOD[o.userData.id]?.label}` : o.userData.kind === 'piece' ? `Remove ${FOOD[o.userData.piece]?.label || o.userData.piece}`
        : o.userData.kind === 'waiter' || o.userData.kind === 'bowl' ? 'Give the bowl to the waiter' : null
      this.canvas.style.cursor = label ? 'pointer' : 'default'
      this.emit('hover', label)
    })
    add(this.canvas, 'pointerdown', (e: PointerEvent) => {
      if (!this.interactive) return
      const o = pick(e)
      if (o?.userData.kind === 'tray') {
        const ghost = ingredientModel(o.userData.id); ghost.visible = false; this.scene.add(ghost)
        this.drag = { id: o.userData.id, ghost, startX: e.clientX, startY: e.clientY, moved: false, pointer: e.pointerId }
        this.canvas.setPointerCapture(e.pointerId)
      }
    })
    add(this.canvas, 'pointerup', (e: PointerEvent) => {
      const d = this.drag
      if (d && e.pointerId === d.pointer) {
        this.drag = null
        const ghost = d.ghost
        if (!d.moved) { this.scene.remove(ghost); this.emit('pick', d.id); return }
        const near = Math.hypot(ghost.position.x - BOWL.x, ghost.position.z - BOWL.z) < 0.45
        if (near) { const at = ghost.position.clone(); this.scene.remove(ghost); this.emit('pick', d.id, at) }
        else {
          const tray = this.trays.find((t) => t.id === d.id)
          const s = ghost.position.clone()
          this.tween(0.3, (u) => ghost.position.lerpVectors(s, tray?.pos || s, ease(u)), () => this.scene.remove(ghost))
        }
        return
      }
      if (!this.interactive) return
      const o = pick(e)
      if (o?.userData.kind === 'piece') this.emit('unpick', o.userData.piece)
      else if (o?.userData.kind === 'waiter' || o?.userData.kind === 'bowl') this.emit('give')
    })
    add(this.canvas, 'wheel', (e: WheelEvent) => { if (this.inspectPlate) { e.preventDefault(); this.zoom = THREE.MathUtils.clamp(this.zoom + e.deltaY * 0.001, 0.6, 1.6) } }, { passive: false })
    add(document, 'visibilitychange', () => (document.hidden ? this.pause() : this.resume()))
    const ro = new ResizeObserver(() => this.resize()); ro.observe(this.canvas.parentElement || this.canvas); this.off.push(() => ro.disconnect())
  }
  private zoom = 1
  setInteractive(on: boolean) { this.interactive = on; if (!on) { this.emit('hover', null); this.canvas.style.cursor = 'default' } }

  // ───────────────────────── camera & scenes ─────────────────────────
  private camTo(pos: THREE.Vector3, look: THREE.Vector3, d = 1.4) {
    const p0 = this.camPos.clone(), l0 = this.camLook.clone()
    return this.anim(d, (u) => { const e = ease(u); this.camPos.lerpVectors(p0, pos, e); this.camLook.lerpVectors(l0, look, e) })
  }
  setTalking(who: string | null) { this.talking = who }

  async playIntro() {
    this.sceneName = 'intro'
    this.exterior.visible = true
    this.bowl.visible = false
    this.scene.background = new THREE.Color(0x3b3f73)
    this.camPos.set(0, 2.4, 19); this.camLook.set(0, 3.2, 7)
    this.emit('intro', 'outside')
    await this.camTo(v3(0, 1.8, 11), v3(0, 2.4, 7), 4)
    this.emit('sound', 'whoosh')
    await this.camTo(v3(0, 1.7, 8.2), v3(0, 1.5, 7), 1.2)
    this.exterior.visible = false
    this.scene.background = new THREE.Color(0x2a1a12)
    this.camPos.set(0, 2.6, 6.5); this.camLook.set(0, 1.4, 0)
    this.emit('intro', 'inside')
    await this.camTo(CAM_HOME.pos, CAM_HOME.look, 3)
    this.emit('intro', 'welcome')
    this.talking = 'waiter'
    const w = this.people.waiter!
    await this.anim(1.2, (u) => { w.pose.rz = Math.sin(u * Math.PI) * 1.6; w.pose.rx = Math.sin(u * Math.PI * 4) * 0.2 * Math.sin(u * Math.PI) })
    await this.wait(2.2)
    this.talking = null
    this.bowl.visible = true
    this.bowl.scale.setScalar(0.01)
    this.emit('sound', 'bowl')
    await this.anim(0.5, (u) => this.bowl.scale.setScalar(Math.max(0.01, ease(u) * (1 + Math.sin(u * Math.PI) * 0.15))))
    this.emit('intro', 'bowl')
    this.sceneName = 'counter'
    this.emit('intro', 'done')
  }
  skipIntro() {
    this.tweens = []
    this.exterior.visible = false
    this.scene.background = new THREE.Color(0x2a1a12)
    this.bowl.visible = true; this.bowl.scale.setScalar(1)
    this.people.waiter!.pose.rz = 0
    this.talking = null
    this.home()
    this.emit('intro', 'done')
  }
  /** Back to the counter view with the bowl home, ready for a new order. */
  home() {
    this.sceneName = 'counter'
    this.inspectPlate = false
    this.actor = null
    const w = this.people.waiter!
    w.group.position.set(0.55, 0, -0.45); w.group.rotation.y = 0; Object.assign(w.pose, { lx: 0, rx: 0, lz: 0, rz: 0, nod: 0 })
    if (this.bowl.parent !== this.scene) this.scene.add(this.bowl)
    this.bowl.position.copy(BOWL); this.bowl.rotation.set(0, 0, 0); this.bowl.visible = true
    this.clearPlate()
    if (this.cloche) this.cloche.visible = false
    if (this.fork) this.fork.visible = false
    this.camTo(CAM_HOME.pos, CAM_HOME.look, 1.2)
  }
  /** Swap the mannequins for the rigged models when they load; any that fail stay as mannequins. */
  private async loadModels() {
    let got: Partial<Record<string, Avatar>>
    try { got = await loadAvatars(MODELS) } catch (e) { console.warn('[kitchen] models not loaded, keeping placeholders', e); return }
    if (this.disposed) return
    for (const [k, av] of Object.entries(got)) {
      const h = this.people[k]; if (!h || !av) continue
      for (const c of h.group.children) if (!c.userData.kind) c.visible = false
      h.group.add(av.root)
      this.avatars[k] = av
      const inv = 1 / av.scale
      const pin = (o: THREE.Object3D | null | undefined, bone: THREE.Bone | null, x: number, y: number, z: number, rx = 0, s = 1) => {
        if (!o || !bone) return
        bone.add(o); o.position.set(x * inv, y * inv, z * inv); o.rotation.set(rx, 0, 0); o.scale.setScalar(inv * s)
      }
      if (k === 'ray') pin(this.props.hat, av.head, 0, 0.17, -0.01, -0.1, 1.05)
      if (k === 'hana') pin(this.props.clip, av.hand, 0, 0.1, 0.05, -1.2)
      if (k === 'kai') pin(this.fork, av.hand, 0, 0.08, 0.03)
    }
  }
  private async walk(h: Human, to: THREE.Vector3, speed = 1.3) {
    const from = h.group.position.clone()
    const d = from.distanceTo(to)
    h.group.rotation.y = Math.atan2(to.x - from.x, to.z - from.z)
    let last = 0
    this.walking.add(h)
    await this.anim(d / speed, (u) => {
      h.group.position.lerpVectors(from, to, u)
      h.group.position.y = Math.abs(Math.sin(u * d * 5)) * 0.025
      const step = Math.floor(u * d * 1.6)
      if (step !== last) { last = step; this.emit('sound', 'step') }
    })
    h.group.position.y = 0
    this.walking.delete(h)
  }
  /** The server accepted the order: the waiter takes the bowl to the kitchen pass. */
  async collect() {
    this.sceneName = 'collect'
    this.setInteractive(false)
    const w = this.people.waiter!
    await this.walk(w, v3(BOWL.x, 0, -0.3))
    w.group.rotation.y = 0
    await this.anim(0.5, (u) => { w.pose.lx = w.pose.rx = u * 1.25 })
    this.emit('sound', 'bowl')
    w.group.attach(this.bowl)
    const s = this.bowl.position.clone()
    await this.anim(0.4, (u) => this.bowl.position.lerpVectors(s, v3(0, 1.0, 0.42), ease(u)))
    this.camTo(v3(0.4, 1.95, 0.9), v3(0.5, 1.2, -3.4), 2.4)
    await this.walk(w, v3(0.9, 0, -2.45), 1.2)
    w.group.rotation.y = Math.PI
    this.scene.attach(this.bowl)
    const b0 = this.bowl.position.clone()
    await this.anim(0.5, (u) => this.bowl.position.lerpVectors(b0, v3(0.95, 0.92, -3.6), ease(u)))
    this.emit('sound', 'bowl')
    await this.anim(0.3, (u) => { w.pose.lx = w.pose.rx = 1.25 * (1 - u) })
    await this.walk(w, v3(0.55, 0, -0.45), 1.4)
    w.group.rotation.y = 0
    this.emit('done', 'collect')
  }
  /** Restoring a job after a page refresh: the bowl is already at the kitchen pass. */
  atPass() {
    this.tweens = []
    this.exterior.visible = false
    this.setInteractive(false)
    const w = this.people.waiter!
    w.group.position.set(0.55, 0, -0.45); w.group.rotation.y = 0
    if (this.bowl.parent !== this.scene) this.scene.attach(this.bowl)
    this.bowl.scale.setScalar(1); this.bowl.visible = true
    this.bowl.position.set(0.95, 0.92, -3.6)
  }
  /** Live crew stage, following the server's job status. */
  focus(actor: Actor) {
    this.sceneName = 'kitchen'
    this.actor = actor
    this.bowl.visible = actor === 'hana' || actor === 'safety'
    this.sizzle!.visible = actor === 'ray'
    this.scanBar!.visible = actor === 'safety'
    const at: Record<Actor, [THREE.Vector3, THREE.Vector3]> = {
      hana: [v3(0.9, 1.75, -1.6), v3(1.1, 1.25, -3.9)],
      ray: [v3(-0.4, 1.85, -1.7), v3(-0.6, 1.15, -4.5)],
      mei: [v3(-0.85, 1.75, -1.1), v3(-1.3, 1.2, -3.7)],
      safety: [v3(0.9, 1.9, -1.9), v3(0.95, 0.95, -3.6)],
    }
    const [p, l] = at[actor]
    this.camTo(p, l, 1.6)
    if (actor === 'ray') this.emit('sound', 'sizzle')
    if (actor === 'safety') this.emit('sound', 'scan')
  }
  /** The judge is working (the server has not decided yet): a covered plate, a thinking judge. */
  judging() {
    this.sceneName = 'judging'
    this.actor = null
    this.sizzle!.visible = false; this.scanBar!.visible = false
    if (!this.cloche) {
      const c = new THREE.Group()
      c.add(mesh(new THREE.SphereGeometry(0.2, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2), mat('#c5ced6', 0.2, { metalness: 0.9 })))
      c.add(mesh(new THREE.SphereGeometry(0.025, 10, 8), mat('#c5ced6', 0.2, { metalness: 0.9 }), 0, 0.21, 0))
      c.add(mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.015, 32), mat('#ffffff', 0.3), 0, 0, 0))
      c.position.set(3.75, 0.8, -1.15); this.scene.add(c); this.cloche = c
    }
    this.cloche.visible = true
    this.camTo(v3(2.2, 1.65, 0.55), v3(4.0, 1.0, -1.45), 1.8)
  }
  /** A redo: the judge shakes his head, the chef goes back to the stove. */
  async redo() {
    this.sceneName = 'redo'
    const k = this.people.kai!
    await this.camTo(v3(2.2, 1.65, 0.55), v3(4.0, 1.0, -1.45), 1)
    await this.anim(1.2, (u) => { k.group.rotation.y = Math.atan2(-0.9, 0.55) + Math.sin(u * Math.PI * 4) * 0.12 })
    this.focus('ray')
  }
  private clearPlate() { if (this.plate) { this.plate.parent?.remove(this.plate); this.plate = null } }
  /** Served: the waiter carries the real recipe's plate from the pass to the counter. */
  async reveal(title: string, ingredients: string[]) {
    this.sceneName = 'reveal'
    this.actor = null
    this.sizzle!.visible = false; this.scanBar!.visible = false
    if (this.cloche) this.cloche.visible = false
    this.bowl.visible = false
    this.clearPlate()
    const { group } = dishModel(title, ingredients)
    this.plate = group
    const w = this.people.waiter!
    w.group.position.set(0.9, 0, -2.5)
    w.group.add(group); group.position.set(0, 1.02, 0.42)
    w.pose.lx = w.pose.rx = 1.25
    this.camTo(v3(0.3, 1.9, 2.2), v3(0.5, 1.0, -0.5), 1.4)
    await this.walk(w, v3(0.2, 0, -0.3), 1.2)
    w.group.rotation.y = 0
    this.scene.attach(group)
    const g0 = group.position.clone()
    await this.anim(0.6, (u) => group.position.lerpVectors(g0, v3(0.35, COUNTER_Y, 0.55), ease(u)))
    this.emit('sound', 'plate')
    await this.anim(0.3, (u) => { w.pose.lx = w.pose.rx = 1.25 * (1 - u) })
    this.steam!.position.set(0.35, COUNTER_Y + 0.1, 0.55)
    await this.camTo(v3(0.35, 1.45, 1.17), v3(0.35, 0.99, 0.55), 1.6)
    this.inspectPlate = true
    this.plateSpin = 0; this.zoom = 1
    this.emit('done', 'reveal')
  }
  /** Presentation of the verdict the server already gave: plate to the judge, taste, react. */
  async tasting(passed: boolean) {
    this.sceneName = 'tasting'
    this.inspectPlate = false
    const k = this.people.kai!, w = this.people.waiter!
    if (this.plate) {
      w.group.attach(this.plate)
      w.pose.lx = w.pose.rx = 1.25
      this.camTo(v3(2.2, 1.65, 0.55), v3(4.0, 1.0, -1.45), 1.6)
      await this.walk(w, v3(3.3, 0, -0.35), 1.3)
      this.scene.attach(this.plate)
      const p0 = this.plate.position.clone()
      await this.anim(0.5, (u) => this.plate!.position.lerpVectors(p0, v3(3.72, 0.8, -1.12), ease(u)))
      this.emit('sound', 'plate')
      w.pose.lx = w.pose.rx = 0
      this.steam!.position.set(3.72, 0.95, -1.12)
      await this.walk(w, v3(4.75, 0, -0.35), 1.4)          // step aside so the judge is in view
      w.group.rotation.y = Math.atan2(4.35 - 4.75, -1.75 + 0.35)
    }
    this.fork!.visible = true
    await this.anim(1.0, (u) => { k.pose.nod = 0.35 * ease(u) })                       // examine
    await this.anim(0.8, (u) => { k.pose.rx = 1.0 * ease(u) })                          // pick up the fork
    for (let i = 0; i < 2; i++) {                                                        // taste
      await this.anim(0.5, (u) => { k.pose.rx = 1.0 + 1.3 * ease(u); k.pose.nod = 0.35 * (1 - u) })
      this.talking = 'kai'
      await this.anim(0.5, (u) => { k.pose.rx = 2.3 - 1.3 * ease(u) })
      this.talking = null
    }
    await this.anim(1.2, (u) => { k.pose.nod = -0.15 * Math.sin(u * Math.PI); k.pose.rx = 1.0 * (1 - u) })  // pause, consider
    this.fork!.visible = false
    if (passed) await this.anim(0.9, (u) => { k.pose.nod = Math.sin(u * Math.PI * 4) * 0.18 })       // approving nod
    else await this.anim(0.9, (u) => { k.group.rotation.y = Math.atan2(-0.9, 0.55) + Math.sin(u * Math.PI * 4) * 0.12 })
    k.pose.nod = 0
    this.emit('done', 'tasting')
  }
  /** Refused or failed: nothing is plated. The chef shakes his head; back to the counter. */
  async refused() {
    this.sceneName = 'refused'
    this.sizzle!.visible = false; this.scanBar!.visible = false
    if (this.cloche) this.cloche.visible = false
    this.clearPlate()
    const r = this.people.ray!
    await this.camTo(v3(-0.4, 1.85, -1.7), v3(-0.6, 1.15, -4.5), 1.2)
    this.avatars.ray?.once('HitRecieve_2')
    await this.anim(1.2, (u) => { r.group.rotation.y = Math.sin(u * Math.PI * 4) * 0.2; r.pose.lz = r.pose.rz = Math.sin(u * Math.PI) * 0.5 })
    r.group.rotation.y = 0
  }
  /** Reset for a new order: empty bowl back on the counter. */
  newOrder() { this.setBowl([]); this.home(); this.setInteractive(true) }

  // ───────────────────────── loop ─────────────────────────
  pause() { this.running = false; cancelAnimationFrame(this.raf) }
  resume() { if (this.running) return; this.running = true; this.clock.getDelta(); this.loop() }
  setOptions(o: { quality?: Quality; reducedMotion?: boolean }) {
    if (o.reducedMotion !== undefined) this.reduced = o.reducedMotion
    if (o.quality && o.quality !== this.quality) { this.quality = o.quality; this.applyQuality() }
  }
  private applyQuality() {
    const dpr = window.devicePixelRatio || 1
    this.r.setPixelRatio(this.quality === 'high' ? Math.min(dpr, 2) : Math.min(dpr, 1))
    const sh = this.quality === 'high'
    if (this.r.shadowMap.enabled !== sh) {
      this.r.shadowMap.enabled = sh
      this.scene.traverse((o: any) => { const ms = Array.isArray(o.material) ? o.material : o.material ? [o.material] : []; ms.forEach((m: THREE.Material) => (m.needsUpdate = true)) })
    }
    this.resize()
  }
  private loop = () => {
    if (!this.running) return
    this.raf = requestAnimationFrame(this.loop)
    const dt = Math.min(this.clock.getDelta(), 0.05), t = this.clock.elapsedTime
    for (const tw of [...this.tweens]) {
      tw.t += dt
      const u = Math.min(1, tw.t / tw.d)
      tw.fn(u)
      if (u >= 1) { this.tweens.splice(this.tweens.indexOf(tw), 1); tw.end?.() }
    }
    // camera (with a tiny breathing drift so the shot never feels frozen)
    const drift = this.reduced || this.inspectPlate ? 0 : Math.sin(t * 0.25) * 0.02
    if (this.inspectPlate && this.plate) {
      // the camera stays in front; the plate turns (drag) and slowly spins on its own
      if (!this.reduced) this.plateSpin += dt * 0.25
      this.plate.rotation.y = this.plateSpin
      const p = this.plate.position
      this.cam.position.set(p.x, p.y + 0.5 * this.zoom, p.z + 0.62 * this.zoom)
      this.cam.lookAt(p.x, p.y + 0.04, p.z)
    } else {
      this.cam.position.set(this.camPos.x + drift, this.camPos.y, this.camPos.z)
      this.cam.lookAt(this.camLook)
    }
    // people
    const look = this.cam.position
    for (const [k, h] of Object.entries(this.people)) {
      if (k === 'ray' && this.actor === 'ray' && !this.reduced) { h.pose.rx = 0.9 + Math.sin(t * 7) * 0.25; h.pose.lx = 0.6 }
      else if (k === 'ray' && this.sceneName !== 'refused') { h.pose.rx = 0; h.pose.lx = 0 }
      if (k === 'hana') { h.pose.lx = this.actor === 'hana' ? 0.9 : 0.5; h.pose.rx = this.actor === 'hana' && !this.reduced ? 0.8 + Math.sin(t * 9) * 0.08 : 0; h.pose.nod = this.actor === 'hana' ? 0.35 : 0 }
      if (k === 'mei') { h.pose.rx = this.actor === 'mei' ? 1.1 : 0.4; h.pose.nod = this.actor === 'mei' ? 0.3 : 0 }
      const lookAt = (k === 'waiter' && this.sceneName === 'counter') || k.startsWith('guest') || (k === 'kai' && this.sceneName === 'judging') ? look : null
      h.update(t, dt, lookAt, this.talking === k)
      const av = this.avatars[k]
      if (av) {
        const p = h.pose, reach = k === 'kai' ? p.rx / 2.3 : Math.max(p.lx, p.rx) / 1.25
        const arms = reach > 0.45 ? reach : null
        const working = (k === 'ray' || k === 'hana') && this.actor === k && !this.reduced
        av.drive(this.walking.has(h) ? 'Walk' : working ? 'Interact' : k === 'waiter' && p.rz > 0.4 ? 'Wave' : k === 'mei' && this.actor === 'mei' ? 'Idle_Neutral' : 'Idle', working ? null : arms)
        av.mixer.update(dt)
        av.nod(p.nod * 0.8)
      }
    }
    // particles
    const still = this.reduced
    for (const p of [this.steam!, this.sizzle!]) {
      if (!p.visible || still) continue
      const a = p.geometry.attributes.position as THREE.BufferAttribute
      const fast = p === this.sizzle
      for (let i = 0; i < a.count; i++) {
        let y = a.getY(i) + dt * (fast ? 0.9 : 0.25)
        if (y > (fast ? 0.25 : 0.6)) y = 0
        a.setY(i, y); if (fast) a.setX(i, a.getX(i) + (Math.random() - 0.5) * 0.01)
      }
      a.needsUpdate = true
    }
    this.steam!.visible = !!this.plate || this.actor === 'ray'
    if (!this.plate && this.actor === 'ray') this.steam!.position.set(-0.2, 1.17, -4.25)
    if (this.scanBar!.visible) this.scanBar!.position.y = 1.0 + (Math.sin(t * 3) * 0.5 + 0.5) * 0.35
    if (this.plate && this.sceneName !== 'tasting' && !this.inspectPlate && !still) this.plate.rotation.y += dt * 0.3
    this.r.render(this.scene, this.cam)
  }
  resize() {
    const p = this.canvas.parentElement
    const w = p?.clientWidth || innerWidth, h = p?.clientHeight || innerHeight
    if (!w || !h) return
    this.r.setSize(w, h, false)
    this.cam.aspect = w / h
    // portrait screens: widen the view so the whole counter fits
    this.cam.fov = w / h < 1 ? 72 : 50
    this.cam.updateProjectionMatrix()
  }
  dispose() {
    this.disposed = true
    this.pause()
    this.off.forEach((f) => f())
    const seen = new Set<any>()
    const free = (x: any) => { if (x && !seen.has(x)) { seen.add(x); x.dispose?.() } }
    this.scene.traverse((o: any) => {
      free(o.geometry)
      for (const m of Array.isArray(o.material) ? o.material : o.material ? [o.material] : []) { for (const k of Object.keys(m)) if (m[k]?.isTexture) free(m[k]); free(m) }
    })
    free(this.env)
    this.r.dispose(); this.r.forceContextLoss()
  }
}
