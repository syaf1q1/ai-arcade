// Procedural furniture and fittings. Every prop is built from primitives with PBR materials and
// returns a Group whose origin sits on the floor. Original designs, no external models.
import * as THREE from 'three'
import { type Mats, paintingTexture } from './materials'

export function mesh(geo: THREE.BufferGeometry, mat: THREE.Material, x = 0, y = 0, z = 0, shadow = true) {
  const m = new THREE.Mesh(geo, mat)
  m.position.set(x, y, z)
  m.castShadow = shadow
  m.receiveShadow = true
  return m
}
export const box = (w: number, h: number, d: number, mat: THREE.Material, x = 0, y = 0, z = 0) =>
  mesh(new THREE.BoxGeometry(w, h, d), mat, x, y, z)
const cyl = (rt: number, rb: number, h: number, mat: THREE.Material, x = 0, y = 0, z = 0, seg = 16) =>
  mesh(new THREE.CylinderGeometry(rt, rb, h, seg), mat, x, y, z)

export function candle(M: Mats, x = 0, y = 0, z = 0) {
  const g = new THREE.Group()
  g.add(cyl(0.025, 0.028, 0.18, M.candle, 0, 0.09, 0, 10))
  const f = mesh(new THREE.ConeGeometry(0.012, 0.045, 8), M.flame, 0, 0.205, 0, false)
  f.name = 'flame'
  g.add(f)
  g.position.set(x, y, z)
  return g
}

export function candelabra(M: Mats) {
  const g = new THREE.Group()
  g.add(cyl(0.07, 0.09, 0.03, M.silver, 0, 0.015, 0))
  g.add(cyl(0.015, 0.02, 0.32, M.silver, 0, 0.18, 0))
  for (const s of [-1, 0, 1]) {
    g.add(box(0.18, 0.015, 0.015, M.silver, 0, 0.3, 0))
    g.add(cyl(0.025, 0.02, 0.03, M.silver, s * 0.09, 0.32, 0))
    g.add(candle(M, s * 0.09, 0.335, 0))
  }
  return g
}

export function bookshelf(M: Mats, w = 2.4, h = 3.6, seed = 1) {
  const g = new THREE.Group()
  const d = 0.42
  g.add(box(w, h, 0.04, M.wood, 0, h / 2, -d / 2 + 0.02))
  g.add(box(0.06, h, d, M.wood, -w / 2, h / 2, 0))
  g.add(box(0.06, h, d, M.wood, w / 2, h / 2, 0))
  g.add(box(w + 0.12, 0.12, d + 0.06, M.wood, 0, h - 0.06, 0.02))
  const shelves = Math.floor(h / 0.5)
  let r = seed
  const rand = () => { r = (r * 9301 + 49297) % 233280; return r / 233280 }
  const geo = new THREE.BoxGeometry(1, 1, 1)
  const colors = [0x5c2f2f, 0x2f4a5c, 0x3f5a2f, 0x6b5320, 0x3b2f5c, 0x7a3a22, 0x2a2a2a, 0x8a6a3a]
  const books: THREE.Matrix4[] = []
  const tints: THREE.Color[] = []
  for (let s = 0; s < shelves; s++) {
    const y = 0.08 + s * 0.5
    g.add(box(w, 0.035, d, M.wood, 0, y, 0))
    let x = -w / 2 + 0.06
    while (x < w / 2 - 0.12) {
      const bw = 0.03 + rand() * 0.05, bh = 0.28 + rand() * 0.14, bd = 0.24 + rand() * 0.1
      if (rand() < 0.08) { x += 0.12; continue }
      const m = new THREE.Matrix4().compose(new THREE.Vector3(x + bw / 2, y + 0.02 + bh / 2, 0.02),
        new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0, rand() < 0.06 ? 0.25 : 0)), new THREE.Vector3(bw, bh, bd))
      books.push(m); tints.push(new THREE.Color(colors[Math.floor(rand() * colors.length)]).multiplyScalar(0.7 + rand() * 0.5))
      x += bw + 0.004
    }
  }
  const inst = new THREE.InstancedMesh(geo, new THREE.MeshStandardMaterial({ roughness: 0.75 }), books.length)
  books.forEach((m, i) => { inst.setMatrixAt(i, m); inst.setColorAt(i, tints[i]) })
  inst.castShadow = true; inst.receiveShadow = true
  g.add(inst)
  return g
}

