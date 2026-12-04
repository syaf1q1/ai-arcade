<script setup lang="ts">
// Close-up panel. The engine renders the object on a turntable; this shows what the server said about it.
defineProps<{ id: string; name: string; text: string; evidence: boolean; fresh: boolean }>()
const emit = defineEmits<{ close: [] }>()
const btn = ref<HTMLButtonElement | null>(null)
onMounted(() => btn.value?.focus())
</script>

<template>
  <section class="insp" role="dialog" aria-modal="true" :aria-label="$t('Inspecting: {0}', [(name)])">
    <div class="panel">
      <p class="tag" :class="{ ev: evidence }">{{ evidence ? (fresh ? $t('New evidence') : $t('Evidence')) : $t('Detective notes') }}</p>
      <h2>{{ name }}</h2>
      <p class="txt">{{ text }}</p>
      <p v-if="fresh" class="added">{{ $t('Added to your notebook.') }}</p>
      <p class="how">{{ $t('Drag to turn it · scroll to look closer') }}</p>
      <button ref="btn" type="button" class="close" @click="emit('close')">{{ $t('Put it back') }} <kbd>E</kbd> <kbd>{{ $t('Esc') }}</kbd></button>
    </div>
  </section>
</template>

<style scoped>
.insp { position: absolute; inset: 0; z-index: 12; pointer-events: none; display: flex; justify-content: flex-end; align-items: center; padding: 24px; }
.panel { pointer-events: auto; width: min(400px, 100%); background: linear-gradient(180deg, #2a1b13, #1d130d); color: var(--m-paper); border: 1px solid rgb(198 161 91 / .5); border-radius: 10px; padding: 22px; box-shadow: 0 30px 80px #000c; animation: in .35s var(--ease) both; }
.tag { margin: 0 0 6px; font: 600 11px var(--font-mono); letter-spacing: .2em; text-transform: uppercase; color: #b9ab90; }
.tag.ev { color: var(--m-candle); }
h2 { margin: 0 0 12px; font: 600 1.5rem var(--m-serif); color: var(--m-candle); }
.txt { font: 1.08rem/1.55 var(--m-serif); margin: 0 0 12px; }
.added { font: 500 12px var(--font-mono); color: #9fd6a8; margin: 0 0 10px; }
.how { font: 500 11px var(--font-mono); color: #a89a80; margin: 0 0 14px; }
.close { font: 600 var(--fs-small) var(--font-ui); color: #1a0f05; background: var(--m-candle); border: 0; border-radius: 8px; padding: 10px 16px; cursor: pointer; min-height: 42px; }
kbd { font: 500 10px var(--font-mono); opacity: .7; margin-left: 4px; }
@keyframes in { from { opacity: 0; transform: translateX(16px); } }
@media (max-width: 820px) { .insp { align-items: flex-end; justify-content: center; } }
</style>
