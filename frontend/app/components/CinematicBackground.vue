<script setup lang="ts">
// Environment layer (elevation 0-1): painted gradient + silhouette set + a canvas particle layer.
// Particles: rain (mystery), embers and steam (kitchen), confetti glints (quiz), dust motes (lobby).
// The canvas only runs when quality is high and motion is allowed, and stops while the tab is hidden.
const props = defineProps<{ world: 'lobby' | 'mystery' | 'kitchen' | 'quiz' }>()
const { fancy, settings } = useSettings()
const canvas = ref<HTMLCanvasElement | null>(null)
const px = ref(0)
const py = ref(0)

let raf = 0
let parts: any[] = []
let w = 0, h = 0, dpr = 1

function seed() {
  const c = canvas.value
  if (!c) return
  dpr = Math.min(window.devicePixelRatio || 1, 1.5)
  w = c.width = Math.floor(window.innerWidth * dpr)
  h = c.height = Math.floor(window.innerHeight * dpr)
  const n = { mystery: 140, kitchen: 46, quiz: 54, lobby: 60 }[props.world]
  parts = Array.from({ length: n }, () => spawn(true))
}
function spawn(anywhere = false) {
  const r = Math.random
  switch (props.world) {
    case 'mystery': return { x: r() * w * 1.2, y: anywhere ? r() * h : -20, v: (9 + r() * 8) * dpr, l: (10 + r() * 16) * dpr, a: .08 + r() * .18 }
    case 'kitchen': return r() < .7
      ? { k: 'ember', x: r() * w, y: anywhere ? r() * h : h + 10, v: (.4 + r() * .9) * dpr, s: (1 + r() * 2.2) * dpr, a: .3 + r() * .6, t: r() * 6 }
      : { k: 'steam', x: w * (.25 + r() * .5), y: anywhere ? h * (.4 + r() * .6) : h + 40, v: (.3 + r() * .4) * dpr, s: (30 + r() * 50) * dpr, a: .03 + r() * .04, t: r() * 6 }
    case 'quiz': return { x: r() * w, y: anywhere ? r() * h : -10, v: (.3 + r() * .7) * dpr, s: (1 + r() * 2.5) * dpr, a: .2 + r() * .6, t: r() * 6, c: ['#a855f7', '#22d3ee', '#facc15', '#f472b6'][Math.floor(r() * 4)] }
    default: return { x: r() * w, y: anywhere ? r() * h : h + 10, v: (.1 + r() * .3) * dpr, s: (.6 + r() * 1.6) * dpr, a: .15 + r() * .45, t: r() * 6 }
  }
}
function frame() {
  const c = canvas.value
  const g = c?.getContext('2d')
  if (!c || !g) return
  g.clearRect(0, 0, w, h)
  for (let i = 0; i < parts.length; i++) {
    const p = parts[i]
    if (props.world === 'mystery') {
      p.x -= p.v * .22; p.y += p.v
      g.strokeStyle = `rgba(170,195,255,${p.a})`; g.lineWidth = dpr
      g.beginPath(); g.moveTo(p.x, p.y); g.lineTo(p.x + p.l * .22, p.y - p.l); g.stroke()
      if (p.y > h + 20) parts[i] = spawn()
    } else if (props.world === 'kitchen' && p.k === 'steam') {
      p.t += .01; p.y -= p.v; p.x += Math.sin(p.t) * .4
      const gr = g.createRadialGradient(p.x, p.y, 0, p.x, p.y, p.s)
      gr.addColorStop(0, `rgba(255,240,220,${p.a})`); gr.addColorStop(1, 'rgba(255,240,220,0)')
      g.fillStyle = gr; g.beginPath(); g.arc(p.x, p.y, p.s, 0, 7); g.fill()
      if (p.y < h * .2) parts[i] = spawn()
    } else {
      p.t += .03
      p.y += props.world === 'quiz' ? p.v : -p.v
      p.x += Math.sin(p.t) * .35 * dpr
      const tw = props.world === 'quiz' ? .5 + .5 * Math.sin(p.t * 3) : 1
      g.fillStyle = props.world === 'kitchen' ? `rgba(255,${140 + Math.floor(p.t * 10) % 80},60,${p.a})`
        : props.world === 'quiz' ? p.c : `rgba(160,170,255,${p.a})`
      g.globalAlpha = props.world === 'quiz' ? p.a * tw : 1
      g.beginPath(); g.arc(p.x, p.y, p.s, 0, 7); g.fill()
      g.globalAlpha = 1
      if (p.y < -10 || p.y > h + 10) parts[i] = spawn()
    }
  }
  raf = requestAnimationFrame(frame)
}
function start() {
  stop()
  if (!fancy.value || document.hidden || !canvas.value) return
  seed()
  raf = requestAnimationFrame(frame)
}
function stop() {
  cancelAnimationFrame(raf)
  raf = 0
  canvas.value?.getContext('2d')?.clearRect(0, 0, w, h)
}
function onMove(e: PointerEvent) {
  if (!fancy.value) return
  px.value = (e.clientX / window.innerWidth - .5) * 2
  py.value = (e.clientY / window.innerHeight - .5) * 2
}
const onVis = () => (document.hidden ? stop() : start())
let resizeT: any
const onResize = () => { clearTimeout(resizeT); resizeT = setTimeout(start, 200) }

