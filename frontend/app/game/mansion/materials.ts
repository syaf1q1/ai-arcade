// Procedural PBR materials. Every texture is painted on a canvas at start-up (no downloaded files),
// with matching roughness maps so wood, marble, metal and glass react differently to the same lights.
import * as THREE from 'three'

type Draw = (g: CanvasRenderingContext2D, w: number, h: number) => void

function canvas(w: number, h: number, draw: Draw) {
  const c = document.createElement('canvas')
  c.width = w; c.height = h
  draw(c.getContext('2d')!, w, h)
  return c
}
function tex(c: HTMLCanvasElement, color = true) {
  const t = new THREE.CanvasTexture(c)
  t.wrapS = t.wrapT = THREE.RepeatWrapping
  t.anisotropy = 4
  if (color) t.colorSpace = THREE.SRGBColorSpace
  return t
}
const rnd = (seed: number) => () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646 }

function noise(g: CanvasRenderingContext2D, w: number, h: number, amount: number, r: () => number) {
  const img = g.getImageData(0, 0, w, h)
  for (let i = 0; i < img.data.length; i += 4) {
    const n = (r() - 0.5) * amount
    img.data[i] += n; img.data[i + 1] += n; img.data[i + 2] += n
  }
  g.putImageData(img, 0, 0)
}

/** Wooden planks: varied boards, grain lines and darker seams. */
function planks(base: [number, number, number], seed: number) {
  const r = rnd(seed)
  const W = 512, H = 512, rows = 8
  const color = canvas(W, H, (g) => {
    for (let i = 0; i < rows; i++) {
      let x = -r() * 200
      while (x < W) {
        const len = 180 + r() * 220
        const k = 0.75 + r() * 0.4
        g.fillStyle = `rgb(${base[0] * k},${base[1] * k},${base[2] * k})`
        g.fillRect(x, i * (H / rows), len, H / rows)
        g.strokeStyle = `rgba(0,0,0,${0.08 + r() * 0.08})`
        for (let l = 0; l < 7; l++) {
          g.beginPath()
          const y = i * (H / rows) + r() * (H / rows)
          g.moveTo(x, y)
          g.bezierCurveTo(x + len * 0.3, y + (r() - 0.5) * 8, x + len * 0.7, y + (r() - 0.5) * 8, x + len, y + (r() - 0.5) * 4)
          g.stroke()
        }
        g.fillStyle = 'rgba(0,0,0,.55)'
        g.fillRect(x, i * (H / rows), 2, H / rows)
        x += len
      }
      g.fillStyle = 'rgba(0,0,0,.6)'
      g.fillRect(0, i * (H / rows), W, 2)
    }
    noise(g, W, H, 18, r)
  })
  const rough = canvas(W, H, (g) => {
    g.drawImage(color, 0, 0)
    const img = g.getImageData(0, 0, W, H)
    for (let i = 0; i < img.data.length; i += 4) { const v = 120 + (255 - img.data[i]) * 0.35; img.data[i] = img.data[i + 1] = img.data[i + 2] = v }
    g.putImageData(img, 0, 0)
  })
  return { map: tex(color), roughnessMap: tex(rough, false) }
}

function marbleTiles(seed: number) {
  const r = rnd(seed)
  const W = 512
  const color = canvas(W, W, (g) => {
    const n = 4, s = W / n
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
      const dark = (i + j) % 2 === 1
      g.fillStyle = dark ? '#1d1a1a' : '#e8e2d6'
      g.fillRect(i * s, j * s, s, s)
      g.strokeStyle = dark ? 'rgba(200,190,170,.18)' : 'rgba(90,80,70,.25)'
      for (let v = 0; v < 5; v++) {
        g.lineWidth = 0.5 + r() * 1.5
        g.beginPath()
        let x = i * s + r() * s, y = j * s
        g.moveTo(x, y)
        for (let k = 0; k < 6; k++) { x += (r() - 0.5) * 40; y += s / 6; g.lineTo(x, y) }
        g.stroke()
      }
    }
    g.strokeStyle = '#6b5a3a'; g.lineWidth = 2
    for (let k = 0; k <= n; k++) { g.beginPath(); g.moveTo(k * s, 0); g.lineTo(k * s, W); g.stroke(); g.beginPath(); g.moveTo(0, k * s); g.lineTo(W, k * s); g.stroke() }
    noise(g, W, W, 8, r)
  })
  return { map: tex(color) }
}

