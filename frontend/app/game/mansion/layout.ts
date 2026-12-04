// Vale Manor floor plan. Builds every room, door, window and prop, plus the exterior shell used by the
// opening shot. Interactive objects use the ids and names the server's public case view sends.
// The layout only knows *where* an object stands. It never knows which object holds evidence: the
// server reveals that only after the object is examined.
import * as THREE from 'three'
import { tr } from '~/utils/i18n'
import { type Mats, fit } from './materials'
import * as P from './props'
import { buildHuman, SUSPECT_LOOKS, type Human } from './humans'

import { BOUNDS, type RoomKey } from './plan'
export type { RoomKey }
export type Kind = 'object' | 'suspect' | 'door' | 'files'

export interface Interactable {
  kind: Kind; id: string; label: string; room: RoomKey
  root: THREE.Object3D; hit: THREE.Mesh; pos: THREE.Vector3
}
export interface Room {
  key: RoomKey; name: string; min: THREE.Vector2; max: THREE.Vector2; height: number
  group: THREE.Group; spawn: THREE.Vector3; spawnYaw: number; key_light: [THREE.Vector3, THREE.Vector3]
  lights: THREE.PointLight[]; base: number[]
}
export interface Door {
  id: string; pivot: THREE.Group; open: number; target: number; swing: number; base: number
  collider: THREE.Box2; rooms: [RoomKey, RoomKey]; front?: boolean
}
export interface Mansion {
  root: THREE.Group; exterior: THREE.Group; rooms: Record<RoomKey, Room>; doors: Door[]
  colliders: THREE.Box2[]; items: Interactable[]; suspects: Record<string, Human & { home: THREE.Vector3; yaw: number }>
  flames: THREE.Object3D[]; fires: { mesh: THREE.Object3D; light: THREE.PointLight }[]; pendulums: THREE.Object3D[]
  hall_light: THREE.PointLight; victim: THREE.Group
}
export interface CaseShape {
  suspects: { id: string; name: string }[]
  rooms: { id: string; name: string; objects?: { id: string; name: string }[] }[]
}

const T = 0.16           // wall thickness
const WAIN = 1.15        // wainscot height

const FALLBACK_NAMES: Record<RoomKey, string> = { hall: 'Entrance hall', r1: 'Gallery', r2: 'Library', r3: 'Greenhouse', r4: 'Kitchen' }

type Gap = { at: number; w: number; h: number }
type Side = 'n' | 's' | 'e' | 'w'

