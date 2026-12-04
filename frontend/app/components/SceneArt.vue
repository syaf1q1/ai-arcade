<script setup lang="ts">
// Original SVG key art and room scenes, drawn in code (no external images).
// Room scenes are deliberately neutral: no weapon or suspect is shown in any room, so the art never hints at the answer.
defineProps<{ kind: 'mansion' | 'kitchen' | 'stage' | 'gallery' | 'library' | 'greenhouse' | 'scullery' }>()
const uid = useId()
const g = (n: string) => `${uid}-${n}`
</script>

<template>
  <svg class="scene" viewBox="0 0 640 360" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
    <defs>
      <linearGradient :id="g('night')" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#0b1530" /><stop offset="1" stop-color="#060a15" /></linearGradient>
      <radialGradient :id="g('moon')" cx=".78" cy=".2" r=".5"><stop offset="0" stop-color="#9db4ff" stop-opacity=".45" /><stop offset="1" stop-color="#9db4ff" stop-opacity="0" /></radialGradient>
      <radialGradient :id="g('warm')" cx=".5" cy=".35" r=".7"><stop offset="0" stop-color="#ffb26b" stop-opacity=".55" /><stop offset="1" stop-color="#ffb26b" stop-opacity="0" /></radialGradient>
      <radialGradient :id="g('lamp')" cx=".5" cy=".25" r=".6"><stop offset="0" stop-color="#d4af67" stop-opacity=".45" /><stop offset="1" stop-color="#d4af67" stop-opacity="0" /></radialGradient>
      <linearGradient :id="g('steel')" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#c9d2da" /><stop offset="1" stop-color="#6f7b86" /></linearGradient>
      <linearGradient :id="g('wood')" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#8a5a32" /><stop offset="1" stop-color="#4a2e18" /></linearGradient>
      <linearGradient :id="g('led')" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#3b1670" /><stop offset="1" stop-color="#0f3b52" /></linearGradient>
      <linearGradient :id="g('beam')" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".35" /><stop offset="1" stop-color="#fff" stop-opacity="0" /></linearGradient>
    </defs>

    <!-- ===== Lobby: Midnight Mansion ===== -->
    <g v-if="kind === 'mansion'">
      <rect width="640" height="360" :fill="`url(#${g('night')})`" />
      <rect width="640" height="360" :fill="`url(#${g('moon')})`" />
      <circle cx="500" cy="72" r="30" fill="#e8edff" opacity=".85" /><circle cx="512" cy="66" r="28" fill="#0b1530" opacity=".55" />
      <g class="far" fill="#0e1830"><path d="M0 290 L80 250 L170 270 L260 240 L360 262 L470 236 L560 258 L640 240 V360 H0Z" /></g>
      <g fill="#070c18">
        <path d="M150 300 V160 L200 120 V96 H212 V112 L320 40 L428 112 V96 H440 V120 L490 160 V300Z" />
        <rect x="246" y="30" width="14" height="50" /><rect x="380" y="24" width="14" height="56" />
        <path d="M296 300 V240 Q320 214 344 240 V300Z" fill="#0b1222" />
      </g>
      <g fill="#d4af67">
        <rect x="186" y="190" width="18" height="28" opacity=".85" /><rect x="236" y="190" width="18" height="28" opacity=".2" />
        <rect x="386" y="190" width="18" height="28" opacity=".35" /><rect x="436" y="190" width="18" height="28" opacity=".9" />
        <rect x="310" y="120" width="20" height="30" opacity=".95" /><rect x="186" y="244" width="18" height="28" opacity=".15" />
      </g>
      <g opacity=".5" stroke="#b7c6ff" stroke-width="1"><path v-for="i in 40" :key="i" :d="`M${(i * 53) % 660} ${(i * 37) % 340} l-5 18`" /></g>
      <rect y="300" width="640" height="60" fill="#05080f" /><ellipse cx="320" cy="304" rx="340" ry="22" fill="#9db4ff" opacity=".06" />
    </g>

    <!-- ===== Lobby: Fridge Wars ===== -->
    <g v-else-if="kind === 'kitchen'">
      <rect width="640" height="360" fill="#1c130b" />
      <rect width="640" height="360" :fill="`url(#${g('warm')})`" />
      <g fill="#2e2014"><rect y="70" width="640" height="8" /><rect y="150" width="640" height="6" /></g>
      <g fill="#3d2a19"><rect x="40" y="36" width="60" height="34" rx="4" /><rect x="110" y="44" width="40" height="26" rx="4" /><rect x="500" y="30" width="80" height="40" rx="4" /></g>
      <g stroke="#6b4a2a" stroke-width="3" fill="none"><path d="M220 0 v60 M320 0 v80 M420 0 v60" /></g>
      <g fill="#ffd166"><ellipse cx="220" cy="64" rx="24" ry="6" /><ellipse cx="320" cy="84" rx="30" ry="7" /><ellipse cx="420" cy="64" rx="24" ry="6" /></g>
      <path d="M220 66 L170 260 H270Z M320 88 L250 260 H390Z M420 66 L370 260 H470Z" fill="#ffd166" opacity=".07" />
      <!-- fridge -->
      <g><rect x="470" y="110" width="120" height="190" rx="10" :fill="`url(#${g('steel')})`" /><rect x="470" y="180" width="120" height="3" fill="#56616b" />
        <rect x="574" y="130" width="6" height="36" rx="3" fill="#3a434b" /><rect x="574" y="196" width="6" height="50" rx="3" fill="#3a434b" />
        <circle cx="500" cy="140" r="7" fill="#ff9d42" /><rect x="520" y="134" width="22" height="14" rx="2" fill="#ffd166" transform="rotate(8 531 141)" /></g>
      <!-- counter -->
      <rect y="250" width="640" height="110" :fill="`url(#${g('wood')})`" /><rect y="246" width="640" height="10" fill="#b88552" />
      <!-- pot & steam -->
      <g><path d="M200 220 h120 v20 a20 20 0 0 1 -20 20 h-80 a20 20 0 0 1 -20 -20z" fill="#2b2b30" /><rect x="190" y="214" width="140" height="10" rx="5" fill="#45454d" />
        <path d="M230 200 q-12 -24 4 -44 q14 -20 -2 -44 M260 196 q-12 -30 6 -56 q16 -24 -2 -50 M292 200 q-10 -24 4 -44" stroke="#fff3e0" stroke-opacity=".25" stroke-width="6" fill="none" stroke-linecap="round" /></g>
      <g><circle cx="90" cy="232" r="18" fill="#e5412f" /><ellipse cx="128" cy="236" rx="16" ry="12" fill="#7ac943" /><path d="M370 234 l40 -18 c6 -2 10 6 4 10 l-38 18z" fill="#f2862e" /></g>
    </g>

    <!-- ===== Lobby: Quiz Showdown ===== -->
    <g v-else-if="kind === 'stage'">
      <rect width="640" height="360" fill="#10091f" />
      <path d="M120 0 L40 300 H220Z" :fill="`url(#${g('beam')})`" opacity=".35" /><path d="M520 0 L420 300 H600Z" :fill="`url(#${g('beam')})`" opacity=".35" />
      <rect x="170" y="36" width="300" height="140" rx="10" :fill="`url(#${g('led')})`" stroke="#a855f7" stroke-width="3" />
      <g fill="#22d3ee" opacity=".22"><circle v-for="i in 60" :key="i" :cx="180 + (i % 15) * 20" :cy="48 + Math.floor(i / 15) * 30" r="3" /></g>
      <text x="320" y="118" text-anchor="middle" font-family="Space Grotesk Variable, sans-serif" font-weight="700" font-size="40" fill="#fff">?</text>
      <g v-for="(c, i) in ['#22d3ee', '#a855f7', '#facc15', '#f472b6']" :key="c">
        <rect :x="96 + i * 120" y="232" width="88" height="70" rx="8" fill="#21143b" :stroke="c" stroke-width="3" />
        <rect :x="96 + i * 120" y="232" width="88" height="10" rx="4" :fill="c" />
        <circle :cx="140 + i * 120" cy="212" r="16" :fill="c" opacity=".85" />
      </g>
      <path d="M0 302 Q320 280 640 302 V360 H0Z" fill="#1a0f33" />
      <g fill="#facc15"><circle v-for="i in 18" :key="'b' + i" :cx="i * 36 + 14" cy="346" r="3" :opacity="i % 2 ? .9 : .4" /></g>
    </g>

    <!-- ===== Mystery rooms ===== -->
    <g v-else-if="kind === 'gallery'">
      <rect width="640" height="360" fill="#0b1224" /><rect width="640" height="360" :fill="`url(#${g('lamp')})`" />
      <rect y="250" width="640" height="110" fill="#1a1410" /><path d="M0 250 L640 250" stroke="#3a2a18" stroke-width="4" />
      <g v-for="i in 3" :key="i"><rect :x="70 + (i - 1) * 190" y="70" width="120" height="120" fill="#1e2a44" stroke="#d4af67" stroke-width="5" /><rect :x="82 + (i - 1) * 190" y="82" width="96" height="96" :fill="['#2d3e63', '#3a2d4a', '#2a4a44'][i - 1]" /></g>
      <path d="M100 160 l20 -30 20 18 18 -26 22 38z" fill="#4c6088" /><circle cx="320" cy="120" r="18" fill="#8a6a9a" /><path d="M470 170 q20 -40 40 0z" fill="#4a7a6a" />
      <g opacity=".5"><path d="M130 0 L100 70 M320 0 L300 70 M510 0 L490 70" stroke="#d4af67" /></g>
      <ellipse cx="320" cy="300" rx="200" ry="18" fill="#000" opacity=".35" />
    </g>
    <g v-else-if="kind === 'library'">
      <rect width="640" height="360" fill="#120c0a" /><rect width="640" height="360" :fill="`url(#${g('lamp')})`" />
      <g v-for="s in 2" :key="s"><rect :x="s === 1 ? 30 : 390" y="40" width="220" height="230" fill="#2a1a10" />
        <g v-for="r in 4" :key="r"><rect :x="(s === 1 ? 30 : 390) + 6" :y="44 + (r - 1) * 56" width="208" height="4" fill="#4a2e18" />
          <rect v-for="b in 12" :key="b" :x="(s === 1 ? 30 : 390) + 8 + (b - 1) * 17" :y="58 + (r - 1) * 56 - ((b * r) % 3) * 3" width="14" :height="34 + ((b * r) % 3) * 3" :fill="['#5c2f2f', '#2f4a5c', '#4a5c2f', '#6b5320', '#3b2f5c'][(b + r) % 5]" /></g></g>
      <rect x="270" y="70" width="100" height="140" rx="50" fill="#1b2a4a" /><path d="M320 70 v140 M270 140 h100" stroke="#2a1a10" stroke-width="6" />
      <rect y="270" width="640" height="90" fill="#24140c" /><ellipse cx="320" cy="300" rx="70" ry="12" fill="#6b2a2a" opacity=".6" />
      <g><rect x="300" y="240" width="40" height="30" fill="#5c3a1e" /><ellipse cx="320" cy="230" rx="22" ry="8" fill="#ffd27a" opacity=".6" /></g>
    </g>
    <g v-else-if="kind === 'greenhouse'">
      <rect width="640" height="360" fill="#081a1a" /><rect width="640" height="360" :fill="`url(#${g('moon')})`" />
      <g stroke="#7fb3a8" stroke-opacity=".35" stroke-width="3" fill="none"><path d="M40 300 V120 L320 20 L600 120 V300" /><path d="M180 300 V70 M320 300 V20 M460 300 V70 M40 200 H600 M40 120 H600" /></g>
      <g fill="#2d6a3e"><path d="M80 300 q10 -80 40 -100 q-6 50 10 100z" /><path d="M140 300 q-20 -60 10 -120 q20 60 -2 120z" fill="#3f8a4a" />
        <path d="M480 300 q30 -90 70 -110 q-20 70 -30 110z" /><circle cx="400" cy="250" r="30" fill="#3f8a4a" /><circle cx="250" cy="260" r="24" /></g>
      <g fill="#c2413a"><circle cx="396" cy="240" r="5" /><circle cx="410" cy="256" r="4" /><circle cx="388" cy="262" r="4" /></g>
      <rect y="300" width="640" height="60" fill="#0e1f16" /><g fill="#6a4a2a"><rect x="230" y="276" width="40" height="26" /><rect x="380" y="270" width="40" height="32" /></g>
    </g>
    <g v-else-if="kind === 'scullery'">
      <rect width="640" height="360" fill="#141414" /><rect width="640" height="360" :fill="`url(#${g('warm')})`" opacity=".6" />
      <g fill="#262626" stroke="#333"><rect v-for="i in 16" :key="i" :x="(i - 1) * 40" y="40" width="40" height="40" /><rect v-for="i in 16" :key="'b' + i" :x="(i - 1) * 40 + 20" y="80" width="40" height="40" /></g>
      <rect x="60" y="180" width="200" height="90" fill="#3a3a3a" /><g fill="#111"><circle cx="110" cy="195" r="16" /><circle cx="200" cy="195" r="16" /></g>
      <rect x="380" y="140" width="200" height="14" fill="#5c3a1e" /><g fill="#9aa4ad"><circle cx="420" cy="128" r="12" /><rect x="470" y="110" width="30" height="30" rx="4" /><circle cx="540" cy="126" r="14" /></g>
      <rect y="270" width="640" height="90" fill="#2a1e14" /><rect y="266" width="640" height="8" fill="#5c4632" />
    </g>
  </svg>
</template>

<style scoped>
.scene { width: 100%; height: 100%; display: block; }
</style>