export function painting(M: Mats, w: number, h: number, seed: number, kind: 'landscape' | 'portrait' | 'still' = 'landscape') {
  const g = new THREE.Group()
  const f = 0.09
  g.add(box(w + f * 2, h + f * 2, 0.06, M.gilt, 0, 0, 0))
  const canvasMat = new THREE.MeshStandardMaterial({ map: paintingTexture(seed, kind), roughness: 0.55 })
  g.add(mesh(new THREE.PlaneGeometry(w, h), canvasMat, 0, 0, 0.032, false))
  return g
}

export function grandfatherClock(M: Mats) {
  const g = new THREE.Group()
  g.add(box(0.62, 0.5, 0.42, M.wood, 0, 0.25, 0))
  g.add(box(0.5, 1.2, 0.34, M.wood, 0, 1.1, 0))
  g.add(box(0.62, 0.62, 0.42, M.wood, 0, 2.0, 0))
  g.add(box(0.7, 0.12, 0.46, M.wood, 0, 2.37, 0))
  const crown = mesh(new THREE.CylinderGeometry(0.01, 0.38, 0.28, 4), M.wood, 0, 2.57, 0)
  crown.rotation.y = Math.PI / 4
  g.add(crown)
  g.add(mesh(new THREE.CircleGeometry(0.24, 32), M.ceramic, 0, 2.0, 0.212, false))
  g.add(mesh(new THREE.TorusGeometry(0.245, 0.018, 8, 32), M.brass, 0, 2.0, 0.215))
  const hands = new THREE.Group(); hands.position.set(0, 2.0, 0.22)
  const hh = box(0.012, 0.13, 0.006, M.black, 0, 0.06, 0); const mh = box(0.008, 0.2, 0.006, M.black, 0, 0.09, 0)
  hh.rotation.z = -0.4; hands.add(hh); hands.add(mh)
  g.add(hands)
  // the clock's own pendulum, swinging behind glass
  const pend = new THREE.Group(); pend.position.set(0, 1.62, 0.05); pend.name = 'pendulum'
  pend.add(box(0.012, 0.75, 0.012, M.brass, 0, -0.38, 0))
  pend.add(mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.02, 24), M.brass, 0, -0.78, 0))
  ;(pend.children[1] as THREE.Mesh).rotation.x = Math.PI / 2
  g.add(pend)
  g.add(mesh(new THREE.PlaneGeometry(0.36, 1.0), M.glass, 0, 1.12, 0.171, false))
  return g
}

export function displayCabinet(M: Mats, w = 1.6) {
  const g = new THREE.Group()
  g.add(box(w, 0.9, 0.6, M.wood, 0, 0.45, 0))
  g.add(box(w + 0.06, 0.05, 0.66, M.wood, 0, 0.92, 0))
  const glassTop = new THREE.Group()
  glassTop.add(mesh(new THREE.BoxGeometry(w - 0.04, 0.7, 0.56), M.glass, 0, 1.3, 0, false))
  for (const x of [-w / 2 + 0.02, w / 2 - 0.02]) for (const z of [-0.27, 0.27]) glassTop.add(box(0.03, 0.72, 0.03, M.brass, x, 1.3, z))
  glassTop.add(box(w, 0.03, 0.58, M.brass, 0, 1.66, 0))
  g.add(glassTop)
  // velvet-lined display slots with small objects (watches, gears, a music box)
  g.add(box(w - 0.1, 0.02, 0.5, M.velvet, 0, 0.96, 0))
  const n = Math.round(w / 0.35)
  for (let i = 0; i < n; i++) {
    const x = -w / 2 + 0.2 + i * ((w - 0.4) / Math.max(1, n - 1))
    if (i % 3 === 0) g.add(mesh(new THREE.TorusGeometry(0.05, 0.012, 8, 20), M.gilt, x, 1.0, 0))
    else if (i % 3 === 1) g.add(box(0.12, 0.08, 0.1, M.wood, x, 1.01, 0))
    else g.add(mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.015, 24), M.brass, x, 0.98, 0))
  }
  g.add(box(0.18, 0.005, 0.1, M.paper, w / 2 - 0.25, 0.975, 0.18))
  return g
}

