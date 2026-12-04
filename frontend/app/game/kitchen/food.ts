// Procedural, stylised 3D food. Every ingredient on the counter has its own small model (about 10-14 cm),
// and finished dishes are plated from a base (rice, noodles, soup…) plus pieces of the recipe's own
// ingredients. These are original placeholder models built from primitives, not production art.
import * as THREE from 'three'

const mats = new Map<string, THREE.MeshStandardMaterial>()
export function mat(color: string | number, rough = 0.55, extra: THREE.MeshStandardMaterialParameters = {}) {
  const key = `${color}|${rough}|${JSON.stringify(extra)}`
  let m = mats.get(key)
  if (!m) { m = new THREE.MeshStandardMaterial({ color, roughness: rough, ...extra }); mats.set(key, m) }
  return m
}
function m(geo: THREE.BufferGeometry, material: THREE.Material, x = 0, y = 0, z = 0) {
  const o = new THREE.Mesh(geo, material); o.position.set(x, y, z); o.castShadow = true; o.receiveShadow = true; return o
}
const sph = (r: number, c: string, rough = 0.5, seg = 18) => new THREE.SphereGeometry(r, seg, Math.round(seg * 0.75))
function lumpy(geo: THREE.BufferGeometry, amount: number, seed = 1) {
  const p = geo.attributes.position as THREE.BufferAttribute
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i)
    const n = 1 + Math.sin(x * 37 + seed) * Math.cos(y * 29 + seed * 2) * Math.sin(z * 31) * amount
    p.setXYZ(i, x * n, y * n, z * n)
  }
  geo.computeVertexNormals(); return geo
}
function leaves(color: string, n: number, len: number, y: number) {
  const g = new THREE.Group()
  for (let i = 0; i < n; i++) {
    const l = m(new THREE.ConeGeometry(0.008, len, 5), mat(color, 0.7), 0, y + len / 2, 0)
    l.rotation.z = (i - (n - 1) / 2) * 0.35; g.add(l)
  }
  return g
}