onMounted(() => {
  start()
  document.addEventListener('visibilitychange', onVis)
  window.addEventListener('resize', onResize)
  window.addEventListener('pointermove', onMove, { passive: true })
})
onBeforeUnmount(() => {
  stop()
  document.removeEventListener('visibilitychange', onVis)
  window.removeEventListener('resize', onResize)
  window.removeEventListener('pointermove', onMove)
})
watch(() => [props.world, fancy.value, settings.value.quality], () => nextTick(start))
const layer = (depth: number) => fancy.value ? { transform: `translate3d(${-px.value * depth}px, ${-py.value * depth * .5}px, 0)` } : {}
</script>

<template>
  <div class="cine" :class="`w-${world}`" aria-hidden="true">
    <div class="sky" />
    <!-- far silhouettes -->
    <svg class="far" :style="layer(6)" viewBox="0 0 1600 900" preserveAspectRatio="xMidYMax slice">
      <template v-if="world === 'mystery'">
        <circle cx="1240" cy="180" r="70" fill="#dfe6ff" opacity=".12" />
        <circle cx="1240" cy="180" r="140" fill="#9db4ff" opacity=".05" />
        <path d="M0 760 L120 700 L240 740 L380 690 L520 720 L700 680 L900 720 L1100 690 L1300 730 L1600 700 L1600 900 L0 900 Z" fill="#0c1426" />
        <g fill="#0a1120">
          <path d="M560 760 V430 L640 360 L640 300 L660 300 L660 340 L800 230 L940 340 L940 300 L960 300 L960 360 L1040 430 V760 Z" />
          <rect x="700" y="210" width="16" height="70" /><rect x="880" y="190" width="16" height="70" />
        </g>
        <g fill="#d4af67" opacity=".55">
          <rect x="620" y="470" width="22" height="34" /><rect x="700" y="470" width="22" height="34" opacity=".3" />
          <rect x="878" y="470" width="22" height="34" opacity=".25" /><rect x="958" y="470" width="22" height="34" />
          <rect x="790" y="320" width="20" height="30" opacity=".8" /><rect x="660" y="560" width="22" height="34" opacity=".2" />
        </g>
      </template>
      <template v-else-if="world === 'kitchen'">
        <g fill="#1d140c"><rect x="0" y="120" width="1600" height="18" /><rect x="0" y="300" width="1600" height="14" /></g>
        <g fill="#2a1d12" opacity=".9">
          <circle cx="200" cy="100" r="40" /><circle cx="320" cy="96" r="30" /><path d="M420 60 h80 v60 h-80z" />
          <circle cx="1200" cy="96" r="44" /><circle cx="1330" cy="100" r="32" /><path d="M1400 60 h70 v62 h-70z" />
        </g>
        <g stroke="#3b2a1a" stroke-width="4" fill="none" opacity=".7"><path d="M600 0 v80 M800 0 v100 M1000 0 v80" /></g>
        <g fill="#ffd166" opacity=".16"><ellipse cx="600" cy="110" rx="50" ry="12" /><ellipse cx="800" cy="130" rx="60" ry="14" /><ellipse cx="1000" cy="110" rx="50" ry="12" /></g>
      </template>
      <template v-else-if="world === 'quiz'">
        <g opacity=".22">
          <path d="M300 0 L120 900 L520 900 Z" fill="url(#beamA)" /><path d="M1300 0 L1080 900 L1480 900 Z" fill="url(#beamB)" />
          <path d="M800 0 L640 900 L960 900 Z" fill="url(#beamA)" opacity=".6" />
        </g>
        <defs>
          <linearGradient id="beamA" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#a855f7" /><stop offset="1" stop-color="#a855f7" stop-opacity="0" /></linearGradient>
          <linearGradient id="beamB" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#22d3ee" /><stop offset="1" stop-color="#22d3ee" stop-opacity="0" /></linearGradient>
        </defs>
        <g fill="#1a0f33"><path d="M0 820 Q800 740 1600 820 V900 H0 Z" /></g>
      </template>
      <template v-else>
        <g opacity=".5"><path d="M0 820 L1600 820 L1600 900 L0 900 Z" fill="#0b1020" /></g>
        <g stroke="#6366f1" stroke-opacity=".14" fill="none">
          <path v-for="i in 14" :key="i" :d="`M${800 - i * 120} 900 L800 560`" />
          <path v-for="i in 14" :key="'r' + i" :d="`M${800 + i * 120} 900 L800 560`" />
          <path v-for="i in 7" :key="'h' + i" :d="`M0 ${560 + i * i * 7} H1600`" />
        </g>
      </template>
    </svg>
    <div class="fog" :style="layer(14)" />
    <canvas v-show="fancy" ref="canvas" class="particles" />
    <div class="vignette" />
  </div>