export function curtain(M: Mats, w = 1.6, h = 3.6, mat?: THREE.Material) {
  const g = new THREE.Group()
  const m = mat || M.velvet
  const geo = new THREE.PlaneGeometry(w, h, 24, 1)
  const pos = geo.attributes.position
  for (let i = 0; i < pos.count; i++) pos.setZ(i, Math.sin(pos.getX(i) * 18) * 0.05)
  geo.computeVertexNormals()
  const c = mesh(geo, m, 0, h / 2, 0)
  ;(c.material as THREE.MeshStandardMaterial).side = THREE.DoubleSide
  g.add(c)
  g.add(cyl(0.025, 0.025, w + 0.3, M.brass, 0, h + 0.05, 0.02))
  ;(g.children[1] as THREE.Mesh).rotation.z = Math.PI / 2
  return g
}

export function windowFrame(M: Mats, storm: THREE.Texture, w = 1.4, h = 2.6) {
  const g = new THREE.Group()
  const view = new THREE.MeshStandardMaterial({ map: storm, emissive: 0xffffff, emissiveMap: storm, emissiveIntensity: 0.9, roughness: 1 })
  view.name = 'stormView'
  g.add(mesh(new THREE.PlaneGeometry(w, h), view, 0, h / 2, -0.04, false))
  g.add(mesh(new THREE.PlaneGeometry(w, h), M.glass, 0, h / 2, 0.0, false))
  const t = 0.07
  g.add(box(w + t * 2, t, 0.12, M.wood, 0, 0, 0)); g.add(box(w + t * 2, t, 0.12, M.wood, 0, h, 0))
  g.add(box(t, h, 0.12, M.wood, -w / 2, h / 2, 0)); g.add(box(t, h, 0.12, M.wood, w / 2, h / 2, 0))
  g.add(box(0.035, h, 0.06, M.wood, 0, h / 2, 0.01)); g.add(box(w, 0.035, 0.06, M.wood, 0, h * 0.62, 0.01))
  g.add(box(w + 0.3, 0.06, 0.25, M.wood, 0, -0.03, 0.1))
  return g
}

export function desk(M: Mats, w = 1.8, d = 0.9) {
  const g = new THREE.Group()
  g.add(box(w, 0.06, d, M.wood, 0, 0.76, 0))
  g.add(box(0.45, 0.72, d - 0.05, M.wood, -w / 2 + 0.25, 0.37, 0))
  g.add(box(0.45, 0.72, d - 0.05, M.wood, w / 2 - 0.25, 0.37, 0))
  g.add(box(w - 0.1, 0.5, 0.03, M.wood, 0, 0.5, -d / 2 + 0.05))
  for (const x of [-w / 2 + 0.25, w / 2 - 0.25]) for (const y of [0.2, 0.42, 0.62]) g.add(mesh(new THREE.SphereGeometry(0.015, 8, 8), M.brass, x, y, d / 2 - 0.01))
  g.add(box(w * 0.55, 0.005, d * 0.5, M.leather, 0, 0.792, 0.05))
  return g
}

export function chair(M: Mats, upholstery?: THREE.Material) {
  const g = new THREE.Group()
  const up = upholstery || M.leather
  g.add(box(0.52, 0.12, 0.5, up, 0, 0.46, 0))
  g.add(box(0.52, 0.62, 0.08, up, 0, 0.82, -0.22))
  for (const x of [-0.23, 0.23]) for (const z of [-0.21, 0.21]) g.add(box(0.05, 0.42, 0.05, M.wood, x, 0.21, z))
  return g
}

export function armchair(M: Mats, up?: THREE.Material) {
  const g = new THREE.Group()
  const u = up || M.leather
  g.add(box(0.9, 0.45, 0.85, u, 0, 0.23, 0))
  g.add(box(0.9, 0.75, 0.2, u, 0, 0.75, -0.33))
  g.add(box(0.16, 0.3, 0.85, u, -0.37, 0.6, 0)); g.add(box(0.16, 0.3, 0.85, u, 0.37, 0.6, 0))
  return g
}

export function sofa(M: Mats, w = 2.2, up?: THREE.Material) {
  const g = new THREE.Group()
  const u = up || M.velvet
  g.add(box(w, 0.42, 0.9, u, 0, 0.25, 0))
  g.add(box(w, 0.6, 0.2, u, 0, 0.7, -0.35))
  g.add(box(0.2, 0.35, 0.9, u, -w / 2 + 0.1, 0.55, 0)); g.add(box(0.2, 0.35, 0.9, u, w / 2 - 0.1, 0.55, 0))
  for (let i = 0; i < 3; i++) g.add(box(w / 3 - 0.1, 0.12, 0.7, u, -w / 3 + i * (w / 3), 0.52, 0.05))
  return g
}

