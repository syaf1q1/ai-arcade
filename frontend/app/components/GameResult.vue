<script setup lang="ts">
// End-of-game overlay. Its outcome always comes from the server state the page passes in.
const props = withDefaults(defineProps<{ open: boolean; outcome: 'win' | 'lose' | 'neutral'; title: string; eyebrow?: string }>(), { eyebrow: 'Result' })
const emit = defineEmits<{ close: [] }>()
const onDocKey = (e: KeyboardEvent) => { if (e.key === 'Escape' && props.open) emit('close') }
const tid = useId()
const box = ref<HTMLElement | null>(null)
watch(() => props.open, async (v) => {
  if (v) { document.addEventListener('keydown', onDocKey); await nextTick(); box.value?.focus() }
  else document.removeEventListener('keydown', onDocKey)
}, { immediate: true })
onBeforeUnmount(() => document.removeEventListener('keydown', onDocKey))
const { attrs: worldAttrs } = useWorld()
</script>

<template>
  <Teleport to="body">
    <Transition name="overlay">
      <div v-if="open" class="scrim" v-bind="worldAttrs">
        <div ref="box" class="dialog res" :class="outcome" role="dialog" aria-modal="true" :aria-labelledby="tid" tabindex="-1">
          <div class="burst" aria-hidden="true"><i v-for="i in 12" :key="i" :style="{ '--i': i }" /></div>
          <p class="eyebrow">{{ eyebrow }}</p>
          <h2 :id="tid" class="ttl">
            <span aria-hidden="true">{{ outcome === 'win' ? '★' : outcome === 'lose' ? '✕' : '◆' }}</span> {{ title }}
          </h2>
          <slot />
          <div class="row actions"><slot name="actions" /></div>
        </div>
      </div>
    </Transition>
  </Teleport>
</template>

<style scoped>
.scrim { position: fixed; inset: 0; z-index: var(--z-overlay); display: grid; place-items: center; padding: var(--s4); background: radial-gradient(circle at 50% 40%, rgb(0 0 0 / .5), rgb(0 0 0 / .88)); backdrop-filter: blur(5px); }
.res { position: relative; width: min(620px, 100%); max-height: calc(100vh - 32px); overflow: auto; text-align: center; padding: var(--s7) var(--s6) var(--s6); border-radius: var(--r-lg);
  background: radial-gradient(circle at 50% 0%, color-mix(in srgb, var(--accent) 30%, transparent), transparent 60%), linear-gradient(180deg, var(--elevated), var(--surface));
  border: 1px solid color-mix(in srgb, var(--accent-2) 50%, var(--border)); box-shadow: var(--e5), 0 0 80px -20px var(--accent); }
.ttl { font-size: var(--fs-page); margin-bottom: var(--s4); }
.win .ttl span { color: var(--highlight); }
.lose .ttl span { color: var(--bad); }
.actions { justify-content: center; margin-top: var(--s5); }
.burst { position: absolute; left: 50%; top: 56px; width: 0; height: 0; pointer-events: none; }
.burst i { position: absolute; width: 4px; height: 26px; border-radius: 2px; background: var(--highlight); opacity: 0; transform: rotate(calc(var(--i) * 30deg)) translateY(-40px); animation: ray 900ms var(--ease) 200ms both; }
.lose .burst, .neutral .burst { display: none; }
@keyframes ray { 0% { opacity: 0; transform: rotate(calc(var(--i) * 30deg)) translateY(-10px) scaleY(.2); } 40% { opacity: 1; } 100% { opacity: 0; transform: rotate(calc(var(--i) * 30deg)) translateY(-90px) scaleY(1); } }
</style>