function damask(bg: string, fg: string, seed: number) {
  const r = rnd(seed)
  const W = 256
  const c = canvas(W, W, (g) => {
    g.fillStyle = bg; g.fillRect(0, 0, W, W)
    g.fillStyle = fg
    const motif = (cx: number, cy: number) => {
      g.save(); g.translate(cx, cy)
      for (let a = 0; a < 4; a++) {
        g.rotate(Math.PI / 2)
        g.beginPath(); g.ellipse(0, -22, 7, 20, 0, 0, Math.PI * 2); g.fill()
      }
      g.beginPath(); g.arc(0, 0, 6, 0, 7); g.fill()
      g.restore()
    }
    motif(64, 64); motif(192, 192); motif(192, 64 - 128 + 128); motif(64, 192)
    g.strokeStyle = fg; g.globalAlpha = 0.35; g.lineWidth = 2
    for (let x = 0; x <= W; x += 128) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, W); g.stroke() }
    g.globalAlpha = 1
    noise(g, W, W, 10, r)
  })
  return { map: tex(c) }
}

function stone(seed: number, base = [62, 66, 64]) {
  const r = rnd(seed)
  const W = 512
  const color = canvas(W, W, (g) => {
    g.fillStyle = `rgb(${base})`; g.fillRect(0, 0, W, W)
    const rows = 6
    for (let i = 0; i < rows; i++) {
      let x = -r() * 80
      while (x < W) {
        const len = 70 + r() * 90, k = 0.75 + r() * 0.45
        g.fillStyle = `rgb(${base[0] * k},${base[1] * k},${base[2] * k})`
        g.fillRect(x + 2, i * (W / rows) + 2, len - 4, W / rows - 4)
        x += len
      }
    }
    noise(g, W, W, 30, r)
  })
  return { map: tex(color) }
}

function terracotta(seed: number) {
  const r = rnd(seed)
  const W = 256
  return { map: tex(canvas(W, W, (g) => {
    const n = 4, s = W / n
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
      const k = 0.85 + r() * 0.25
      g.fillStyle = (i + j) % 2 ? `rgb(${150 * k},${70 * k},${45 * k})` : `rgb(${205 * k},${190 * k},${160 * k})`
      g.fillRect(i * s + 1, j * s + 1, s - 2, s - 2)
    }
    noise(g, W, W, 14, r)
  })) }
}

function plaster(seed: number) {
  const r = rnd(seed)
  return { map: tex(canvas(256, 256, (g) => {
    g.fillStyle = '#d9cfbb'; g.fillRect(0, 0, 256, 256)
    g.strokeStyle = 'rgba(120,100,70,.25)'; g.lineWidth = 6
    g.strokeRect(16, 16, 224, 224); g.strokeRect(40, 40, 176, 176)
    noise(g, 256, 256, 10, r)
  })) }
}

function panel(seed: number) {
  const r = rnd(seed)
  return { map: tex(canvas(256, 256, (g) => {
    g.fillStyle = '#3a2418'; g.fillRect(0, 0, 256, 256)
    g.fillStyle = '#4a2f1f'; g.fillRect(20, 20, 216, 216)
    g.strokeStyle = 'rgba(0,0,0,.45)'; g.lineWidth = 4; g.strokeRect(20, 20, 216, 216)
    g.strokeStyle = 'rgba(255,220,160,.12)'; g.lineWidth = 2; g.strokeRect(26, 26, 204, 204)
    noise(g, 256, 256, 14, r)
  })) }
}