export function table(M: Mats, w = 1.2, d = 0.7, h = 0.75, round = false) {
  const g = new THREE.Group()
  if (round) {
    g.add(cyl(w / 2, w / 2, 0.05, M.wood, 0, h, 0, 32))
    g.add(cyl(0.06, 0.08, h, M.wood, 0, h / 2, 0))
    g.add(cyl(0.3, 0.32, 0.05, M.wood, 0, 0.025, 0))
  } else {
    g.add(box(w, 0.05, d, M.wood, 0, h, 0))
    for (const x of [-w / 2 + 0.06, w / 2 - 0.06]) for (const z of [-d / 2 + 0.06, d / 2 - 0.06]) g.add(box(0.06, h, 0.06, M.wood, x, h / 2, z))
  }
  return g
}

export function fireplace(M: Mats) {
  const g = new THREE.Group()
  g.add(box(2.2, 1.4, 0.6, M.marble, 0, 0.7, 0))
  g.add(box(1.2, 0.95, 0.62, M.black, 0, 0.5, 0.01))
  g.add(box(2.5, 0.12, 0.75, M.marble, 0, 1.46, 0.05))
  g.add(box(2.2, 1.4, 0.3, M.brick, 0, 2.2, -0.15))
  // logs + glowing embers
  for (const [x, r] of [[-0.2, 0.3], [0.15, -0.2], [0, 0.05]]) { const l = cyl(0.07, 0.07, 0.6, M.woodDark, x, 0.16, 0.05); l.rotation.set(0, r, Math.PI / 2); g.add(l) }
  const ember = new THREE.Mesh(new THREE.SphereGeometry(0.22, 12, 8), new THREE.MeshBasicMaterial({ color: 0xff7a2a }))
  ember.scale.set(1.4, 0.45, 0.8); ember.position.set(0, 0.2, 0.1); ember.name = 'fire'
  g.add(ember)
  // tool stand: brush, shovel, poker (all equal, plain decor)
  const stand = new THREE.Group(); stand.position.set(1.4, 0, 0.35)
  stand.add(cyl(0.12, 0.14, 0.03, M.iron, 0, 0.015, 0)); stand.add(cyl(0.012, 0.012, 0.8, M.iron, 0, 0.4, 0))
  for (const a of [-0.3, 0, 0.3]) { const t = cyl(0.008, 0.008, 0.7, M.iron, Math.sin(a) * 0.06, 0.38, Math.cos(a) * 0.06); t.rotation.z = a * 0.15; stand.add(t) }
  g.add(stand)
  return g
}

export function chandelier(M: Mats) {
  const g = new THREE.Group()
  g.add(cyl(0.01, 0.01, 1.2, M.brass, 0, 0.6, 0))
  g.add(mesh(new THREE.TorusGeometry(0.7, 0.03, 8, 40), M.brass, 0, 0, 0))
  ;(g.children[1] as THREE.Mesh).rotation.x = Math.PI / 2
  g.add(mesh(new THREE.TorusGeometry(0.4, 0.025, 8, 32), M.brass, 0, 0.3, 0))
  ;(g.children[2] as THREE.Mesh).rotation.x = Math.PI / 2
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2
    g.add(candle(M, Math.cos(a) * 0.7, 0.02, Math.sin(a) * 0.7))
    const drop = mesh(new THREE.OctahedronGeometry(0.035), M.glass, Math.cos(a) * 0.55, -0.2, Math.sin(a) * 0.55, false)
    g.add(drop)
  }
  return g
}

export function rug(M: Mats, w: number, d: number) {
  const r = mesh(new THREE.PlaneGeometry(w, d), M.rug, 0, 0.012, 0, false)
  r.rotation.x = -Math.PI / 2
  ;(r.material as THREE.MeshStandardMaterial) = (r.material as THREE.MeshStandardMaterial)
  return r
}

