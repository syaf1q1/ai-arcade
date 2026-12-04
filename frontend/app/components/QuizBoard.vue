<script setup lang="ts">
// Quiz Showdown, classic board (the fallback when WebGL is missing, or by choice). The server owns the clock, the answer key and the scores; the correct answer is only
// shown when the server sends the round recap (after the round locks).
const props = defineProps<{ q: ReturnType<typeof useQuiz>; can3d?: boolean }>()
const emit = defineEmits<{ mode3d: [] }>()
const help = useHowTo()
const q = props.q
const { game, busy, error } = q
const { me } = useAuth()
const { play } = useSfx()
const topics = ref<string[]>([])
const topic = ref('Science & Technology')
const left = ref(0)
const picked = ref<number | null>(null)
const resultClosed = ref(false)
const celebrate = ref(false)
let offset = 0
let tick: ReturnType<typeof setInterval> | null = null
const LETTERS = ['A', 'B', 'C', 'D']
const NAMES: Record<string, string> = { player: 'You', rookie: 'Riko (rookie)', professor: 'Dr. Vega', joker: 'Jax (joker)' }
const RIVALS = ['rookie', 'professor', 'joker']

onMounted(async () => {
  try { const t = await api<any>('/api/games/quiz/topics'); topics.value = t.topics; topic.value = t.default } catch { /* default */ }
  window.addEventListener('keydown', onKey)
  tick = setInterval(update, 250)
})
onBeforeUnmount(() => { window.removeEventListener('keydown', onKey); if (tick) clearInterval(tick) })
watch(game, (g) => { if (g?.server_time) offset = Date.parse(g.server_time) - Date.now() })

function update() {
  const g = game.value
  if (!g?.deadline || g.status !== 'answering') { left.value = 0; return }
  left.value = Math.max(0, Math.ceil((Date.parse(g.deadline) - (Date.now() + offset)) / 1000))
  if (left.value === 0 && !busy.value && !g.answered) {
    // the server decides; ask it to close the round (grace period included)
    setTimeout(() => game.value?.status === 'answering' && q.reload(), 2500)
  }
}
watch(left, (n, o) => { if (open.value && n !== o && n > 0 && n <= 5) play('tickUrgent') })
function onKey(e: KeyboardEvent) {
  if ((e.target as HTMLElement)?.closest?.('input, textarea, select')) return
  const i = LETTERS.indexOf(e.key.toUpperCase())
  if (i >= 0 && open.value) choose(i)
}
const open = computed(() => game.value?.status === 'answering' && !game.value?.answered)
function choose(i: number) {
  if (!open.value || busy.value) return
  picked.value = i
  play('select')
  q.answer(game.value.round, i)
}
watch(() => game.value?.round, () => { picked.value = null })
watch(() => game.value?.recap, (r, old) => {
  if (!r || old) return
  if (r.you_were_right) { play('correct'); celebrate.value = true; setTimeout(() => (celebrate.value = false), 1600) }
  else play('wrong')
})
watch(() => game.value?.status, (s, o) => { if (s === 'finished' && o) play('victory') })
watch(error, (e) => e && play('error'))

const ranking = computed(() => Object.entries(game.value?.scores || {}).sort((a: any, b: any) => b[1] - a[1]) as [string, number][])
const myPlace = computed(() => ranking.value.findIndex(([n]) => n === 'player') + 1)
function answerClass(i: number) {
  const r = game.value?.recap
  return {
    picked: (r ? r.your_choice : picked.value) === i,
    right: r && r.correct_choice === i,
    wrong: r && r.your_choice === i && r.correct_choice !== i,
    dimmed: r && r.correct_choice !== i && r.your_choice !== i,
  }
}
function rivalState(name: string) {
  const r = game.value?.recap?.opponents?.[name]
  if (r) return { state: r.right ? 'happy' : 'sad', text: `Picked ${LETTERS[r.choice] ?? '—'} ${r.right ? '✓' : '✗'}`, reason: r.reason }
  if (game.value?.status === 'answering') return { state: 'thinking', text: 'Thinking…', reason: '' }
  return { state: 'idle', text: 'Ready', reason: '' }
}
function start() { resultClosed.value = false; play('reveal'); q.start(topic.value) }
function again() { resultClosed.value = false; picked.value = null; q.clear() }
</script>

