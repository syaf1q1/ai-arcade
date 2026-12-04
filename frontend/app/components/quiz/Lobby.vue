<script setup lang="ts">
// Topic selection: one illuminated card per topic the server offers (GET /topics). Nothing here changes the rules.
import { topicArt } from '~/game/quiz/cast'
defineProps<{ topics: string[]; busy: boolean; error: string }>()
const emit = defineEmits<{ start: [] }>()
const topic = defineModel<string>({ required: true })
const art = computed(() => topicArt(topic.value))
const grid = ref<HTMLElement | null>(null)
onMounted(() => grid.value?.querySelector<HTMLButtonElement>('[aria-pressed="true"]')?.focus())
</script>

<template>
  <section class="lobby" aria-labelledby="lobby-h">
    <div class="head">
      <p class="kick">{{ $t('Tonight on Brain Battle LIVE') }}</p>
      <h2 id="lobby-h">{{ $t('Pick a category') }}</h2>
    </div>
    <div ref="grid" class="grid" role="group" :aria-label="$t('Quiz categories')">
      <button v-for="t in topics" :key="t" type="button" class="card" :aria-pressed="topic === t" :disabled="busy"
              :style="{ '--a': topicArt(t).accent, '--b': topicArt(t).accent2 }" @click="topic = t">
        <svg viewBox="0 0 24 24" aria-hidden="true"><path :d="topicArt(t).icon" /></svg>
        <span class="name">{{ $t(t) }}</span>
        <span v-if="topic === t" class="sel">{{ $t('Selected') }}</span>
      </button>
    </div>
    <p class="blurb" :style="{ '--a': art.accent }"><b>{{ $t(topic) }}</b> — {{ $t(art.blurb) }}</p>
    <ul class="rules">
      <li><b>5</b> {{ $t('rounds') }}</li><li><b>30s</b> {{ $t('per question') }}</li><li><b>+10</b> {{ $t('per right answer') }}</li><li><b>A–D</b> {{ $t('or') }} <b>1–4</b> {{ $t('keys') }}</li>
    </ul>
    <p v-if="error" class="err" role="alert">{{ error }}</p>
    <button type="button" class="go" :disabled="busy || !topic" @click="emit('start')">
      <span v-if="busy" class="spin" aria-hidden="true" />{{ busy ? $t('Getting ready…') : $t('START THE SHOW') }}
    </button>
  </section>
</template>

<style scoped>
.lobby { position: absolute; left: 50%; top: 52%; transform: translate(-50%, -50%); width: min(880px, 94vw); max-height: 88%; overflow-y: auto; z-index: 10;
  background: linear-gradient(180deg, rgb(33 20 59 / .92), rgb(16 9 31 / .94)); border: 2px solid rgb(168 85 247 / .7); border-radius: 22px; padding: 20px 22px;
  box-shadow: 0 0 0 1px rgb(34 211 238 / .25) inset, 0 20px 60px rgb(0 0 0 / .5), 0 0 60px -20px #a855f7; color: var(--qs-text); display: flex; flex-direction: column; gap: 12px; }
.kick { margin: 0; font: 800 12px var(--font-mono); letter-spacing: .22em; text-transform: uppercase; color: var(--qs-cyan); }
h2 { margin: 0; font: 900 clamp(1.5rem, 1rem + 2vw, 2.2rem) var(--font-display); letter-spacing: .02em; }
.grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(150px, 1fr)); gap: 10px; }
.card { position: relative; display: flex; flex-direction: column; align-items: center; gap: 8px; padding: 16px 10px; min-height: 120px; border-radius: 16px; cursor: pointer;
  border: 2px solid color-mix(in srgb, var(--a) 45%, transparent); color: var(--qs-text); font: 800 15px var(--font-ui); text-align: center;
  background: radial-gradient(circle at 50% 0%, color-mix(in srgb, var(--a) 30%, transparent), transparent 70%), #1a1033; transition: transform .18s, box-shadow .18s, border-color .18s; }
.card svg { width: 44px; height: 44px; fill: none; stroke: var(--a); stroke-width: 1.6; stroke-linecap: round; stroke-linejoin: round; filter: drop-shadow(0 0 6px var(--a)); }
.card:hover:not(:disabled) { transform: translateY(-3px); box-shadow: 0 8px 24px -8px var(--a); }
.card[aria-pressed='true'] { border-color: var(--a); box-shadow: 0 0 0 2px var(--b) inset, 0 0 26px -4px var(--a); }
.sel { position: absolute; top: 6px; right: 8px; font: 800 10px var(--font-mono); letter-spacing: .12em; text-transform: uppercase; color: #10091f; background: var(--a); border-radius: 999px; padding: 2px 7px; }
.card:focus-visible, .go:focus-visible { outline: 3px solid var(--qs-cyan); outline-offset: 3px; }
.blurb { margin: 0; padding: 8px 12px; border-left: 4px solid var(--a); background: rgb(255 255 255 / .04); border-radius: 8px; }
.rules { display: flex; flex-wrap: wrap; gap: 8px; list-style: none; margin: 0; padding: 0; font-size: 13px; color: #cbd5e1; }
.rules li { background: rgb(255 255 255 / .06); border-radius: 999px; padding: 4px 12px; }
.rules b { color: var(--qs-gold); font-family: var(--font-mono); }
.err { margin: 0; padding: 8px 12px; border-radius: 10px; background: rgb(239 68 68 / .15); border: 1px solid #ef4444; color: #fecaca; }
.go { align-self: center; font: 900 1.25rem var(--font-display); letter-spacing: .08em; color: #10091f; border: 0; border-radius: 16px; padding: 14px 40px; cursor: pointer;
  background: linear-gradient(180deg, #fde68a, #facc15 50%, #eab308); box-shadow: 0 6px 0 #a16207, 0 0 30px -4px #facc15; display: inline-flex; gap: 10px; align-items: center; }
.go:hover:not(:disabled) { transform: translateY(-1px); }
.go:active:not(:disabled) { transform: translateY(3px); box-shadow: 0 3px 0 #a16207; }
.go:disabled { opacity: .6; cursor: not-allowed; }
.spin { width: 16px; height: 16px; border-radius: 50%; border: 3px solid #10091f; border-top-color: transparent; animation: spin 1s linear infinite; }
@keyframes spin { to { transform: rotate(360deg); } }
@media (prefers-reduced-motion: reduce) { .card, .go { transition: none; } }
</style>
