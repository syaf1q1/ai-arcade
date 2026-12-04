// QuizEngine: the Brain Battle LIVE studio in 3D. A fixed wide camera (short cinematic moves for the
// opening, introductions, reveals and the final), four podiums, the host and an audience.
// It holds no rules and never sees an answer key: the Vue layer tells it what the server has already said
// (scores, who was right after the round locked) and it only shows that.
import * as THREE from 'three'
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js'
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js'
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js'
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js'
import { buildHuman, type Human, type HumanSpec } from '../mansion/humans'
import { loadAvatars, type Actor, type Avatar, type Clip } from './avatars'

export type Quality = 'low' | 'medium' | 'high'
export type Who = 'player' | 'rookie' | 'professor' | 'joker'
export type PodiumState = 'idle' | 'spotlight' | 'thinking' | 'locked' | 'correct' | 'wrong' | 'timeout' | 'winner'
export const WHO: Who[] = ['player', 'rookie', 'professor', 'joker']
type Cue = 'whoosh' | 'applause' | 'cheer' | 'press' | 'lock' | 'drum' | 'step' | 'sting'
type Handlers = {
  intro: (phase: string, who?: Who | 'host') => void
  sound: (cue: Cue) => void
}
interface Tween { t: number; d: number; fn: (u: number) => void; end?: () => void }
interface Podium {
  who: Who; group: THREE.Group; canvas: HTMLCanvasElement; tex: THREE.CanvasTexture; strip: THREE.MeshStandardMaterial
  glow: THREE.MeshBasicMaterial; button: THREE.Mesh; name: string; score: number; state: PodiumState; accent: string; accent2: string
}

const v3 = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z)
const ease = (x: number) => x * x * (3 - 2 * x)
const STAGE_Y = 0.25
const PODIUM_X: Record<Who, number> = { player: -1.95, rookie: -0.65, professor: 0.65, joker: 1.95 }
const ACCENT: Record<Who, [string, string]> = {
  player: ['#2563eb', '#22d3ee'], rookie: ['#22c55e', '#22d3ee'], professor: ['#facc15', '#2563eb'], joker: ['#a855f7', '#ec4899'],
}
const STATE_COLOR: Record<PodiumState, string> = {
  idle: '#3b2a63', spotlight: '#f8fafc', thinking: '#22d3ee', locked: '#22d3ee', correct: '#22c55e', wrong: '#ef4444', timeout: '#f59e0b', winner: '#facc15',
}
const STATE_TEXT: Record<PodiumState, string> = {
  idle: '', spotlight: '', thinking: 'THINKING', locked: 'LOCKED IN', correct: 'CORRECT', wrong: 'INCORRECT', timeout: 'TIME UP', winner: 'CHAMPION',
}
export const WIDE = { pos: v3(0, 2.6, 7.4), look: v3(-0.3, 2.1, 0) }

const LOOKS: Record<Who | 'host', HumanSpec> = {
  host: { skin: 0xc98d6a, hair: 0x1a1414, hairStyle: 'slick', coat: 0x1e2a5a, coat2: 0x2b3a7a, trousers: 0x151c3d, shirt: 0xffffff, height: 1.8, build: 'average', extras: ['tie'] },
  player: { skin: 0xe0b08c, hair: 0x2b1d14, hairStyle: 'short', coat: 0x2563eb, coat2: 0x1d4ed8, trousers: 0x1e293b, shirt: 0xf8fafc, height: 1.75, build: 'average', extras: [] },
  rookie: { skin: 0xf0c8a4, hair: 0x7a4a26, hairStyle: 'tousled', coat: 0x16a34a, coat2: 0x15803d, trousers: 0x334155, shirt: 0x22d3ee, height: 1.7, build: 'slim', extras: [] },
  professor: { skin: 0xb98563, hair: 0xb8b8b8, hairStyle: 'grey', coat: 0x5b4a2a, coat2: 0x7a6338, trousers: 0x2a2a2a, shirt: 0xf5f5f5, height: 1.74, build: 'average', extras: ['glasses', 'bowtie', 'vest'] },
  joker: { skin: 0xd9a27e, hair: 0x7e22ce, hairStyle: 'cap', coat: 0x9333ea, coat2: 0xdb2777, trousers: 0x1f1235, shirt: 0xfacc15, height: 1.78, build: 'slim', extras: ['scarf'] },
}

function canvasTex(w: number, h: number, draw: (g: CanvasRenderingContext2D) => void) {
  const c = document.createElement('canvas'); c.width = w; c.height = h
  draw(c.getContext('2d')!)
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4
  return t
}
const std = (color: string | number, rough = 0.5, extra: Partial<THREE.MeshStandardMaterialParameters> = {}) =>
  new THREE.MeshStandardMaterial({ color, roughness: rough, ...extra })
const glowMat = (color: string | number, intensity = 1.5) => new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: intensity, roughness: 0.4 })
function mesh(geo: THREE.BufferGeometry, m: THREE.Material, x = 0, y = 0, z = 0, shadow = true) {
  const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.castShadow = shadow; o.receiveShadow = true; return o
}

export class QuizEngine {
  readonly canvas: HTMLCanvasElement
  private r: THREE.WebGLRenderer
  private composer: EffectComposer | null = null
  private scene = new THREE.Scene()
  private cam = new THREE.PerspectiveCamera(42, 1, 0.05, 150)
  private clock = new THREE.Clock()
  private raf = 0
  private running = false
  private quality: Quality
  private reduced: boolean
  private on_: Partial<Handlers> = {}
  private off: (() => void)[] = []
  private tweens: Tween[] = []
  private cine = 0
  private env: THREE.Texture | null = null
  private camPos = WIDE.pos.clone()
  private camLook = WIDE.look.clone()
  private people = {} as Record<Who | 'host', Human>
  private avatars: Partial<Record<Actor, Avatar>> = {}
  private disposed = false
  private mic: THREE.Group | null = null
  private podiums = {} as Record<Who, Podium>
  private talking: Who | 'host' | null = null
  private mood: Record<Who, 'idle' | 'thinking' | 'happy' | 'sad' | 'celebrate'> = { player: 'idle', rookie: 'idle', professor: 'idle', joker: 'idle' }
  private spots: { light: THREE.SpotLight; beam: THREE.Mesh; phase: number }[] = []
  private hemi!: THREE.HemisphereLight
  private dim = 1
  private ledCanvas!: HTMLCanvasElement
  private ledTex!: THREE.CanvasTexture
  private ledT = 0
  private screenCanvas!: HTMLCanvasElement
  private screenTex!: THREE.CanvasTexture
  private audience!: THREE.InstancedMesh
  private heads!: THREE.InstancedMesh
  private seats: { x: number; y: number; z: number; phase: number }[] = []
  private cheer = 0
  private trophy = new THREE.Group()
  private confetti: THREE.Points | null = null
  private exterior = new THREE.Group()
  private ringMats: THREE.MeshStandardMaterial[] = []
  private gold = false
  private dummy = new THREE.Object3D()

