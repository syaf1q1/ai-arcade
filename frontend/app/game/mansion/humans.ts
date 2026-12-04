// Procedural 3D people. Each suspect gets its own proportions, clothes and hair, plus the same idle
// rig: breathing, blinking, small head movements, looking at the detective, and mouth movement while talking.
// Every suspect uses the same animation set, so nothing in the motion hints at guilt.
import * as THREE from 'three'

export interface HumanSpec {
  skin: number; hair: number; hairStyle: 'bob' | 'short' | 'slick' | 'bun' | 'tousled' | 'cap' | 'grey'
  coat: number; coat2: number; trousers: number; shirt: number
  height: number; build: 'slim' | 'broad' | 'average'; dress?: boolean
  extras?: ('glasses' | 'pearls' | 'beard' | 'bowtie' | 'apron' | 'notebook' | 'scarf' | 'tie' | 'vest')[]
}

export const SUSPECT_LOOKS: Record<string, HumanSpec> = {
  s1: { skin: 0xe9c3a6, hair: 0x5a2014, hairStyle: 'bob', coat: 0x3b1f3f, coat2: 0x5c2f61, trousers: 0x2a1530, shirt: 0xf4eee4, height: 1.66, build: 'slim', dress: true, extras: ['pearls'] },
  s2: { skin: 0xc29068, hair: 0x6b6b66, hairStyle: 'cap', coat: 0x3a4a2a, coat2: 0x56683c, trousers: 0x3b3326, shirt: 0x8a7a5a, height: 1.8, build: 'broad', extras: ['beard', 'scarf'] },
  s3: { skin: 0xe3bfa0, hair: 0x1d1b22, hairStyle: 'slick', coat: 0x1b2333, coat2: 0x2c3a55, trousers: 0x151a26, shirt: 0xf2f2f2, height: 1.83, build: 'average', extras: ['glasses', 'bowtie', 'vest'] },
  s4: { skin: 0xa8714f, hair: 0x2a1a14, hairStyle: 'bun', coat: 0x1f2633, coat2: 0x2f3b4f, trousers: 0x1f2633, shirt: 0xf4f1ea, height: 1.64, build: 'average', dress: true, extras: ['apron'] },
  s5: { skin: 0xf0cfb4, hair: 0x8a5a2c, hairStyle: 'tousled', coat: 0x4a3326, coat2: 0x6b4a36, trousers: 0x2b2b30, shirt: 0xdfe6ee, height: 1.76, build: 'slim', extras: ['notebook', 'tie'] },
  victim: { skin: 0xd9b89a, hair: 0xb9b9b4, hairStyle: 'grey', coat: 0x1a1a1f, coat2: 0x26262d, trousers: 0x16161a, shirt: 0xeeeeee, height: 1.74, build: 'average', extras: ['vest'] },
}

export interface Human {
  group: THREE.Group
  head: THREE.Group
  /** Extra arm rotation (radians) on top of the idle sway, for gestures: x = forward raise, z = sideways. */
  pose: { lx: number; rx: number; lz: number; rz: number; nod: number }
  arms: THREE.Group[]
  update: (t: number, dt: number, look: THREE.Vector3 | null, talking: boolean) => void
}

const std = (color: number, roughness = 0.7, extra: THREE.MeshStandardMaterialParameters = {}) =>
  new THREE.MeshStandardMaterial({ color, roughness, ...extra })

function part(geo: THREE.BufferGeometry, mat: THREE.Material, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(geo, mat)
  m.position.set(x, y, z); m.castShadow = true; m.receiveShadow = true
  return m
}

