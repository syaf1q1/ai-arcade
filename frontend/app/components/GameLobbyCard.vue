<script setup lang="ts">
// Lobby card: key art with hover tilt, lift, edge light and slow zoom. Tilt is skipped on touch, low quality or reduced motion.
const props = defineProps<{ id: string; name: string; genre: string; framework: string; blurb: string; status?: string; art: 'mansion' | 'kitchen' | 'stage'; index: number }>()
const { fancy } = useSettings()
const { play } = useSfx()
const el = ref<HTMLElement | null>(null)
const tilt = reactive({ x: 0, y: 0, on: false })
function move(e: PointerEvent) {
  if (!fancy.value || e.pointerType !== 'mouse' || !el.value) return
  const r = el.value.getBoundingClientRect()
  tilt.x = ((e.clientX - r.left) / r.width - .5) * 2
  tilt.y = ((e.clientY - r.top) / r.height - .5) * 2
  tilt.on = true
}
function leave() { tilt.on = false; tilt.x = tilt.y = 0 }
const style = computed(() => ({
  '--rx': `${-tilt.y * 6}deg`, '--ry': `${tilt.x * 8}deg`, '--mx': `${(tilt.x + 1) * 50}%`, '--my': `${(tilt.y + 1) * 50}%`,
  animationDelay: `${props.index * 90}ms`,
}))
const state = computed(() => props.status === 'up' ? { t: 'Open', c: 'up' } : props.status === 'down' ? { t: 'Not running right now', c: 'down' } : { t: 'Checking…', c: 'unknown' })
</script>

<template>
  <article ref="el" class="lcard" :class="[`g-${id}`, { tilting: tilt.on }]" :style="style" :data-theme="id"
           @pointermove="move" @pointerleave="leave" @mouseenter="play('hover')">
    <div class="art"><SceneArt :kind="art" /><div class="shine" aria-hidden="true" /></div>
    <div class="body">
      <div class="spread tags">
        <span class="eyebrow">{{ $t(genre) }}</span>
        <span class="status" :class="state.c"><span class="dot" aria-hidden="true" />{{ $t(state.t) }}</span>
      </div>
      <h2 class="nm">{{ name }}</h2>
      <p class="fw mono">{{ framework }}</p>
      <p class="dim blurb">{{ $t(blurb) }}</p>
      <div class="row acts">
        <GameButton :to="`/games/${id}`" variant="primary" size="lg" sound="select">
          <span aria-hidden="true">▶</span> {{ $t('Play') }}<span class="sr-only"> {{ name }}</span>
        </GameButton>
        <GameButton :to="`/games/${id}/leaderboard`" variant="ghost">
          {{ $t('Leaderboard') }}<span class="sr-only"> {{ $t('for {0}', [(name)]) }}</span>
        </GameButton>
      </div>
    </div>
  </article>
</template>

<style scoped>
.lcard { position: relative; display: flex; flex-direction: column; border-radius: 20px; overflow: hidden; background: linear-gradient(180deg, var(--elevated), var(--surface));
  border: 1px solid color-mix(in srgb, var(--accent) 30%, var(--border)); box-shadow: var(--e3);
  transform: perspective(1000px) rotateX(var(--rx, 0)) rotateY(var(--ry, 0)); transform-style: preserve-3d;
  transition: transform var(--t-comp) var(--ease), box-shadow var(--t-comp) var(--ease), border-color var(--t-comp);
  animation: rise var(--t-scene) var(--ease) both; }
.lcard:hover, .lcard:focus-within { box-shadow: var(--e5), 0 0 0 1px var(--accent), 0 30px 80px -30px var(--accent); border-color: var(--accent); }
.lcard:not(.tilting):hover, .lcard:not(.tilting):focus-within { transform: translateY(-6px); }
.tilting { transform: perspective(1000px) rotateX(var(--rx)) rotateY(var(--ry)) translateY(-6px); transition-duration: 80ms; }
.art { position: relative; aspect-ratio: 16 / 9; overflow: hidden; }
.art :deep(.scene) { transition: transform 1.4s var(--ease); }
.lcard:hover .art :deep(.scene) { transform: scale(1.06); }
.art::after { content: ''; position: absolute; inset: 0; background: linear-gradient(180deg, transparent 50%, var(--surface)); }
.shine { position: absolute; inset: 0; z-index: 1; opacity: 0; background: radial-gradient(400px circle at var(--mx, 50%) var(--my, 50%), rgb(255 255 255 / .18), transparent 40%); transition: opacity var(--t-comp); }
.tilting .shine { opacity: 1; }
.body { position: relative; z-index: 1; display: flex; flex-direction: column; flex: 1; padding: 0 var(--s5) var(--s5); margin-top: -28px; transform: translateZ(30px); }
.nm { font-size: clamp(1.6rem, 1.2rem + 1vw, 2.1rem); margin: var(--s2) 0 var(--s1); text-shadow: 0 2px 20px var(--glow); }
.fw { margin: 0 0 var(--s3); font-size: var(--fs-meta); color: var(--accent); letter-spacing: .04em; }
.blurb { flex: 1; }
.acts { margin-top: var(--s3); }
.status { display: inline-flex; align-items: center; gap: 6px; font: 600 11px var(--font-mono); letter-spacing: .06em; padding: 4px 8px; border-radius: 999px; background: color-mix(in srgb, var(--bg) 80%, transparent); border: 1px solid var(--border); }
.dot { width: 8px; height: 8px; border-radius: 50%; background: var(--muted); }
.up .dot { background: #22c55e; box-shadow: 0 0 8px #22c55e; }
.down { color: #fca5a5; }
.down .dot { background: #ef4444; }
.unknown .dot { animation: pulse 1s infinite; }
</style>
