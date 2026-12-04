<script setup lang="ts">
// Original stylised character portrait (SVG). Lit like a game portrait: key light from the upper left,
// coloured rim light from the right, contact shadow under the chin. `state` animates talk/think/idle.
import { CHARACTERS, type CharacterSpec } from '~/utils/characters'

const props = withDefaults(defineProps<{ id: string; state?: 'idle' | 'talking' | 'thinking' | 'happy' | 'sad'; framed?: boolean }>(), {
  state: 'idle', framed: true,
})
const uid = useId()
const c = computed<CharacterSpec>(() => CHARACTERS[props.id] || {
  name: '?', title: '', skin: '#d7b49a', hair: 'short', hairColor: '#333', outfit: '#334', outfit2: '#445', expr: 'neutral', extras: [], rim: '#6366f1',
})
const has = (x: string) => c.value.extras.includes(x as any)
const shade = (hex: string, amt: number) => {
  const n = parseInt(hex.slice(1), 16)
  const ch = (v: number) => Math.max(0, Math.min(255, Math.round(v + amt * 255)))
  return `rgb(${ch(n >> 16)} ${ch((n >> 8) & 255)} ${ch(n & 255)})`
}
const expr = computed(() => props.state === 'happy' ? 'grin' : props.state === 'sad' ? 'worried' : c.value.expr)
const mouth = computed(() => ({
  neutral: 'M88 132 Q100 135 112 132',
  smile: 'M86 129 Q100 141 114 129',
  smirk: 'M88 133 Q102 136 114 127',
  stern: 'M88 134 L112 134',
  worried: 'M88 136 Q100 128 112 136',
  grin: 'M84 127 Q100 146 116 127 Q100 133 84 127 Z',
  think: 'M92 133 Q102 131 110 135',
}[expr.value]))
const brows = computed(() => ({
  neutral: ['M74 94 Q83 90 91 93', 'M109 93 Q117 90 126 94'],
  smile: ['M74 93 Q83 88 91 92', 'M109 92 Q117 88 126 93'],
  smirk: ['M74 95 Q83 92 91 94', 'M109 91 Q117 86 126 91'],
  stern: ['M74 91 L91 96', 'M109 96 L126 91'],
  worried: ['M74 95 L91 90', 'M109 90 L126 95'],
  grin: ['M74 92 Q83 86 91 91', 'M109 91 Q117 86 126 92'],
  think: ['M74 93 Q83 89 91 92', 'M109 89 Q117 85 126 90'],
}[expr.value]))
const g = (n: string) => `${uid}-${n}`
// Midnight Mansion suspects use the drawn portraits (utils/mansionArt.ts) when they load; others keep the SVG.
const artFailed = ref(false)
const art = computed(() => artFailed.value ? undefined
  : mansionArt(CHARACTERS[props.id]?.name, props.state === 'thinking' ? 'idle' : props.state))
</script>