<template>
  <GameEnvironment :eyebrow="$t('Game show · Google ADK')" :title="$t('Quiz Showdown')">
    <template #actions>
      <GameButton variant="ghost" @click="help.show()">{{ $t('How to play') }}</GameButton>
      <GameButton variant="ghost" @click="emit('mode3d')">{{ $t('Enter the studio') }}</GameButton>
      <GameButton to="/games/quiz/leaderboard" variant="ghost">{{ $t('Leaderboard') }}</GameButton>
    </template>

    <GameError v-if="error" :message="retryText(error)" class="err" />

    <!-- Entrance -->
    <div v-if="!game" class="entrance">
      <div class="marquee panel raised">
        <div class="host-intro">
          <span class="host-big" aria-hidden="true"><CharacterPortrait id="host" :state="busy ? 'talking' : 'idle'" /></span>
          <div>
            <p class="eyebrow">{{ $t('Live tonight') }}</p>
            <h2 class="show">{{ $t('Brain Battle') }} <span>{{ $t('LIVE') }}</span></h2>
            <p class="dim">{{ $t('“Welcome, contestant! Five rounds, thirty seconds a question, and three rivals who never sleep.”') }}</p>
            <ul class="rules">
              <li><b class="mono">5</b> {{ $t('rounds') }}</li><li><b class="mono">30s</b> {{ $t('per question') }}</li><li><b class="mono">+10</b> {{ $t('per right answer') }}</li><li><b class="mono">A–D</b> {{ $t('keys to answer') }}</li>
            </ul>
          </div>
        </div>
        <fieldset class="topics">
          <legend class="panel-title">{{ $t('Pick a topic') }}</legend>
          <div class="topic-grid">
            <button v-for="t in (topics.length ? topics : [topic])" :key="t" type="button" class="topic" :aria-pressed="topic === t"
                    :disabled="busy" @click="topic = t; play('select')">
              <span class="tdot" aria-hidden="true" />{{ $t(t) }}<span v-if="topic === t" class="sr-only"> {{ $t('(selected)') }}</span>
            </button>
          </div>
        </fieldset>
        <GameButton variant="primary" size="lg" :loading="busy" :sound="null" @click="start">
          {{ busy ? $t('The quizmaster is writing…') : $t('★ Start the show') }}
        </GameButton>
      </div>
      <div class="contestants">
        <h2 class="panel-title">{{ $t('Tonight\'s rivals') }}</h2>
        <article v-for="r in RIVALS" :key="r" class="rival panel">
          <CharacterCard :id="r" />
          <p class="dim small">{{ ({ rookie: $t('Fast fingers, faster guesses.'), professor: $t('Has read everything. Twice.'), joker: $t('Here for the laughs. Sometimes right.') } as any)[r] }}</p>
        </article>
      </div>
    </div>

    <!-- Show -->
    <div v-else class="show-floor">
      <div class="topbar">
        <ol class="rounds" :aria-label="$t('Round {0} of {1}', [(game.round), (game.rounds)])">
          <li v-for="n in game.rounds" :key="n" :class="{ done: n < game.round || game.status === 'finished', now: n === game.round && game.status !== 'finished' }" aria-hidden="true">{{ n }}</li>
        </ol>
        <span class="chip">{{ $t(game.topic) }}</span>
      </div>

      <section class="screen" :class="{ celebrate }" aria-labelledby="qtext">
        <div class="led" aria-hidden="true" />
        <div class="screen-in">
          <div class="host-line">
            <span class="host-face" aria-hidden="true"><CharacterPortrait id="host" :state="game.status === 'answering' ? 'talking' : 'idle'" /></span>
            <p><span class="meta">{{ $t('Lumi · host') }}</span> {{ game.host }}</p>
          </div>
          <div class="qrow">
            <h2 id="qtext" class="question">{{ game.question }}</h2>
            <CountdownTimer v-if="game.status === 'answering'" :left="left" :total="game.answer_seconds || 30" label="seconds" />
          </div>
        </div>
        <div class="confetti" aria-hidden="true"><i v-for="n in 24" :key="n" :style="{ '--n': n }" /></div>
      </section>

      <div class="answers" role="group" :aria-label="$t('Answers')">
        <button v-for="(o, i) in game.options" :key="i" type="button" class="ans" :class="answerClass(i)" :disabled="!open || busy"
                :aria-pressed="(game.recap ? game.recap.your_choice : picked) === i" @click="choose(i)">
          <span class="letter mono">{{ LETTERS[i] }}</span>
          <span class="otext">{{ o }}</span>
          <span class="tag">
            <template v-if="game.recap && game.recap.correct_choice === i">{{ $t('✓ Correct') }}</template>
            <template v-else-if="game.recap && game.recap.your_choice === i">{{ $t('✕ Your answer') }}</template>
            <template v-else-if="!game.recap && picked === i && game.answered">{{ $t('Locked in') }}</template>
            <template v-else-if="!game.recap && picked === i && busy">{{ $t('Sending…') }}</template>
          </span>
        </button>
      </div>

      <div aria-live="polite" class="status-line">
        <p v-if="game.answered && !game.recap" class="msg info"><span aria-hidden="true">🔒</span>{{ $t('Answer locked in. Waiting for the round to close…') }}</p>
        <p v-else-if="open && left === 0" class="msg info"><span aria-hidden="true">⏱</span>{{ $t('Time! The judges are checking the clock…') }}</p>
        <div v-if="game.recap" class="recap" :class="game.recap.you_were_right ? 'good' : 'bad'">
          <b>{{ game.recap.timed_out ? $t('⏱ Time ran out — no points this round.') : game.recap.you_were_right ? $t('★ Correct! +10') : $t('✕ Not this time.') }}</b>
          <GameButton v-if="game.status === 'round_over'" variant="primary" :loading="busy" @click="q.next()">
            {{ busy ? $t('Next question coming…') : $t('Next round →') }}
          </GameButton>
        </div>
      </div>

      <div class="podiums">
        <div class="pod you" :class="{ lead: ranking[0]?.[0] === 'player' }">
          <span class="avatar" aria-hidden="true">{{ me?.username?.slice(0, 1).toUpperCase() || 'Y' }}</span>
          <b>{{ $t('You') }}</b>
          <ScoreDisplay :value="game.scores.player" :label="$t('Points')" />
          <small>{{ game.recap ? (game.recap.you_were_right ? $t('Right ✓') : game.recap.timed_out ? $t('Timed out') : $t('Wrong ✗')) : game.answered ? $t('Locked in') : game.status === 'answering' ? $t('Your turn') : '' }}</small>
          <span class="base" aria-hidden="true" />
        </div>
        <div v-for="r in RIVALS" :key="r" class="pod" :class="[r, { lead: ranking[0]?.[0] === r }]">
          <span class="face" aria-hidden="true"><CharacterPortrait :id="r" :state="rivalState(r).state as any" /></span>
          <b>{{ NAMES[r] }}</b>
          <ScoreDisplay :value="game.scores[r]" :label="$t('Points')" />
          <small>{{ rivalState(r).text }}</small>
          <small v-if="rivalState(r).reason" class="why">“{{ rivalState(r).reason }}”</small>
          <span class="base" aria-hidden="true" />
        </div>
      </div>
      <p class="dim small hint">{{ $t('Keys A–D answer. The server\'s clock decides (2 s grace).') }}</p>
    </div>

    <GameResult :open="game?.status === 'finished' && !resultClosed" :outcome="myPlace === 1 ? 'win' : 'neutral'" :eyebrow="$t('Final scores')"
                :title="myPlace === 1 ? $t('You win the show!') : $t('You finished #{0}', [(myPlace)])" @close="resultClosed = true">
      <ol class="final">
        <li v-for="([name, pts], i) in ranking" :key="name" :class="[`p${i + 1}`, { me: name === 'player' }]">
          <span class="place mono">{{ i + 1 }}</span>
          <span class="fface" aria-hidden="true"><CharacterPortrait v-if="name !== 'player'" :id="name" :state="i === 0 ? 'happy' : 'idle'" /><span v-else class="avatar">{{ me?.username?.slice(0, 1).toUpperCase() || 'Y' }}</span></span>
          <b>{{ NAMES[name] }}</b><span class="mono">{{ $t('{0} pts', [(pts)]) }}</span>
        </li>
      </ol>
      <template #actions>
        <GameButton variant="ghost" @click="resultClosed = true">{{ $t('See the board') }}</GameButton>
        <GameButton to="/games/quiz/leaderboard" variant="secondary">{{ $t('Leaderboard') }}</GameButton>
        <GameButton variant="primary" @click="again">{{ $t('Play again') }}</GameButton>
      </template>
    </GameResult>
  </GameEnvironment>
