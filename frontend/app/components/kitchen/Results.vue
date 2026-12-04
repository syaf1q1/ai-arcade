<script setup lang="ts">
// The final result screen. Score, outcome, attempts and redos are the server's; nothing is computed here
// except how they are displayed.
const props = defineProps<{ order: any }>()
const emit = defineEmits<{ recipe: []; again: [] }>()
const o = computed(() => props.order)
const served = computed(() => o.value?.status === 'served')
const score = computed(() => served.value ? o.value.dish?.verdict?.score : undefined)
const lastTry = computed(() => [...(o.value?.attempts || [])].reverse()[0])
const redos = computed(() => Math.max(0, (o.value?.attempt || 1) - 1))
const STATUS: Record<string, string> = { served: 'Served', refused: 'Refused', failed: 'Not finished' }
const root = ref<HTMLElement | null>(null)
onMounted(() => root.value?.querySelector<HTMLButtonElement>('.row button')?.focus())
</script>

<template>
  <section ref="root" class="results" :class="o.status" role="dialog" aria-modal="true" aria-labelledby="res-h">
    <div class="card">
      <p class="tag">{{ served ? $t('Order complete') : $t('Order closed') }}</p>
      <h2 id="res-h">{{ served ? o.dish?.recipe?.title : $t(STATUS[o.status] || o.status) }}</h2>
      <div class="score" :aria-label="score !== undefined ? $t('Score {0} out of 10', [(score)]) : $t('No score')">
        <b>{{ score ?? '—' }}</b><span>/10</span>
      </div>
      <p v-if="served && o.dish?.verdict?.comment" class="quote">“{{ o.dish.verdict.comment }}” <span class="who">{{ $t('— Judge Kai') }}</span></p>
      <p v-else-if="!served" class="why">{{ o.reason }}</p>

      <dl class="facts">
        <div><dt>{{ $t('Status') }}</dt><dd :class="o.status">{{ $t(STATUS[o.status] || o.status) }}</dd></div>
        <div><dt>{{ $t('Attempts') }}</dt><dd>{{ o.attempt || 0 }} / {{ o.max_attempts }}</dd></div>
        <div><dt>{{ $t('Redos') }}</dt><dd>{{ redos }} / {{ (o.max_attempts || 3) - 1 }}</dd></div>
        <div v-if="served"><dt>{{ $t('Nutrition') }}</dt><dd>{{ $t('{0} kcal / serving', [(o.dish?.nutrition?.calories_per_serving)]) }}</dd></div>
        <div v-else-if="lastTry?.safe && lastTry?.score"><dt>{{ $t('Last score') }}</dt><dd>{{ $t('{0}/10 (pass mark {1})', [(lastTry.score), (o.pass_score)]) }}</dd></div>
      </dl>

      <ol v-if="o.attempts?.length" class="tries">
        <li v-for="a in o.attempts" :key="a.attempt" :class="{ bad: !a.safe || a.score < o.pass_score }">
          {{ $t('Attempt {0} ·', [(a.attempt)]) }}
          <template v-if="a.safe">{{ a.score }}/10 {{ a.score >= o.pass_score ? '✓' : $t('✕ below {0}', [(o.pass_score)]) }}<span v-if="a.improvement && a.improvement !== 'none' && a.score < o.pass_score"> {{ $t('— needs better {0}', [(a.improvement)]) }}</span></template>
          <template v-else>{{ $t('✕ stopped by the safety check') }}</template>
        </li>
      </ol>

      <div class="row">
        <button v-if="served" type="button" class="btn ghost" @click="emit('recipe')">{{ $t('View recipe') }}</button>
        <button type="button" class="btn" @click="emit('again')">{{ $t('Play again') }}</button>
        <NuxtLink to="/games/kitchen/leaderboard" class="btn ghost">{{ $t('Leaderboard') }}</NuxtLink>
        <NuxtLink to="/" class="btn ghost">{{ $t('Return to arcade') }}</NuxtLink>
      </div>
      <p class="dim"><span aria-hidden="true">ⓘ</span> {{ $t('A fun simulation, not medical or food-safety advice.') }}</p>
    </div>
  </section>
</template>

<style scoped>
.results { position: absolute; inset: 0; z-index: 26; display: grid; place-items: center; padding: 16px; background: rgb(56 37 27 / .5); }
.card { width: min(560px, 100%); max-height: 100%; overflow-y: auto; background: var(--fw-paper); color: var(--fw-ink); border-radius: 20px; padding: 22px; text-align: center; border: 4px solid var(--fw-green); box-shadow: 0 20px 60px rgb(0 0 0 / .35); animation: pop .45s var(--ease-back, ease) both; display: flex; flex-direction: column; gap: 10px; }
.refused .card, .failed .card { border-color: var(--fw-red); }
@keyframes pop { from { transform: scale(.85); opacity: 0; } }
.tag { margin: 0; font: 800 11px var(--font-mono); letter-spacing: .2em; text-transform: uppercase; color: var(--fw-red); }
h2 { margin: 0; font: 800 1.6rem var(--font-display); }
.score { font-family: var(--font-display); color: var(--fw-brown); }
.score b { font-size: 4rem; line-height: 1; color: var(--fw-green); }
.refused .score b, .failed .score b { color: #b9a58f; }
.score span { font-size: 1.4rem; font-weight: 800; }
.quote { margin: 0; font-style: italic; }
.who { font-style: normal; color: #8a7461; font-size: 13px; }
.why { margin: 0; padding: 8px 12px; border-radius: 10px; background: #ffe3e0; color: #7f1d1d; font-weight: 600; }
.facts { display: grid; grid-template-columns: repeat(auto-fit, minmax(110px, 1fr)); gap: 8px; margin: 0; }
.facts div { background: #fff; border-radius: 10px; padding: 6px 8px; border: 1px solid #ecdcc3; }
dt { font: 700 11px var(--font-mono); text-transform: uppercase; letter-spacing: .1em; color: #8a7461; }
dd { margin: 2px 0 0; font-weight: 800; }
dd.served { color: #3d8a1f; } dd.refused, dd.failed { color: #c62828; }
.tries { list-style: none; margin: 0; padding: 0; font-size: 13px; display: flex; flex-direction: column; gap: 4px; }
.tries li { background: #eaf6e3; border-radius: 8px; padding: 4px 8px; }
.tries li.bad { background: #ffe9e6; }
.row { display: flex; gap: 8px; justify-content: center; flex-wrap: wrap; }
.btn { font: 800 14px var(--font-ui); border: 0; border-radius: 12px; padding: 0 16px; min-height: 44px; background: var(--fw-red); color: #fff; cursor: pointer; display: inline-flex; align-items: center; text-decoration: none; box-shadow: 0 4px 0 #b53a37; }
.btn.ghost { background: #fff; color: var(--fw-ink); border: 2px solid #d8c3a3; box-shadow: none; }
.btn:focus-visible { outline: 3px solid var(--fw-teal); outline-offset: 2px; }
.dim { margin: 0; color: #6d5a4b; font-size: 12px; }
</style>