<template>
  <img v-if="art" :src="art" class="portrait art" :class="[`st-${state}`, { framed }]" :alt="`${c.name}, ${c.title}`" draggable="false" @error="artFailed = true">
  <svg v-else class="portrait" :class="[`st-${state}`, { framed }]" viewBox="0 0 200 240" role="img" :aria-label="`${c.name}, ${c.title}`">
    <defs>
      <radialGradient :id="g('bg')" cx="50%" cy="38%" r="70%">
        <stop offset="0" :stop-color="shade(c.rim, -0.25)" stop-opacity=".55" />
        <stop offset=".6" stop-color="#0b1020" stop-opacity=".2" />
        <stop offset="1" stop-color="#05070d" stop-opacity="0" />
      </radialGradient>
      <linearGradient :id="g('skin')" x1="0" y1="0" x2="1" y2="0.3">
        <stop offset="0" :stop-color="shade(c.skin, 0.06)" />
        <stop offset=".55" :stop-color="c.skin" />
        <stop offset="1" :stop-color="shade(c.skin, -0.2)" />
      </linearGradient>
      <linearGradient :id="g('cloth')" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" :stop-color="c.outfit2" />
        <stop offset=".7" :stop-color="c.outfit" />
        <stop offset="1" :stop-color="shade(c.outfit, -0.12)" />
      </linearGradient>
      <linearGradient :id="g('hair')" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" :stop-color="shade(c.hairColor, 0.12)" />
        <stop offset="1" :stop-color="shade(c.hairColor, -0.1)" />
      </linearGradient>
      <linearGradient :id="g('rim')" x1="0" y1="0" x2="1" y2="0">
        <stop offset=".72" :stop-color="c.rim" stop-opacity="0" />
        <stop offset="1" :stop-color="c.rim" stop-opacity=".75" />
      </linearGradient>
    </defs>

    <circle v-if="framed" cx="100" cy="110" r="112" :fill="`url(#${g('bg')})`" />

    <g class="body">
      <!-- shoulders / outfit -->
      <path d="M18 240 C22 196 50 176 78 170 L122 170 C150 176 178 196 182 240 Z" :fill="`url(#${g('cloth')})`" />
      <path v-if="has('hoodie')" d="M58 176 C60 200 80 214 100 214 C120 214 140 200 142 176 L128 171 C124 190 112 198 100 198 C88 198 76 190 72 171 Z" :fill="shade(c.outfit2, 0.08)" />
      <path v-if="has('tweed')" d="M60 240 L84 172 L100 200 L116 172 L140 240 Z" :fill="shade(c.outfit, 0.1)" opacity=".7" />
      <path v-if="has('collar') || has('tweed') || has('tie') || has('bowtie')" d="M82 170 L100 196 L118 170 L110 168 L100 182 L90 168 Z" fill="#eef1f6" />
      <path v-if="has('apron')" d="M70 240 L76 186 Q100 196 124 186 L130 240 Z" fill="#e9e4da" />
      <path v-if="has('apron')" d="M80 186 L88 172 M120 186 L112 172" stroke="#e9e4da" stroke-width="5" />
      <path v-if="has('tie')" d="M100 186 L94 196 L100 236 L106 196 Z" fill="#8a2432" />
      <g v-if="has('bowtie')" :fill="id === 'judging' ? '#d4af37' : '#7a1d2b'">
        <path d="M100 182 L84 174 L84 192 Z" /><path d="M100 182 L116 174 L116 192 Z" /><circle cx="100" cy="182" r="4" />
      </g>
      <path v-if="has('neckerchief')" d="M80 170 Q100 186 120 170 L112 196 L100 190 L88 196 Z" fill="#d23b2e" />
      <path v-if="has('scarf')" d="M74 168 Q100 186 126 168 L128 180 Q100 198 72 180 Z M110 182 L118 214 L106 214 L102 186 Z" :fill="id === 's5' ? '#8b2c2c' : '#5b6b3a'" />
      <g v-if="has('pearls')" fill="#f4efe6"><circle v-for="i in 9" :key="i" :cx="80 + i * 4" :cy="178 + Math.sin(i / 3) * 4" r="2.4" /></g>
      <g v-if="has('press')"><rect x="128" y="196" width="26" height="16" rx="2" fill="#f3e9c8" transform="rotate(-8 140 204)" /><text x="131" y="208" font-size="7" font-family="monospace" fill="#3a2a10" transform="rotate(-8 140 204)">PRESS</text></g>
      <g v-if="has('clipboard')"><rect x="128" y="190" width="34" height="44" rx="3" fill="#8b6a43" /><rect x="132" y="196" width="26" height="34" fill="#f6f4ee" /><path d="M136 204h18M136 210h18M136 216h12" stroke="#99a" stroke-width="2" /></g>
      <path v-if="has('star')" d="M140 196 l4 8 9 1 -7 6 2 9 -8 -5 -8 5 2 -9 -7 -6 9 -1z" fill="#facc15" />
      <g v-if="has('sequins')" fill="#fff" opacity=".8"><circle v-for="i in 14" :key="i" :cx="30 + (i * 37) % 140" :cy="200 + (i * 13) % 36" r="1.4" /></g>
      <path v-if="has('leaf')" d="M146 204 q14 -10 18 4 q-12 8 -18 -4z" fill="#5d8a3a" />
      <path d="M18 240 C22 196 50 176 78 170 L122 170 C150 176 178 196 182 240" fill="none" :stroke="`url(#${g('rim')})`" stroke-width="3" />
    </g>

    <!-- neck + head -->
    <path d="M86 146 L86 172 Q100 180 114 172 L114 146 Z" :fill="shade(c.skin, -0.12)" />
    <ellipse cx="100" cy="168" rx="20" ry="5" fill="#000" opacity=".18" />

    <!-- back hair (behind head) -->
    <g :fill="`url(#${g('hair')})`">
      <path v-if="c.hair === 'bob'" d="M58 98 C56 60 78 46 100 46 C124 46 146 60 142 100 L146 140 Q128 150 120 132 L80 132 Q72 150 54 140 Z" />
      <path v-if="c.hair === 'ponytail'" d="M136 80 C160 90 164 130 150 156 C146 130 140 112 130 100 Z" />
      <circle v-if="c.hair === 'bun'" cx="100" cy="46" r="17" />
    </g>

    <g class="head">
      <ellipse cx="62" cy="108" rx="7" ry="11" :fill="shade(c.skin, -0.08)" />
      <ellipse cx="138" cy="108" rx="7" ry="11" :fill="shade(c.skin, -0.14)" />
      <path d="M62 96 C62 62 80 52 100 52 C120 52 138 62 138 96 C138 128 122 150 100 150 C78 150 62 128 62 96 Z" :fill="`url(#${g('skin')})`" />
      <path d="M128 70 C140 90 138 124 116 146" fill="none" :stroke="c.rim" stroke-opacity=".55" stroke-width="2.5" />

      <!-- eyes -->
      <g class="eyes">
        <ellipse cx="83" cy="104" rx="6.5" ry="4.6" fill="#fff" opacity=".92" />
        <ellipse cx="117" cy="104" rx="6.5" ry="4.6" fill="#fff" opacity=".92" />
        <g class="pupils" :fill="c.eyes || '#2a1a12'"><circle cx="84" cy="104" r="3.2" /><circle cx="118" cy="104" r="3.2" /></g>
        <rect class="lids" x="74" y="98" width="52" height="0" :fill="c.skin" />
      </g>
      <g fill="none" :stroke="shade(c.hairColor === '#ffffff' ? '#5a4030' : c.hairColor, -0.05)" stroke-width="3.2" stroke-linecap="round">
        <path :d="brows[0]" /><path :d="brows[1]" />
      </g>
      <path d="M100 106 Q96 120 99 124 Q103 125 106 122" fill="none" :stroke="shade(c.skin, -0.25)" stroke-width="2" stroke-linecap="round" />
      <path class="mouth" :d="mouth" :fill="expr === 'grin' ? '#6b1f1f' : 'none'" stroke="#7a3328" stroke-width="2.6" stroke-linecap="round" />
      <path v-if="expr === 'grin'" d="M88 129 Q100 133 112 129" stroke="#fff" stroke-width="3" fill="none" />
      <ellipse cx="78" cy="120" rx="7" ry="4" fill="#e0756b" opacity=".18" />
      <ellipse cx="122" cy="120" rx="7" ry="4" fill="#e0756b" opacity=".14" />

      <g v-if="has('beard')" :fill="shade(c.hairColor, 0.05)"><path d="M66 112 C70 150 90 160 100 160 C110 160 130 150 134 112 C128 132 118 140 100 140 C82 140 72 132 66 112 Z" /></g>
      <path v-if="has('moustache')" d="M84 124 Q92 118 100 123 Q108 118 116 124 Q108 128 100 125 Q92 128 84 124 Z" fill="#2a1a12" />
      <g v-if="has('glasses')" fill="none" stroke="#1b1b22" stroke-width="2.6"><rect x="72" y="96" width="22" height="16" rx="4" /><rect x="106" y="96" width="22" height="16" rx="4" /><path d="M94 103h12" /></g>
      <g v-if="has('round-glasses')" fill="#cfe3ff" fill-opacity=".12" stroke="#c9a24a" stroke-width="2.4"><circle cx="83" cy="104" r="10" /><circle cx="117" cy="104" r="10" /><path d="M93 103h14" /></g>
      <g v-if="has('headset')"><path d="M60 100 C58 50 142 50 140 100" fill="none" stroke="#1a1030" stroke-width="5" /><path d="M62 112 Q70 136 92 136" fill="none" stroke="#1a1030" stroke-width="3" /><circle cx="93" cy="136" r="4" fill="#22d3ee" /></g>
    </g>

    <!-- front hair / hats -->
    <g :fill="`url(#${g('hair')})`">
      <path v-if="c.hair === 'bob'" d="M60 96 C60 62 80 50 100 50 C124 50 140 64 140 96 C128 80 118 72 104 70 C96 80 80 88 60 96 Z" />
      <g v-if="c.hair === 'cap'"><path d="M58 86 C60 56 82 46 102 46 C126 46 142 58 142 84 Z" /><path d="M52 86 Q100 74 150 86 Q100 96 52 86 Z" :fill="shade(c.hairColor, -0.08)" /></g>
      <path v-if="c.hair === 'slick'" d="M62 92 C58 58 82 46 102 46 C126 46 144 60 138 92 C130 70 112 62 90 66 C78 70 68 80 62 92 Z" />
      <path v-if="c.hair === 'bun'" d="M62 92 C62 60 82 52 100 52 C120 52 138 60 138 92 C130 72 116 64 100 64 C84 64 70 72 62 92 Z" />
      <path v-if="c.hair === 'tousled'" d="M60 96 C52 70 66 46 86 46 C92 38 112 38 118 46 C138 46 150 68 140 96 C136 80 130 74 122 72 C118 80 108 70 100 76 C92 68 82 80 76 72 C68 76 62 84 60 96 Z" />
      <path v-if="c.hair === 'ponytail'" d="M62 94 C60 60 82 50 100 50 C120 50 140 60 138 94 C132 74 114 64 96 66 C82 68 70 78 62 94 Z" />
      <path v-if="c.hair === 'silver'" d="M62 90 C60 58 84 48 100 48 C120 48 142 58 138 90 C134 74 122 62 108 62 C112 70 100 72 92 66 C80 68 68 76 62 90 Z" />
      <path v-if="c.hair === 'spiky'" d="M62 90 L58 62 L72 72 L74 44 L88 64 L100 36 L110 62 L126 42 L128 70 L144 60 L138 92 C128 72 112 66 100 68 C86 66 70 74 62 90 Z" />
      <path v-if="c.hair === 'professor'" d="M60 100 C50 80 56 60 70 66 C72 80 66 90 64 100 Z M140 100 C150 80 144 60 130 66 C128 80 134 90 136 100 Z M76 60 C86 52 114 52 124 60 C114 58 86 58 76 60 Z" />
      <g v-if="c.hair === 'beanie'"><path d="M58 92 C56 52 80 40 100 40 C122 40 146 52 142 92 Z" /><rect x="56" y="82" width="88" height="14" rx="6" :fill="shade(c.hairColor, -0.15)" /><circle cx="100" cy="36" r="9" fill="#a855f7" /></g>
      <path v-if="c.hair === 'pompadour'" d="M62 94 C56 60 70 34 104 34 C134 34 150 56 138 94 C134 74 124 66 110 64 C116 58 112 52 104 52 C88 52 72 70 62 94 Z" />
      <g v-if="c.hair === 'toque'"><path d="M66 82 L68 60 L132 60 L134 82 Z" fill="#f7f6f2" /><path d="M64 62 C50 44 64 18 84 26 C88 10 112 10 116 26 C136 18 150 44 136 62 Z" fill="#ffffff" /><path d="M66 82 L134 82" stroke="#d9d6cc" stroke-width="3" /></g>
      <g v-if="c.hair === 'hairnet'"><path d="M60 92 C58 54 82 46 100 46 C122 46 144 56 140 92 C130 78 114 70 100 70 C86 70 70 78 60 92 Z" fill="#1a1a1a" /><path d="M60 92 C58 54 82 46 100 46 C122 46 144 56 140 92" fill="#cfe7ff" fill-opacity=".22" stroke="#cfe7ff" stroke-opacity=".5" stroke-dasharray="3 3" /></g>
      <path v-if="c.hair === 'short'" d="M62 90 C60 58 82 48 100 48 C122 48 142 58 138 90 C128 72 112 64 100 64 C86 64 70 72 62 90 Z" />
    </g>
  </svg>