export function buildMansion(M: Mats, storm: THREE.Texture, data: CaseShape): Mansion {
  const root = new THREE.Group()
  const colliders: THREE.Box2[] = []
  const items: Interactable[] = []
  const flames: THREE.Object3D[] = []
  const fires: Mansion['fires'] = []
  const pendulums: THREE.Object3D[] = []
  const rooms = {} as Record<RoomKey, Room>
  const doors: Door[] = []
  let victimRef: THREE.Group | undefined
  const serverRoom = (k: RoomKey) => data.rooms.find((r) => r.id === k)
  const objectName = (k: RoomKey, id: string) => serverRoom(k)?.objects?.find((o) => o.id === id)?.name
  const hitMat = new THREE.MeshBasicMaterial({ visible: false })
  const collide = (x0: number, z0: number, x1: number, z1: number) => {
    const b = new THREE.Box2(new THREE.Vector2(Math.min(x0, x1), Math.min(z0, z1)), new THREE.Vector2(Math.max(x0, x1), Math.max(z0, z1)))
    colliders.push(b); return b
  }

  /** Put a prop in a room. `solid` adds a collision footprint (half-extents in metres before rotation). */
  function place(g: THREE.Group, obj: THREE.Object3D, x: number, y: number, z: number, rot = 0, solid?: [number, number]) {
    obj.position.set(x, y, z); obj.rotation.y = rot
    g.add(obj)
    if (solid) {
      const swap = Math.abs(Math.sin(rot)) > 0.7
      const [hx, hz] = swap ? [solid[1], solid[0]] : solid
      collide(x - hx, z - hz, x + hx, z + hz)
    }
    obj.traverse((o) => { if (o.name === 'flame') flames.push(o) })
    return obj
  }

  /** Register something the player can interact with. The hit box is generous so small items are easy to pick. */
  function interact(kind: Kind, id: string, label: string, room: RoomKey, obj: THREE.Object3D, min = 0.6) {
    obj.updateWorldMatrix(true, true)
    const box = new THREE.Box3().setFromObject(obj)
    const size = box.getSize(new THREE.Vector3()), c = box.getCenter(new THREE.Vector3())
    const hit = new THREE.Mesh(new THREE.BoxGeometry(Math.max(min, size.x + 0.1), Math.max(min, size.y + 0.1), Math.max(min, size.z + 0.1)), hitMat)
    hit.position.copy(c)
    hit.userData.item = { kind, id }
    root.add(hit)
    const it: Interactable = { kind, id, label, room, root: obj, hit, pos: c.clone() }
    items.push(it)
    return it
  }
  function object(k: RoomKey, id: string, obj: THREE.Object3D, min?: number) {
    const name = objectName(k, id)
    if (name) interact('object', id, name, k, obj, min)
  }

  /** One wall: a box along a room side, split around doorway gaps, with wainscot and skirting. */
  function wall(g: THREE.Group, k: RoomKey, side: Side, mat: THREE.MeshStandardMaterial, gaps: Gap[] = [], wainscot = true) {
    const b = BOUNDS[k]
    const along = side === 'n' || side === 's'
    const [a0, a1] = along ? b.x : b.z
    const fixed = side === 'n' ? b.z[0] + T / 2 : side === 's' ? b.z[1] - T / 2 : side === 'w' ? b.x[0] + T / 2 : b.x[1] - T / 2
    const inward = side === 'n' ? 1 : side === 's' ? -1 : side === 'w' ? 1 : -1
    const pieces: [number, number, number, number][] = [] // a0, a1, y0, y1
    let cur = a0
    for (const gp of [...gaps].sort((p, q) => p.at - q.at)) {
      const s = gp.at - gp.w / 2, e = gp.at + gp.w / 2
      if (s > cur) pieces.push([cur, s, 0, b.h])
      pieces.push([s, e, gp.h, b.h])
      cur = e
    }
    if (cur < a1) pieces.push([cur, a1, 0, b.h])
    for (const [s, e, y0, y1] of pieces) {
      const len = e - s, h = y1 - y0, mid = (s + e) / 2
      if (len <= 0.01 || h <= 0.01) continue
      const m = P.mesh(new THREE.BoxGeometry(along ? len : T, h, along ? T : len), fit(mat, len, h, 2.2), 0, y0 + h / 2, 0)
      if (along) m.position.set(mid, y0 + h / 2, fixed); else m.position.set(fixed, y0 + h / 2, mid)
      g.add(m)
      if (y0 === 0) {
        if (along) collide(s, fixed - T / 2, e, fixed + T / 2); else collide(fixed - T / 2, s, fixed + T / 2, e)
        if (wainscot) {
          const wm = P.mesh(new THREE.BoxGeometry(along ? len : 0.04, WAIN, along ? 0.04 : len), fit(M.wainscot, len, WAIN, 1.2), 0, WAIN / 2, 0)
          const off = fixed + inward * (T / 2 + 0.02)
          if (along) wm.position.set(mid, WAIN / 2, off); else wm.position.set(off, WAIN / 2, mid)
          g.add(wm)
          const rail = P.box(along ? len : 0.07, 0.06, along ? 0.07 : len, M.wood, 0, WAIN, 0)
          if (along) rail.position.set(mid, WAIN, off); else rail.position.set(off, WAIN, mid)
          g.add(rail)
        }
      } else {
        // door casing on the lintel
        const casing = P.box(along ? len + 0.2 : T + 0.1, 0.14, along ? T + 0.1 : len + 0.2, M.wood, 0, y0 + 0.07, 0)
        if (along) casing.position.set(mid, y0 + 0.07, fixed); else casing.position.set(fixed, y0 + 0.07, mid)
        g.add(casing)
      }
    }
    // crown moulding
    const len = a1 - a0
    const crown = P.box(along ? len : 0.12, 0.14, along ? 0.12 : len, M.wood, 0, 0, 0)
    const off = fixed + inward * (T / 2 + 0.05)
    if (along) crown.position.set((a0 + a1) / 2, b.h - 0.07, off); else crown.position.set(off, b.h - 0.07, (a0 + a1) / 2)
    g.add(crown)
  }

  function floorAndCeiling(g: THREE.Group, k: RoomKey, floor: THREE.MeshStandardMaterial, ceiling: THREE.Material | null, scale = 2.5) {
    const b = BOUNDS[k]
    const w = b.x[1] - b.x[0], d = b.z[1] - b.z[0]
    const f = P.mesh(new THREE.PlaneGeometry(w, d), fit(floor, w, d, scale), (b.x[0] + b.x[1]) / 2, 0, (b.z[0] + b.z[1]) / 2, false)
    f.rotation.x = -Math.PI / 2
    g.add(f)
    if (ceiling) {
      const c = P.mesh(new THREE.PlaneGeometry(w, d), ceiling, (b.x[0] + b.x[1]) / 2, b.h, (b.z[0] + b.z[1]) / 2, false)
      c.rotation.x = Math.PI / 2
      g.add(c)
    }
  }

  function makeRoom(k: RoomKey, spawn: [number, number], yaw: number, keyLight: [number, number, number], target: [number, number, number]): Room {
    const g = new THREE.Group(); g.name = k
    root.add(g)
    const b = BOUNDS[k]
    const r: Room = {
      key: k, name: serverRoom(k)?.name || FALLBACK_NAMES[k], min: new THREE.Vector2(b.x[0], b.z[0]), max: new THREE.Vector2(b.x[1], b.z[1]),
      height: b.h, group: g, spawn: new THREE.Vector3(spawn[0], 0, spawn[1]), spawnYaw: yaw,
      key_light: [new THREE.Vector3(...keyLight), new THREE.Vector3(...target)], lights: [], base: [],
    }
    rooms[k] = r
    return r
  }
  function light(r: Room, color: number, intensity: number, x: number, y: number, z: number, dist = 12) {
    const l = new THREE.PointLight(color, intensity, dist, 1.6)
    l.position.set(x, y, z)
    root.add(l) // lights stay in an always-visible group so the shader light count never changes
    r.lights.push(l); r.base.push(intensity)
    return l
  }
  function windowAt(g: THREE.Group, side: Side, k: RoomKey, at: number, w = 1.4, h = 2.6, sill = 1) {
    const b = BOUNDS[k]
    const f = P.windowFrame(M, storm, w, h)
    const inset = T / 2 + 0.07
    if (side === 'n') place(g, f, at, sill, b.z[0] + inset, 0)
    if (side === 's') place(g, f, at, sill, b.z[1] - inset, Math.PI)
    if (side === 'w') place(g, f, b.x[0] + inset, sill, at, Math.PI / 2)
    if (side === 'e') place(g, f, b.x[1] - inset, sill, at, -Math.PI / 2)
    return f
  }
  function painting(g: THREE.Group, side: Side, k: RoomKey, at: number, y: number, w: number, h: number, seed: number, kind: 'landscape' | 'portrait' | 'still') {
    const b = BOUNDS[k]
    const p = P.painting(M, w, h, seed, kind)
    const inset = T / 2 + 0.05
    if (side === 'n') place(g, p, at, y, b.z[0] + inset, 0)
    if (side === 's') place(g, p, at, y, b.z[1] - inset, Math.PI)
    if (side === 'w') place(g, p, b.x[0] + inset, y, at, Math.PI / 2)
    if (side === 'e') place(g, p, b.x[1] - inset, y, at, -Math.PI / 2)
    return p
  }

  /** Interior door: hinge on one jamb. `axis` 'x' = door in a north/south wall. */
  function addDoor(id: string, a: RoomKey, b: RoomKey, axis: 'x' | 'z', cx: number, cz: number, w: number, h: number, swing: number, label: string) {
    const pivot = P.door(M, w, h)
    const base = axis === 'x' ? 0 : -Math.PI / 2
    if (axis === 'x') pivot.position.set(cx - w / 2, 0, cz); else pivot.position.set(cx, 0, cz - w / 2)
    pivot.rotation.y = base
    root.add(pivot)
    const col = axis === 'x' ? collide(cx - w / 2, cz - 0.12, cx + w / 2, cz + 0.12) : collide(cx - 0.12, cz - w / 2, cx + 0.12, cz + w / 2)
    const d: Door = { id, pivot, open: 0, target: 0, swing, base, collider: col, rooms: [a, b] }
    doors.push(d)
    // the hit box rides on the door leaf, so an open door never blocks looking through the doorway
    const hit = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.3), hitMat)
    hit.position.set(w / 2, h / 2, 0); hit.userData.item = { kind: 'door', id }
    pivot.add(hit)
    items.push({ kind: 'door', id, label, room: a, root: pivot, hit, pos: new THREE.Vector3(cx, 1.4, cz) })
    return d
  }

  // ───────────── ENTRANCE HALL ─────────────
  const hall = makeRoom('hall', [4, 4.6], 0, [-1.5, 6, 3.5], [-1.5, 0, -1])
  {
    const g = hall.group
    floorAndCeiling(g, 'hall', M.floorMarble, fit(M.ceiling, 16, 12, 3), 2)
    wall(g, 'hall', 'n', M.wallGreen, [{ at: -3, w: 1.8, h: 2.8 }])
    wall(g, 'hall', 'w', M.wallGreen, [{ at: 0, w: 1.8, h: 2.8 }])
    wall(g, 'hall', 'e', M.wallGreen, [{ at: 0, w: 1.8, h: 2.8 }])
    wall(g, 'hall', 's', M.wallGreen, [{ at: -4, w: 1.6, h: 2.6 }, { at: 4, w: 2.4, h: 3.4 }])
    place(g, P.staircase(M, 3, 16, 0.19, 0.3), 5, 0, -0.6, 0, undefined)
    collide(3.5, -6, 6.5, -0.4)
    // landing balcony at the top of the stairs
    place(g, P.box(5.2, 0.2, 1.4, M.wood), 4.4, 3.1, -5.3, 0)
    const chand = P.chandelier(M); place(g, chand, 0, 4.9, 0)
    const rugM = P.rug(M, 5, 7); rugM.position.set(-1, 0.012, 1); g.add(rugM)
    for (const [x, z] of [[-7.2, -5.2], [-7.2, 5.2], [7.3, 5.2]] as const) {
      place(g, P.table(M, 0.7, 0.5, 0.85), x, 0, z, 0, [0.35, 0.25])
      place(g, P.candelabra(M), x, 0.87, z)
    }
    place(g, P.plantPot(M, 1.3, true), -7.2, 0, 3.2, 0, [0.3, 0.3])
    place(g, P.plantPot(M, 1.3, true), 7.2, 0, -5.2, 0, [0.3, 0.3])
    painting(g, 'w', 'hall', -3.5, 2.6, 1.2, 1.6, 51, 'portrait')
    painting(g, 'w', 'hall', 3.5, 2.6, 1.2, 1.6, 52, 'portrait')
    painting(g, 'e', 'hall', 3.2, 2.6, 1.8, 1.2, 53, 'landscape')
    painting(g, 'n', 'hall', 0.6, 3.2, 2.2, 1.4, 54, 'landscape')
    windowAt(g, 's', 'hall', 0.3, 1.4, 2.8, 1.1)
    windowAt(g, 's', 'hall', -6.6, 1.2, 2.6, 1.1)
    windowAt(g, 's', 'hall', 7, 0.9, 2.4, 1.2)
    // front double doors (closed after the opening cinematic)
    for (const s of [-1, 1]) {
      const leaf = P.door(M, 1.2, 3.4)
      leaf.position.set(4 + s * 1.2, 0, 6 - T / 2)
      leaf.rotation.y = s === -1 ? 0 : Math.PI
      root.add(leaf)
      doors.push({ id: `front${s}`, pivot: leaf, open: 0, target: 0, swing: s === -1 ? 1 : -1, base: leaf.rotation.y, collider: new THREE.Box2(), rooms: ['hall', 'hall'], front: true })
    }
    collide(2.8, 5.8, 5.2, 6.2)
    light(hall, 0xffc98a, 26, 0, 4.2, 0, 16)
    light(hall, 0xffb070, 4, -7.2, 1.3, -5.2, 5)
    light(hall, 0x8fa8d8, 3, 0.3, 2.2, 5.2, 6) // moonlight through the window
  }

  // ───────────── GALLERY (r1) — the crime scene ─────────────
  const gal = makeRoom('r1', [-3, -7.2], 0, [-2, 5, -9], [-2.5, 0, -14])
  {
    const g = gal.group
    floorAndCeiling(g, 'r1', M.floorDark, fit(M.ceiling, 16, 14, 3))
    wall(g, 'r1', 's', M.wallBurgundy, [{ at: -3, w: 1.8, h: 2.8 }])
    wall(g, 'r1', 'n', M.wallBurgundy)
    wall(g, 'r1', 'w', M.wallBurgundy)
    wall(g, 'r1', 'e', M.wallBurgundy)
    windowAt(g, 'w', 'r1', -10.5)
    windowAt(g, 'w', 'r1', -16.5)
    // the great clock, centre of the north wall
    const clock = P.grandfatherClock(M); place(g, clock, -2, 0, -19.55, 0, [0.35, 0.25])
    clock.traverse((o) => { if (o.name === 'pendulum') pendulums.push(o) })
    object('r1', 'g_clock', clock)
    // display cabinets (one is the inventory cabinet the server knows about)
    const cab = P.displayCabinet(M, 1.8); place(g, cab, -6.5, 0, -13, Math.PI / 2, [0.9, 0.33])
    object('r1', 'g_cabinet', cab)
    place(g, P.displayCabinet(M, 1.8), 2.5, 0, -11, -Math.PI / 2, [0.9, 0.33])
    place(g, P.displayCabinet(M, 1.6), 2.5, 0, -15.5, -Math.PI / 2, [0.8, 0.33])
    // velvet curtain drawn across the far west window
    const cur = P.curtain(M, 1.9, 3.9); place(g, cur, -9.72, 0.05, -16.5, Math.PI / 2)
    object('r1', 'g_curtain', cur)
    place(g, P.curtain(M, 0.5, 3.9), -9.72, 0.05, -11.6, Math.PI / 2)
    place(g, P.curtain(M, 0.5, 3.9), -9.72, 0.05, -9.4, Math.PI / 2)
    // family portrait + other paintings
    const fam = painting(g, 'e', 'r1', -8.8, 2.5, 1.8, 1.4, 61, 'portrait')
    object('r1', 'g_painting', fam)
    painting(g, 'e', 'r1', -18, 2.4, 1.2, 1.6, 62, 'portrait')
    painting(g, 'n', 'r1', -7, 2.4, 1.6, 1.1, 63, 'landscape')
    painting(g, 'n', 'r1', 3, 2.4, 1.6, 1.1, 64, 'still')
    painting(g, 's', 'r1', 2, 2.4, 1.6, 1.1, 65, 'landscape')
    const bust = P.bust(M); place(g, bust, 3.6, 0, -18.4, -0.6, [0.25, 0.25])
    object('r1', 'g_bust', bust)
    place(g, P.bust(M), -8.4, 0, -19, 0.6, [0.25, 0.25])
    place(g, P.chandelier(M), -2, 4.3, -13)
    const rugM = P.rug(M, 3, 8); rugM.position.set(-2, 0.012, -13.5); g.add(rugM)
    // velvet rope stanchions around the cabinets (decor)
    for (const z of [-9, -17]) place(g, P.candelabra(M), 4.8, 0, z)
    // the victim: still, face down, non-graphic
    const victim = new THREE.Group()
    const body = buildHuman(SUSPECT_LOOKS.victim!, 99)
    body.group.rotation.x = Math.PI / 2
    body.group.position.set(0, 0.13, 0)
    victim.add(body.group)
    place(g, victim, -2.6, 0, -13.6, Math.PI + 0.35)
    victimRef = victim
    collide(-3, -14.4, -2.1, -12.4)
    object('r1', 'g_victim', victim)
    light(gal, 0xffc890, 14, -2, 3.8, -13, 14)
    light(gal, 0xffa860, 5, -2, 2.4, -18.6, 6)
    light(gal, 0x8fa8d8, 4, -9.2, 2.4, -13.5, 7)
  }

  // ───────────── LIBRARY (r2) ─────────────
  const lib = makeRoom('r2', [-9.4, 0], Math.PI / 2, [-12, 4.6, 5], [-15, 0, -1])
  {
    const g = lib.group
    floorAndCeiling(g, 'r2', M.floorOak, fit(M.ceiling, 14, 14, 3))
    wall(g, 'r2', 'e', M.wallGold, [{ at: 0, w: 1.8, h: 2.8 }])
    wall(g, 'r2', 'n', M.wallGold)
    wall(g, 'r2', 'w', M.wallGold, [], false)
    wall(g, 'r2', 's', M.wallGold)
    // bookshelves along the west wall (one is the interactive "Bookshelves")
    const shelves: THREE.Object3D[] = []
    for (const [i, z] of [-4.4, -1.8, 0.8, 3.4, 6].entries()) {
      const s = P.bookshelf(M, 2.4, 4.2, 11 + i); place(g, s, -21.68, 0, z, Math.PI / 2, [1.2, 0.22]); shelves.push(s)
    }
    // the interaction target covers the middle three shelves
    const shelfProxy = new THREE.Group(); shelfProxy.add(P.box(0.45, 3.6, 7.6, M.wood, -21.68, 1.8, 0.8)); (shelfProxy.children[0] as THREE.Mesh).visible = false
    g.add(shelfProxy)
    object('r2', 'l_shelf', shelfProxy)
    // fireplace on the north wall, with a tool stand (brush, shovel, poker)
    const fp = P.fireplace(M); place(g, fp, -15, 0, -5.6, 0, [1.25, 0.4])
    for (const x of [-19.4, -10.6]) place(g, P.bookshelf(M, 2.4, 4.2, Math.round(-x)), x, 0, -5.68, 0, [1.2, 0.22])
    const fireLight = light(lib, 0xff8a3a, 10, -15, 0.9, -4.6, 8)
    fp.traverse((o) => { if (o.name === 'fire') fires.push({ mesh: o, light: fireLight }) })
    object('r2', 'l_fireplace', fp)
    place(g, P.armchair(M), -16.8, 0, -2.6, 0.5 + Math.PI, [0.45, 0.45])
    place(g, P.armchair(M), -13.2, 0, -2.6, -0.5 + Math.PI, [0.45, 0.45])
    const rugM = P.rug(M, 5, 4); rugM.position.set(-15, 0.012, -2.2); g.add(rugM)
    // reading desk
    const deskG = new THREE.Group()
    deskG.add(P.desk(M, 1.9, 0.95))
    const lampM = P.lamp(M); lampM.position.set(-0.65, 0.79, -0.2); deskG.add(lampM)
    const pp = P.papers(M, 3); pp.position.set(0.2, 0.79, 0); deskG.add(pp)
    const ink = P.box(0.06, 0.06, 0.06, M.black, 0.6, 0.82, -0.2); deskG.add(ink)
    place(g, deskG, -15, 0, 2.2, Math.PI, [0.95, 0.48])
    place(g, P.chair(M), -15, 0, 3.2, Math.PI, [0.27, 0.27])
    object('r2', 'l_desk', deskG)
    // estate papers on a side table
    const sideG = new THREE.Group()
    sideG.add(P.table(M, 1.3, 0.7, 0.78))
    const pp2 = P.papers(M, 6); pp2.position.set(-0.2, 0.81, 0); sideG.add(pp2)
    const f1 = P.folder(M); f1.position.set(0.35, 0.81, 0.05); sideG.add(f1)
    place(g, sideG, -11.2, 0, -4.9, 0, [0.65, 0.35])
    object('r2', 'l_papers', sideG)
    // police case files: always free to consult
    const filesG = new THREE.Group()
    filesG.add(P.table(M, 0.9, 0.6, 0.8))
    const f2 = P.folder(M); f2.position.set(0, 0.83, 0); filesG.add(f2)
    const f3 = P.folder(M); f3.position.set(0.05, 0.86, 0.03); f3.rotation.y = 0.2; filesG.add(f3)
    place(g, filesG, -9.3, 0, 5.6, 0, [0.45, 0.3])
    interact('files', 'files', tr('Police case files'), 'r2', filesG)
    windowAt(g, 's', 'r2', -18.5); windowAt(g, 's', 'r2', -12.5)
    place(g, P.pendantLamp(M, 1.2), -15, 5, 2.2)
    light(lib, 0xffc88a, 7, -15, 1.5, 2.2, 6)
    light(lib, 0xffd8a0, 6, -15, 3.6, 2.2, 12)
  }

  // ───────────── GREENHOUSE (r3) ─────────────
  const gh = makeRoom('r3', [9.4, 0], -Math.PI / 2, [12, 6, 4], [16, 0, -1])
  {
    const g = gh.group
    const b = BOUNDS.r3
    floorAndCeiling(g, 'r3', M.floorStone, null, 2)
    wall(g, 'r3', 'w', M.brick as THREE.MeshStandardMaterial, [{ at: 0, w: 1.8, h: 2.8 }], false)
    // glass walls: storm view behind iron mullions
    const view = new THREE.MeshStandardMaterial({ map: storm, emissive: 0xffffff, emissiveMap: storm, emissiveIntensity: 0.75, roughness: 1 })
    view.name = 'stormView'
    const glassWall = (side: Side) => {
      const along = side === 'n' || side === 's'
      const len = along ? b.x[1] - b.x[0] : b.z[1] - b.z[0]
      const fixed = side === 'n' ? b.z[0] + 0.05 : side === 's' ? b.z[1] - 0.05 : b.x[1] - 0.05
      const rot = side === 'n' ? 0 : side === 's' ? Math.PI : -Math.PI / 2
      const panel = P.mesh(new THREE.PlaneGeometry(len, b.h), view, 0, b.h / 2, 0, false)
      const holder = new THREE.Group(); holder.add(panel)
      holder.add(P.box(len, 0.6, 0.15, M.stoneDark, 0, 0.3, 0.05))
      for (let i = 0; i <= Math.round(len / 1.6); i++) holder.add(P.box(0.06, b.h, 0.08, M.iron, -len / 2 + i * (len / Math.round(len / 1.6)), b.h / 2, 0.06))
      for (const y of [2.2, 4.4]) holder.add(P.box(len, 0.05, 0.08, M.iron, 0, y, 0.06))
      if (along) holder.position.set((b.x[0] + b.x[1]) / 2, 0, fixed); else holder.position.set(fixed, 0, (b.z[0] + b.z[1]) / 2)
      holder.rotation.y = rot
      g.add(holder)
      if (along) collide(b.x[0], fixed - 0.1, b.x[1], fixed + 0.1); else collide(fixed - 0.1, b.z[0], fixed + 0.1, b.z[1])
    }
    glassWall('n'); glassWall('s'); glassWall('e')
    // glass roof (storm sky) with iron ribs
    const roof = P.mesh(new THREE.PlaneGeometry(14, 12), view, 15, b.h, 0, false); roof.rotation.x = Math.PI / 2; g.add(roof)
    for (let i = 0; i < 8; i++) g.add(P.box(0.06, 0.1, 12, M.iron, 8.5 + i * 1.9, b.h - 0.05, 0))
    // central planting bed
    const bed = new THREE.Group()
    bed.add(P.box(4.6, 0.5, 2.2, M.brick as THREE.MeshStandardMaterial, 0, 0.25, 0))
    bed.add(P.box(4.4, 0.05, 2, M.soil, 0, 0.51, 0))
    for (let i = 0; i < 6; i++) { const p = P.plantPot(M, 1.2, i % 2 === 0); p.position.set(-1.8 + i * 0.72, 0.35, (i % 2) * 0.6 - 0.3); bed.add(p) }
    place(g, bed, 15.5, 0, 0.6, 0, [2.3, 1.1])
    // potting bench with tools
    const bench = P.benchTools(M); place(g, bench, 14.5, 0, -5.2, 0, [1, 0.38])
    object('r3', 'h_bench', bench)
    // orchid shelves
    const orchids = new THREE.Group()
    orchids.add(P.table(M, 2.6, 0.7, 0.9))
    orchids.add(P.box(2.6, 0.04, 0.6, M.woodLight, 0, 0.4, 0))
    for (let i = 0; i < 5; i++) { const p = P.plantPot(M, 0.7); p.position.set(-1 + i * 0.5, 0.93, 0); orchids.add(p) }
    place(g, orchids, 18.5, 0, 5.2, Math.PI, [1.3, 0.38])
    object('r3', 'h_plants', orchids)
    // entry camera monitor near the door
    const camG = new THREE.Group()
    camG.add(P.table(M, 0.8, 0.6, 0.8))
    const mon = P.monitor(M); mon.position.set(0, 0.83, 0); camG.add(mon)
    place(g, camG, 9.2, 0, -4.6, Math.PI / 2, [0.4, 0.3])
    object('r3', 'h_camera', camG)
    // window latch on the east glass wall
    const lt = P.latch(M); place(g, lt, 21.86, 1.5, 2.6, -Math.PI / 2)
    object('r3', 'h_latch', lt, 0.7)
    for (const [x, z] of [[21, -5], [10, 5], [21, 0]] as const) place(g, P.plantPot(M, 1.6, true), x, 0, z, 0, [0.3, 0.3])
    place(g, P.pendantLamp(M, 2), 14.5, b.h, -4.6)
    light(gh, 0x9ab8e8, 9, 15, 5, 0, 16)
    light(gh, 0xffc080, 5, 14.5, 2.6, -4.5, 6)
  }

  // ───────────── KITCHEN (r4) ─────────────
  const kit = makeRoom('r4', [-4, 7.4], Math.PI, [-1, 3.8, 8], [-4, 0, 12])
  {
    const g = kit.group
    floorAndCeiling(g, 'r4', M.floorTerracotta, fit(M.ceiling, 10, 11, 3), 1.6)
    wall(g, 'r4', 'n', M.wallTile, [{ at: -4, w: 1.6, h: 2.6 }])
    wall(g, 'r4', 's', M.wallTile)
    wall(g, 'r4', 'w', M.wallTile)
    wall(g, 'r4', 'e', M.wallTile)
    const ctr = P.counter(M, 6, 0.7); place(g, ctr, -7.48, 0, 11.6, Math.PI / 2, [3, 0.35])
    const mon = P.monitor(M); place(g, mon, -7.45, 0.92, 9.9, Math.PI / 2)
    object('r4', 'k_monitor', mon)
    const pr = P.printer(M); place(g, pr, -7.45, 0.92, 12.6, Math.PI / 2)
    object('r4', 'k_printer', pr)
    const st = P.stove(M); place(g, st, -3.6, 0, 16.42, Math.PI, [0.85, 0.4])
    object('r4', 'k_stove', st)
    const tableG = new THREE.Group()
    tableG.add(P.table(M, 2, 1.1, 0.78))
    const tray = P.teaTray(M); tray.position.set(0, 0.81, 0); tableG.add(tray)
    place(g, tableG, -3, 0, 11.6, 0, [1, 0.55])
    for (const [x, z, r] of [[-3.7, 10.6, 0], [-2.3, 10.6, 0], [-3.7, 12.6, Math.PI], [-2.3, 12.6, Math.PI]] as const) place(g, P.chair(M, M.woodLight), x, 0, z, r)
    // the tea tray is the interactive part, the table is furniture
    object('r4', 'k_tea', tray)
    const kb = P.keyBoard(M); place(g, kb, 1.83, 1.6, 9.2, -Math.PI / 2)
    object('r4', 'k_keys', kb, 0.7)
    place(g, P.hangingPans(M, 2.2), -3, 3.6, 11.6)
    place(g, P.counter(M, 3, 0.7), 1.48, 0, 14.4, -Math.PI / 2, [1.5, 0.35])
    windowAt(g, 'e', 'r4', 12.2, 1.2, 1.6, 1.3)
    place(g, P.pendantLamp(M, 0.8), -3, 4.2, 11.6)
    light(kit, 0xffcf90, 10, -3, 3, 11.6, 10)
    light(kit, 0xff9040, 3, -3.6, 1.2, 15.6, 4)
    light(kit, 0x9fc8b8, 2, -7.2, 1.3, 11.2, 4) // monitor glow
  }

  // doors between the hall and each room
  addDoor('d_r1', 'hall', 'r1', 'x', -3, -6, 1.8, 2.8, 1, tr('Door to the {0}', [tr(rooms.r1.name)]))
  addDoor('d_r2', 'hall', 'r2', 'z', -8, 0, 1.8, 2.8, -1, tr('Door to the {0}', [tr(rooms.r2.name)]))
  addDoor('d_r3', 'hall', 'r3', 'z', 8, 0, 1.8, 2.8, 1, tr('Door to the {0}', [tr(rooms.r3.name)]))
  addDoor('d_r4', 'hall', 'r4', 'x', -4, 6, 1.6, 2.6, -1, tr('Door to the {0}', [tr(rooms.r4.name)]))

  // ───────────── SUSPECTS — a neutral arc in the hall, identical staging ─────────────
  const suspects: Mansion['suspects'] = {}
  const spots: [number, number][] = [[-5.6, 0.9], [-3.7, -0.2], [-1.5, -0.6], [0.7, -0.2], [2.4, 0.9]]
  data.suspects.slice(0, 5).forEach((s, i) => {
    const look = SUSPECT_LOOKS[s.id] || SUSPECT_LOOKS.s1!
    const h = buildHuman(look, i + 3)
    const [x, z] = spots[i]!
    const yaw = Math.atan2(-1.5 - x, 6 - z) // face the centre of the front door area
    h.group.position.set(x, 0, z); h.group.rotation.y = yaw
    hall.group.add(h.group)
    collide(x - 0.32, z - 0.32, x + 0.32, z + 0.32)
    suspects[s.id] = { ...h, home: new THREE.Vector3(x, 0, z), yaw }
    interact('suspect', s.id, s.name, 'hall', h.group)
  })
  // one even light over the whole group, so nobody stands in a special pool of light
  const hallLight = light(hall, 0xffd8a8, 10, -1.6, 3.2, 1.8, 9)

  // ───────────── EXTERIOR (only visible during the opening shot) ─────────────
  const exterior = buildExterior(M)
  root.add(exterior)

  return { root, exterior, rooms, doors, colliders, items, suspects, flames, fires, pendulums, hall_light: hallLight, victim: victimRef! }
}