/** A small oil painting (landscape or portrait-like abstraction), always original. */
export function paintingTexture(seed: number, kind: 'landscape' | 'portrait' | 'still') {
  const r = rnd(seed)
  return tex(canvas(256, 320, (g, w, h) => {
    const sky = g.createLinearGradient(0, 0, 0, h)
    const palettes = [['#2b3a55', '#a38a5f'], ['#3b2a2a', '#c9a46a'], ['#1f3a33', '#b9a37a'], ['#40304a', '#d6b37a']]
    const p = palettes[Math.floor(r() * palettes.length)]
    sky.addColorStop(0, p[0]); sky.addColorStop(1, p[1])
    g.fillStyle = sky; g.fillRect(0, 0, w, h)
    if (kind === 'landscape') {
      g.fillStyle = 'rgba(20,30,20,.8)'
      g.beginPath(); g.moveTo(0, h * 0.7)
      for (let x = 0; x <= w; x += 16) g.lineTo(x, h * (0.55 + r() * 0.15))
      g.lineTo(w, h); g.lineTo(0, h); g.fill()
      g.fillStyle = 'rgba(255,230,180,.6)'; g.beginPath(); g.arc(w * (0.2 + r() * 0.6), h * 0.25, 18, 0, 7); g.fill()
    } else if (kind === 'portrait') {
      g.fillStyle = 'rgba(15,12,10,.85)'
      g.beginPath(); g.ellipse(w / 2, h * 0.95, w * 0.42, h * 0.35, 0, Math.PI, 0); g.fill()
      g.fillStyle = `rgba(${200 + r() * 30},${160 + r() * 20},${130},.9)`
      g.beginPath(); g.ellipse(w / 2, h * 0.42, w * 0.17, h * 0.16, 0, 0, 7); g.fill()
      g.fillStyle = 'rgba(30,20,15,.9)'; g.beginPath(); g.ellipse(w / 2, h * 0.33, w * 0.19, h * 0.09, 0, Math.PI, 0); g.fill()
    } else {
      g.fillStyle = 'rgba(80,40,30,.9)'; g.fillRect(w * 0.15, h * 0.65, w * 0.7, h * 0.08)
      for (let i = 0; i < 4; i++) { g.fillStyle = ['#a33', '#cb5', '#593', '#c84'][i]; g.beginPath(); g.arc(w * (0.3 + i * 0.13), h * 0.6, 14 + r() * 8, 0, 7); g.fill() }
    }
    // brush texture + varnish
    for (let i = 0; i < 900; i++) { g.fillStyle = `rgba(${r() * 255},${r() * 255},${r() * 255},.035)`; g.fillRect(r() * w, r() * h, 6, 2) }
    const v = g.createRadialGradient(w / 2, h / 2, w * 0.2, w / 2, h / 2, w * 0.8)
    v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(1, 'rgba(0,0,0,.55)')
    g.fillStyle = v; g.fillRect(0, 0, w, h)
  }))
}

/** The storm seen through every window: one shared, animated canvas. */
export function stormWindow() {
  const c = document.createElement('canvas')
  c.width = 128; c.height = 256
  const g = c.getContext('2d')!
  const t = tex(c)
  const drops = Array.from({ length: 70 }, () => ({ x: Math.random() * 128, y: Math.random() * 256, v: 3 + Math.random() * 4 }))
  let flash = 0
  function draw() {
    const grd = g.createLinearGradient(0, 0, 0, 256)
    grd.addColorStop(0, `rgb(${18 + flash * 120},${28 + flash * 130},${52 + flash * 140})`)
    grd.addColorStop(1, '#05070c')
    g.fillStyle = grd; g.fillRect(0, 0, 128, 256)
    g.fillStyle = '#04060a'
    g.beginPath(); g.moveTo(0, 200)
    for (let x = 0; x <= 128; x += 8) g.lineTo(x, 170 + Math.sin(x * 0.3) * 14 + (x % 24 === 0 ? -30 : 0))
    g.lineTo(128, 256); g.lineTo(0, 256); g.fill()
    g.strokeStyle = 'rgba(180,200,235,.35)'; g.lineWidth = 1
    for (const d of drops) {
      g.beginPath(); g.moveTo(d.x, d.y); g.lineTo(d.x - 1.5, d.y + 9); g.stroke()
      d.y += d.v; if (d.y > 256) { d.y = -10; d.x = Math.random() * 128 }
    }
    t.needsUpdate = true
  }
  draw()
  return { texture: t, draw, setFlash: (f: number) => { flash = f } }
}

export type Mats = ReturnType<typeof makeMaterials>