</template>

<style scoped>
.cine { position: fixed; inset: 0; z-index: var(--z-env); pointer-events: none; overflow: hidden; }
.sky, .far, .fog, .particles, .vignette { position: absolute; inset: -20px; width: calc(100% + 40px); height: calc(100% + 40px); transition: transform 1.2s var(--ease); }
.particles { inset: 0; width: 100%; height: 100%; }
.w-lobby .sky { background: radial-gradient(1200px 600px at 50% -10%, #1e2152 0%, transparent 60%), radial-gradient(900px 500px at 85% 110%, #0e3946 0%, transparent 60%), linear-gradient(#080b14, #0a0e1c); }
.w-mystery .sky { background: radial-gradient(900px 500px at 78% 12%, #1c2d57 0%, transparent 60%), linear-gradient(#060a15, #0b1324 60%, #080d19); }
.w-kitchen .sky { background: radial-gradient(1000px 520px at 50% 105%, #5a2e0e 0%, transparent 65%), radial-gradient(700px 400px at 15% 0%, #3d2a16 0%, transparent 70%), linear-gradient(#120c07, #1c130b); }
.w-quiz .sky { background: radial-gradient(900px 520px at 50% 0%, #3b1670 0%, transparent 65%), radial-gradient(700px 500px at 0% 100%, #0f3b52 0%, transparent 60%), radial-gradient(700px 500px at 100% 100%, #4a1360 0%, transparent 60%), #10091f; }
.fog { opacity: 0; }
.w-mystery .fog { opacity: 1; background: radial-gradient(60% 25% at 30% 92%, rgb(120 140 190 / .18), transparent), radial-gradient(50% 20% at 75% 96%, rgb(120 140 190 / .14), transparent); animation: drift 30s ease-in-out infinite alternate; }
.w-kitchen .fog { opacity: 1; background: radial-gradient(70% 30% at 50% 100%, rgb(255 157 66 / .12), transparent); }
.w-quiz .fog { opacity: 1; background: repeating-linear-gradient(90deg, transparent 0 3px, rgb(168 85 247 / .025) 3px 4px); }
.vignette { background: radial-gradient(ellipse at center, transparent 50%, rgb(0 0 0 / .65) 100%); }
@keyframes drift { to { transform: translateX(-60px); } }
</style>
