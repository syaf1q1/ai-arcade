<script setup lang="ts">
// Opening text over the cinematic camera, then the title card. The story text is the server's public intro.
const props = defineProps<{ phase: 'intro' | 'titlecard' | 'resume'; step: string; intro: string; title: string; touch: boolean }>()
const emit = defineEmits<{ skip: []; begin: [] }>()
const lines = computed(() => (props.intro || '').split(/(?<=\.)\s+/).filter(Boolean).slice(0, 3))
const shown = ref(0)
let timer = 0
watch(() => props.step, (s) => {
  if (s === 'exterior') { shown.value = 1; clearInterval(timer); timer = window.setInterval(() => { if (shown.value < lines.value.length) shown.value++ }, 4200) }
}, { immediate: true })
onBeforeUnmount(() => clearInterval(timer))
const [main, sub] = (props.title || "The Clockmaker's Last Chime").split(/:\s*/)
</script>

<template>
  <div class="intro" :class="phase">
    <template v-if="phase === 'intro'">
      <div class="bars" aria-hidden="true"><i /><i /></div>
      <div class="lines" aria-live="polite">
        <TransitionGroup name="fade">
          <p v-for="(l, i) in lines.slice(0, shown)" :key="i" class="line">{{ l }}</p>
        </TransitionGroup>
      </div>
      <button type="button" class="skip" @click="emit('skip')">{{ $t('Skip ▸▸') }} <span class="k">{{ $t('Esc') }}</span></button>
    </template>
    <div v-else class="card" role="dialog" aria-labelledby="mm-title">
      <p class="kicker">{{ phase === 'resume' ? $t('Case in progress') : $t('Vale Manor · Midnight') }}</p>
      <h1 id="mm-title" class="logo">{{ $t('Midnight Mansion') }}</h1>
      <p class="sub">{{ main }}<template v-if="sub">: {{ sub }}</template></p>
      <p class="obj"><span>{{ $t('Objective') }}</span> {{ $t('Investigate the death of Adrian Vale') }}</p>
      <GameButton variant="primary" size="lg" data-autofocus @click="emit('begin')">{{ phase === 'resume' ? $t('Continue the investigation') : $t('Enter the manor') }}</GameButton>
      <p class="hint">{{ touch ? $t('Left stick to walk · drag to look · tap objects and people') : $t('Click to capture the mouse · WASD to walk · E to interact · Esc to pause') }}</p>
    </div>
  </div>
</template>

<style scoped>
.intro { position: absolute; inset: 0; z-index: 10; pointer-events: none; }
.intro > * { pointer-events: auto; }
.bars i { position: absolute; left: 0; right: 0; height: 9vh; background: #000; }
.bars i:first-child { top: 0; } .bars i:last-child { bottom: 0; }
.lines { position: absolute; left: 0; right: 0; bottom: 13vh; display: flex; flex-direction: column; align-items: center; gap: 8px; pointer-events: none; }
.line { margin: 0; font: italic clamp(1rem, .9rem + .6vw, 1.4rem) var(--m-serif); color: var(--m-paper); text-shadow: 0 2px 12px #000; max-width: 70ch; text-align: center; padding: 0 var(--s4); }
.skip { position: absolute; right: var(--s5); bottom: calc(9vh + var(--s4)); background: rgb(0 0 0 / .5); color: var(--m-paper); border: 1px solid rgb(237 230 214 / .3); border-radius: 999px; padding: 8px 16px; font: 600 var(--fs-small) var(--font-ui); cursor: pointer; min-height: 40px; }
.skip:hover, .skip:focus-visible { border-color: var(--m-gold); }
.k { font: 500 11px var(--font-mono); opacity: .7; margin-left: 6px; }
.card { position: absolute; inset: 0; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: var(--s3); text-align: center; padding: var(--s5);
  background: radial-gradient(ellipse at center, rgb(8 13 25 / .45), rgb(8 13 25 / .85)); animation: rise .9s var(--ease) both; }
.kicker { font: 600 var(--fs-meta) var(--font-mono); letter-spacing: .24em; text-transform: uppercase; color: var(--m-gold); margin: 0; }
.logo { font: 600 clamp(2.4rem, 1.4rem + 4vw, 4.8rem) var(--m-serif); letter-spacing: .1em; text-transform: uppercase; margin: 0; color: var(--m-candle); text-shadow: 0 0 50px rgb(245 199 128 / .4); }
.sub { margin: 0; font: italic 1.35rem var(--m-serif); }
.obj { margin: var(--s3) 0; padding: 10px 18px; border-top: 1px solid rgb(198 161 91 / .4); border-bottom: 1px solid rgb(198 161 91 / .4); font: 1rem var(--m-serif); }
.obj span { display: block; font: 600 var(--fs-meta) var(--font-mono); letter-spacing: .2em; text-transform: uppercase; color: var(--m-gold); margin-bottom: 4px; }
.hint { font: 500 var(--fs-meta) var(--font-mono); color: #b4a68c; }
@keyframes rise { from { opacity: 0; transform: translateY(10px); } }
[data-motion='reduced'] .card { animation: none; }
</style>
