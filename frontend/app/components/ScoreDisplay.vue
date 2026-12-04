<script setup lang="ts">
// Counts up to the server's number. It only animates the value it is given; it never invents one.
const props = withDefaults(defineProps<{ value: number; label?: string; max?: number; size?: 'sm' | 'md' | 'lg' }>(), { size: 'md' })
const { fancy } = useSettings()
const shown = ref(props.value)
const bump = ref(false)
let raf = 0
watch(() => props.value, (to, from) => {
  cancelAnimationFrame(raf)
  if (!fancy.value || from === undefined) { shown.value = to; return }
  bump.value = to > (from ?? 0)
  const start = performance.now(), a = shown.value
  const step = (t: number) => {
    const k = Math.min(1, (t - start) / 600)
    shown.value = Math.round(a + (to - a) * (1 - Math.pow(1 - k, 3)))
    if (k < 1) raf = requestAnimationFrame(step); else setTimeout(() => (bump.value = false), 300)
  }
  raf = requestAnimationFrame(step)
})
onBeforeUnmount(() => cancelAnimationFrame(raf))
</script>

<template>
  <div class="score" :class="[size, { bump }]">
    <span v-if="label" class="meta">{{ label }}</span>
    <span class="num mono" aria-live="off">{{ shown }}<small v-if="max !== undefined">/{{ max }}</small></span>
    <span class="sr-only">{{ label }} {{ value }}{{ max !== undefined ? $t(' out of {0}', [(max)]) : '' }}</span>
  </div>
</template>

<style scoped>
.score { display: inline-flex; flex-direction: column; align-items: center; gap: 2px; }
.num { font-weight: 800; font-size: 1.5rem; line-height: 1; transition: transform var(--t-comp) var(--ease-back), color var(--t-comp); }
.num small { font-size: .55em; color: var(--text-2); font-weight: 600; }
.sm .num { font-size: 1.1rem; }
.lg .num { font-size: clamp(2.2rem, 1.6rem + 2vw, 3.2rem); text-shadow: 0 0 24px var(--glow); }
.bump .num { transform: scale(1.2); color: var(--highlight); }
</style>