type Builder = () => THREE.Group
const B: Record<string, Builder> = {
  carrot() { const g = new THREE.Group(); const c = m(new THREE.ConeGeometry(0.03, 0.15, 12), mat('#f08a24', 0.6), 0, 0.075, 0); c.rotation.z = Math.PI; c.position.y = 0.075; g.add(c); g.add(leaves('#4caf50', 4, 0.06, 0.14)); g.rotation.z = Math.PI / 2.4; g.position.y = 0.03; return wrap(g) },
  onion() { const g = new THREE.Group(); const b = m(sph(0.045, ''), mat('#b8648e', 0.45)); b.scale.y = 0.9; b.position.y = 0.04; g.add(b); g.add(m(new THREE.ConeGeometry(0.012, 0.03, 8), mat('#d9b56f', 0.8), 0, 0.09, 0)); return g },
  tomato() { const g = new THREE.Group(); const b = m(sph(0.042, ''), mat('#e53935', 0.3)); b.scale.y = 0.85; b.position.y = 0.036; g.add(b); for (let i = 0; i < 5; i++) { const s = m(new THREE.BoxGeometry(0.025, 0.003, 0.007), mat('#2e7d32', 0.7), 0, 0.072, 0); s.rotation.y = (i / 5) * Math.PI * 2; s.translateX(0.01); g.add(s) } return g },
  cabbage() { const g = new THREE.Group(); for (let i = 0; i < 4; i++) { const l = m(lumpy(sph(0.06 - i * 0.008, ''), 0.08, i), mat(i % 2 ? '#a5d67f' : '#7cbf57', 0.65)); l.position.y = 0.055; l.scale.y = 0.85; g.add(l) } return g },
  mushroom() { const g = new THREE.Group(); g.add(m(new THREE.CylinderGeometry(0.012, 0.016, 0.04, 10), mat('#f1e4d0', 0.7), 0, 0.02, 0)); const cap = m(new THREE.SphereGeometry(0.035, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2), mat('#a87650', 0.6), 0, 0.035, 0); g.add(cap); return g },
  broccoli() { const g = new THREE.Group(); g.add(m(new THREE.CylinderGeometry(0.012, 0.016, 0.06, 8), mat('#7cb342', 0.6), 0, 0.03, 0)); for (let i = 0; i < 7; i++) { const a = i / 7 * Math.PI * 2; g.add(m(lumpy(sph(0.022, ''), 0.15, i), mat('#2e7d32', 0.8), Math.cos(a) * 0.022 * (i ? 1 : 0), 0.07 + (i ? 0 : 0.012), Math.sin(a) * 0.022 * (i ? 1 : 0))) } return g },
  potato() { const g = new THREE.Group(); const p = m(lumpy(sph(0.045, ''), 0.06, 3), mat('#c9995a', 0.85)); p.scale.set(1.25, 0.8, 0.95); p.position.y = 0.035; g.add(p); return g },
  garlic() { const g = new THREE.Group(); for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2; const c = m(sph(0.018, ''), mat('#f4efe4', 0.5), Math.cos(a) * 0.016, 0.025, Math.sin(a) * 0.016); c.scale.y = 1.3; g.add(c) } g.add(m(new THREE.ConeGeometry(0.008, 0.03, 6), mat('#e8dcc4', 0.6), 0, 0.06, 0)); return g },
  chili() { const g = new THREE.Group(); const c = m(new THREE.ConeGeometry(0.012, 0.11, 10), mat('#d32f2f', 0.25), 0, 0.012, 0); c.rotation.z = Math.PI / 2; g.add(c); g.add(m(new THREE.CylinderGeometry(0.004, 0.006, 0.02, 6), mat('#2e7d32', 0.6), 0.06, 0.012, 0)); g.children[1]!.rotation.z = Math.PI / 2; return g },
  spinach() { const g = new THREE.Group(); for (let i = 0; i < 5; i++) { const l = m(new THREE.SphereGeometry(0.035, 10, 6), mat(i % 2 ? '#2f7d32' : '#388e3c', 0.6), 0, 0.01, 0); l.scale.set(0.55, 0.12, 1); l.rotation.y = i * 1.2; l.position.set(Math.cos(i) * 0.012, 0.01 + i * 0.004, Math.sin(i) * 0.012); g.add(l) } return g },
  'bell pepper'() { const g = new THREE.Group(); for (let i = 0; i < 4; i++) { const a = i / 4 * Math.PI * 2; g.add(m(sph(0.028, ''), mat('#f2c12e', 0.25), Math.cos(a) * 0.015, 0.04, Math.sin(a) * 0.015)) } g.add(m(new THREE.CylinderGeometry(0.006, 0.008, 0.025, 6), mat('#2e7d32', 0.6), 0, 0.08, 0)); return g },
  corn() { const g = new THREE.Group(); const c = m(new THREE.CapsuleGeometry(0.022, 0.09, 6, 12), mat('#f6d34a', 0.45), 0, 0.024, 0); c.rotation.z = Math.PI / 2; g.add(c); const h = m(new THREE.ConeGeometry(0.024, 0.07, 8, 1, true), mat('#9ccc65', 0.7), -0.07, 0.024, 0); h.rotation.z = Math.PI / 2; g.add(h); return g },
  chicken() { const g = new THREE.Group(); const meat = m(lumpy(sph(0.035, ''), 0.05, 2), mat('#d9935a', 0.45)); meat.scale.set(1.3, 0.9, 1); meat.position.set(0.015, 0.03, 0); g.add(meat); const bone = m(new THREE.CylinderGeometry(0.007, 0.007, 0.05, 8), mat('#f4ecdc', 0.4), -0.045, 0.03, 0); bone.rotation.z = Math.PI / 2; g.add(bone); g.add(m(sph(0.011, ''), mat('#f4ecdc', 0.4), -0.07, 0.03, 0)); return g },
  beef() { const g = new THREE.Group(); const s = m(new THREE.CylinderGeometry(0.05, 0.05, 0.022, 20), mat('#a63a32', 0.55), 0, 0.011, 0); s.scale.z = 0.7; g.add(s); const fat = m(new THREE.TorusGeometry(0.048, 0.006, 6, 24, Math.PI), mat('#f3e3d3', 0.6), 0, 0.011, 0); fat.rotation.x = Math.PI / 2; fat.scale.y = 0.7; g.add(fat); return g },
  fish() { const g = new THREE.Group(); const b = m(sph(0.04, ''), mat('#8fa9b8', 0.25, { metalness: 0.3 })); b.scale.set(1.7, 0.6, 0.45); b.position.y = 0.025; g.add(b); const t = m(new THREE.ConeGeometry(0.025, 0.04, 4), mat('#7f98a8', 0.3), -0.08, 0.025, 0); t.rotation.z = -Math.PI / 2; t.scale.z = 0.3; g.add(t); g.add(m(sph(0.006, ''), mat('#111', 0.2), 0.05, 0.032, 0.014)); return g },
  shrimp() { const g = new THREE.Group(); const s = m(new THREE.TorusGeometry(0.026, 0.011, 8, 16, Math.PI * 1.4), mat('#f47c4c', 0.35), 0, 0.012, 0); s.rotation.x = Math.PI / 2; g.add(s); return g },
  egg() { const g = new THREE.Group(); const e = m(sph(0.026, ''), mat('#f7efe0', 0.35)); e.scale.y = 1.3; e.position.y = 0.034; g.add(e); return g },
  tofu() { const g = new THREE.Group(); g.add(m(new THREE.BoxGeometry(0.06, 0.04, 0.06), mat('#f3ead2', 0.6), 0, 0.02, 0)); return g },
  rice() { return grains('#fbf7ee', 40, 0.045) },
  noodles() { return tangle('#f3cf6b') },
  'rice noodles'() { return tangle('#f4f0e6') },
  pasta() { const g = new THREE.Group(); for (let i = 0; i < 6; i++) { const p = m(new THREE.CylinderGeometry(0.008, 0.008, 0.04, 8, 1, true), mat('#f0c55a', 0.5), Math.cos(i * 2) * 0.025, 0.01 + (i % 2) * 0.008, Math.sin(i * 2) * 0.025); p.rotation.set(Math.PI / 2, i, 0.3); g.add(p) } return g },
  bread() { const g = new THREE.Group(); const l = m(new THREE.CapsuleGeometry(0.035, 0.06, 6, 14), mat('#c8833e', 0.7), 0, 0.035, 0); l.rotation.z = Math.PI / 2; l.scale.set(1, 1, 0.9); g.add(l); return g },
  'sweet potato'() { const g = new THREE.Group(); const p = m(lumpy(sph(0.04, ''), 0.05, 5), mat('#b8573a', 0.8)); p.scale.set(1.6, 0.7, 0.8); p.position.y = 0.03; g.add(p); return g },
  'soy sauce'() { return bottle('#3a2116', '#d84315', 0.12) },
  salt() { return shaker('#ffffff', '#b0bec5') },
  'black pepper'() { return shaker('#3b3b3b', '#9e9e9e') },
  butter() { const g = new THREE.Group(); g.add(m(new THREE.BoxGeometry(0.07, 0.03, 0.04), mat('#f7dc6f', 0.35), 0, 0.015, 0)); g.add(m(new THREE.BoxGeometry(0.04, 0.032, 0.042), mat('#d8dee3', 0.25, { metalness: 0.7 }), -0.02, 0.016, 0)); return g },
  'vegetable oil'() { return bottle('#e9c46a', '#2e7d32', 0.13, true) },
  cheese() { const g = new THREE.Group(); const w = m(new THREE.CylinderGeometry(0.05, 0.05, 0.04, 3, 1, false, 0, Math.PI / 3), mat('#f4c430', 0.45), 0, 0.02, 0); g.add(w); return g },
  'coconut milk'() { const g = new THREE.Group(); g.add(m(new THREE.CylinderGeometry(0.032, 0.032, 0.08, 18), mat('#e7eef2', 0.3, { metalness: 0.6 }), 0, 0.04, 0)); g.add(m(new THREE.CylinderGeometry(0.0325, 0.0325, 0.045, 18, 1, true), mat('#6d4c41', 0.6), 0, 0.04, 0)); return g },
  lime() { const g = new THREE.Group(); const l = m(sph(0.03, ''), mat('#7cc142', 0.35)); l.scale.set(1.15, 0.95, 0.95); l.position.y = 0.028; g.add(l); return g },
}
function wrap(g: THREE.Group) { const o = new THREE.Group(); o.add(g); return o }
function grains(color: string, n: number, r: number) {
  const g = new THREE.Group()
  const geo = new THREE.CapsuleGeometry(0.003, 0.008, 2, 5)
  const im = new THREE.InstancedMesh(geo, mat(color, 0.6), n)
  const d = new THREE.Object3D()
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2, rr = Math.sqrt(Math.random()) * r
    d.position.set(Math.cos(a) * rr, 0.006 + (r - rr) * 0.5 * Math.random(), Math.sin(a) * rr)
    d.rotation.set(Math.random() * 3, Math.random() * 3, Math.random() * 3); d.updateMatrix(); im.setMatrixAt(i, d.matrix)
  }
  im.castShadow = true; im.receiveShadow = true
  g.add(m(new THREE.SphereGeometry(r * 0.9, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), mat(color, 0.7)))
  ;(g.children[0] as THREE.Mesh).scale.y = 0.45
  g.add(im)
  return g
}
function tangle(color: string) {
  const g = new THREE.Group()
  for (let i = 0; i < 6; i++) {
    const t = m(new THREE.TorusGeometry(0.03 + (i % 3) * 0.006, 0.0035, 5, 28), mat(color, 0.45), Math.sin(i) * 0.01, 0.012 + i * 0.004, Math.cos(i) * 0.01)
    t.rotation.set(Math.PI / 2 + Math.sin(i * 3) * 0.4, i, 0); g.add(t)
  }
  return g
}
function bottle(liquid: string, cap: string, h: number, clear = false) {
  const g = new THREE.Group()
  const pts = [new THREE.Vector2(0.0001, 0), new THREE.Vector2(0.026, 0), new THREE.Vector2(0.028, h * 0.55), new THREE.Vector2(0.012, h * 0.8), new THREE.Vector2(0.01, h)]
  g.add(m(new THREE.LatheGeometry(pts, 18), clear ? mat(liquid, 0.1, { transparent: true, opacity: 0.85 }) : mat(liquid, 0.15)))
  g.add(m(new THREE.CylinderGeometry(0.012, 0.012, 0.02, 12), mat(cap, 0.4), 0, h + 0.008, 0))
  g.add(m(new THREE.CylinderGeometry(0.0285, 0.0285, h * 0.22, 18, 1, true), mat('#fff3dc', 0.6), 0, h * 0.3, 0))
  return g
}
function shaker(body: string, top: string) {
  const g = new THREE.Group()
  g.add(m(new THREE.CylinderGeometry(0.02, 0.024, 0.07, 14), mat(body, 0.3), 0, 0.035, 0))
  g.add(m(new THREE.SphereGeometry(0.021, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2), mat(top, 0.3, { metalness: 0.8 }), 0, 0.07, 0))
  return g
}

