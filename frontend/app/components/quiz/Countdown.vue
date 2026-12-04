<script setup lang="ts">
// Display of the server's deadline. `left` is computed from the server's clock by the parent; this only draws it.
const props = defineProps<{ left: number; total: number; done?: boolean }>()
const tone = computed(() => props.done || props.left <= 0 ? 'up' : props.left <= 5 ? 'red' : props.left <= 10 ? 'amber' : 'cyan')
const frac = computed(() => Math.max(0, Math.min(1, props.left / (props.total || 30))))
const C = 2 * Math.PI * 26
</script>

<template>
  <div class="cd" :class="tone" role="timer" :aria-label="tone === 'up' ? $t('Time is up') : $t('{0} seconds left', [(left)])">
    <svg viewBox="0 0 60 60" aria-hidden="true">
      <circle cx="30" cy="30" r="26" class="track" />
      <circle cx="30" cy="30" r="26" class="bar" :stroke-dasharray="C" :stroke-dashoffset="C * (1 - frac)" />
    </svg>
    <span class="num">{{ tone === 'up' ? $t('TIME') : left }}</span>
    <span v-if="tone === 'up'" class="sub">{{ $t('UP') }}</span>
  </div>
</template>

<style scoped>
.cd { position: relative; width: 64px; height: 64px; display: grid; place-items: center; flex: none; --c: #22d3ee; }
.cd.amber { --c: #f59e0b; } .cd.red { --c: #ef4444; } .cd.up { --c: #94a3b8; }
svg { position: absolute; inset: 0; transform: rotate(-90deg); }
.track { fill: rgb(16 9 31 / .8); stroke: rgb(255 255 255 / .1); stroke-width: 5; }
.bar { fill: none; stroke: var(--c); stroke-width: 5; stroke-linecap: round; transition: stroke-dashoffset .25s linear, stroke .3s; filter: drop-shadow(0 0 4px var(--c)); }
.num { position: relative; font: 900 22px var(--font-mono); font-variant-numeric: tabular-nums; color: var(--c); line-height: 1; }
.up .num { font-size: 12px; margin-top: -10px; }
.sub { position: absolute; bottom: 16px; font: 900 12px var(--font-mono); color: var(--c); }
.red { animation: pulse 1s ease-in-out infinite; }
@keyframes pulse { 50% { transform: scale(1.06); } }
@media (prefers-reduced-motion: reduce) { .red { animation: none; } .bar { transition: none; } }
</style>