</template>

<style scoped>
.portrait { width: 100%; height: 100%; overflow: visible; }
.portrait.art { display: block; object-fit: cover; object-position: 50% 25%; }
.art.st-idle { animation: breathe 5s ease-in-out infinite; }
.art.st-happy { animation: bounce .6s var(--ease-back) 2; }
@media (prefers-reduced-motion: reduce) { .art { animation: none !important; } }
.head, .body { transform-origin: 100px 170px; transition: transform var(--t-comp) var(--ease); }
.st-idle .head { animation: breathe 5s ease-in-out infinite; }
.st-talking .mouth { animation: talk .22s ease-in-out infinite alternate; transform-origin: 100px 132px; }
.st-thinking .pupils { transform: translate(3px, -3px); transition: transform var(--t-comp); }
.st-thinking .head { animation: ponder 2.4s ease-in-out infinite; }
.st-happy .head { animation: bounce .6s var(--ease-back) 2; }
.st-sad .head { transform: rotate(-4deg) translateY(3px); }
.lids { animation: blink 6s infinite; }
@keyframes breathe { 50% { transform: translateY(1.5px); } }
@keyframes talk { to { transform: scaleY(1.9); } }
@keyframes ponder { 50% { transform: rotate(3deg); } }
@keyframes bounce { 50% { transform: translateY(-6px); } }
@keyframes blink { 0%, 96%, 100% { height: 0; } 98% { height: 12px; } }
</style>