</template>

<style scoped>
.err { margin-bottom: var(--s4); }
.entrance { display: grid; grid-template-columns: minmax(0, 8fr) minmax(0, 4fr); gap: var(--s5); align-items: start; }
.marquee { display: flex; flex-direction: column; gap: var(--s5); border-color: color-mix(in srgb, var(--accent) 50%, var(--border)); box-shadow: var(--e3), 0 0 60px -30px var(--accent); }
.host-intro { display: flex; gap: var(--s5); align-items: center; }
.host-big { flex: none; width: 160px; height: 190px; border-radius: 20px; overflow: hidden; background: radial-gradient(circle at 50% 30%, #6d28d9, #10091f); border: 2px solid var(--accent-2); box-shadow: 0 0 40px -10px var(--accent-2); }
.host-big :deep(svg) { transform: translateY(14px) scale(1.1); }
.show { font-size: var(--fs-page); margin: var(--s2) 0; }
.show span { color: var(--highlight); text-shadow: 0 0 20px var(--highlight); }
.rules { list-style: none; padding: 0; margin: var(--s3) 0 0; display: flex; flex-wrap: wrap; gap: var(--s2); }
.rules li { padding: 6px 12px; border-radius: 999px; border: 1px solid var(--border); background: var(--bg); font-size: var(--fs-small); }
.rules b { color: var(--accent-2); }
.topics { border: 0; padding: 0; margin: 0; }
.topic-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(180px, 1fr)); gap: var(--s2); }
.topic { display: flex; align-items: center; gap: var(--s2); min-height: 56px; padding: var(--s3); text-align: left; font-weight: 600; color: var(--text); cursor: pointer;
  border-radius: var(--r-md); border: 1px solid var(--border); background: linear-gradient(180deg, var(--elevated), var(--surface)); box-shadow: var(--e3); transition: all var(--t-button) var(--ease); }
