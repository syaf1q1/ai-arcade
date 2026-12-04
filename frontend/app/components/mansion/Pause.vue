<script setup lang="ts">
// Pause menu and settings: graphics, mouse, audio buses, subtitles, intro, classic view.
const emit = defineEmits<{ resume: []; classic: [] }>()
const ms = useMansionSettings()
const { settings } = useSettings()
const btn = ref<HTMLButtonElement | null>(null)
onMounted(() => btn.value?.focus())
</script>

<template>
  <section class="pause" role="dialog" aria-modal="true" aria-labelledby="pause-h">
    <div class="sheet">
      <h2 id="pause-h">Paused</h2>
      <button ref="btn" type="button" class="btn" @click="emit('resume')">Resume investigation</button>

      <fieldset><legend>Graphics</legend>
        <div class="seg" role="radiogroup" aria-label="Graphics quality">
          <button v-for="q in (['low', 'medium', 'high'] as const)" :key="q" type="button" role="radio" :aria-checked="ms.quality === q" @click="ms.quality = q">{{ q }}</button>
        </div>
        <p class="dim">Low: no shadows, lower resolution. High: sharper shadows and floating dust.</p>
      </fieldset>

      <fieldset><legend>Controls</legend>
        <label class="rng">Mouse sensitivity <input v-model.number="ms.sensitivity" type="range" min="0.3" max="2.5" step="0.1"><output>{{ ms.sensitivity.toFixed(1) }}</output></label>
        <label class="chk"><input v-model="ms.invertY" type="checkbox"> Invert vertical look</label>
        <p class="dim">WASD / arrows move · Shift runs · mouse or drag looks · E interact · F inspect · Tab or N notebook · M map · Esc pause</p>
      </fieldset>

      <fieldset><legend>Sound</legend>
        <label class="chk"><input v-model="settings.sound" type="checkbox"> Sound on</label>
        <label class="chk"><input v-model="settings.music" type="checkbox" :disabled="!settings.sound"> Music</label>
        <label class="rng">Music <input v-model.number="ms.music" type="range" min="0" max="1" step="0.05" :disabled="!settings.sound"></label>
        <label class="rng">Ambience <input v-model.number="ms.ambience" type="range" min="0" max="1" step="0.05" :disabled="!settings.sound"></label>
        <label class="rng">Effects <input v-model.number="ms.sfx" type="range" min="0" max="1" step="0.05" :disabled="!settings.sound"></label>
      </fieldset>

      <fieldset><legend>Story</legend>
        <label class="chk"><input v-model="ms.subtitles" type="checkbox"> Subtitles</label>
        <label class="chk"><input v-model="ms.intro" type="checkbox"> Play the opening cinematic on new cases</label>
      </fieldset>

      <div class="row">
        <button type="button" class="btn ghost" @click="emit('classic')">Switch to classic board</button>
        <NuxtLink to="/" class="btn ghost">Leave the manor</NuxtLink>
      </div>
    </div>
  </section>
</template>

<style scoped>
.pause { position: absolute; inset: 0; z-index: 20; display: grid; place-items: center; background: rgb(4 6 11 / .78); padding: 14px; }
.sheet { width: min(520px, 100%); max-height: 92vh; overflow-y: auto; background: #1b140f; border: 1px solid rgb(198 161 91 / .5); border-radius: 12px; padding: 22px; color: var(--m-paper); display: flex; flex-direction: column; gap: 12px; }
h2 { margin: 0; font: 600 1.8rem var(--m-serif); color: var(--m-candle); letter-spacing: .06em; text-transform: uppercase; }
fieldset { border: 1px solid rgb(237 230 214 / .12); border-radius: 8px; padding: 10px 14px; display: flex; flex-direction: column; gap: 8px; }
legend { font: 600 11px var(--font-mono); letter-spacing: .16em; text-transform: uppercase; color: var(--m-gold); padding: 0 6px; }
.seg { display: flex; gap: 6px; }
.seg button { flex: 1; text-transform: capitalize; font: 600 13px var(--font-ui); color: var(--m-paper); background: transparent; border: 1px solid rgb(237 230 214 / .25); border-radius: 6px; padding: 8px; cursor: pointer; min-height: 38px; }
.seg button[aria-checked='true'] { background: var(--m-candle); color: #1a0f05; border-color: var(--m-candle); }
.rng { display: grid; grid-template-columns: 130px 1fr 34px; align-items: center; gap: 8px; font-size: 13px; }
.rng input { accent-color: var(--m-gold); }
.chk { display: flex; gap: 8px; align-items: center; font-size: 14px; }
.chk input { accent-color: var(--m-gold); width: 18px; height: 18px; }
.dim { margin: 0; color: #a89a80; font-size: 12px; }
.row { display: flex; gap: 8px; flex-wrap: wrap; }
.btn { font: 600 var(--fs-small) var(--font-ui); color: #1a0f05; background: var(--m-candle); border: 0; border-radius: 8px; padding: 0 16px; cursor: pointer; min-height: 44px; display: inline-flex; align-items: center; justify-content: center; text-decoration: none; }
.btn.ghost { color: var(--m-paper); background: transparent; border: 1px solid rgb(198 161 91 / .5); }
</style>