export function bust(M: Mats) {
  const g = new THREE.Group()
  g.add(box(0.45, 1.1, 0.45, M.marble, 0, 0.55, 0))
  g.add(box(0.55, 0.08, 0.55, M.marble, 0, 1.12, 0))
  g.add(mesh(new THREE.SphereGeometry(0.16, 20, 16), M.marble, 0, 1.55, 0))
  const sh = mesh(new THREE.SphereGeometry(0.22, 20, 12, 0, Math.PI * 2, 0, Math.PI / 2), M.marble, 0, 1.2, 0)
  sh.scale.set(1.3, 0.8, 0.8)
  g.add(sh)
  g.add(cyl(0.06, 0.07, 0.14, M.marble, 0, 1.36, 0))
  return g
}

export function staircase(M: Mats, w = 3, steps = 16, rise = 0.19, run = 0.3) {
  const g = new THREE.Group()
  for (let i = 0; i < steps; i++) {
    g.add(box(w, rise * (i + 1), run, M.wood, 0, (rise * (i + 1)) / 2, -i * run))
    g.add(box(w - 0.6, 0.01, run, M.velvet, 0, rise * (i + 1) + 0.005, -i * run))
  }
  for (const s of [-1, 1]) {
    for (let i = 0; i < steps; i += 2) g.add(cyl(0.025, 0.025, 0.9, M.wood, s * (w / 2 - 0.05), rise * (i + 1) + 0.45, -i * run, 8))
    const rail = box(0.08, 0.08, steps * run * 1.15, M.wood, s * (w / 2 - 0.05), 0, 0)
    rail.position.set(s * (w / 2 - 0.05), rise * steps / 2 + 0.95, -(steps * run) / 2 + run / 2)
    rail.rotation.x = Math.atan2(rise, run)
    g.add(rail)
  }
  return g
}

export function plantPot(M: Mats, size = 1, tall = false) {
  const g = new THREE.Group()
  g.add(cyl(0.22 * size, 0.16 * size, 0.35 * size, M.terracottaPot, 0, 0.175 * size, 0))
  g.add(cyl(0.2 * size, 0.2 * size, 0.02, M.soil, 0, 0.34 * size, 0))
  const n = tall ? 9 : 7
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2
    const leaf = mesh(new THREE.SphereGeometry(0.12 * size, 8, 6), i % 2 ? M.plant : M.plantLight, Math.cos(a) * 0.12 * size, (tall ? 0.9 : 0.5) * size + (i % 3) * 0.08, Math.sin(a) * 0.12 * size)
    leaf.scale.set(0.6, tall ? 2.6 : 1.4, 0.35); leaf.rotation.set(Math.sin(a) * 0.5, a, Math.cos(a) * 0.5)
    g.add(leaf)
  }
  return g
}

export function stove(M: Mats) {
  const g = new THREE.Group()
  g.add(box(1.6, 0.9, 0.75, M.iron, 0, 0.45, 0))
  g.add(box(1.7, 0.06, 0.8, M.iron, 0, 0.93, 0))
  for (const x of [-0.5, 0, 0.5]) { const d = box(0.4, 0.4, 0.02, M.black, x, 0.45, 0.38); g.add(d); g.add(box(0.2, 0.025, 0.04, M.brass, x, 0.6, 0.4)) }
  for (const x of [-0.45, 0.35]) g.add(cyl(0.18, 0.18, 0.02, M.black, x, 0.97, 0, 24))
  g.add(box(0.5, 2.1, 0.5, M.brick, 0, 2.0, -0.1))
  const kettle = new THREE.Group(); kettle.position.set(0.35, 0.98, 0)
  kettle.add(mesh(new THREE.SphereGeometry(0.13, 16, 12), M.copper, 0, 0.1, 0))
  kettle.add(cyl(0.02, 0.03, 0.15, M.copper, 0.14, 0.14, 0)); (kettle.children[1] as THREE.Mesh).rotation.z = -0.8
  g.add(kettle)
  return g
}

export function counter(M: Mats, w = 2.4, d = 0.7) {
  const g = new THREE.Group()
  g.add(box(w, 0.86, d, M.woodLight, 0, 0.43, 0))
  g.add(box(w + 0.04, 0.06, d + 0.04, M.woodLight, 0, 0.89, 0))
  const n = Math.max(1, Math.round(w / 0.6))
  for (let i = 0; i < n; i++) {
    const x = -w / 2 + (i + 0.5) * (w / n)
    g.add(box(w / n - 0.04, 0.6, 0.02, M.wood, x, 0.4, d / 2 + 0.005))
    g.add(cyl(0.015, 0.015, 0.03, M.brass, x, 0.62, d / 2 + 0.02)); (g.children[g.children.length - 1] as THREE.Mesh).rotation.x = Math.PI / 2
  }
  return g
}

