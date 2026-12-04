<script setup lang="ts">
// Pause menu: graphics, the three sound buses, the opening cinematic and the classic board.
defineProps<{ flat?: boolean; can3d?: boolean }>()
const emit = defineEmits<{ resume: []; classic: []; view: [v: '2d' | '3d'] }>()
const ks = useKitchenSettings()
const { settings } = useSettings()
const btn = ref<HTMLButtonElement | null>(null)
const help = useHowTo()
onMounted(() => btn.value?.focus())
</script>

<template>
  <section class="pause" role="dialog" aria-modal="true" aria-labelledby="kp-h">
    <div class="sheet">
      <h2 id="kp-h">{{ $t('Paused') }}</h2>
      <p class="dim">{{ $t('The kitchen keeps cooking on the server while you are here.') }}</p>
      <button ref="btn" type="button" class="btn" @click="emit('resume')">{{ $t('Back to the restaurant') }}</button>
      <fieldset><legend>{{ $t('Restaurant') }}</legend>
        <div class="seg" role="radiogroup" :aria-label="$t('Restaurant style')">
          <button type="button" role="radio" :aria-checked="!!flat" @click="!flat && emit('view', '2d')">{{ $t('2D cartoon') }}</button>
          <button type="button" role="radio" :aria-checked="!flat" :disabled="!can3d && !!flat" @click="flat && emit('view', '3d')">{{ $t('3D restaurant') }}</button>
        </div>
        <p class="dim">{{ $t('2D cartoon is the lightest and smoothest. Your order keeps cooking on the server when you switch.') }}</p>
      </fieldset>
      <fieldset v-if="!flat"><legend>{{ $t('Graphics') }}</legend>
        <div class="seg" role="radiogroup" :aria-label="$t('Graphics quality')">
          <button v-for="q in (['low', 'high'] as const)" :key="q" type="button" role="radio" :aria-checked="ks.quality === q" @click="ks.quality = q">{{ q }}</button>
        </div>
        <p class="dim">{{ $t('Low turns off shadows and renders at a lower resolution.') }}</p>
      </fieldset>
      <fieldset><legend>{{ $t('Sound') }}</legend>
        <label class="chk"><input v-model="settings.sound" type="checkbox"> {{ $t('Sound on') }}</label>
        <label class="chk"><input v-model="settings.music" type="checkbox" :disabled="!settings.sound"> {{ $t('Music') }}</label>
        <label class="rng">{{ $t('Music') }} <input v-model.number="ks.music" type="range" min="0" max="1" step="0.05" :disabled="!settings.sound"></label>
        <label class="rng">{{ $t('Ambience') }} <input v-model.number="ks.ambience" type="range" min="0" max="1" step="0.05" :disabled="!settings.sound"></label>
        <label class="rng">{{ $t('Effects') }} <input v-model.number="ks.sfx" type="range" min="0" max="1" step="0.05" :disabled="!settings.sound"></label>
      </fieldset>
      <fieldset><legend>{{ $t('Story') }}</legend>
        <label class="chk"><input v-model="ks.intro" type="checkbox"> {{ $t('Play the opening cinematic') }}</label>
      </fieldset>
      <p class="dim">{{ $t('Keyboard: Tab through the ingredient buttons, Enter to add, Esc for this menu.') }}</p>
      <div class="row">
        <button type="button" class="btn ghost" @click="help.show()">{{ $t('How to play') }}</button>
        <button type="button" class="btn ghost" @click="emit('classic')">{{ $t('Switch to classic board') }}</button>
        <NuxtLink to="/" class="btn ghost">{{ $t('Return to arcade') }}</NuxtLink>
      </div>
    </div>
  </section>
</template>

<style scoped>
.pause { position: absolute; inset: 0; z-index: 30; display: grid; place-items: center; background: rgb(56 37 27 / .55); padding: 14px; }
.sheet { width: min(480px, 100%); max-height: 92%; overflow-y: auto; background: var(--fw-paper); color: var(--fw-ink); border: 3px solid var(--fw-orange); border-radius: 16px; padding: 20px; display: flex; flex-direction: column; gap: 10px; }
h2 { margin: 0; font: 800 1.6rem var(--font-display); }
fieldset { border: 1px solid #e3cfb0; border-radius: 10px; padding: 8px 12px; display: flex; flex-direction: column; gap: 6px; }
legend { font: 800 11px var(--font-mono); letter-spacing: .16em; text-transform: uppercase; color: var(--fw-red); padding: 0 6px; }
.seg { display: flex; gap: 6px; }
.seg button { flex: 1; text-transform: capitalize; font: 700 13px var(--font-ui); color: var(--fw-ink); background: #fff; border: 2px solid #e3cfb0; border-radius: 8px; min-height: 38px; cursor: pointer; }
.seg button[aria-checked='true'] { background: var(--fw-orange); border-color: var(--fw-orange); }
.rng { display: grid; grid-template-columns: 90px 1fr; align-items: center; gap: 8px; font-size: 13px; }
.rng input, .chk input { accent-color: var(--fw-teal); }
.chk { display: flex; gap: 8px; align-items: center; font-size: 14px; }
.dim { margin: 0; color: #6d5a4b; font-size: 12.5px; }
.row { display: flex; gap: 8px; flex-wrap: wrap; }
.btn { font: 800 14px var(--font-ui); border: 0; border-radius: 12px; padding: 0 16px; min-height: 44px; background: var(--fw-red); color: #fff; cursor: pointer; display: inline-flex; align-items: center; justify-content: center; text-decoration: none; }
.btn.ghost { background: #fff; color: var(--fw-ink); border: 2px solid #d8c3a3; }
.btn:focus-visible, .seg button:focus-visible { outline: 3px solid var(--fw-teal); outline-offset: 2px; }
.seg button:disabled { opacity: .45; cursor: not-allowed; }
</style>