export function makeMaterials(env: THREE.Texture | null) {
  const std = (o: THREE.MeshStandardMaterialParameters) => new THREE.MeshStandardMaterial({ envMap: env, envMapIntensity: 0.6, ...o })
  const oak = planks([120, 78, 48], 3)
  const mahogany = planks([84, 42, 28], 9)
  const pine = planks([150, 108, 70], 21)
  return {
    floorOak: std({ ...oak, roughness: 0.6 }),
    floorDark: std({ ...mahogany, roughness: 0.5 }),
    floorMarble: std({ ...marbleTiles(5), roughness: 0.18, metalness: 0.05, envMapIntensity: 1 }),
    floorStone: std({ ...stone(7), roughness: 0.32, envMapIntensity: 0.9 }), // wet greenhouse floor
    floorTerracotta: std({ ...terracotta(11), roughness: 0.7 }),
    wallGreen: std({ ...damask('#24382b', '#2f4a37', 13), roughness: 0.85 }),
    wallBurgundy: std({ ...damask('#4a1820', '#641f2a', 17), roughness: 0.85 }),
    wallGold: std({ ...damask('#5a4a2a', '#6e5a33', 19), roughness: 0.8 }),
    wallTile: std({ ...plaster(23), color: 0xe9e2d2, roughness: 0.7 }),
    brick: std({ ...stone(29, [110, 60, 45]), roughness: 0.9 }),
    wainscot: std({ ...panel(31), roughness: 0.55 }),
    ceiling: std({ ...plaster(37), roughness: 0.95 }),
    wood: std({ ...mahogany, roughness: 0.45 }),
    woodLight: std({ ...pine, roughness: 0.55 }),
    woodDark: std({ color: 0x2a1a10, roughness: 0.5 }),
    brass: std({ color: 0xc6a15b, metalness: 1, roughness: 0.3, envMapIntensity: 1.2 }),
    gilt: std({ color: 0xb08a3e, metalness: 1, roughness: 0.38, envMapIntensity: 1.2 }),
    copper: std({ color: 0xb86b3a, metalness: 1, roughness: 0.28, envMapIntensity: 1.3 }),
    silver: std({ color: 0xd6d6dc, metalness: 1, roughness: 0.22, envMapIntensity: 1.3 }),
    iron: std({ color: 0x1e1e22, metalness: 0.7, roughness: 0.55 }),
    glass: new THREE.MeshStandardMaterial({ color: 0xbfd8e8, metalness: 0.1, roughness: 0.04, transparent: true, opacity: 0.16, envMap: env, envMapIntensity: 1.5, depthWrite: false }),
    velvet: std({ color: 0x641f2a, roughness: 0.95, envMapIntensity: 0.2 }),
    velvetGreen: std({ color: 0x24382b, roughness: 0.95, envMapIntensity: 0.2 }),
    leather: std({ color: 0x4a2a1a, roughness: 0.6 }),
    rug: std({ ...damask('#4a1820', '#8a6a3a', 41), roughness: 1, envMapIntensity: 0.1 }),
    paper: std({ color: 0xede6d6, roughness: 0.9 }),
    marble: std({ color: 0xe8e4dc, roughness: 0.2, envMapIntensity: 1 }),
    plant: std({ color: 0x2f5a2c, roughness: 0.75 }),
    plantLight: std({ color: 0x4f8a3a, roughness: 0.7 }),
    soil: std({ color: 0x2a1c12, roughness: 1 }),
    terracottaPot: std({ color: 0xa4552e, roughness: 0.85 }),
    ceramic: std({ color: 0xf4f1ea, roughness: 0.2, envMapIntensity: 0.8 }),
    stoneDark: std({ color: 0x2b2b2e, roughness: 0.8 }),
    candle: new THREE.MeshStandardMaterial({ color: 0xf3e8cf, roughness: 0.6, emissive: 0x3a2a10, emissiveIntensity: 0.4 }),
    flame: new THREE.MeshBasicMaterial({ color: 0xffd38a }),
    lampShade: new THREE.MeshStandardMaterial({ color: 0xf5c780, emissive: 0xf5a84a, emissiveIntensity: 1.2, roughness: 0.8 }),
    screen: new THREE.MeshStandardMaterial({ color: 0x0b1a14, emissive: 0x3aa07a, emissiveIntensity: 0.6, roughness: 0.3 }),
    black: std({ color: 0x0c0c0e, roughness: 0.6 }),
    exterior: std({ ...stone(43, [70, 68, 72]), roughness: 0.9 }),
    roof: std({ color: 0x1a1d24, roughness: 0.7, metalness: 0.2 }),
    windowGlow: new THREE.MeshBasicMaterial({ color: 0xf5c780 }),
    grass: std({ color: 0x14201a, roughness: 1 }),
    path: std({ ...stone(47, [50, 50, 52]), roughness: 0.4, envMapIntensity: 1 }),
  }
}

/** Clone a material with its textures repeated to fit a surface of the given size (metres). */
export function fit(mat: THREE.MeshStandardMaterial, w: number, h: number, scale = 2) {
  const m = mat.clone()
  for (const key of ['map', 'roughnessMap'] as const) {
    const t = (mat as any)[key] as THREE.Texture | null
    if (t) { const c = t.clone(); c.repeat.set(w / scale, h / scale); c.needsUpdate = true; (m as any)[key] = c }
  }
  return m
}