export function hangingPans(M: Mats, w = 2) {
  const g = new THREE.Group()
  g.add(cyl(0.015, 0.015, w, M.iron, 0, 0, 0)); (g.children[0] as THREE.Mesh).rotation.z = Math.PI / 2
  for (let i = 0; i < 5; i++) {
    const x = -w / 2 + 0.2 + i * ((w - 0.4) / 4)
    const p = new THREE.Group(); p.position.set(x, -0.35, 0)
    p.add(cyl(0.012, 0.012, 0.3, M.copper, 0, 0.15, 0))
    const pan = cyl(0.13 + (i % 2) * 0.04, 0.12 + (i % 2) * 0.04, 0.06, M.copper, 0, -0.1, 0, 20)
    pan.rotation.x = Math.PI / 2
    p.add(pan)
    g.add(p)
  }
  return g
}

export function teaTray(M: Mats) {
  const g = new THREE.Group()
  g.add(box(0.6, 0.02, 0.4, M.silver, 0, 0.01, 0))
  const pot = new THREE.Group(); pot.position.set(-0.15, 0.02, 0)
  pot.add(mesh(new THREE.SphereGeometry(0.09, 16, 12), M.ceramic, 0, 0.08, 0)); pot.add(cyl(0.015, 0.02, 0.1, M.ceramic, 0.1, 0.1, 0))
  ;(pot.children[1] as THREE.Mesh).rotation.z = -0.9
  g.add(pot)
  for (let i = 0; i < 3; i++) g.add(cyl(0.035, 0.03, 0.05, M.ceramic, 0.05 + (i % 2) * 0.12, 0.045, -0.1 + i * 0.1, 14))
  return g
}

export function keyBoard(M: Mats) {
  const g = new THREE.Group()
  g.add(box(0.6, 0.4, 0.03, M.wood, 0, 0, 0))
  for (let i = 0; i < 8; i++) {
    const x = -0.24 + (i % 4) * 0.16, y = i < 4 ? 0.08 : -0.08
    g.add(cyl(0.008, 0.008, 0.04, M.brass, x, y, 0.03)); (g.children[g.children.length - 1] as THREE.Mesh).rotation.x = Math.PI / 2
    if (i !== 5) g.add(box(0.025, 0.07, 0.008, M.brass, x, y - 0.05, 0.04))
  }
  return g
}

export function monitor(M: Mats) {
  const g = new THREE.Group()
  g.add(box(0.5, 0.38, 0.32, M.stoneDark, 0, 0.19, 0))
  g.add(mesh(new THREE.PlaneGeometry(0.4, 0.28), M.screen, 0, 0.2, 0.162, false))
  return g
}

export function printer(M: Mats) {
  const g = new THREE.Group()
  g.add(box(0.42, 0.18, 0.32, M.stoneDark, 0, 0.09, 0))
  const sheet = box(0.21, 0.004, 0.28, M.paper, 0, 0.19, 0.12); sheet.rotation.x = -0.35
  g.add(sheet)
  return g
}

export function recorder(M: Mats) {
  const g = new THREE.Group()
  g.add(box(0.08, 0.025, 0.14, M.black, 0, 0.0125, 0))
  g.add(box(0.06, 0.002, 0.05, M.silver, 0, 0.026, -0.03))
  return g
}

export function papers(M: Mats, n = 5) {
  const g = new THREE.Group()
  for (let i = 0; i < n; i++) {
    const p = box(0.21, 0.003, 0.29, M.paper, (Math.random() - 0.5) * 0.15, 0.002 + i * 0.004, (Math.random() - 0.5) * 0.1)
    p.rotation.y = (Math.random() - 0.5) * 0.5
    g.add(p)
  }
  return g
}

export function folder(M: Mats) {
  const g = new THREE.Group()
  g.add(box(0.26, 0.03, 0.34, new THREE.MeshStandardMaterial({ color: 0x8a6a3a, roughness: 0.8 }), 0, 0.015, 0))
  g.add(box(0.2, 0.002, 0.04, M.paper, 0, 0.032, -0.1))
  return g
}