  constructor(canvas: HTMLCanvasElement, opts: { quality: Quality; reducedMotion: boolean }) {
    this.canvas = canvas
    this.quality = opts.quality
    this.reduced = opts.reducedMotion
    this.r = new THREE.WebGLRenderer({ canvas, antialias: opts.quality !== 'low', powerPreference: 'high-performance' })
    this.r.outputColorSpace = THREE.SRGBColorSpace
    this.r.toneMapping = THREE.ACESFilmicToneMapping
    this.r.toneMappingExposure = 1.05
    this.r.shadowMap.type = THREE.PCFSoftShadowMap
  }
  on<K extends keyof Handlers>(k: K, fn: Handlers[K]) { this.on_[k] = fn }
  private emit<K extends keyof Handlers>(k: K, ...a: Parameters<Handlers[K]>) { (this.on_[k] as any)?.(...a) }
  private tween(d: number, fn: (u: number) => void, end?: () => void) {
    if (this.reduced) d = Math.min(d, 0.05)
    this.tweens.push({ t: 0, d: Math.max(0.001, d), fn, end })
  }
  private anim(d: number, fn: (u: number) => void) { return new Promise<void>((res) => this.tween(d, fn, res)) }
  private wait(d: number) { return this.anim(d, () => {}) }

  async init(names: Record<Who, string>) {
    const pm = new THREE.PMREMGenerator(this.r)
    this.env = pm.fromScene(new RoomEnvironment(), 0.04).texture
    pm.dispose()
    this.scene.environment = this.env
    this.scene.environmentIntensity = 0.25
    this.scene.background = new THREE.Color(0x10091f)
    this.scene.fog = new THREE.Fog(0x10091f, 14, 34)
    this.build(names)
    this.loadModels()
    this.applyQuality()
    this.listen()
    this.resize()
    this.r.compile(this.scene, this.cam)
    this.running = true
    this.clock.start()
    this.loop()
  }

