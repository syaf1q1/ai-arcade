// Close-up models for the inspection view. They are picked from words in text the server has ALREADY
// returned (after the player examined an object), never from a hidden object→clue table. So the client
// has no way to know in advance which object holds what.
import * as THREE from 'three'
import type { Mats } from './materials'
import * as P from './props'

function labelTexture(lines: string[], w = 512, h = 320, bg = '#ede6d6') {
  const c = document.createElement('canvas'); c.width = w; c.height = h
  const g = c.getContext('2d')!
  g.fillStyle = bg; g.fillRect(0, 0, w, h)
  g.strokeStyle = 'rgba(53,34,25,.25)'
  for (let y = 70; y < h; y += 34) { g.beginPath(); g.moveTo(24, y); g.lineTo(w - 24, y); g.stroke() }
  g.fillStyle = '#352219'; g.font = '600 30px Georgia, serif'
  lines.forEach((l, i) => g.fillText(l, 28, 52 + i * 34, w - 56))
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace
  return t
}

const card = (M: Mats, lines: string[]) => {
  const g = new THREE.Group()
  g.add(P.mesh(new THREE.BoxGeometry(0.5, 0.006, 0.32), M.paper))
  const face = P.mesh(new THREE.PlaneGeometry(0.48, 0.3), new THREE.MeshStandardMaterial({ map: labelTexture(lines), roughness: 0.9 }), 0, 0.0035, 0, false)
  face.rotation.x = -Math.PI / 2
  g.add(face)
  g.rotation.x = 0.9
  return g
}

function pendulum(M: Mats) {
  const g = new THREE.Group()
  g.add(P.box(0.02, 0.9, 0.02, M.brass, 0, 0.25, 0))
  const bob = P.mesh(new THREE.CylinderGeometry(0.13, 0.13, 0.03, 32), M.brass, 0, -0.25, 0)
  bob.rotation.x = Math.PI / 2
  // the dent: a squashed side
  bob.scale.set(1, 1, 0.85)
  g.add(bob)
  const dust = new THREE.MeshStandardMaterial({ color: 0x9a8f7a, roughness: 1, transparent: true, opacity: 0.35 })
  g.add(P.mesh(new THREE.CylinderGeometry(0.131, 0.131, 0.032, 32, 1, false, 0, Math.PI), dust, 0, -0.25, 0.001))
  ;(g.children[2] as THREE.Mesh).rotation.x = Math.PI / 2
  g.rotation.z = 0.5
  return g
}

function pocketWatch(M: Mats) {
  const g = new THREE.Group()
  const caseM = P.mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.03, 40), M.gilt)
  caseM.rotation.x = Math.PI / 2; g.add(caseM)
  const face = P.mesh(new THREE.CircleGeometry(0.105, 40), M.ceramic, 0, 0, 0.016, false); g.add(face)
  // stopped at 11:47
  const hh = P.box(0.008, 0.06, 0.004, M.black, 0, 0, 0.02); hh.geometry.translate(0, 0.03, 0); hh.rotation.z = -(11 + 47 / 60) / 12 * Math.PI * 2
  const mh = P.box(0.005, 0.085, 0.004, M.black, 0, 0, 0.021); mh.geometry.translate(0, 0.042, 0); mh.rotation.z = -(47 / 60) * Math.PI * 2
  g.add(hh, mh)
  const ring = P.mesh(new THREE.TorusGeometry(0.03, 0.007, 8, 20), M.gilt, 0, 0.14, 0); g.add(ring)
  return g
}

function key(M: Mats) {
  const g = new THREE.Group()
  const bow = P.mesh(new THREE.TorusGeometry(0.04, 0.012, 8, 20), M.brass); g.add(bow)
  g.add(P.box(0.015, 0.16, 0.012, M.brass, 0, -0.12, 0))
  g.add(P.box(0.04, 0.015, 0.012, M.brass, 0.02, -0.18, 0))
  return g
}

/** Pick zero or more close-up models for a revealed text. */
export function modelsForText(M: Mats, text: string): THREE.Object3D[] {
  const t = (text || '').toLowerCase()
  const out: THREE.Object3D[] = []
  if (t.includes('inventory card') || (t.includes('card') && t.includes('slot'))) out.push(card(M, ['INVENTORY', '— antique item —', 'slot: EMPTY']))
  if (t.includes('pendulum') && !t.includes('still swings') && !t.includes('inventory')) out.push(pendulum(M))
  if (t.includes('recorder')) { const r = P.recorder(M); r.scale.setScalar(2.4); out.push(r) }
  if (t.includes('camera') || t.includes('screen') || t.includes('monitor')) out.push(P.monitor(M))
  if (t.includes('printer') || t.includes('access') || t.includes('reader') || t.includes('log')) out.push(card(M, ['ACCESS LOG', '……', '……']))
  if (t.includes('watch')) out.push(pocketWatch(M))
  if (t.includes('key') && !t.includes('keep')) out.push(key(M))
  if (t.includes('will')) out.push(card(M, ['DRAFT — copy', 'Last will of', '………']))
  return out.slice(0, 2)
}