/** A counter-sized model of one ingredient (unknown names get a labelled jar). */
export function ingredientModel(id: string): THREE.Group {
  const b = B[id]
  if (b) return b()
  const g = new THREE.Group()
  g.add(m(new THREE.CylinderGeometry(0.03, 0.03, 0.07, 16), mat('#cfd8dc', 0.15, { transparent: true, opacity: 0.6 }), 0, 0.035, 0))
  g.add(m(new THREE.CylinderGeometry(0.026, 0.026, 0.045, 16), mat('#a1887f', 0.7), 0, 0.025, 0))
  g.add(m(new THREE.CylinderGeometry(0.032, 0.032, 0.012, 16), mat('#ef5350', 0.5), 0, 0.076, 0))
  return g
}

// ───────────────────────── finished dishes ─────────────────────────
export type DishKind = 'fried rice' | 'noodles' | 'pasta' | 'soup' | 'salad' | 'grill' | 'sandwich' | 'stir fry' | 'eggs' | 'mixed'
/** Pick a plating style from the server's recipe (title + ingredient list). */
export function dishKind(title: string, ingredients: string[]): DishKind {
  const t = title.toLowerCase(), has = (x: string) => ingredients.includes(x)
  if (/soup|broth|stew|curry|laksa|congee|porridge/.test(t)) return 'soup'
  if (/salad/.test(t)) return 'salad'
  if (/sandwich|toast|burger|bruschetta/.test(t) || (has('bread') && /bread|toast/.test(t))) return 'sandwich'
  if (/pasta|spaghetti|penne|macaroni|carbonara/.test(t) || (has('pasta') && !/noodle/.test(t))) return 'pasta'
  if (/noodle|mee|bee hoon|ramen|lo mein|chow/.test(t) || has('noodles') || has('rice noodles')) return 'noodles'
  if (/rice|nasi|risotto|pilaf/.test(t) || has('rice')) return 'fried rice'
  if (/omelet|omelette|frittata|scramble|egg/.test(t)) return 'eggs'
  if (/grill|steak|roast|bbq|skewer|satay/.test(t)) return 'grill'
  if (/stir|fry|sauté|saute|wok/.test(t)) return 'stir fry'
  return 'mixed'
}