  // ───────────────────────── studio ─────────────────────────
  private build(names: Record<Who, string>) {
    const S = this.scene
    this.hemi = new THREE.HemisphereLight(0xb9a6ff, 0x21143b, 0.9)
    S.add(this.hemi)
    const key = new THREE.DirectionalLight(0xfff1e0, 1.6)
    key.position.set(2, 8, 7); key.target.position.set(0, 1, 0.5)
    key.castShadow = true; key.shadow.mapSize.set(2048, 2048)
    Object.assign(key.shadow.camera, { left: -7, right: 7, top: 6, bottom: -4, near: 1, far: 25 }); key.shadow.bias = -0.0004; key.shadow.normalBias = 0.02
    S.add(key, key.target)
    const front = new THREE.PointLight(0xf8fafc, 6, 12, 1.5); front.position.set(0, 3.2, 4.5); S.add(front)

    // floor + circular stage with neon rings
    const floor = mesh(new THREE.PlaneGeometry(60, 40), std('#140b28', 0.35, { metalness: 0.3 }), 0, 0, 2, false)
    floor.rotation.x = -Math.PI / 2; S.add(floor)
    const stage = mesh(new THREE.CylinderGeometry(5.3, 5.45, STAGE_Y, 72), new THREE.MeshPhysicalMaterial({ color: 0x21143b, roughness: 0.18, metalness: 0.2, clearcoat: 1, clearcoatRoughness: 0.12 }), 0, STAGE_Y / 2, 0.6)
    S.add(stage)
    for (const [r, c] of [[5.32, '#a855f7'], [3.9, '#22d3ee'], [2.4, '#a855f7']] as const) {
      const m = glowMat(c, 1.6); this.ringMats.push(m)
      const ring = mesh(new THREE.TorusGeometry(r, 0.03, 8, 120), m, 0, STAGE_Y + 0.005, 0.6, false); ring.rotation.x = Math.PI / 2; S.add(ring)
    }
    const stepM = glowMat('#22d3ee', 0.8)
    const step = mesh(new THREE.TorusGeometry(5.46, 0.02, 6, 120), stepM, 0, 0.02, 0.6, false); step.rotation.x = Math.PI / 2; S.add(step)

    // LED back wall (animated canvas) + side columns
    this.ledCanvas = document.createElement('canvas'); this.ledCanvas.width = 512; this.ledCanvas.height = 256
    this.ledTex = new THREE.CanvasTexture(this.ledCanvas); this.ledTex.colorSpace = THREE.SRGBColorSpace
    this.drawLed(0)
    const wall = mesh(new THREE.PlaneGeometry(16, 6.5), new THREE.MeshStandardMaterial({ map: this.ledTex, emissive: 0xffffff, emissiveMap: this.ledTex, emissiveIntensity: 0.55, roughness: 0.6 }), 0, 3.25, -3.2, false)
    S.add(wall)
    for (const x of [-8.2, 8.2]) {
      const col = mesh(new THREE.BoxGeometry(0.5, 6.5, 0.5), std('#1b1035', 0.4, { metalness: 0.6 }), x, 3.25, -3.0); S.add(col)
      const strip = mesh(new THREE.BoxGeometry(0.06, 6.2, 0.06), glowMat(x < 0 ? '#ec4899' : '#22d3ee', 1.8), x + (x < 0 ? 0.27 : -0.27), 3.25, -2.74, false); S.add(strip)
    }
    // the big LED screen above the stage (round, topic, status; the question text itself is HTML on top)
    this.screenCanvas = document.createElement('canvas'); this.screenCanvas.width = 1024; this.screenCanvas.height = 320
    this.screenTex = new THREE.CanvasTexture(this.screenCanvas); this.screenTex.colorSpace = THREE.SRGBColorSpace; this.screenTex.anisotropy = 4
    this.setScreen('QUIZ SHOWDOWN', 'BRAIN BATTLE LIVE', '')
    const frame = mesh(new THREE.BoxGeometry(5.4, 1.75, 0.18), std('#0d0820', 0.3, { metalness: 0.7 }), 0, 4.55, -2.7); S.add(frame)
    const screen = mesh(new THREE.PlaneGeometry(5.2, 1.6), new THREE.MeshStandardMaterial({ map: this.screenTex, emissive: 0xffffff, emissiveMap: this.screenTex, emissiveIntensity: 0.9, roughness: 0.3 }), 0, 4.55, -2.6, false)
    S.add(screen)
    const edge = mesh(new THREE.BoxGeometry(5.5, 0.04, 0.04), glowMat('#a855f7', 2), 0, 3.66, -2.6, false); S.add(edge)
    S.add(mesh(new THREE.BoxGeometry(5.5, 0.04, 0.04), glowMat('#22d3ee', 2), 0, 5.44, -2.6, false))

    // truss + moving spotlights with soft visible beams
    const truss = std('#2a2340', 0.4, { metalness: 0.8 })
    S.add(mesh(new THREE.BoxGeometry(14, 0.15, 0.15), truss, 0, 6.4, 1.2, false))
    const beamGeo = new THREE.ConeGeometry(1.1, 6.2, 24, 1, true); beamGeo.translate(0, -3.1, 0)
    ;([[-4.5, '#a855f7'], [-1.5, '#22d3ee'], [1.5, '#ec4899'], [4.5, '#22d3ee']] as const).forEach(([x, c], i) => {
      const l = new THREE.SpotLight(c, 40, 16, 0.32, 0.6, 1.4)
      l.position.set(x, 6.3, 1.2); l.target.position.set(x * 0.4, 0, 0.8)
      S.add(l, l.target)
      const beam = new THREE.Mesh(beamGeo, new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: 0.055, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }))
      beam.position.copy(l.position); S.add(beam)
      S.add(mesh(new THREE.CylinderGeometry(0.14, 0.18, 0.3, 12), std('#111', 0.4, { metalness: 0.7 }), x, 6.25, 1.2, false))
      this.spots.push({ light: l, beam, phase: i * 1.7 })
    })

    // podiums + contestants
    for (const who of WHO) this.buildPodium(who, names[who])
    const host = this.addPerson('host', -3.7, 1.0, 0.55)
    const mic = new THREE.Group()
    mic.add(mesh(new THREE.CylinderGeometry(0.018, 0.012, 0.18, 10), std('#111', 0.3, { metalness: 0.6 })))
    mic.add(mesh(new THREE.SphereGeometry(0.035, 12, 10), std('#9ca3af', 0.3, { metalness: 0.9 }), 0, 0.1, 0))
    mic.position.set(0, -0.33, 0.05); mic.rotation.x = 0.4
    host.arms[1]!.children[1]!.add(mic)
    this.mic = mic
    // host mark on the floor
    const mark = mesh(new THREE.CircleGeometry(0.55, 40), new THREE.MeshBasicMaterial({ color: 0xa855f7, transparent: true, opacity: 0.35 }), -3.7, STAGE_Y + 0.006, 1.0, false)
    mark.rotation.x = -Math.PI / 2; S.add(mark)

    this.buildAudience()
    this.buildTrophy()
    this.buildExterior()
  }
  private addPerson(who: Who | 'host', x: number, z: number, yaw: number) {
    const h = buildHuman(LOOKS[who], who.length * 7 + 3)
    h.group.position.set(x, STAGE_Y, z); h.group.rotation.y = yaw
    this.scene.add(h.group); this.people[who] = h
    return h
  }
  /** Swap the mannequins for the rigged models when they load; keep the mannequins if they do not. */
  private async loadModels() {
    let got: Partial<Record<Actor, Avatar>>
    try { got = await loadAvatars() } catch (e) { console.warn('[quiz] models not loaded, keeping placeholders', e); return }
    if (this.disposed) return
    for (const k of Object.keys(got) as Actor[]) {
      const av = got[k]!, h = this.people[k]
      for (const c of h.group.children) c.visible = false
      h.group.add(av.root)
      this.avatars[k] = av
      if (k === 'host' && this.mic && av.hand) { av.hand.add(this.mic); this.mic.position.set(0, 0.08, 0.04); this.mic.rotation.set(0, 0, 0); this.mic.scale.setScalar(1 / av.scale) }
      if (k === 'professor' && av.head) av.head.add(this.glasses(1 / av.scale))
      if (k !== 'host') this.syncMood(k)
    }
    this.r.shadowMap.needsUpdate = true
  }
  private glasses(s: number) {
    const g = new THREE.Group(), m = std('#facc15', 0.3, { metalness: 0.8 })
    for (const x of [-0.045, 0.045]) { const r = new THREE.Mesh(new THREE.TorusGeometry(0.03, 0.006, 8, 20), m); r.position.set(x, 0, 0); g.add(r) }
    const b = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.006, 0.006), m); g.add(b)
    g.position.set(0, 0.11 * s, 0.13 * s); g.scale.setScalar(s * 0.85)
    return g
  }
  private syncMood(who: Who) {
    const av = this.avatars[who]; if (!av) return
    const m = this.mood[who]
    av.loop(m === 'celebrate' ? 'Wave' : m === 'thinking' ? 'Idle_Neutral' : 'Idle')
  }
  private buildPodium(who: Who, name: string) {
    const [a1, a2] = ACCENT[who]
    const g = new THREE.Group(); g.position.set(PODIUM_X[who], STAGE_Y, 1.05)
    // trapezoid body (wider at the top), extruded front-to-back
    const shape = new THREE.Shape(); shape.moveTo(-0.38, 0); shape.lineTo(0.38, 0); shape.lineTo(0.5, 1.02); shape.lineTo(-0.5, 1.02); shape.closePath()
    const body = new THREE.ExtrudeGeometry(shape, { depth: 0.55, bevelEnabled: true, bevelSize: 0.02, bevelThickness: 0.02, bevelSegments: 2 })
    body.translate(0, 0, -0.55)
    g.add(mesh(body, new THREE.MeshPhysicalMaterial({ color: 0x1a1033, roughness: 0.25, metalness: 0.4, clearcoat: 0.8 })))
    // front display (name / score / status), drawn on a canvas
    const canvas = document.createElement('canvas'); canvas.width = 512; canvas.height = 384
    const tex = new THREE.CanvasTexture(canvas); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4
    const face = mesh(new THREE.PlaneGeometry(0.78, 0.6), new THREE.MeshStandardMaterial({ map: tex, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 0.6, roughness: 0.35 }), 0, 0.58, 0.045, false)
    g.add(face)
    // accent edges
    const e1 = glowMat(a1, 1.6), e2 = glowMat(a2, 1.4)
    for (const s of [-1, 1]) {
      const side = mesh(new THREE.BoxGeometry(0.03, 1.04, 0.03), e1, s * 0.445, 0.51, 0.03, false); side.rotation.z = s * -0.117; g.add(side)
    }
    g.add(mesh(new THREE.BoxGeometry(1.02, 0.04, 0.6), e2, 0, 1.04, -0.26, false))
    // status strip under the top lip + floor glow
    const strip = glowMat(STATE_COLOR.idle, 1.2)
    g.add(mesh(new THREE.BoxGeometry(0.9, 0.05, 0.02), strip, 0, 0.95, 0.035, false))
    const glow = new THREE.MeshBasicMaterial({ color: a1, transparent: true, opacity: 0.28, depthWrite: false })
    const pool = mesh(new THREE.CircleGeometry(0.75, 40), glow, 0, 0.006, -0.2, false); pool.rotation.x = -Math.PI / 2; g.add(pool)
    // the answer-lock button on top
    const button = mesh(new THREE.CylinderGeometry(0.09, 0.1, 0.05, 24), glowMat('#ef4444', 1.2), 0.25, 1.08, -0.12)
    g.add(button)
    g.add(mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.02, 24), std('#d1d5db', 0.3, { metalness: 0.9 }), 0.25, 1.06, -0.12))
    this.scene.add(g)
    const p: Podium = { who, group: g, canvas, tex, strip, glow, button, name, score: 0, state: 'idle', accent: a1, accent2: a2 }
    this.podiums[who] = p
    this.drawPodium(p)
    this.addPerson(who, PODIUM_X[who], 0.62, 0)
  }
  private drawPodium(p: Podium) {
    const g = p.canvas.getContext('2d')!
    const W = 512, H = 384
    const grd = g.createLinearGradient(0, 0, 0, H); grd.addColorStop(0, '#21143b'); grd.addColorStop(1, '#10091f')
    g.fillStyle = grd; g.fillRect(0, 0, W, H)
    g.fillStyle = p.accent; g.fillRect(0, 0, W, 100)
    g.fillStyle = p.who === 'professor' ? '#10091f' : '#f8fafc'; g.font = '900 68px Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'
    g.fillText(p.name.toUpperCase(), W / 2, 54, W - 30)
    g.fillStyle = p.state === 'winner' ? '#facc15' : '#f8fafc'; g.font = '900 150px "Courier New", monospace'
    g.fillText(String(p.score), W / 2, 200)
    const c = STATE_COLOR[p.state], label = STATE_TEXT[p.state]
    if (label) {
      g.fillStyle = c; g.fillRect(40, 300, W - 80, 64)
      g.fillStyle = p.state === 'wrong' ? '#fff' : '#10091f'; g.font = '800 40px Arial, sans-serif'; g.fillText(label, W / 2, 334)
    } else { g.fillStyle = '#3b2a63'; g.fillRect(40, 326, W - 80, 10) }
    g.strokeStyle = p.accent2; g.lineWidth = 8; g.strokeRect(4, 4, W - 8, H - 8)
    p.tex.needsUpdate = true
  }
  private drawLed(t: number) {
    const g = this.ledCanvas.getContext('2d')!
    const W = 512, H = 256
    g.fillStyle = '#10091f'; g.fillRect(0, 0, W, H)
    // slow drifting bands (no strobing): purple ↔ cyan
    for (let i = 0; i < 9; i++) {
      const x = ((i * 70 + t * 18) % (W + 140)) - 70
      const grd = g.createLinearGradient(x - 60, 0, x + 60, 0)
      const c = i % 2 ? '168,85,247' : '34,211,238'
      grd.addColorStop(0, `rgba(${c},0)`); grd.addColorStop(0.5, `rgba(${c},0.35)`); grd.addColorStop(1, `rgba(${c},0)`)
      g.fillStyle = grd; g.fillRect(x - 60, 0, 120, H)
    }
    g.fillStyle = 'rgba(16,9,31,.55)'
    for (let y = 0; y < H; y += 8) g.fillRect(0, y, W, 2)        // LED scanlines
    for (let x = 0; x < W; x += 8) g.fillRect(x, 0, 2, H)
    g.font = '900 34px Arial, sans-serif'; g.textAlign = 'center'; g.fillStyle = 'rgba(248,250,252,.18)'
    g.fillText('QUIZ SHOWDOWN', W / 2, 60)
    this.ledTex.needsUpdate = true
  }
  /** The LED screen above the stage: round, topic and a status line. */
  setScreen(top: string, mid: string, bottom: string) {
    const g = this.screenCanvas.getContext('2d')!
    const W = 1024, H = 320
    const grd = g.createLinearGradient(0, 0, W, H); grd.addColorStop(0, '#2a1655'); grd.addColorStop(1, '#10091f')
    g.fillStyle = grd; g.fillRect(0, 0, W, H)
    g.textAlign = 'center'; g.textBaseline = 'middle'
    g.fillStyle = '#22d3ee'; g.font = '800 54px Arial, sans-serif'; g.fillText(top, W / 2, 70, W - 60)
    g.fillStyle = '#f8fafc'; g.font = '900 92px Arial, sans-serif'; g.fillText(mid, W / 2, 168, W - 60)
    g.fillStyle = '#facc15'; g.font = '700 44px Arial, sans-serif'; g.fillText(bottom, W / 2, 262, W - 60)
    g.fillStyle = 'rgba(16,9,31,.35)'; for (let y = 0; y < H; y += 6) g.fillRect(0, y, W, 1)
    this.screenTex.needsUpdate = true
  }
  private buildAudience() {
    // two raked banks of seated silhouettes either side of the stage
    for (const side of [-1, 1]) for (let row = 0; row < 4; row++) for (let i = 0; i < 9; i++) {
      this.seats.push({ x: side * (6.6 + row * 0.75), y: 0.42 * row + 0.46, z: i * 0.62 - 1.5, phase: Math.random() * 6 })
    }
    const n = this.seats.length
    const colors = ['#4c1d95', '#1e3a8a', '#831843', '#134e4a', '#3b0764', '#1f2937']
    this.audience = new THREE.InstancedMesh(new THREE.CapsuleGeometry(0.17, 0.35, 4, 8), std('#ffffff', 0.8), n)
    this.heads = new THREE.InstancedMesh(new THREE.SphereGeometry(0.12, 10, 8), std('#c08a68', 0.7), n)
    const col = new THREE.Color()
    this.seats.forEach((s, i) => { col.set(colors[i % colors.length]!); this.audience.setColorAt(i, col); col.set(['#c08a68', '#8d5a3c', '#e8c2a0', '#5a3825'][i % 4]!); this.heads.setColorAt(i, col) })
    this.scene.add(this.audience, this.heads)
    for (const side of [-1, 1]) for (let row = 0; row < 4; row++) {
      const bench = mesh(new THREE.BoxGeometry(0.7, 0.42 * (row + 1), 6), std('#1b1035', 0.6), side * (6.6 + row * 0.75), 0.21 * (row + 1), 1.0, false)
      this.scene.add(bench)
      const lip = mesh(new THREE.BoxGeometry(0.72, 0.02, 6), glowMat(side < 0 ? '#ec4899' : '#22d3ee', 0.7), side * (6.6 + row * 0.75), 0.42 * (row + 1) + 0.01, 1.0, false)
      this.scene.add(lip)
    }
    this.placeAudience(0)
  }
  private placeAudience(t: number) {
    const d = this.dummy
    this.seats.forEach((s, i) => {
      const bob = this.reduced ? 0 : Math.max(0, Math.sin(t * (2 + this.cheer * 6) + s.phase)) * (0.015 + this.cheer * 0.08)
      d.position.set(s.x, s.y + 0.3 + bob, s.z); d.rotation.set(0, 0, 0); d.scale.setScalar(1); d.updateMatrix()
      this.audience.setMatrixAt(i, d.matrix)
      d.position.y += 0.38; d.updateMatrix()
      this.heads.setMatrixAt(i, d.matrix)
    })
    this.audience.instanceMatrix.needsUpdate = true; this.heads.instanceMatrix.needsUpdate = true
  }
  private buildTrophy() {
    const goldM = new THREE.MeshPhysicalMaterial({ color: 0xfacc15, metalness: 1, roughness: 0.18, clearcoat: 0.6, emissive: 0x3a2a00, emissiveIntensity: 0.4 })
    const cup = new THREE.LatheGeometry([[0.001, 0], [0.16, 0], [0.16, 0.04], [0.05, 0.08], [0.04, 0.3], [0.08, 0.36], [0.2, 0.45], [0.24, 0.7], [0.23, 0.72], [0.001, 0.5]].map(([x, y]) => new THREE.Vector2(x, y)), 40)
    this.trophy.add(mesh(cup, goldM))
    for (const s of [-1, 1]) { const h = mesh(new THREE.TorusGeometry(0.1, 0.018, 8, 20, Math.PI), goldM, s * 0.25, 0.56, 0); h.rotation.z = s * -Math.PI / 2; this.trophy.add(h) }
    this.trophy.add(mesh(new THREE.BoxGeometry(0.42, 0.14, 0.42), std('#111827', 0.3, { metalness: 0.5 }), 0, -0.07, 0))
    const ped = mesh(new THREE.CylinderGeometry(0.35, 0.42, 0.9, 32), new THREE.MeshPhysicalMaterial({ color: 0x21143b, roughness: 0.2, clearcoat: 1 }), 0, -0.59, 0)
    this.trophy.add(ped)
    this.trophy.add(mesh(new THREE.TorusGeometry(0.36, 0.02, 6, 40), glowMat('#facc15', 2), 0, -0.15, 0))
    ;(this.trophy.children[this.trophy.children.length - 1] as THREE.Mesh).rotation.x = Math.PI / 2
    this.trophy.position.set(0, STAGE_Y - 1.2, 2.6)
    this.trophy.visible = false
    this.scene.add(this.trophy)
  }
  private buildExterior() {
    const g = this.exterior; g.visible = false
    const street = mesh(new THREE.PlaneGeometry(80, 40), std('#1f2937', 0.85), 0, 0.01, 30, false); street.rotation.x = -Math.PI / 2; g.add(street)
    const plaza = mesh(new THREE.PlaneGeometry(30, 8), std('#374151', 0.6), 0, 0.02, 17, false); plaza.rotation.x = -Math.PI / 2; g.add(plaza)
    g.add(mesh(new THREE.BoxGeometry(22, 9, 0.6), std('#1b1035', 0.5, { metalness: 0.3 }), 0, 4.5, 13))
    for (let i = 0; i < 8; i++) g.add(mesh(new THREE.BoxGeometry(0.08, 8.6, 0.1), glowMat(i % 2 ? '#a855f7' : '#22d3ee', 1.6), -9.5 + i * 2.7, 4.5, 13.36, false))
    const sign = canvasTex(1024, 384, (c) => {
      c.fillStyle = '#10091f'; c.fillRect(0, 0, 1024, 384); c.textAlign = 'center'; c.textBaseline = 'middle'
      c.shadowColor = '#a855f7'; c.shadowBlur = 40; c.fillStyle = '#f8fafc'; c.font = '900 140px Arial, sans-serif'; c.fillText('QUIZ SHOWDOWN', 512, 150, 980)
      c.shadowColor = '#22d3ee'; c.fillStyle = '#22d3ee'; c.font = '800 70px Arial, sans-serif'; c.fillText('BRAIN BATTLE LIVE', 512, 290, 900)
    })
    g.add(mesh(new THREE.PlaneGeometry(12, 4.5), new THREE.MeshStandardMaterial({ map: sign, emissive: 0xffffff, emissiveMap: sign, emissiveIntensity: 1.1 }), 0, 6.2, 13.32, false))
    g.add(mesh(new THREE.PlaneGeometry(4, 3), new THREE.MeshStandardMaterial({ color: 0xffe9c4, emissive: 0xd8b4fe, emissiveIntensity: 0.6 }), 0, 1.5, 13.32, false))
    const carpet = mesh(new THREE.PlaneGeometry(3, 7), std('#be123c', 0.8), 0, 0.03, 17, false); carpet.rotation.x = -Math.PI / 2; g.add(carpet)
    const l = new THREE.PointLight(0xa855f7, 40, 20, 1.3); l.position.set(0, 7, 18); g.add(l)
    this.scene.add(g)
  }

  // ───────────────────────── input / housekeeping ─────────────────────────
  private listen() {
    const add = (t: any, ev: string, fn: any) => { t.addEventListener(ev, fn); this.off.push(() => t.removeEventListener(ev, fn)) }
    add(document, 'visibilitychange', () => (document.hidden ? this.pause() : this.resume()))
    const ro = new ResizeObserver(() => this.resize()); ro.observe(this.canvas.parentElement || this.canvas); this.off.push(() => ro.disconnect())
  }
  private camTo(pos: THREE.Vector3, look: THREE.Vector3, d = 1.2) {
    const p0 = this.camPos.clone(), l0 = this.camLook.clone()
    return this.anim(d, (u) => { const e = ease(u); this.camPos.lerpVectors(p0, pos, e); this.camLook.lerpVectors(l0, look, e) })
  }
  wide(d = 1.0) { return this.camTo(WIDE.pos, WIDE.look, d) }
  private shotOf(who: Who | 'host'): [THREE.Vector3, THREE.Vector3] {
    const h = this.people[who].group.position
    return [v3(h.x * 0.85, 2.2, h.z + 2.6), v3(h.x, 1.75, h.z)]
  }
  /** End any cinematic now: finish every running move at its final frame. */
  skip() {
    this.cine++
    const list = this.tweens; this.tweens = []
    for (const t of list) { t.fn(1); t.end?.() }
    this.exterior.visible = false
    this.scene.background = new THREE.Color(0x10091f)
    this.camPos.copy(WIDE.pos); this.camLook.copy(WIDE.look)
    this.talking = null
    this.emit('intro', 'done')
  }
  setTalking(who: Who | 'host' | null) { this.talking = who }

  /** Opening: the studio front, inside, a pass along the podiums, the title. */
  async playOpening() {
    const tok = ++this.cine
    const live = () => tok === this.cine
    this.exterior.visible = true
    this.scene.background = new THREE.Color(0x1e1b4b)
    this.camPos.set(0, 1.8, 34); this.camLook.set(0, 5.5, 13)
    this.emit('intro', 'outside')
    await this.camTo(v3(0, 2.2, 22), v3(0, 5, 13), 3.5); if (!live()) return
    this.emit('sound', 'whoosh')
    await this.camTo(v3(0, 1.8, 15), v3(0, 1.6, 13), 1.2); if (!live()) return
    this.exterior.visible = false
    this.scene.background = new THREE.Color(0x10091f)
    this.camPos.set(-5.5, 3.6, 9); this.camLook.set(0, 2, 0)
    this.emit('intro', 'inside'); this.cheer = 0.6; this.emit('sound', 'applause')
    await this.camTo(v3(4.5, 2.6, 6.5), v3(0, 2.2, 0), 3.2); if (!live()) return
    this.cheer = 0
    this.emit('intro', 'podiums')
    await this.camTo(v3(-2.6, 1.9, 3.6), v3(-2.0, 1.4, 1), 1.2); if (!live()) return
    await this.camTo(v3(2.6, 1.9, 3.6), v3(2.0, 1.4, 1), 2.4); if (!live()) return
    await this.camTo(WIDE.pos, WIDE.look, 1.4); if (!live()) return
    this.emit('intro', 'title')
    this.emit('sound', 'sting')
    await this.wait(2.2); if (!live()) return
    this.emit('intro', 'done')
  }
  /** Host walks on and introduces each contestant. */
  async introduceContestants() {
    const tok = ++this.cine
    const live = () => tok === this.cine
    const host = this.people.host
    host.group.position.set(-6.2, STAGE_Y, 1.4)
    await this.camTo(v3(-3.2, 2.1, 4.6), v3(-4.2, 1.6, 1), 0.9); if (!live()) return
    this.emit('intro', 'host', 'host')
    await this.walk(host, v3(-3.7, STAGE_Y, 1.0), 1.3); if (!live()) return
    host.group.rotation.y = 0.55
    for (const who of WHO) {
      const [p, l] = this.shotOf(who)
      this.talking = 'host'
      const move = this.camTo(p, l, 0.9)
      this.setPodium(who, { state: 'spotlight' })
      this.emit('intro', who, who)
      this.emit('sound', 'cheer'); this.cheer = 0.5
      await move; if (!live()) return
      await this.gesture(who, 'wave'); if (!live()) return
      await this.wait(0.6); if (!live()) return
      this.setPodium(who, { state: 'idle' })
      this.cheer = 0
    }
    await this.camTo(v3(-2.4, 2.3, 5.2), v3(-3.4, 1.7, 1), 0.9); if (!live()) return
    this.emit('intro', 'welcome', 'host')
    await this.gesture('host', 'present'); if (!live()) return
    await this.wait(3.2); if (!live()) return
    this.talking = null
    await this.wide(1.0); if (!live()) return
    this.emit('intro', 'done')
  }
  private async walk(h: Human, to: THREE.Vector3, speed = 1.3) {
    const from = h.group.position.clone()
    const d = from.distanceTo(to)
    h.group.rotation.y = Math.atan2(to.x - from.x, to.z - from.z)
    const av = (Object.keys(this.people) as Actor[]).map((k) => this.people[k] === h ? this.avatars[k] : undefined).find(Boolean)
    av?.loop('Walk', 0.2)
    let last = 0
    await this.anim(d / speed, (u) => {
      h.group.position.lerpVectors(from, to, u)
      h.group.position.y = to.y + Math.abs(Math.sin(u * d * 5)) * 0.025
      const s = Math.floor(u * d * 1.6); if (s !== last) { last = s; this.emit('sound', 'step') }
    })
    h.group.position.y = to.y
    av?.loop('Idle', 0.3)
  }
  /** Short arm/head gestures on the mannequin rig. */
  async gesture(who: Who | 'host', kind: 'wave' | 'present' | 'press' | 'glasses' | 'cheer' | 'slump' | 'shrug') {
    const av = this.avatars[who]
    if (av) {
      const clip: Record<typeof kind, Clip> = { wave: 'Wave', cheer: 'Wave', glasses: 'Interact', present: 'Interact', press: 'Interact', slump: 'HitRecieve', shrug: 'HitRecieve_2' }
      return av.once(clip[kind], kind === 'press' ? 0.6 : 1.6)
    }
    const p = this.people[who].pose
    const reset = () => Object.assign(p, { lx: 0, rx: 0, lz: 0, rz: 0, nod: 0 })
    if (kind === 'wave') await this.anim(1.1, (u) => { p.rx = 2.6 * Math.sin(u * Math.PI); p.rz = Math.sin(u * Math.PI * 6) * 0.35 * Math.sin(u * Math.PI) })
    else if (kind === 'present') await this.anim(1.2, (u) => { p.lx = 1.1 * Math.sin(u * Math.PI); p.lz = 0.6 * Math.sin(u * Math.PI) })
    else if (kind === 'press') await this.anim(0.45, (u) => { p.rx = 1.0 * Math.sin(u * Math.PI); p.nod = 0.25 * Math.sin(u * Math.PI) })
    else if (kind === 'glasses') await this.anim(0.9, (u) => { p.rx = 2.5 * Math.sin(u * Math.PI); p.nod = -0.1 * Math.sin(u * Math.PI) })
    else if (kind === 'cheer') await this.anim(1.3, (u) => { const k = Math.sin(u * Math.PI); p.lx = p.rx = 2.8 * k; p.lz = p.rz = Math.sin(u * Math.PI * 6) * 0.2 * k })
    else if (kind === 'slump') await this.anim(1.1, (u) => { p.nod = 0.45 * Math.sin(u * Math.PI * 0.5 + 0.0001); p.lz = p.rz = -0.05 })
    else if (kind === 'shrug') await this.anim(0.9, (u) => { const k = Math.sin(u * Math.PI); p.lz = p.rz = 0.6 * k; p.lx = p.rx = 0.6 * k })
    if (kind !== 'slump') reset()
  }
  private moodPose(who: Who, t: number) {
    const h = this.people[who], p = h.pose, m = this.mood[who]
    const av = this.avatars[who]
    if (av) {
      // thinking: a slow head tilt over the idle clip (applied after the mixer each frame)
      if (av.head && m === 'thinking' && !this.reduced) { av.head.rotation.z += Math.sin(t * 0.9 + who.length) * 0.12; av.head.rotation.x += 0.12 }
      return
    }
    if (this.reduced && m === 'thinking') { p.rx = 1.9; p.nod = 0.05; return }
    if (m === 'thinking') {
      if (who === 'rookie') { p.rx = 2.7 + Math.sin(t * 5) * 0.15; p.nod = Math.sin(t * 1.3) * 0.08 }                  // scratching head
      else if (who === 'professor') { p.rx = 2.0; p.nod = 0.08 }                                                        // hand to chin
      else if (who === 'joker') { p.lx = 1.2 + Math.sin(t * 2) * 0.3; p.rx = 1.2 - Math.sin(t * 2) * 0.3; p.nod = Math.sin(t * 1.7) * 0.12 } // dramatic
      else { p.rx = 1.9; p.nod = 0.06 + Math.sin(t * 0.8) * 0.03 }
    } else if (m === 'celebrate') { const k = 2.6 + Math.sin(t * 6) * 0.25; p.lx = p.rx = k; p.lz = p.rz = Math.sin(t * 8) * 0.15 }
  }
  setMood(who: Who, m: 'idle' | 'thinking' | 'happy' | 'sad' | 'celebrate') {
    const prev = this.mood[who]
    this.mood[who] = m
    if (prev !== m) this.syncMood(who)
    if (prev !== m && (prev === 'thinking' || prev === 'celebrate')) Object.assign(this.people[who].pose, { lx: 0, rx: 0, lz: 0, rz: 0, nod: 0 })
  }
  /** Everyone thinks while the clock runs (the API does not report when a rival has answered). */
  thinking(on: boolean) { for (const w of WHO) this.setMood(w, on ? 'thinking' : 'idle') }

  // ───────────────────────── podiums ─────────────────────────
  setPodium(who: Who, o: { score?: number; state?: PodiumState; name?: string }) {
    const p = this.podiums[who]
    if (o.score !== undefined) p.score = o.score
    if (o.state) {
      p.state = o.state
      const c = new THREE.Color(STATE_COLOR[o.state])
      p.strip.color.copy(c); p.strip.emissive.copy(c); p.strip.emissiveIntensity = o.state === 'idle' ? 0.6 : 2
      p.glow.color.set(o.state === 'idle' || o.state === 'thinking' ? p.accent : STATE_COLOR[o.state])
      p.glow.opacity = o.state === 'idle' ? 0.22 : 0.45
    }
    if (o.name) p.name = o.name
    this.drawPodium(p)
  }
  /** The player's podium button goes down. */
  async press(who: Who) {
    const b = this.podiums[who].button
    this.emit('sound', 'press')
    this.gesture(who, 'press')
    await this.anim(0.3, (u) => { b.position.y = 1.08 - Math.sin(u * Math.PI) * 0.03 })
  }
  /** Count the podium scores up to the server's numbers. */
  countScores(to: Record<Who, number>, d = 1.2) {
    const from = Object.fromEntries(WHO.map((w) => [w, this.podiums[w].score])) as Record<Who, number>
    if (WHO.every((w) => from[w] === to[w])) return Promise.resolve()
    return this.anim(d, (u) => { for (const w of WHO) if (from[w] !== to[w]) this.setPodium(w, { score: Math.round(from[w] + (to[w] - from[w]) * ease(u)) }) })
      .then(() => { for (const w of WHO) this.setPodium(w, { score: to[w] }) })
  }
  /**
   * The round is already decided on the server. Dim, cut to the host, then light the podiums with the
   * server's results and play reactions.
   */
  async reveal(results: Record<Who, 'correct' | 'wrong' | 'timeout'>, scores: Record<Who, number>, beforeReveal?: () => void) {
    const tok = ++this.cine
    this.thinking(false)
    for (const w of WHO) this.setPodium(w, { state: 'locked' })
    this.emit('sound', 'lock')
    await this.anim(0.6, (u) => (this.dim = 1 - 0.45 * u))
    const [hp, hl] = this.shotOf('host')
    this.emit('sound', 'drum')
    this.talking = 'host'
    await this.camTo(hp, hl, 0.8)
    await this.wait(1.0)
    this.talking = null
    if (tok !== this.cine) return
    beforeReveal?.()
    await this.wide(0.8)
    await this.anim(0.4, (u) => (this.dim = 0.55 + 0.45 * u))
    for (const w of WHO) {
      this.setPodium(w, { state: results[w] })
      this.setMood(w, results[w] === 'correct' ? 'happy' : 'sad')
    }
    const right = WHO.filter((w) => results[w] === 'correct')
    this.cheer = right.length ? 0.6 : 0.1
    this.emit('sound', right.length ? 'applause' : 'sting')
    const reacts = WHO.map((w) => this.gesture(w, results[w] === 'correct' ? (w === 'professor' ? 'glasses' : 'cheer') : results[w] === 'timeout' ? 'shrug' : (w === 'joker' ? 'shrug' : 'slump')))
    await Promise.all([this.countScores(scores, 1.3), ...reacts])
    this.cheer = 0
  }
  /** Back to neutral for the next question. */
  resetRound() {
    this.cine++
    this.dim = 1
    for (const w of WHO) { this.setPodium(w, { state: 'idle' }); this.setMood(w, 'idle'); Object.assign(this.people[w].pose, { lx: 0, rx: 0, lz: 0, rz: 0, nod: 0 }) }
    this.wide(0.6)
  }
  /** Final ceremony. `winners` comes from the server's final scores (several on a tie). */
  async final(winners: Who[], scores: Record<Who, number>) {
    const tok = ++this.cine
    this.thinking(false)
    for (const w of WHO) this.setPodium(w, { score: scores[w], state: winners.includes(w) ? 'winner' : 'idle' })
    const host = this.people.host
    this.talking = 'host'
    this.camTo(v3(-1.2, 2.4, 6.2), v3(-1.0, 1.7, 1.5), 1.2)
    await this.walk(host, v3(-0.2, STAGE_Y, 2.2), 1.4); if (tok !== this.cine) return
    host.group.rotation.y = 0
    this.talking = null
    this.gold = true
    this.emit('sound', 'drum')
    this.trophy.visible = true
    const t0 = this.trophy.position.y
    await Promise.all([
      this.anim(1.6, (u) => { this.trophy.position.y = t0 + (STAGE_Y + 1.15 - t0) * ease(u) }),
      this.walk(host, v3(-3.1, STAGE_Y, 2.3), 1.4),
    ])
    if (tok !== this.cine) return
    host.group.rotation.y = 0.7
    this.cheer = 1
    this.emit('sound', 'applause')
    for (const w of WHO) this.setMood(w, winners.includes(w) ? 'celebrate' : 'idle')
    if (winners.includes('player') && !this.reduced) this.startConfetti()
    await this.camTo(v3(0, 2.5, 7.6), v3(0, 1.8, 1), 1.4)
  }
  private startConfetti() {
    if (this.confetti) return
    const n = this.quality === 'low' ? 120 : 300
    const pos = new Float32Array(n * 3), col = new Float32Array(n * 3)
    const palette = ['#facc15', '#a855f7', '#22d3ee', '#ec4899', '#22c55e'].map((c) => new THREE.Color(c))
    for (let i = 0; i < n; i++) {
      pos.set([(Math.random() - 0.5) * 9, 3 + Math.random() * 4, (Math.random() - 0.5) * 4 + 1], i * 3)
      const c = palette[i % palette.length]!; col.set([c.r, c.g, c.b], i * 3)
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 3))
    this.confetti = new THREE.Points(g, new THREE.PointsMaterial({ size: 0.06, vertexColors: true }))
    this.confetti.frustumCulled = false
    this.scene.add(this.confetti)
  }
  /** A fresh show: everyone back in place, scores zero. */
  newShow(names?: Partial<Record<Who, string>>) {
    this.cine++
    this.tweens = []
    this.gold = false; this.cheer = 0; this.dim = 1
    this.trophy.visible = false; this.trophy.position.y = STAGE_Y - 1.2
    if (this.confetti) { this.scene.remove(this.confetti); this.confetti.geometry.dispose(); (this.confetti.material as THREE.Material).dispose(); this.confetti = null }
    const host = this.people.host
    host.group.position.set(-3.7, STAGE_Y, 1.0); host.group.rotation.y = 0.55
    for (const w of WHO) {
      this.setPodium(w, { score: 0, state: 'idle', name: names?.[w] })
      this.setMood(w, 'idle'); Object.assign(this.people[w].pose, { lx: 0, rx: 0, lz: 0, rz: 0, nod: 0 })
    }
    this.camPos.copy(WIDE.pos); this.camLook.copy(WIDE.look)
  }

  // ───────────────────────── loop ─────────────────────────
  pause() { this.running = false; cancelAnimationFrame(this.raf) }
  resume() { if (this.running) return; this.running = true; this.clock.getDelta(); this.loop() }
  setOptions(o: { quality?: Quality; reducedMotion?: boolean }) {
    if (o.reducedMotion !== undefined) this.reduced = o.reducedMotion
    if (o.quality && o.quality !== this.quality) { this.quality = o.quality; this.applyQuality() }
  }
  private applyQuality() {
    const dpr = window.devicePixelRatio || 1
    this.r.setPixelRatio(this.quality === 'high' ? Math.min(dpr, 2) : this.quality === 'medium' ? Math.min(dpr, 1.5) : 1)
    const sh = this.quality !== 'low'
    if (this.r.shadowMap.enabled !== sh) {
      this.r.shadowMap.enabled = sh
      this.scene.traverse((o: any) => { const ms = Array.isArray(o.material) ? o.material : o.material ? [o.material] : []; ms.forEach((m: THREE.Material) => (m.needsUpdate = true)) })
    }
    for (const s of this.spots) s.beam.visible = this.quality !== 'low'
    if (this.quality === 'high' && !this.composer) {
      this.composer = new EffectComposer(this.r)
      this.composer.addPass(new RenderPass(this.scene, this.cam))
      this.composer.addPass(new UnrealBloomPass(new THREE.Vector2(256, 256), 0.45, 0.5, 0.82))   // controlled: only bright LEDs bloom
      this.composer.addPass(new OutputPass())
    } else if (this.quality !== 'high' && this.composer) { this.composer.dispose(); this.composer = null }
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
      if (u >= 1) { const i = this.tweens.indexOf(tw); if (i >= 0) this.tweens.splice(i, 1); tw.end?.() }
    }
    const still = this.reduced
    // camera with a tiny drift so the wide shot breathes
    const drift = still ? 0 : Math.sin(t * 0.2) * 0.04
    this.cam.position.set(this.camPos.x + drift, this.camPos.y, this.camPos.z)
    this.cam.lookAt(this.camLook)
    // lights: slow sweeping spots, dimming for reveals, gold for the final
    this.hemi.intensity = 0.9 * this.dim
    this.spots.forEach((s, i) => {
      const a = still ? 0 : Math.sin(t * 0.35 + s.phase)
      s.light.target.position.set(s.light.position.x * 0.4 + a * 1.6, 0, 0.8 + Math.cos(t * 0.3 + s.phase) * (still ? 0 : 1.2))
      s.light.intensity = 40 * (this.dim < 1 ? 0.35 + 0.65 * this.dim : 1)
      if (this.gold) s.light.color.lerp(new THREE.Color(0xfacc15), 0.05)
      s.beam.lookAt(s.light.target.position); s.beam.rotateX(-Math.PI / 2)
      ;(s.beam.material as THREE.MeshBasicMaterial).opacity = 0.05 * this.dim
      void i
    })
    for (const m of this.ringMats) m.emissiveIntensity = 1.2 + (still ? 0 : Math.sin(t * 1.2) * 0.3)
    for (const av of Object.values(this.avatars)) av!.mixer.update(dt)
    // thinking podiums pulse softly (no flashing)
    for (const w of WHO) {
      const p = this.podiums[w]
      if (p.state === 'thinking' || p.state === 'winner') p.strip.emissiveIntensity = 1.4 + (still ? 0 : Math.sin(t * 3) * 0.6)
      this.moodPose(w, t)
    }
    if (this.quality !== 'low' && !still) {
      this.ledT += dt
      if (Math.floor(this.ledT * 10) !== Math.floor((this.ledT - dt) * 10)) this.drawLed(this.ledT)
      this.placeAudience(t)
    }
    if (this.confetti) {
      const a = this.confetti.geometry.attributes.position as THREE.BufferAttribute
      for (let i = 0; i < a.count; i++) { let y = a.getY(i) - dt * (0.6 + (i % 5) * 0.12); if (y < STAGE_Y) y = 6 + Math.random(); a.setY(i, y); a.setX(i, a.getX(i) + Math.sin(t * 2 + i) * 0.003) }
      a.needsUpdate = true
    }
    if (this.trophy.visible && !still) this.trophy.rotation.y += dt * 0.6
    const look = this.cam.position
    for (const k of Object.keys(this.people) as (Who | 'host')[]) this.people[k].update(t, dt, look, this.talking === k)
    if (this.composer) this.composer.render(); else this.r.render(this.scene, this.cam)
  }
  resize() {
    const p = this.canvas.parentElement
    const w = p?.clientWidth || innerWidth, h = p?.clientHeight || innerHeight
    if (!w || !h) return
    this.r.setSize(w, h, false)
    this.composer?.setSize(w, h)
    this.cam.aspect = w / h
    this.cam.fov = w / h < 1 ? 70 : w / h < 1.4 ? 52 : 42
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
    this.composer?.dispose()
    this.r.dispose(); this.r.forceContextLoss()
  }
}
