<script setup lang="ts">
// Pause menu. The question clock runs on the server, so pausing here does not stop it.
defineProps<{ live: boolean }>()
const emit = defineEmits<{ resume: []; classic: [] }>()
const qs = useQuizSettings()
const { settings } = useSettings()
const btn = ref<HTMLButtonElement | null>(null)
onMounted(() => btn.value?.focus())
</script>

<template>
  <section class="pause" role="dialog" aria-modal="true" aria-labelledby="qp-h">
    <div class="sheet">
      <h2 id="qp-h">Paused</h2>
      <p v-if="live" class="warn">The question clock keeps running on the server while this menu is open.</p>
      <button ref="btn" type="button" class="btn" @click="emit('resume')">Back to the studio</button>
      <fieldset><legend>Graphics</legend>
        <div class="seg" role="radiogroup" aria-label="Graphics quality">
          <button v-for="q in (['low', 'medium', 'high'] as const)" :key="q" type="button" role="radio" :aria-checked="qs.quality === q" @click="qs.quality = q">{{ q }}</button>
        </div>
        <p class="dim">Low: no shadows, no light beams, still LED wall. High adds a soft bloom on the LEDs.</p>
      </fieldset>
      <fieldset><legend>Sound</legend>
        <label class="chk"><input v-model="settings.sound" type="checkbox"> Sound on</label>
        <label class="chk"><input v-model="settings.music" type="checkbox" :disabled="!settings.sound"> Theme music</label>
        <label class="rng">Music <input v-model.number="qs.music" type="range" min="0" max="1" step="0.05" :disabled="!settings.sound"></label>
        <label class="rng">Audience <input v-model.number="qs.audience" type="range" min="0" max="1" step="0.05" :disabled="!settings.sound"></label>
        <label class="rng">Effects <input v-model.number="qs.sfx" type="range" min="0" max="1" step="0.05" :disabled="!settings.sound"></label>
        <p class="dim">The host speaks in subtitles; there is no recorded voice.</p>
      </fieldset>
      <fieldset><legend>Show</legend>
        <label class="chk"><input v-model="qs.intro" type="checkbox"> Play the opening and contestant introductions</label>
      </fieldset>
      <p class="dim">Keys: A–D or 1–4 answer · Enter next round · Esc this menu</p>
      <div class="row">
        <button type="button" class="btn ghost" @click="emit('classic')">Switch to classic board</button>
        <NuxtLink to="/" class="btn ghost">Return to arcade</NuxtLink>
      </div>
    </div>
  </section>
</template>

<style scoped>
.pause { position: absolute; inset: 0; z-index: 40; display: grid; place-items: center; background: rgb(16 9 31 / .75); padding: 14px; }
.sheet { width: min(480px, 100%); max-height: 92%; overflow-y: auto; background: #1a1033; color: var(--qs-text); border: 2px solid #a855f7; border-radius: 18px; padding: 20px; display: flex; flex-direction: column; gap: 10px; }
h2 { margin: 0; font: 900 1.6rem var(--font-display); }
.warn { margin: 0; padding: 8px 12px; border-radius: 10px; background: rgb(245 158 11 / .15); border: 1px solid #f59e0b; color: #fde68a; font-size: 13px; }
fieldset { border: 1px solid rgb(255 255 255 / .12); border-radius: 10px; padding: 8px 12px; display: flex; flex-direction: column; gap: 6px; }
legend { font: 800 11px var(--font-mono); letter-spacing: .16em; text-transform: uppercase; color: var(--qs-cyan); padding: 0 6px; }
.seg { display: flex; gap: 6px; }
.seg button { flex: 1; text-transform: capitalize; font: 700 13px var(--font-ui); color: var(--qs-text); background: transparent; border: 1px solid rgb(255 255 255 / .25); border-radius: 8px; min-height: 38px; cursor: pointer; }
.seg button[aria-checked='true'] { background: #a855f7; border-color: #a855f7; }
.rng { display: grid; grid-template-columns: 90px 1fr; align-items: center; gap: 8px; font-size: 13px; }
.rng input, .chk input { accent-color: #22d3ee; }
.chk { display: flex; gap: 8px; align-items: center; font-size: 14px; }
.dim { margin: 0; color: #94a3b8; font-size: 12.5px; }
.row { display: flex; gap: 8px; flex-wrap: wrap; }
.btn { font: 800 14px var(--font-ui); border: 0; border-radius: 12px; padding: 0 16px; min-height: 44px; background: #a855f7; color: #fff; cursor: pointer; display: inline-flex; align-items: center; justify-content: center; text-decoration: none; }
.btn.ghost { background: transparent; border: 1px solid rgb(34 211 238 / .6); }
.btn:focus-visible, .seg button:focus-visible { outline: 3px solid #22d3ee; outline-offset: 2px; }
</style>