export function buildHuman(spec: HumanSpec, seed = 1): Human {
  const k = spec.height / 1.75
  const wide = spec.build === 'broad' ? 1.15 : spec.build === 'slim' ? 0.92 : 1
  const skin = std(spec.skin, 0.55, { envMapIntensity: 0.3 })
  const hair = std(spec.hair, 0.6)
  const coat = std(spec.coat, 0.75)
  const coat2 = std(spec.coat2, 0.7)
  const trousers = std(spec.trousers, 0.8)
  const shirt = std(spec.shirt, 0.6)
  const shoe = std(0x16110d, 0.35, { metalness: 0.1 })

  const root = new THREE.Group()
  const body = new THREE.Group(); root.add(body)

  // legs + shoes
  const hip = 0.9 * k
  for (const s of [-1, 1]) {
    const leg = part(new THREE.CapsuleGeometry(0.07 * wide, hip - 0.16, 4, 10), spec.dress ? std(spec.skin === 0xa8714f ? 0x1f1f24 : 0x2a2028, 0.5) : trousers, s * 0.1 * wide, hip / 2, 0)
    body.add(leg)
    body.add(part(new THREE.BoxGeometry(0.1, 0.07, 0.24), shoe, s * 0.1 * wide, 0.035, 0.04))
  }
  // skirt / coat tail
  if (spec.dress) {
    const pts = [new THREE.Vector2(0.17 * wide, hip + 0.08), new THREE.Vector2(0.2 * wide, hip - 0.1), new THREE.Vector2(0.27 * wide, 0.42 * k)]
    body.add(part(new THREE.LatheGeometry(pts, 20), coat))
  }
  // torso (lathe profile: hips -> waist -> chest -> shoulders)
  const torsoPts = [
    new THREE.Vector2(0.001, hip - 0.02), new THREE.Vector2(0.17 * wide, hip - 0.02), new THREE.Vector2(0.17 * wide, hip + 0.12),
    new THREE.Vector2(0.15 * wide, hip + 0.25), new THREE.Vector2(0.18 * wide, hip + 0.42), new THREE.Vector2(0.2 * wide, hip + 0.52),
    new THREE.Vector2(0.12, hip + 0.6), new THREE.Vector2(0.06, hip + 0.63), new THREE.Vector2(0.001, hip + 0.63),
  ]
  const torso = part(new THREE.LatheGeometry(torsoPts, 24), coat)
  torso.scale.z = 0.72
  const chest = new THREE.Group(); chest.add(torso); body.add(chest)
  // shirt front / lapels
  chest.add(part(new THREE.PlaneGeometry(0.12, 0.26), shirt, 0, hip + 0.46, 0.142 * wide))
  const lapelL = part(new THREE.PlaneGeometry(0.07, 0.24), coat2, -0.06, hip + 0.45, 0.146 * wide); lapelL.rotation.z = -0.25
  const lapelR = part(new THREE.PlaneGeometry(0.07, 0.24), coat2, 0.06, hip + 0.45, 0.146 * wide); lapelR.rotation.z = 0.25
  chest.add(lapelL, lapelR)
  const ex = new Set(spec.extras || [])
  if (ex.has('vest')) chest.add(part(new THREE.PlaneGeometry(0.11, 0.16), coat2, 0, hip + 0.36, 0.15 * wide))
  if (ex.has('apron')) { const a = part(new THREE.PlaneGeometry(0.3, 0.62), std(0xece7dc, 0.85), 0, hip + 0.05, 0.16 * wide); chest.add(a) }
  if (ex.has('bowtie')) { const b = part(new THREE.BoxGeometry(0.1, 0.04, 0.02), std(0x6a1a24, 0.5), 0, hip + 0.58, 0.13); chest.add(b) }
  if (ex.has('tie')) chest.add(part(new THREE.BoxGeometry(0.04, 0.22, 0.01), std(0x7a2430, 0.5), 0, hip + 0.47, 0.15 * wide))
  if (ex.has('pearls')) for (let i = 0; i < 12; i++) { const a = -Math.PI * 0.85 + (i / 11) * Math.PI * 0.7; chest.add(part(new THREE.SphereGeometry(0.011, 6, 6), std(0xf4efe6, 0.2), Math.cos(a) * 0.08, hip + 0.6 + Math.sin(a) * 0.05, 0.07 + Math.abs(Math.cos(a)) * -0.02 + 0.03)) }
  if (ex.has('scarf')) { const sc = part(new THREE.TorusGeometry(0.08, 0.035, 8, 16), std(0x5b6b3a, 0.95), 0, hip + 0.62, 0.01); sc.rotation.x = Math.PI / 2; chest.add(sc) }

  // arms
  const arms: THREE.Group[] = []
  for (const s of [-1, 1]) {
    const shoulder = new THREE.Group(); shoulder.position.set(s * 0.22 * wide, hip + 0.52, 0)
    const upper = part(new THREE.CapsuleGeometry(0.055 * wide, 0.26 * k, 4, 10), coat, 0, -0.17 * k, 0)
    shoulder.add(upper)
    const elbow = new THREE.Group(); elbow.position.set(0, -0.33 * k, 0)
    elbow.add(part(new THREE.CapsuleGeometry(0.048 * wide, 0.22 * k, 4, 10), coat, 0, -0.14 * k, 0))
    elbow.add(part(new THREE.SphereGeometry(0.05, 10, 8), skin, 0, -0.3 * k, 0.01))
    shoulder.add(elbow)
    shoulder.rotation.z = s * 0.08
    elbow.rotation.x = -0.15
    chest.add(shoulder)
    arms.push(shoulder)
    if (s === 1 && ex.has('notebook')) elbow.add(part(new THREE.BoxGeometry(0.1, 0.14, 0.02), std(0x2a2a30, 0.6), 0, -0.32 * k, 0.05))
  }

  // neck + head
  const neckY = hip + 0.63
  chest.add(part(new THREE.CylinderGeometry(0.045, 0.05, 0.1, 10), skin, 0, neckY + 0.03, 0))
  const head = new THREE.Group(); head.position.set(0, neckY + 0.17, 0)
  const skull = part(new THREE.SphereGeometry(0.105, 28, 22), skin); skull.scale.set(0.92, 1.12, 1)
  head.add(skull)
  head.add(part(new THREE.SphereGeometry(0.06, 16, 12), skin, 0, -0.06, 0.03)) // jaw
  ;(head.children[1] as THREE.Mesh).scale.set(1.2, 0.8, 1)
  for (const s of [-1, 1]) head.add(part(new THREE.SphereGeometry(0.022, 8, 8), skin, s * 0.098, 0, -0.005))
  const nose = part(new THREE.ConeGeometry(0.016, 0.05, 8), skin, 0, -0.005, 0.105); nose.rotation.x = Math.PI / 2 - 0.3
  head.add(nose)
  // eyes
  const eyes = new THREE.Group(); eyes.position.set(0, 0.025, 0.088)
  const white = std(0xf6f2ea, 0.25), iris = std(0x2a1a12, 0.2)
  const pupils: THREE.Mesh[] = []
  for (const s of [-1, 1]) {
    eyes.add(part(new THREE.SphereGeometry(0.017, 12, 10), white, s * 0.037, 0, 0))
    const p = part(new THREE.SphereGeometry(0.009, 10, 8), iris, s * 0.037, 0, 0.013); pupils.push(p); eyes.add(p)
    const brow = part(new THREE.BoxGeometry(0.04, 0.008, 0.01), hair, s * 0.037, 0.03, 0.012); brow.rotation.z = s * -0.08
    eyes.add(brow)
  }
  head.add(eyes)
  const mouth = part(new THREE.BoxGeometry(0.045, 0.008, 0.01), std(0x7a3328, 0.5), 0, -0.058, 0.098)
  head.add(mouth)
  if (ex.has('glasses')) {
    const rim = std(0xc9a24a, 0.3, { metalness: 0.9 })
    for (const s of [-1, 1]) { const r = part(new THREE.TorusGeometry(0.024, 0.003, 6, 18), rim, s * 0.037, 0.025, 0.11); head.add(r) }
    head.add(part(new THREE.BoxGeometry(0.03, 0.003, 0.003), rim, 0, 0.028, 0.112))
  }
  if (ex.has('beard')) { const b = part(new THREE.SphereGeometry(0.075, 16, 12, 0, Math.PI * 2, Math.PI * 0.45, Math.PI * 0.55), hair, 0, -0.03, 0.025); b.scale.set(1.1, 1.1, 1); head.add(b) }

  // hair styles
  const capTop = (sc = 1.08) => { const h = part(new THREE.SphereGeometry(0.112, 24, 16, 0, Math.PI * 2, 0, Math.PI * 0.55), hair, 0, 0.012, -0.004); h.scale.set(0.98 * sc, 1.12, 1.04); return h }
  switch (spec.hairStyle) {
    case 'bob': { head.add(capTop()); const b = part(new THREE.CylinderGeometry(0.115, 0.125, 0.14, 24, 1, true, Math.PI * 0.35, Math.PI * 1.3), hair, 0, -0.03, -0.01); b.rotation.y = Math.PI; head.add(b); break }
    case 'bun': head.add(capTop()); head.add(part(new THREE.SphereGeometry(0.05, 14, 12), hair, 0, 0.06, -0.11)); break
    case 'slick': { const h = capTop(1.02); h.scale.y = 1.05; head.add(h); break }
    case 'tousled': head.add(capTop(1.1)); for (let i = 0; i < 7; i++) head.add(part(new THREE.SphereGeometry(0.035, 8, 6), hair, Math.sin(i * 1.7) * 0.07, 0.1 + (i % 2) * 0.015, Math.cos(i * 1.7) * 0.05)); break
    case 'cap': head.add(capTop()); head.add(part(new THREE.CylinderGeometry(0.118, 0.118, 0.06, 24), std(0x3a4a2a, 0.9), 0, 0.085, 0)); { const brim = part(new THREE.BoxGeometry(0.16, 0.012, 0.09), std(0x2f3d22, 0.9), 0, 0.06, 0.12); head.add(brim) } break
    case 'grey': head.add(capTop(1.0)); break
    default: head.add(capTop())
  }
  chest.add(head)

  // shadow blob under feet keeps them grounded even without shadow maps
  const blob = new THREE.Mesh(new THREE.CircleGeometry(0.35, 20), new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.35, depthWrite: false }))
  blob.rotation.x = -Math.PI / 2; blob.position.y = 0.005
  root.add(blob)

  let blinkAt = 1 + (seed % 5)
  let yaw = 0, pitch = 0
  const tmp = new THREE.Vector3()
  const phase = seed * 1.37
  const pose = { lx: 0, rx: 0, lz: 0, rz: 0, nod: 0 }
  return {
    group: root,
    head,
    pose,
    arms,
    update(t, dt, look, talking) {
      // breathing + idle sway
      chest.scale.y = 1 + Math.sin(t * 1.6 + phase) * 0.006
      body.rotation.z = Math.sin(t * 0.4 + phase) * 0.008
      arms[0]!.rotation.x = Math.sin(t * 0.7 + phase) * 0.03 - pose.lx
      arms[1]!.rotation.x = Math.sin(t * 0.7 + phase + 1) * 0.03 - pose.rx
      arms[0]!.rotation.z = -0.08 - pose.lz
      arms[1]!.rotation.z = 0.08 + pose.rz
      // blink
      blinkAt -= dt
      eyes.scale.y = blinkAt < 0.12 ? 0.15 : 1
      if (blinkAt < 0) blinkAt = 2 + ((Math.sin(t * 13.1 + phase) + 1) * 2)
      // look at the detective (clamped), otherwise small head drift
      let ty = Math.sin(t * 0.3 + phase) * 0.15, tp = Math.sin(t * 0.23 + phase) * 0.05
      if (look) {
        head.getWorldPosition(tmp)
        const dx = look.x - tmp.x, dz = look.z - tmp.z, dy = look.y - tmp.y
        const worldYaw = Math.atan2(dx, dz) - root.rotation.y
        const a = Math.atan2(Math.sin(worldYaw), Math.cos(worldYaw))
        if (Math.abs(a) < 1.4) { ty = Math.max(-0.9, Math.min(0.9, a)); tp = Math.max(-0.35, Math.min(0.35, -Math.atan2(dy, Math.hypot(dx, dz)))) }
        for (const p of pupils) p.position.x = Math.sign(p.position.x) * 0.037 + Math.max(-0.004, Math.min(0.004, a * 0.01))
      }
      yaw += (ty - yaw) * Math.min(1, dt * 3)
      pitch += (tp - pitch) * Math.min(1, dt * 3)
      head.rotation.set(pitch + pose.nod, yaw, 0)
      // talking: mouth + gentle nods
      if (talking) {
        mouth.scale.y = 1 + Math.abs(Math.sin(t * 14)) * 3.2
        head.rotation.x += Math.sin(t * 4) * 0.03
      } else mouth.scale.y += (1 - mouth.scale.y) * Math.min(1, dt * 10)
    },
  }
}
