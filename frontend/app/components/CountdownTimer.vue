<script setup lang="ts">
// Ring timer. `left` comes from the page (deadline − server-synced clock); the ring only displays it.
const props = defineProps<{ left: number; total: number; label?: string }>()
const frac = computed(() => Math.max(0, Math.min(1, props.left / Math.max(1, props.total))))
const urgent = computed(() => props.left <= 5)
const C = 2 * Math.PI * 44
</script>

<template>
  <div class="timer" :class="{ urgent, out: left <= 0 }" role="timer" :aria-label="$t('{0} seconds left', [(left)])">
    <svg viewBox="0 0 100 100" aria-hidden="true">
      <circle cx="50" cy="50" r="44" class="track" />
      <circle cx="50" cy="50" r="44" class="bar" :stroke-dasharray="C" :stroke-dashoffset="C * (1 - frac)" />
    </svg>
    <span class="n mono" aria-hidden="true">{{ Math.max(0, left) }}</span>
    <span v-if="label" class="meta lbl" aria-hidden="true">{{ label }}</span>
  </div>
</template>

<style scoped>
.timer { position: relative; width: 92px; height: 92px; display: grid; place-items: center; flex: none; }
svg { position: absolute; inset: 0; transform: rotate(-90deg); overflow: visible; }
.track { fill: color-mix(in srgb, var(--bg) 80%, #000); stroke: var(--border); stroke-width: 7; }
.bar { fill: none; stroke: var(--accent-2); stroke-width: 7; stroke-linecap: round; transition: stroke-dashoffset 1s linear, stroke var(--t-comp); filter: drop-shadow(0 0 6px var(--accent-2)); }
.n { position: relative; font-size: 1.9rem; font-weight: 800; line-height: 1; }
.lbl { position: absolute; bottom: -20px; font-size: 10px; }
.urgent .bar { stroke: var(--bad); filter: drop-shadow(0 0 8px var(--bad)); }
.urgent .n { color: #fca5a5; animation: pulse .9s ease-in-out infinite; }
.out .n { animation: none; }
</style>
