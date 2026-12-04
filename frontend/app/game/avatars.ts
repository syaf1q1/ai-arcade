// Rigged character models shared by the 3D games (CC0, Quaternius "Ultimate Modular Women" + "Men",
// files and License_Women.txt / License_Men.txt in public/models/people/). Each file is loaded once and cloned per character,
// recoloured to that character's palette and driven by its own animation clips.
// If anything fails to load, the engines keep their procedural mannequins.
import * as THREE from 'three'

export type Clip = 'Idle' | 'Idle_Neutral' | 'Walk' | 'Wave' | 'Interact' | 'HitRecieve' | 'HitRecieve_2'
export interface Look { file: 'Casual' | 'Adventurer' | 'Formal' | 'Punk' | 'Suit' | 'Man_Farmer' | 'Man_Suit' | 'Man_Casual_2'; height: number; colors: Record<string, string> }
export const PEOPLE_DIR = '/models/people/'

const ARM_BONES = /^(Shoulder|UpperArm|LowerArm|Wrist|Index|Middle|Ring|Pinky|Thumb)/

export class Avatar {
  root = new THREE.Group()
  mixer: THREE.AnimationMixer
  head: THREE.Bone | null = null
  hand: THREE.Bone | null = null
  /** Model units → metres; things attached to bones are scaled by 1 / scale. */
  scale = 1
  private actions = new Map<string, THREE.AnimationAction>()
  private base: THREE.AnimationAction | null = null
  private oneShot: THREE.AnimationAction | null = null
  private arms: THREE.AnimationAction | null = null
  private armsOn = false
  private reachPeak = 0.6