/** Plate a dish: a base for the kind plus small pieces of the recipe's own ingredients on top. */
export function dishModel(title: string, ingredients: string[]): { group: THREE.Group; kind: DishKind } {
  const kind = dishKind(title, ingredients)
  const g = new THREE.Group()
  const plateM = mat('#fbfaf6', 0.2)
  if (kind === 'soup') {
    const pts = [new THREE.Vector2(0.0001, 0), new THREE.Vector2(0.07, 0), new THREE.Vector2(0.13, 0.08), new THREE.Vector2(0.135, 0.09), new THREE.Vector2(0.125, 0.09), new THREE.Vector2(0.062, 0.012), new THREE.Vector2(0.0001, 0.012)]
    g.add(m(new THREE.LatheGeometry(pts, 40), plateM))
    const broth = m(new THREE.CircleGeometry(0.118, 32), mat(ingredients.includes('coconut milk') ? '#f2d9a0' : '#d98b3a', 0.15), 0, 0.07, 0); broth.rotation.x = -Math.PI / 2; g.add(broth)
  } else {
    const plate = m(new THREE.CylinderGeometry(0.2, 0.15, 0.025, 48), plateM, 0, 0.012, 0); g.add(plate)
    const rim = m(new THREE.TorusGeometry(0.19, 0.008, 8, 48), plateM, 0, 0.025, 0); rim.rotation.x = Math.PI / 2; g.add(rim)
    const base = (() => {
      switch (kind) {
        case 'fried rice': { const r = grains('#f1d48a', 260, 0.12); r.scale.y = 1.6; return r }
        case 'noodles': { const n = tangle(ingredients.includes('rice noodles') ? '#f4f0e6' : '#e9b949'); n.scale.setScalar(2.8); return n }
        case 'pasta': { const p = B.pasta!(); p.scale.setScalar(3); return p }
        case 'salad': { const s = B.spinach!(); s.scale.setScalar(3); return s }
        case 'sandwich': { const s = new THREE.Group(); for (const [y, c, h] of [[0.02, '#e0a458', 0.03], [0.05, '#7cbf57', 0.012], [0.064, '#ef5350', 0.012], [0.09, '#e0a458', 0.03]] as const) s.add(m(new THREE.BoxGeometry(0.2, h, 0.14), mat(c, 0.7), 0, y, 0)); s.rotation.y = 0.4; return s }
        case 'grill': { const s = B.beef!(); s.scale.setScalar(2.6); return s }
        case 'eggs': { const e = new THREE.Group(); const o = m(new THREE.CapsuleGeometry(0.05, 0.12, 6, 16), mat('#f6d55c', 0.45), 0, 0.03, 0); o.rotation.z = Math.PI / 2; o.scale.y = 0.6; e.add(o); return e }
        default: { const s = new THREE.Group(); s.add(m(new THREE.SphereGeometry(0.11, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2), mat('#c98b4a', 0.5))); (s.children[0] as THREE.Mesh).scale.y = 0.35; return s }
      }
    })()
    base.position.y = 0.025
    g.add(base)
  }
  // toppings: pieces of the actual ingredients (skip staples you would not see)
  const visible = ingredients.filter((i) => B[i] && !['salt', 'black pepper', 'vegetable oil', 'soy sauce', 'coconut milk', 'rice', 'noodles', 'rice noodles', 'pasta', 'bread'].includes(i))
  visible.slice(0, 8).forEach((id, i) => {
    for (let k = 0; k < 2; k++) {
      const piece = B[id]!()
      piece.scale.setScalar(0.55)
      const a = (i * 2 + k) / Math.max(1, visible.slice(0, 8).length * 2) * Math.PI * 2 + i
      const r = 0.04 + ((i + k) % 3) * 0.025
      piece.position.set(Math.cos(a) * r, kind === 'soup' ? 0.06 : 0.055 + (kind === 'fried rice' ? 0.02 : 0), Math.sin(a) * r)
      piece.rotation.y = a * 3
      g.add(piece)
    }
  })
  if (ingredients.includes('soy sauce') && kind !== 'soup') {
    const drizzle = m(new THREE.TorusGeometry(0.07, 0.004, 4, 30), mat('#4e2a18', 0.2), 0, 0.075, 0); drizzle.rotation.x = Math.PI / 2; g.add(drizzle)
  }
  // garnish
  for (let i = 0; i < 5; i++) g.add(m(new THREE.SphereGeometry(0.006, 6, 4), mat('#43a047', 0.6), Math.cos(i * 1.3) * 0.05, 0.09, Math.sin(i * 1.3) * 0.05))
  return { group: g, kind }
}
