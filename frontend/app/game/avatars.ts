// Rigged character models shared by the 3D games (CC0, Quaternius "Ultimate Modular Women" + "Men",
// files and License_Women.txt / License_Men.txt in public/models/people/). Each file is loaded once and cloned per character,
// recoloured to that character's palette and driven by its own animation clips.
// If anything fails to load, the engines keep their procedural mannequins.
import * as THREE from 'three'

export type Clip = 'Idle' | 'Idle_Neutral' | 'Walk' | 'Wave' | 'Interact' | 'HitRecieve' | 'HitRecieve_2'
/**
 * Small add-ons that make a shared model look like that character's 2D art: hats, glasses, hair shapes, aprons…
 * They are sized from the model's own head and body, then fixed to a bone so they move with the animation.
 */
export type Extra =
  | { kind: 'glasses'; color: string }
  | { kind: 'beard'; color: string; full?: boolean }
  | { kind: 'chefHat' }
  | { kind: 'cap'; color: string; brim?: string; back?: boolean }
  | { kind: 'headphones'; color: string }
  | { kind: 'headband'; color: string; bow?: boolean }
  | { kind: 'bun'; color: string; double?: boolean }
  | { kind: 'afro'; color: string }
  | { kind: 'curls'; color: string }
  /** Smooth hair over the crown, a curly puff at the back and (optionally) a fitted headband with a bow on top. */
  | { kind: 'puff'; color: string; band?: string }
  | { kind: 'apron'; color: string; long?: boolean }
  | { kind: 'neckerchief'; color: string }
  | { kind: 'bowtie'; color: string }
  | { kind: 'panel'; color: string }
