<script setup lang="ts">
// Final results. Scores are the server's final scores. Places are only sorted for display: contestants with
// the same score share a place, and a shared top score is shown as a tie (no invented winner).
import { LETTERS, WHO, type RoundRecord, type Who } from '~/game/quiz/cast'
const props = defineProps<{ scores: Record<Who, number>; names: Record<Who, string>; history: RoundRecord[]; rounds: number }>()
const emit = defineEmits<{ again: [] }>()
const top = computed(() => Math.max(...WHO.map((w) => props.scores[w] ?? 0)))
const winners = computed(() => WHO.filter((w) => props.scores[w] === top.value))
const ranking = computed(() => [...WHO].sort((a, b) => props.scores[b] - props.scores[a])
  .map((w) => ({ w, place: 1 + WHO.filter((x) => props.scores[x] > props.scores[w]).length })))
const myPlace = computed(() => ranking.value.find((r) => r.w === 'player')!.place)
const won = computed(() => winners.value.includes('player') && winners.value.length === 1)
const tied = computed(() => winners.value.length > 1)
const correct = computed(() => props.history.filter((h) => h.right).length)
const unanswered = computed(() => props.history.filter((h) => h.timed_out).length)
const wrong = computed(() => props.history.length - correct.value - unanswered.value)
const ord = (n: number) => tr(['1st', '2nd', '3rd', '4th'][n - 1]!)
const headline = computed(() => won.value ? tr('YOU ARE THE CHAMPION!')
  : tied.value ? tr(winners.value.includes('player') ? 'A TIE AT THE TOP — YOU SHARE THE TITLE!' : 'A TIE AT THE TOP!')
  : tr('{0} WINS THE SHOW', [props.names[winners.value[0]!]!]))
const root = ref<HTMLElement | null>(null)
onMounted(() => root.value?.querySelector<HTMLButtonElement>('.row button')?.focus())
</script>

<template>
  <section ref="root" class="res" role="dialog" aria-modal="true" aria-labelledby="res-h">
    <div class="card" :class="{ won }">
      <p class="kick">{{ $t('Final results') }}</p>
      <h2 id="res-h">{{ headline }}</h2>
      <p class="sub">{{ won ? $t('{0} points — the trophy is yours.', [(scores.player)]) : $t('You finished {0}{1} with {2} points. {3}', [(ord(myPlace)), (ranking.filter((r) => r.place === myPlace).length > 1 ? ' (shared)' : ''), (scores.player), (tied && winners.includes('player') ? '' : 'Try again for the trophy!')]) }}</p>

      <ol class="rank">
        <li v-for="r in ranking" :key="r.w" :class="{ me: r.w === 'player', top: r.place === 1 }">
          <span class="pl">{{ ord(r.place) }}</span><b>{{ names[r.w] }}</b><span class="pts">{{ scores[r.w] }}</span>
        </li>
      </ol>

      <dl class="facts">
        <div><dt>{{ $t('Your total') }}</dt><dd>{{ scores.player }} / {{ rounds * 10 }}</dd></div>
        <div><dt>{{ $t('Correct') }}</dt><dd class="g">{{ correct }}</dd></div>
        <div><dt>{{ $t('Incorrect') }}</dt><dd class="r">{{ wrong }}</dd></div>
        <div><dt>{{ $t('Unanswered') }}</dt><dd class="a">{{ unanswered }}</dd></div>
      </dl>
      <p v-if="history.length < rounds" class="dim">{{ $t('Round details were seen for {0} of {1} rounds on this device (the page was reloaded during the show). The total above is the server\'s.', [(history.length), (rounds)]) }}</p>

      <ol v-if="history.length" class="rounds">
        <li v-for="h in history" :key="h.round" :class="h.right ? 'ok' : h.timed_out ? 'to' : 'no'">
          <span class="n">R{{ h.round }}</span>
          <span class="q">{{ h.question }}</span>
          <span class="a">{{ $t('{0} · answer {1} — {2}', [(h.right ? '✓' : h.timed_out ? $t('Time up') : `✕ ${LETTERS[h.your_choice ?? 0]}`), (LETTERS[h.correct_choice]), (h.answer)]) }}</span>
        </li>
      </ol>

      <div class="row">
        <button type="button" class="btn" @click="emit('again')">{{ $t('Play again') }}</button>
        <NuxtLink to="/games/quiz/leaderboard" class="btn ghost">{{ $t('View leaderboard') }}</NuxtLink>
        <NuxtLink to="/" class="btn ghost">{{ $t('Return to arcade') }}</NuxtLink>
      </div>
    </div>
  </section>