export function lamp(M: Mats) {
  const g = new THREE.Group()
  g.add(cyl(0.08, 0.1, 0.03, M.brass, 0, 0.015, 0)); g.add(cyl(0.012, 0.012, 0.4, M.brass, 0, 0.22, 0))
  g.add(mesh(new THREE.CylinderGeometry(0.1, 0.17, 0.18, 20, 1, true), M.lampShade, 0, 0.47, 0, false))
  return g
}

export function pendantLamp(M: Mats, drop = 1) {
  const g = new THREE.Group()
  g.add(cyl(0.006, 0.006, drop, M.iron, 0, -drop / 2, 0))
  g.add(mesh(new THREE.ConeGeometry(0.25, 0.22, 20, 1, true), M.copper, 0, -drop - 0.05, 0, false))
  g.add(mesh(new THREE.SphereGeometry(0.06, 10, 8), M.lampShade, 0, -drop - 0.12, 0, false))
  return g
}

export function benchTools(M: Mats) {
  const g = new THREE.Group()
  g.add(box(2, 0.06, 0.7, M.woodLight, 0, 0.85, 0))
  for (const x of [-0.9, 0.9]) for (const z of [-0.3, 0.3]) g.add(box(0.06, 0.85, 0.06, M.woodLight, x, 0.42, z))
  g.add(box(1.9, 0.04, 0.6, M.woodLight, 0, 0.25, 0))
  const trowel = new THREE.Group(); trowel.position.set(-0.5, 0.89, 0.1)
  trowel.add(box(0.07, 0.01, 0.14, M.silver, 0, 0, 0)); trowel.add(cyl(0.015, 0.015, 0.12, M.woodLight, 0, 0.01, 0.12))
  ;(trowel.children[1] as THREE.Mesh).rotation.x = Math.PI / 2
  g.add(trowel)
  g.add(cyl(0.05, 0.05, 0.06, new THREE.MeshStandardMaterial({ color: 0xb59a6a, roughness: 1 }), -0.1, 0.91, -0.15))
  // dustpan with terracotta shards
  g.add(box(0.25, 0.02, 0.22, M.iron, 0.5, 0.89, 0.1))
  for (let i = 0; i < 5; i++) { const s = box(0.06, 0.02, 0.04, M.terracottaPot, 0.45 + (i % 3) * 0.05, 0.91, 0.06 + (i % 2) * 0.06); s.rotation.y = i; g.add(s) }
  return g
}

export function latch(M: Mats) {
  const g = new THREE.Group()
  g.add(box(0.18, 0.06, 0.03, M.brass, 0, 0, 0))
  g.add(cyl(0.015, 0.015, 0.12, M.brass, 0.05, 0, 0.02)); (g.children[1] as THREE.Mesh).rotation.z = Math.PI / 2
  for (const x of [-0.06, 0.06]) g.add(mesh(new THREE.SphereGeometry(0.008, 6, 6), M.silver, x, 0, 0.02))
  return g
}

export function door(M: Mats, w: number, h: number) {
  // hinge at local x = 0, door extends along +x
  const g = new THREE.Group()
  const slab = new THREE.Group(); slab.position.x = w / 2
  slab.add(box(w, h, 0.07, M.wood, 0, h / 2, 0))
  for (const y of [h * 0.28, h * 0.72]) for (const s of [-1, 1]) slab.add(box(w * 0.36, h * 0.34, 0.09, M.wood, s * w * 0.21, y, 0))
  slab.add(mesh(new THREE.SphereGeometry(0.04, 10, 8), M.brass, w * 0.4, h * 0.47, 0.07))
  slab.add(mesh(new THREE.SphereGeometry(0.04, 10, 8), M.brass, w * 0.4, h * 0.47, -0.07))
  g.add(slab)
  return g
}

/** Simple low-poly tree for the exterior shot. */
export function tree(M: Mats, s = 1) {
  const g = new THREE.Group()
  g.add(cyl(0.12 * s, 0.2 * s, 2.4 * s, M.woodDark, 0, 1.2 * s, 0, 7))
  const leaves = new THREE.MeshStandardMaterial({ color: 0x0f1f17, roughness: 0.9, flatShading: true })
  for (let i = 0; i < 3; i++) g.add(mesh(new THREE.ConeGeometry((1.6 - i * 0.4) * s, 1.8 * s, 7), leaves, 0, (2.2 + i * 0.9) * s, 0))
  g.name = 'tree'
  return g
}