.topic:hover:not(:disabled) { transform: translateY(-2px); border-color: var(--accent); }
.topic[aria-pressed='true'] { border-color: var(--accent-2); box-shadow: 0 0 0 1px var(--accent-2) inset, 0 0 24px -8px var(--accent-2); }
.tdot { width: 12px; height: 12px; border-radius: 50%; border: 2px solid var(--accent-2); flex: none; }
.topic[aria-pressed='true'] .tdot { background: var(--accent-2); box-shadow: 0 0 8px var(--accent-2); }
.contestants { display: flex; flex-direction: column; gap: var(--s3); }
.rival { padding: var(--s3); }
.rival p { margin: var(--s2) 0 0; }

.topbar { display: flex; align-items: center; justify-content: space-between; gap: var(--s3); margin-bottom: var(--s4); flex-wrap: wrap; }
.rounds { list-style: none; margin: 0; padding: 0; display: flex; gap: var(--s2); }
.rounds li { width: 40px; height: 40px; display: grid; place-items: center; border-radius: 10px; font: 700 14px var(--font-mono); background: var(--surface); border: 1px solid var(--border); color: var(--muted); }
.rounds .done { background: color-mix(in srgb, var(--accent) 30%, var(--surface)); color: var(--text); }
.rounds .now { border-color: var(--highlight); color: var(--highlight); box-shadow: 0 0 16px -4px var(--highlight); }