</template>

<style scoped>
.res { position: absolute; inset: 0; z-index: 25; display: grid; place-items: center; padding: 14px; background: rgb(16 9 31 / .55); }
.card { width: min(620px, 100%); max-height: 100%; overflow-y: auto; background: linear-gradient(180deg, #21143b, #10091f); color: var(--qs-text); border: 2px solid #a855f7; border-radius: 22px; padding: 20px; display: flex; flex-direction: column; gap: 10px; box-shadow: 0 20px 70px rgb(0 0 0 / .6); animation: pop .5s ease both; }
.card.won { border-color: var(--qs-gold); box-shadow: 0 0 60px -10px var(--qs-gold); }
@keyframes pop { from { transform: scale(.9); opacity: 0; } }
.kick { margin: 0; font: 800 12px var(--font-mono); letter-spacing: .22em; text-transform: uppercase; color: var(--qs-cyan); text-align: center; }
h2 { margin: 0; text-align: center; font: 900 clamp(1.3rem, 1rem + 1.6vw, 2rem) var(--font-display); color: var(--qs-gold); }
.sub { margin: 0; text-align: center; color: #cbd5e1; }
.rank { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 6px; }
.rank li { display: grid; grid-template-columns: 52px 1fr auto; align-items: center; gap: 8px; padding: 8px 12px; border-radius: 12px; background: rgb(255 255 255 / .05); }
.rank li.top { background: rgb(250 204 21 / .14); border: 1px solid rgb(250 204 21 / .5); }
.rank li.me b::after { content: ' (you)'; color: var(--qs-cyan); font-weight: 600; }
.pl { font: 900 14px var(--font-mono); color: var(--qs-gold); }
.pts { font: 900 20px var(--font-mono); font-variant-numeric: tabular-nums; }
.facts { display: grid; grid-template-columns: repeat(4, 1fr); gap: 6px; margin: 0; }
.facts div { background: rgb(255 255 255 / .05); border-radius: 10px; padding: 6px 8px; text-align: center; }
dt { font: 700 10px var(--font-mono); text-transform: uppercase; letter-spacing: .1em; color: #94a3b8; }
dd { margin: 2px 0 0; font: 900 18px var(--font-mono); }
dd.g { color: #22c55e; } dd.r { color: #ef4444; } dd.a { color: #f59e0b; }
.dim { margin: 0; font-size: 12px; color: #94a3b8; }
.rounds { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 4px; font-size: 13px; }
.rounds li { display: grid; grid-template-columns: 34px 1fr; gap: 2px 8px; padding: 6px 10px; border-radius: 10px; border-left: 4px solid #22c55e; background: rgb(255 255 255 / .04); }
.rounds li.no { border-color: #ef4444; } .rounds li.to { border-color: #f59e0b; }
.rounds .n { grid-row: span 2; font: 900 13px var(--font-mono); color: var(--qs-cyan); }
.rounds .a { color: #cbd5e1; font-size: 12px; }
.row { display: flex; gap: 8px; justify-content: center; flex-wrap: wrap; }
.btn { font: 800 14px var(--font-ui); border: 0; border-radius: 12px; padding: 0 18px; min-height: 46px; background: #a855f7; color: #fff; cursor: pointer; display: inline-flex; align-items: center; text-decoration: none; box-shadow: 0 4px 0 #6b21a8; }
.btn.ghost { background: transparent; border: 2px solid rgb(34 211 238 / .6); box-shadow: none; color: var(--qs-text); }
.btn:focus-visible { outline: 3px solid var(--qs-cyan); outline-offset: 2px; }
@media (max-width: 520px) { .facts { grid-template-columns: repeat(2, 1fr); } }
@media (prefers-reduced-motion: reduce) { .card { animation: none; } }
</style>