export interface Look {
  file: 'Casual' | 'Adventurer' | 'Formal' | 'Punk' | 'Suit' | 'Man_Farmer' | 'Man_Suit' | 'Man_Casual_2'
  height: number
  /** Material name → colour. */
  colors: Record<string, string>
  /** Materials to hide (e.g. a hat that belongs to the model file). */
  hide?: string[]
  /** Body width relative to the model (1 = as modelled). */
  girth?: number
  extras?: Extra[]
}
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
      if (o.name === 'Pistol') o.visible = false   // the suit model comes holding a pistol; nobody here carries one
      if (o.isMesh) {
        o.castShadow = true; o.receiveShadow = true; o.frustumCulled = false
        const ms = (Array.isArray(o.material) ? o.material : [o.material]).map((m: THREE.MeshStandardMaterial) => {
          const c = m.clone()
          const hex = look.colors[m.name]; if (hex) c.color.set(hex)
          if (look.hide?.includes(m.name)) c.visible = false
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
    if (look.girth) { model.scale.x *= look.girth; model.scale.z *= look.girth }
    if (look.extras?.length) dress(this.root, model, look.extras)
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

// ───────────────────────── add-ons ─────────────────────────
const boneKey = (n: string) => n.replace(/\./g, '')
/** Bounding box (in the avatar root's space) of the vertices mostly driven by the given bones. */
function partBox(root: THREE.Object3D, model: THREE.Object3D, bones: string[], onlyMat?: RegExp) {
  const want = new Set(bones.map(boneKey))
  const box = new THREE.Box3(), v = new THREE.Vector3(), inv = new THREE.Matrix4().copy(root.matrixWorld).invert()
  model.traverse((o: any) => {
    if (!o.isSkinnedMesh) return
    if (onlyMat && !onlyMat.test((Array.isArray(o.material) ? o.material[0] : o.material).name)) return
    const pos = o.geometry.attributes.position, si = o.geometry.attributes.skinIndex, sw = o.geometry.attributes.skinWeight
    const names: string[] = o.skeleton.bones.map((b: THREE.Bone) => boneKey(b.name))
    for (let i = 0; i < pos.count; i++) {
      let best = 0, bw = -1
      for (let k = 0; k < 4; k++) { const w = sw.getComponent(i, k); if (w > bw) { bw = w; best = si.getComponent(i, k) } }
      if (!want.has(names[best])) continue
      v.fromBufferAttribute(pos, i); o.applyBoneTransform(i, v); v.applyMatrix4(o.matrixWorld).applyMatrix4(inv)
      box.expandByPoint(v)
    }
  })
  return box
}
function findBone(model: THREE.Object3D, name: string) {
  let b: THREE.Bone | null = null
  model.traverse((o: any) => { if (!b && o.isBone && boneKey(o.name) === name) b = o })
  return b as THREE.Bone | null
}
const matCache = new Map<string, THREE.MeshStandardMaterial>()
function mat(color: string, rough = 0.7, metal = 0) {
  const k = `${color}|${rough}|${metal}`
  if (!matCache.has(k)) matCache.set(k, new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal }))
  return matCache.get(k)!
}
function put(g: THREE.Group, geo: THREE.BufferGeometry, m: THREE.Material, x: number, y: number, z: number, sx = 1, sy = 1, sz = 1, rx = 0, ry = 0, rz = 0) {
  const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.scale.set(sx, sy, sz); o.rotation.set(rx, ry, rz)
  o.castShadow = true; g.add(o); return o
}

function dress(root: THREE.Object3D, model: THREE.Object3D, extras: Extra[]) {
  root.updateMatrixWorld(true)
  const head = partBox(root, model, ['Head'])
  const chest = partBox(root, model, ['Chest', 'Torso'])
  const hips = partBox(root, model, ['Hips', 'Abdomen'])
  const legs = partBox(root, model, ['UpperLeg.L', 'UpperLeg.R'])
  if (head.isEmpty()) return
  // the face is the skin part of the head: chin to hairline, without the hair
  let face = partBox(root, model, ['Head'], /^Skin$/)
  if (face.isEmpty()) face = head
  const hc = head.getCenter(new THREE.Vector3()), hs = head.getSize(new THREE.Vector3())
  const w = hs.x / 2, d = hs.z / 2, hb = head.min.y, ht = head.max.y, hh = hs.y
  const front = face.max.z
  const fb = face.min.y, fh = face.max.y - face.min.y, fw = (face.max.x - face.min.x) / 2
  const eyeY = fb + fh * 0.6
  const neckY = hb + 0.02
  const byBone: Record<string, THREE.Group> = {}
  const group = (bone: string) => (byBone[bone] ??= new THREE.Group())

  for (const e of extras) {
    switch (e.kind) {
      case 'glasses': {
        const g = group('Head'), m = mat(e.color, 0.35, 0.3), y = eyeY, z = front + 0.004, r = fw * 0.3
        for (const s of [-1, 1]) put(g, new THREE.TorusGeometry(r, r * 0.17, 8, 24), m, hc.x + s * fw * 0.42, y, z)
        put(g, new THREE.BoxGeometry(fw * 0.26, r * 0.25, r * 0.25), m, hc.x, y + r * 0.2, z)
        for (const s of [-1, 1]) put(g, new THREE.BoxGeometry(r * 0.25, r * 0.25, d * 1.1), m, hc.x + s * fw * 0.74, y + r * 0.2, z - d * 0.55)
        break
      }
      case 'beard': {
        const g = group('Head'), m = mat(e.color, 0.95)
        // the lower half of a squashed sphere around the jaw, plus a moustache under the nose
        put(g, new THREE.SphereGeometry(1, 20, 12, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), m, hc.x, fb + fh * 0.4, front - d * 0.5, fw * (e.full ? 1.02 : 0.92), fh * (e.full ? 0.36 : 0.3), d * 0.55)
        put(g, new THREE.BoxGeometry(fw * 0.7, fh * 0.05, d * 0.14), m, hc.x, fb + fh * 0.43, front - d * 0.03)
        break
      }
      case 'chefHat': {
        const g = group('Head'), m = mat('#fbfbf7', 0.85)
        put(g, new THREE.CylinderGeometry(w * 1.02, w * 1.0, hh * 0.38, 24), m, hc.x, ht - hh * 0.02, hc.z)
        for (const [x, z] of [[0, 0], [-0.45, 0.1], [0.45, 0.1], [0, -0.35]]) put(g, new THREE.SphereGeometry(w * 0.72, 18, 12), m, hc.x + x * w, ht + hh * 0.3, hc.z + z * d)
        put(g, new THREE.CylinderGeometry(w * 1.03, w * 1.03, hh * 0.06, 24, 1, true), mat('#e6532f', 0.6), hc.x, ht - hh * 0.12, hc.z)
        break
      }
      case 'cap': {
        const g = group('Head'), m = mat(e.color, 0.7), mb = mat(e.brim || e.color, 0.7), sgn = e.back ? -1 : 1
        const cy = fb + fh * 0.86
        put(g, new THREE.SphereGeometry(1, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2), m, hc.x, cy, hc.z, w * 1.06, Math.max(0.04, ht - cy + 0.01), d * 1.06)
        put(g, new THREE.CylinderGeometry(w * 0.85, w * 0.85, hh * 0.03, 24, 1, false, -Math.PI / 2, Math.PI), mb, hc.x, cy, hc.z + sgn * d * 0.75, 1, 1, 0.9, 0, e.back ? Math.PI : 0, 0)
        break
      }
      case 'headphones': {
        const g = group('Neck'), m = mat(e.color, 0.5, 0.2), y = neckY - hh * 0.06
        put(g, new THREE.TorusGeometry(w * 0.9, w * 0.11, 8, 28, Math.PI * 1.3), m, hc.x, y, hc.z, 1, 1, 1, Math.PI / 2, 0, -Math.PI * 0.15 + Math.PI)
        for (const s of [-1, 1]) put(g, new THREE.CylinderGeometry(w * 0.32, w * 0.32, w * 0.22, 18), mat('#2b6cb0', 0.45), hc.x + s * w * 0.6, y, hc.z + d * 0.35, 1, 1, 1, Math.PI / 2, 0, 0)
        break
      }
      case 'headband': {
        const g = group('Head'), m = mat(e.color, 0.6)
        put(g, new THREE.TorusGeometry(1, 0.1, 8, 32), m, hc.x, fb + fh * 0.98, hc.z, w * 1.02, d * 1.04, w * 0.9, Math.PI / 2 - 0.3, 0, 0)
        if (e.bow) for (const s of [-1, 1]) put(g, new THREE.SphereGeometry(1, 12, 8), m, hc.x + s * w * 0.32, ht + hh * 0.02, hc.z - d * 0.15, w * 0.3, hh * 0.13, d * 0.12, 0, 0, s * 0.5)
        break
      }
      case 'bun': {
        const g = group('Head'), m = mat(e.color, 0.85)
        if (e.double) for (const s of [-1, 1]) put(g, new THREE.SphereGeometry(w * 0.42, 16, 12), m, hc.x + s * w * 0.62, ht - hh * 0.04, hc.z - d * 0.1)
        else put(g, new THREE.SphereGeometry(w * 0.5, 16, 12), m, hc.x, ht + hh * 0.02, hc.z - d * 0.35)
        break
      }
      case 'afro': {
        const g = group('Head'), m = mat(e.color, 0.95)
        put(g, new THREE.SphereGeometry(1, 20, 16), m, hc.x, fb + fh * 0.95, hc.z - d * 0.5, w * 1.6, hh * 0.62, d * 1.25)
        break
      }
      case 'curls': {
        const g = group('Head'), m = mat(e.color, 0.9)
        for (const [x, z] of [[-0.55, 0.35], [0, 0.45], [0.55, 0.35], [-0.6, -0.2], [0.6, -0.2], [0, -0.3], [-0.25, 0.05], [0.25, 0.05]]) put(g, new THREE.SphereGeometry(w * 0.42, 12, 10), m, hc.x + x * w, ht - hh * 0.12, hc.z + z * d)
        break
      }
      case 'puff': {
        const g = group('Head'), m = mat(e.color, 0.85)
        // a smooth cap over the crown and back of the head, tilted back so the face and fringe stay open;
        // it covers the model's own spiky hair from every angle, including the kitchen camera looking down
        const cy = fb + fh * 0.6, cz = hc.z - d * 0.08
        const rx = w * 1.08, ry = ht - cy + hh * 0.04, rz = d * 1.12
        put(g, new THREE.SphereGeometry(1, 32, 20, 0, Math.PI * 2, 0, Math.PI * 0.6), m, hc.x, cy, cz, rx, ry, rz, -0.36, 0, 0)
        // the curly puff: overlapping balls gathered at the back of the head
        const cm = mat(e.color, 0.95)
        const balls: [number, number, number, number][] = [[0, 0.95, -0.95, 0.5], [-0.42, 0.85, -0.85, 0.42], [0.42, 0.85, -0.85, 0.42], [-0.22, 0.55, -1.05, 0.44],
          [0.22, 0.55, -1.05, 0.44], [-0.58, 0.5, -0.7, 0.36], [0.58, 0.5, -0.7, 0.36], [0, 0.3, -1.0, 0.4], [0, 1.18, -0.68, 0.38]]
        for (const [x, y, z, r] of balls)
          put(g, new THREE.IcosahedronGeometry(1, 1), cm, hc.x + x * w, fb + y * fh, cz + z * d, r * w, r * w, r * w * 0.9)
        if (e.band) {
          // a band over the top of the head from ear to ear, lying on the cap, with a big bow on top
          const b = mat(e.band, 0.55), by = cy + ry * 0.55
          put(g, new THREE.TorusGeometry(1, 0.07, 10, 40, Math.PI), b, hc.x, cy + ry * 0.04, cz + rz * 0.12, rx * 0.97, ry * 0.97, rz * 0.9)
          const bow = new THREE.Group(); bow.position.set(hc.x + w * 0.12, by + ry * 0.42, cz + rz * 0.22); bow.rotation.set(-0.35, 0, 0.12); g.add(bow)
          for (const s of [-1, 1]) {
            put(bow, new THREE.SphereGeometry(1, 16, 12), b, s * w * 0.34, w * 0.04, 0, w * 0.34, w * 0.2, w * 0.1, 0, 0, s * 0.45)
            put(bow, new THREE.BoxGeometry(w * 0.12, w * 0.3, w * 0.05), b, s * w * 0.16, -w * 0.2, 0.004, 1, 1, 1, 0, 0, s * 0.5)
          }
          put(bow, new THREE.SphereGeometry(w * 0.11, 12, 8), b, 0, 0, w * 0.03)
        }
        break
      }
      case 'apron': {
        if (hips.isEmpty()) break
        const g = group('Hips'), m = mat(e.color, 0.8)
        const top = hips.max.y - (hips.max.y - hips.min.y) * 0.2, bottom = legs.isEmpty() ? hips.min.y : legs.min.y + (e.long ? 0 : (legs.max.y - legs.min.y) * 0.45)
        // a panel round the front of the hips, flaring a little towards the knees
        const both = legs.isEmpty() ? hips : hips.clone().union(legs)
        const cx = (both.max.x + both.min.x) / 2, cz = (both.max.z + both.min.z) / 2
        const rx = (both.max.x - both.min.x) / 2 * 1.0, rz = (both.max.z - both.min.z) / 2 * 1.02
        const side = new THREE.MeshStandardMaterial({ color: e.color, roughness: 0.8, side: THREE.DoubleSide })
        put(g, new THREE.CylinderGeometry(1, 1.08, top - bottom, 20, 1, true, -Math.PI * 0.33, Math.PI * 0.66), side, cx, (top + bottom) / 2, cz, rx, 1, rz)
        // waistband: across the front only, so from above the apron does not read as a ring round the body
        put(g, new THREE.TorusGeometry(1, 0.04, 6, 28, Math.PI * 0.66), m, cx, top, cz, rx * 1.01, rz * 1.01, 0.45, Math.PI / 2, 0, Math.PI * 0.17)
        break
      }
      case 'neckerchief': {
        const g = group('Chest'), m = mat(e.color, 0.7)
        put(g, new THREE.TorusGeometry(w * 0.7, w * 0.16, 8, 24), m, hc.x, chest.max.y - 0.01, hc.z + d * 0.05, 1, 1, 1, Math.PI / 2, 0, 0)
        put(g, new THREE.ConeGeometry(w * 0.32, hh * 0.32, 4), m, hc.x, chest.max.y - hh * 0.18, chest.max.z - 0.01, 1, 1, 0.35, Math.PI, Math.PI / 4, 0)
        break
      }
      case 'bowtie': {
        const g = group('Chest'), m = mat(e.color, 0.6)
        for (const s of [-1, 1]) put(g, new THREE.ConeGeometry(w * 0.2, w * 0.34, 4), m, hc.x + s * w * 0.17, chest.max.y - 0.02, chest.max.z - 0.005, 1, 1, 0.5, 0, 0, s * Math.PI / 2)
        put(g, new THREE.SphereGeometry(w * 0.09, 8, 6), m, hc.x, chest.max.y - 0.02, chest.max.z)
        break
      }
      case 'panel': {
        if (chest.isEmpty()) break
        const g = group('Chest'), m = mat(e.color, 0.8), hgt = (chest.max.y - chest.min.y) * 0.8
        put(g, new THREE.BoxGeometry((chest.max.x - chest.min.x) * 0.36, hgt, 0.01), m, hc.x, chest.max.y - hgt / 2 - 0.03, chest.max.z + 0.003)
        break
      }
    }
  }
  for (const [name, g] of Object.entries(byBone)) {
    const bone = findBone(model, name); if (!bone) continue
    root.add(g); root.updateMatrixWorld(true); bone.attach(g)   // keep the placement, then follow the bone
  }
}