.screen { position: relative; border-radius: 20px; overflow: hidden; padding: var(--s5); border: 3px solid var(--accent); background: linear-gradient(135deg, #2a0f52, #0c2b3c); box-shadow: var(--e4), 0 0 80px -30px var(--accent); }
.led { position: absolute; inset: 0; background-image: radial-gradient(circle, rgb(255 255 255 / .06) 1px, transparent 1.5px); background-size: 6px 6px; pointer-events: none; }
.screen-in { position: relative; }
.host-line { display: flex; gap: var(--s3); align-items: center; margin-bottom: var(--s4); }
.host-line p { margin: 0; color: var(--text-2); }
.host-line .meta { display: block; color: var(--accent-2); }
.host-face { flex: none; width: 52px; height: 58px; border-radius: 50%; overflow: hidden; border: 2px solid var(--accent-2); background: #2a0f52; }
.host-face :deep(svg) { transform: translateY(4px) scale(1.2); }
.qrow { display: flex; gap: var(--s5); align-items: center; justify-content: space-between; }
.question { font-size: clamp(1.3rem, 1rem + 1.2vw, 2rem); margin: 0; text-shadow: 0 2px 20px rgb(0 0 0 / .5); }
.confetti { position: absolute; inset: 0; pointer-events: none; display: none; }
.celebrate .confetti { display: block; }
.confetti i { position: absolute; top: -10px; left: calc(var(--n) * 4.1%); width: 8px; height: 14px; border-radius: 2px; background: hsl(calc(var(--n) * 47) 90% 60%); animation: fall 1.4s var(--ease) both; animation-delay: calc(var(--n) * 20ms); }
@keyframes fall { to { transform: translateY(320px) rotate(540deg); opacity: 0; } }
.celebrate { animation: glowq 1.2s ease-out; }
@keyframes glowq { 0% { box-shadow: 0 0 0 4px var(--highlight), 0 0 90px var(--highlight); } }

.answers { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: var(--s3); margin: var(--s4) 0; }
.ans { position: relative; display: flex; align-items: center; gap: var(--s3); min-height: 76px; padding: var(--s3) var(--s4); text-align: left; color: var(--text); font-size: var(--fs-card); font-weight: 600; cursor: pointer;
  border-radius: 14px; border: 2px solid var(--border); background: linear-gradient(180deg, var(--elevated), var(--surface)); box-shadow: var(--e3); transition: all var(--t-button) var(--ease); }
.ans:hover:not(:disabled) { transform: translateY(-3px); border-color: var(--accent-2); box-shadow: var(--e3), 0 0 30px -10px var(--accent-2); }
.ans:active:not(:disabled) { transform: scale(.98); }
.ans:disabled { cursor: default; }
.letter { flex: none; width: 44px; height: 44px; display: grid; place-items: center; border-radius: 10px; font-weight: 800; background: var(--bg); border: 2px solid var(--accent); color: var(--accent-2); }
.otext { flex: 1; }
.tag { font: 700 11px var(--font-mono); letter-spacing: .06em; text-transform: uppercase; }
.ans.picked { border-color: var(--highlight); box-shadow: 0 0 0 1px var(--highlight) inset, 0 0 30px -10px var(--highlight); }
.ans.picked .letter { background: var(--highlight); color: #241a00; border-color: var(--highlight); }
.ans.right { border-color: var(--good); background: linear-gradient(180deg, color-mix(in srgb, var(--good) 35%, var(--elevated)), var(--surface)); animation: pop var(--t-overlay) var(--ease-back); }
.ans.right .letter { background: var(--good); color: #062010; border-color: var(--good); }
.ans.wrong { border-color: var(--bad); background: linear-gradient(180deg, color-mix(in srgb, var(--bad) 30%, var(--elevated)), var(--surface)); }
.ans.dimmed { opacity: .5; }
.status-line { min-height: 52px; }
.recap { display: flex; align-items: center; justify-content: space-between; gap: var(--s3); flex-wrap: wrap; padding: var(--s3) var(--s4); border-radius: var(--r-md); border: 1px solid; animation: rise var(--t-comp) var(--ease); }
.recap.good { border-color: var(--good); background: color-mix(in srgb, var(--good) 12%, transparent); }
.recap.bad { border-color: var(--bad); background: color-mix(in srgb, var(--bad) 10%, transparent); }

.podiums { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: var(--s3); margin-top: var(--s5); align-items: end; }
.pod { position: relative; display: flex; flex-direction: column; align-items: center; gap: 4px; padding: var(--s3) var(--s2) var(--s5); text-align: center; border-radius: 14px 14px 0 0;
  background: linear-gradient(180deg, color-mix(in srgb, var(--surface) 70%, transparent), var(--surface)); border: 1px solid var(--border); border-bottom: 0; }
.pod small { font-size: var(--fs-meta); color: var(--text-2); }
.pod .why { font-style: italic; max-width: 26ch; }
.face, .avatar { width: 72px; height: 80px; border-radius: 50%; overflow: hidden; background: radial-gradient(circle at 50% 30%, #3b1670, #10091f); border: 2px solid var(--accent); }
.face :deep(svg) { transform: translateY(6px) scale(1.15); }
.avatar { display: grid; place-items: center; font: 800 1.8rem var(--font-display); color: #fff; background: linear-gradient(135deg, var(--accent), var(--accent-2)); }
.base { position: absolute; left: -1px; right: -1px; bottom: 0; height: 10px; background: var(--accent); box-shadow: 0 0 20px var(--accent); }
.you .base { background: var(--highlight); box-shadow: 0 0 20px var(--highlight); }
.rookie .face { border-color: #22d3ee; } .professor .face { border-color: #facc15; } .joker .face { border-color: #f472b6; }
.lead { border-color: var(--highlight); }
.hint { text-align: center; margin-top: var(--s3); }

.final { list-style: none; margin: var(--s4) 0 0; padding: 0; display: flex; flex-direction: column; gap: var(--s2); text-align: left; }
.final li { display: flex; align-items: center; gap: var(--s3); padding: var(--s2) var(--s3); border-radius: var(--r-md); background: var(--bg); border: 1px solid var(--border); }
.final li b { flex: 1; }
.final .p1 { border-color: var(--highlight); background: color-mix(in srgb, var(--highlight) 10%, var(--bg)); }
.final .me { box-shadow: 0 0 0 1px var(--accent) inset; }
.place { width: 30px; height: 30px; display: grid; place-items: center; border-radius: 50%; background: var(--elevated); font-weight: 800; }
.p1 .place { background: var(--highlight); color: #241a00; }
.fface { width: 44px; height: 48px; border-radius: 50%; overflow: hidden; }
.fface :deep(svg) { transform: translateY(4px) scale(1.2); }
.fface .avatar { width: 44px; height: 48px; font-size: 1.1rem; border: 0; }

@media (max-width: 980px) { .entrance { grid-template-columns: 1fr; } }
@media (max-width: 720px) {
  .answers { grid-template-columns: 1fr; }
  .podiums { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .host-intro { flex-direction: column; text-align: center; }
  .qrow { flex-direction: column-reverse; align-items: flex-start; }
  .ans { min-height: 64px; font-size: var(--fs-body); }
}
</style>