  constructor(model: THREE.Object3D, clips: THREE.AnimationClip[], look: Look) {
    model.traverse((o: any) => {
      if (o.isMesh) {
        o.castShadow = true; o.receiveShadow = true; o.frustumCulled = false
        const ms = (Array.isArray(o.material) ? o.material : [o.material]).map((m: THREE.MeshStandardMaterial) => {
          const c = m.clone()
          const hex = look.colors[m.name]; if (hex) c.color.set(hex)
          c.roughness = Math.min(c.roughness, 0.75)
          return c
        })
        o.material = Array.isArray(o.material) ? ms : ms[0]
      }
      // GLTFLoader strips dots from node names ('Wrist.R' → 'WristR')
      if (o.isBone && o.name === 'Head') this.head = o
      if (o.isBone && (o.name === 'Wrist.R' || o.name === 'WristR')) this.hand = o
    })
    this.root.add(model)
    this.mixer = new THREE.AnimationMixer(model)
    for (const c of clips) {
      this.actions.set(c.name, this.mixer.clipAction(c))
      // body-only copies of the looping clips, so the arms can hold a pose while the legs walk or idle
      if (c.name === 'Idle' || c.name === 'Walk') {
        const body = new THREE.AnimationClip(`${c.name}_body`, c.duration, c.tracks.filter((t) => !ARM_BONES.test(t.name)))
        this.actions.set(body.name, this.mixer.clipAction(body))
      }
      if (c.name === 'Interact') {
        const arms = new THREE.AnimationClip('Reach_arms', c.duration, c.tracks.filter((t) => ARM_BONES.test(t.name)))
        this.arms = this.mixer.clipAction(arms)
      }
    }
    this.findReachPeak(model)
    this.loop('Idle', 0)
    this.mixer.update(0)
    // scale to the character's height, feet on the floor
    const box = new THREE.Box3().setFromObject(model, true)
    const h = box.max.y - box.min.y
    if (h > 0.01) { this.scale = look.height / h; model.scale.setScalar(this.scale); model.position.y = -box.min.y * this.scale }
  }
  /** The moment in "Interact" where the right hand is furthest forward (used to hold a carry pose). */
  private findReachPeak(model: THREE.Object3D) {
    const a = this.actions.get('Interact'); if (!a || !this.hand) return
    a.play(); let best = -Infinity
    const p = new THREE.Vector3()
    for (let t = 0; t <= a.getClip().duration; t += 0.05) {
      a.time = t; this.mixer.update(0); model.updateMatrixWorld(true)
      this.hand.getWorldPosition(p)
      if (p.z > best) { best = p.z; this.reachPeak = t }
    }
    a.stop()
  }
  has(name: Clip) { return this.actions.has(name) }
  /** Looping base animation (idle, thinking, walking, working, celebrating). */
  loop(name: Clip | 'Idle_body' | 'Walk_body', fade = 0.3) {
    const a = this.actions.get(name); if (!a || a === this.base) return
    a.reset().setLoop(THREE.LoopRepeat, Infinity).setEffectiveWeight(1).fadeIn(fade).play()
    if (this.base && this.base.getClip().duration === a.getClip().duration) a.time = this.base.time   // body/full swap keeps step
    else a.time = Math.random() * a.getClip().duration                                                  // desync idles between characters
    if (!this.oneShot) this.base?.fadeOut(fade)
    this.base = a
  }
  /**
   * Per-frame driver used by the kitchen: a base loop plus, optionally, arms held forward
   * (k = 0 rest … 1 full reach, e.g. carrying a bowl). Legs keep walking or idling under held arms.
   */
  drive(base: 'Idle' | 'Walk' | 'Interact' | 'Wave' | 'Idle_Neutral', reach: number | null) {
    const armsOn = reach !== null && !!this.arms && (base === 'Idle' || base === 'Walk')
    this.loop(armsOn ? (`${base}_body` as 'Idle_body') : base)
    if (!this.arms) return
    if (armsOn && !this.armsOn) { this.arms.reset().setLoop(THREE.LoopOnce, 1).setEffectiveWeight(1).fadeIn(0.25).play(); this.arms.paused = true }
    if (!armsOn && this.armsOn) this.arms.fadeOut(0.25)
    this.armsOn = armsOn
    if (armsOn) this.arms.time = this.reachPeak * Math.max(0, Math.min(1, reach!))
  }
  /** Play a clip once over the base; resolves when done (capped so gameplay never waits on it). */
  once(name: Clip, cap = 1.8): Promise<void> {
    const a = this.actions.get(name); if (!a) return Promise.resolve()
    this.oneShot?.fadeOut(0.15)
    a.reset().setLoop(THREE.LoopOnce, 1).fadeIn(0.15).play()
    a.clampWhenFinished = true
    this.base?.fadeOut(0.15)
    this.oneShot = a
    const d = Math.min(a.getClip().duration, cap)
    return new Promise((res) => setTimeout(() => {
      if (this.oneShot === a) { a.fadeOut(0.25); this.base?.reset().fadeIn(0.25).play(); this.oneShot = null }
      res()
    }, d * 1000))
  }
  get busy() { return !!this.oneShot }
  /** Small extra head nod on top of the clip (call after mixer.update). */
  nod(x: number) { if (this.head) this.head.rotation.x += x }
}

/** Loads the avatars for a cast; each file is fetched once and cloned for every character that uses it. */
export async function loadAvatars<K extends string>(looks: Record<K, Look>, base = PEOPLE_DIR): Promise<Partial<Record<K, Avatar>>> {
  const [{ GLTFLoader }, SkeletonUtils] = await Promise.all([
    import('three/examples/jsm/loaders/GLTFLoader.js'),
    import('three/examples/jsm/utils/SkeletonUtils.js'),
  ])
  const loader = new GLTFLoader()
  const files = new Map<string, Promise<{ scene: THREE.Group; animations: THREE.AnimationClip[] } | null>>()
  const get = (f: string) => {
    if (!files.has(f)) files.set(f, loader.loadAsync(`${base}${f}.gltf`).catch((e) => { console.warn(`[avatars] ${f} not loaded, keeping placeholders`, e); return null }))
    return files.get(f)!
  }
  const out: Partial<Record<K, Avatar>> = {}
  for (const k of Object.keys(looks) as K[]) {
    const g = await get(looks[k].file); if (!g) continue
    out[k] = new Avatar(SkeletonUtils.clone(g.scene), g.animations, looks[k])   // always a fresh copy of the file's scene
  }
  return out
}