function buildExterior(M: Mats) {
  const g = new THREE.Group(); g.name = 'exterior'; g.visible = false
  const ground = P.mesh(new THREE.PlaneGeometry(160, 160), fit(M.grass, 160, 160, 6), 0, -0.02, 10, false)
  ground.rotation.x = -Math.PI / 2; g.add(ground)
  const path = P.mesh(new THREE.PlaneGeometry(3, 34), fit(M.path, 3, 34, 2), 4, 0.005, 23, false)
  path.rotation.x = -Math.PI / 2; g.add(path)
  // facade planes face outward only, so they never block the view from inside
  const face = (w: number, h: number, x: number, y: number, z: number, ry: number) => {
    const m = P.mesh(new THREE.PlaneGeometry(w, h), fit(M.exterior, w, h, 3), x, y, z, false)
    m.rotation.y = ry; g.add(m)
  }
  const block = (x0: number, x1: number, z0: number, z1: number, h: number, frontGap?: [number, number, number]) => {
    const o = 0.2
    face(x1 - x0, h, (x0 + x1) / 2, h / 2, z0 - o, Math.PI)
    if (frontGap) {
      const [gx0, gx1, gh] = frontGap
      face(gx0 - x0, h, (x0 + gx0) / 2, h / 2, z1 + o, 0)
      face(x1 - gx1, h, (gx1 + x1) / 2, h / 2, z1 + o, 0)
      face(gx1 - gx0, h - gh, (gx0 + gx1) / 2, gh + (h - gh) / 2, z1 + o, 0)
    } else face(x1 - x0, h, (x0 + x1) / 2, h / 2, z1 + o, 0)
    face(z1 - z0, h, x0 - o, h / 2, (z0 + z1) / 2, -Math.PI / 2)
    face(z1 - z0, h, x1 + o, h / 2, (z0 + z1) / 2, Math.PI / 2)
    // roof: a dark slab with a ridge
    const roof = P.mesh(new THREE.BoxGeometry(x1 - x0 + 0.8, 0.3, z1 - z0 + 0.8), M.roof, (x0 + x1) / 2, h + 0.15, (z0 + z1) / 2)
    g.add(roof)
    const ridge = P.mesh(new THREE.CylinderGeometry(0.01, Math.min(x1 - x0, z1 - z0) * 0.55, 2.4, 4), M.roof, (x0 + x1) / 2, h + 1.5, (z0 + z1) / 2)
    ridge.rotation.y = Math.PI / 4; ridge.scale.set(x1 - x0 > z1 - z0 ? (x1 - x0) / (z1 - z0) : 1, 1, z1 - z0 > x1 - x0 ? (z1 - z0) / (x1 - x0) : 1)
    g.add(ridge)
  }
  block(-8, 8, -6, 6, 7.4, [2.8, 5.2, 3.4])
  block(-10, 6, -20, -6, 6)
  block(-22, -8, -6, 8, 5.8)
  block(-8, 2, 6, 17, 4.8)
  // greenhouse: dark glass box with a faint glow
  const gh = P.mesh(new THREE.BoxGeometry(14.4, 6.8, 12.4), new THREE.MeshStandardMaterial({ color: 0x1a2a30, roughness: 0.1, metalness: 0.3, transparent: true, opacity: 0.85 }), 15, 3.4, 0)
  g.add(gh)
  // tower with a lit window
  const tower = P.mesh(new THREE.BoxGeometry(3.4, 14, 3.4), fit(M.exterior, 3.4, 14, 3), 6.5, 7, -4)
  g.add(tower)
  const spire = P.mesh(new THREE.ConeGeometry(2.6, 4, 4), M.roof, 6.5, 16, -4); spire.rotation.y = Math.PI / 4; g.add(spire)
  // glowing windows on the facade
  for (const [x, y, w, h] of [[-5, 4.6, 1, 1.6], [0.3, 2.2, 1.4, 2.8], [-6.6, 2.2, 1.2, 2.6], [7, 2.2, 0.9, 2.4], [-2, 5.2, 1, 1.4], [2, 5.2, 1, 1.4], [6.5, 11, 0.8, 1.4], [-5, 2.4, 1, 1.4]] as const) {
    const win = P.mesh(new THREE.PlaneGeometry(w, h), M.windowGlow, x, y, 6.25, false)
    if (x === -5 && y === 2.4) win.position.set(-3, 2.4, 17.25)
    if (x === 6.5) win.position.set(6.5, 11, -2.28)
    g.add(win)
  }
  // porch: steps, columns, lanterns
  g.add(P.mesh(new THREE.BoxGeometry(4.6, 0.06, 2.2), M.path, 4, 0.01, 7.3))
  for (const x of [2.2, 5.8]) {
    g.add(P.mesh(new THREE.CylinderGeometry(0.18, 0.2, 3.8, 14), M.marble, x, 1.9, 6.9))
    const lantern = P.mesh(new THREE.BoxGeometry(0.22, 0.34, 0.22), M.lampShade, x, 3.2, 7.15)
    g.add(lantern)
  }
  g.add(P.mesh(new THREE.BoxGeometry(4.8, 0.25, 1.6), M.exterior, 4, 3.9, 6.9))
  for (const [x, z, s] of [[-14, 22, 1.4], [-6, 28, 1.1], [14, 24, 1.5], [20, 14, 1.2], [-20, 14, 1.3], [11, 34, 1], [-10, 38, 1.6], [26, -2, 1.4], [-28, 2, 1.5]] as const) {
    const t = P.tree(M, s); t.position.set(x, 0, z); g.add(t)
  }
  // iron fence along the drive
  for (let i = 0; i < 24; i++) for (const x of [1.6, 6.4]) g.add(P.mesh(new THREE.CylinderGeometry(0.02, 0.02, 1.2, 5), M.iron, x, 0.6, 12 + i * 1.2))
  return g
}

