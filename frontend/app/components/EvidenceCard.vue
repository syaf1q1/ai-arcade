<script setup lang="ts">
// Collectible evidence card. Text comes straight from the server's clue list.
defineProps<{ text: string; index: number; source?: string; fresh?: boolean }>()
</script>

<template>
  <article class="ev" :class="{ fresh }">
    <header class="spread"><span class="tag mono">{{ $t('EXHIBIT {0}', [(String(index).padStart(2, '0'))]) }}</span><span v-if="source" class="src">{{ source }}</span></header>
    <p>{{ text }}</p>
    <span v-if="fresh" class="new meta">{{ $t('New') }}</span>
  </article>
</template>

<style scoped>
.ev { position: relative; padding: var(--s3) var(--s4); border-radius: 8px; color: #2a2116;
  background: linear-gradient(170deg, #f3e9d2, #e4d4b0); box-shadow: 0 1px 0 #fff8 inset, 0 10px 20px -10px #000c, 2px 3px 0 #00000040;
  transform: rotate(-.6deg); transition: transform var(--t-comp) var(--ease); }
.ev:nth-child(even) { transform: rotate(.7deg); }
.ev:hover { transform: rotate(0) translateY(-2px) scale(1.01); }
.ev::before { content: ''; position: absolute; top: -6px; left: 50%; width: 14px; height: 14px; margin-left: -7px; border-radius: 50%; background: radial-gradient(circle at 35% 35%, #ff8a8a, #8b1a1a); box-shadow: 0 2px 3px #0008; }
.tag { font-size: 10px; letter-spacing: .14em; color: #7a5a24; font-weight: 700; }
.src { font-size: 10px; color: #7a6a50; }
p { margin: var(--s2) 0 0; font-size: var(--fs-small); line-height: 1.45; }
.new { position: absolute; right: 8px; bottom: 6px; font-size: 9px; color: #0f7a4d; }
.fresh { animation: pop var(--t-overlay) var(--ease-back) both, glowev 2s ease-out 1; }
@keyframes glowev { 0% { box-shadow: 0 0 0 3px #36d399, 0 0 40px #36d399; } }
</style>
