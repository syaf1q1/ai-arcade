<script setup lang="ts">
// Quiz Showdown studio. A renderer draws the show — the 2D cartoon stage (game/quiz/stage2d.ts, default) or the
// 3D studio (game/quiz/engine.ts) — and this component runs the show's state machine for both.
// The server owns everything that matters: the question, the clock (deadline + server_time), the answer key,
// the rivals' picks and every score. The correct answer is only shown after the server's round recap arrives,
// and the rivals' picks only then too. Host announcements are fixed lines (no extra model calls); the
// per-question host line is the one the server's ADK host agent wrote.
import type { ShowStage } from '~/game/quiz/stage'
import type { QuizAudio, Cue } from '~/game/quiz/audio'
import { HOST, LETTERS, LINES, NAMES, QUIPS, RIVALS, TAGLINES, WHO, type RoundRecord, type Who } from '~/game/quiz/cast'

const props = defineProps<{ q: ReturnType<typeof useQuiz>; flat?: boolean; can3d?: boolean }>()
const emit = defineEmits<{ classic: []; view: [v: '2d' | '3d']; noart: [] }>()
const q = props.q
const { game, busy, error } = q
const qs = useQuizSettings()
const { settings: arcade, reducedMotion } = useSettings()
const { claimMusic } = useSfx()
const releaseMusic = claimMusic()   // this screen plays its own music and background sounds
const { me } = useAuth()

type Local = 'loading' | 'opening' | 'lobby' | 'introducing' | 'starting' | 'play' | 'final' | 'error'
const DEFAULT_TOPICS = ['Science & Technology', 'Malaysian Geography', 'General Knowledge', 'Sports Basics', 'Computer Science']

const canvas = ref<HTMLCanvasElement | null>(null)
const stageEl = ref<HTMLDivElement | null>(null)
let engine: ShowStage | null = null
let audio: QuizAudio | null = null
const ready = ref(false)
const local = ref<Local>('loading')
const introStep = ref('')
const topics = ref<string[]>(DEFAULT_TOPICS)
const topic = ref(DEFAULT_TOPICS[0]!)
const lobbyError = ref('')
const subtitle = ref<{ who: string; text: string } | null>(null)
const announce = ref('')
const toast = ref('')
const failed = ref('')
const paused = ref(false)
const picked = ref<number | null>(null)
const submitting = ref(false)
const showCorrect = ref(false)
const reveal = ref<'none' | 'suspense' | 'scoring' | 'shown'>('none')
const roundBanner = ref(false)
const left = ref(30)
const showResults = ref(false)
const history = ref<RoundRecord[]>([])
const top = ref(64)
let offset = 0
let currentRound = 0
let revealedRound = 0
let sawAnswering = 0
let prevScores: Record<Who, number> | null = null
let warned10 = 0
let zeroAt = 0
let reloads = 0
let tick: ReturnType<typeof setInterval> | null = null
let subTimer = 0, toastTimer = 0, bannerTimer = 0, hostTimer = 0

const names = computed<Record<Who, string>>(() => ({ player: me.value?.username || 'You', ...NAMES }))
const g = computed<any>(() => game.value)
const answering = computed(() => g.value?.status === 'answering')
const canAnswer = computed(() => local.value === 'play' && answering.value && !g.value?.answered && picked.value === null && !submitting.value && left.value > 0 && !paused.value)
const recap = computed<any>(() => g.value?.recap || null)
const finished = computed(() => g.value?.status === 'finished')

// ── the state machine, as named in the design brief ──
const STATE = computed(() => {
  switch (local.value) {
    case 'loading': case 'opening': return 'INTRO'
    case 'lobby': return 'TOPIC_SELECTION'
    case 'introducing': return 'CONTESTANT_INTRODUCTION'
    case 'starting': return 'QUESTION_LOADING'
    case 'final': return 'FINAL_RESULTS'
    case 'error': return 'ERROR'
  }
  if (!g.value) return 'QUESTION_LOADING'
  if (busy.value && !submitting.value) return 'QUESTION_LOADING'
  if (answering.value) {
    if (submitting.value) return 'ANSWER_SUBMITTING'
    if (g.value.answered) return 'ANSWER_LOCKED'
    if (left.value <= 0) return 'WAITING_FOR_RESULT'
    return roundBanner.value ? 'ROUND_INTRODUCTION' : 'ANSWERING'
  }
  if (recap.value) return reveal.value === 'suspense' ? 'ANSWER_REVEAL' : reveal.value === 'scoring' ? 'SCORE_UPDATE' : 'ROUND_COMPLETE'
  return 'WAITING_FOR_RESULT'
})

// ── boot ──
onMounted(async () => {
  top.value = Math.round(document.querySelector('header')?.getBoundingClientRect().bottom || 64)
  window.addEventListener('keydown', onKey)
  api<any>('/api/games/quiz/topics').then((t) => { if (t?.topics?.length) { topics.value = t.topics; if (!t.topics.includes(topic.value)) topic.value = t.default || t.topics[0] } }).catch(() => {})
  await boot()
  tick = setInterval(update, 200)
})
onBeforeUnmount(() => {
  releaseMusic()
  window.removeEventListener('keydown', onKey)
  if (tick) clearInterval(tick)
  for (const t of [subTimer, toastTimer, bannerTimer, hostTimer]) clearTimeout(t)
  engine?.dispose(); engine = null
  audio?.dispose(); audio = null
})

async function boot() {
  local.value = 'loading'
  await nextTick()
  try {
    const { QuizAudio } = await import('~/game/quiz/audio')
    if (props.flat) {
      const { QuizStage2D } = await import('~/game/quiz/stage2d')
      engine = new QuizStage2D(stageEl.value!, { reducedMotion: reducedMotion.value })
    } else {
      const { QuizEngine } = await import('~/game/quiz/engine')
      engine = new QuizEngine(canvas.value!, { quality: qs.value.quality, reducedMotion: reducedMotion.value })
    }
    engine.on('intro', onIntro)
    engine.on('sound', (c) => sfx(c as Cue))
    await engine.init(names.value)
    audio = new QuizAudio()
    audio.setVolumes(volumes()); audio.setMusic(arcade.value.music); audio.setEnabled(arcade.value.sound)
    ready.value = true
  } catch (e: any) {
    if (props.flat) { console.warn('[quiz] 2D stage art not available', e); engine?.dispose(); engine = null; emit('noart'); return }
    failed.value = e?.message || tr('The 3D studio could not start on this device.')
    local.value = 'error'
    return
  }
  if (g.value) {                                    // a show already running on the server (page refresh)
    loadHistory()
    local.value = 'play'
    flash(tr('Welcome back — your show is still on air.'))
    onGame()
    return
  }
  await help.whenClosed()                           // a first-time player reads the guide before the opening
  if (qs.value.intro && !reducedMotion.value) { local.value = 'opening'; engine.playOpening() }
  else enterLobby()
}
watch(() => me.value?.username, (n) => n && engine?.newShow({ player: n }))

function onIntro(phase: string, who?: string) {
  introStep.value = phase
  if (phase === 'host') say(HOST, LINES.hostHello)
  else if (phase === 'welcome') say(HOST, LINES.welcome, 7000)
  else if (who && (WHO as string[]).includes(who)) say(HOST, who === 'player' ? `${names.value.player}! ${tr(TAGLINES.player)}` : TAGLINES[who as Who])
  else if (phase === 'title') sfx('sting')
  if (phase !== 'done') return
  if (local.value === 'opening') enterLobby()
  else if (local.value === 'introducing') begin()
}
function skipCinematic() { if (local.value === 'opening' || local.value === 'introducing') engine?.skip() }
function enterLobby() {
  local.value = 'lobby'
  subtitle.value = null
  engine?.setScreen('QUIZ SHOWDOWN', 'BRAIN BATTLE LIVE', tr('PICK A CATEGORY'))
  audio?.setCrowd(0.6)
}

// ── starting a show ──
function startShow() {
  if (local.value !== 'lobby' || busy.value) return
  lobbyError.value = ''
  sfx('select')
  if (qs.value.intro && !reducedMotion.value && engine) { local.value = 'introducing'; engine.introduceContestants() }
  else begin()
}
/** The question is only requested after the introductions, so no answering time is spent on cinematics. */
async function begin() {
  if (local.value !== 'introducing' && local.value !== 'lobby') return
  local.value = 'starting'
  history.value = []
  currentRound = 0; revealedRound = 0; sawAnswering = 0; prevScores = null
  engine?.setScreen('QUIZ SHOWDOWN', tr(topic.value).toUpperCase(), tr('WRITING ROUND 1…'))
  say(HOST, LINES.writing, 60000)
  await q.start(topic.value)
  if (error.value || !g.value) {
    lobbyError.value = retryText(error.value) || 'The show could not start. Please try again.'
    sfx('error')
    enterLobby()
    return
  }
  local.value = 'play'
  onGame()
}

// ── following the server ──
watch(() => g.value && `${g.value.id}:${g.value.round}:${g.value.status}:${g.value.answered}:${!!g.value.recap}`, () => onGame())
watch(() => g.value?.server_time, (t) => { if (t) offset = Date.parse(t) - Date.now() })

function onGame() {
  const s = g.value
  if (!s || !engine || local.value !== 'play') return
  if (s.server_time) offset = Date.parse(s.server_time) - Date.now()
  if (s.round !== currentRound) newRound(s)
  if (s.answered && !s.recap) engine.setPodium('player', { state: 'locked' })
  if (s.recap && revealedRound !== s.round) { revealedRound = s.round; runReveal(s, sawAnswering === s.round) }
}
function newRound(s: any) {
  currentRound = s.round
  picked.value = null; submitting.value = false; showCorrect.value = false; reveal.value = 'none'
  warned10 = 0; zeroAt = 0; reloads = 0
  prevScores = { ...s.scores }
  engine!.resetRound()
  for (const w of WHO) engine!.setPodium(w, { score: s.scores[w] })
  engine!.setScreen(tr('ROUND {0} OF {1}', [s.round, s.rounds]), tr(s.topic).toUpperCase(), s.status === 'answering' ? tr('ANSWER NOW') : '')
  if (s.status !== 'answering') return
  sawAnswering = s.round
  engine!.thinking(true)
  for (const w of WHO) engine!.setPodium(w, { state: 'thinking' })
  audio?.setCrowd(0)
  sfx('round')
  roundBanner.value = true
  clearTimeout(bannerTimer); bannerTimer = window.setTimeout(() => (roundBanner.value = false), 1600)
  say(HOST, LINES.round(s.round, s.rounds), 3000)
  clearTimeout(hostTimer)
  if (s.host) hostTimer = window.setTimeout(() => { if (answering.value && currentRound === s.round) say(HOST, s.host, 6000) }, 3000)
  announce.value = `${tr('Round {0} of {1}', [s.round, s.rounds])}. ${s.question}`
}
async function runReveal(s: any, animated: boolean) {
  const r = s.recap
  const results = {
    player: r.timed_out ? 'timeout' : r.you_were_right ? 'correct' : 'wrong',
    rookie: r.opponents.rookie.right ? 'correct' : 'wrong',
    professor: r.opponents.professor.right ? 'correct' : 'wrong',
    joker: r.opponents.joker.right ? 'correct' : 'wrong',
  } as Record<Who, 'correct' | 'wrong' | 'timeout'>
  const showAnswer = () => {
    showCorrect.value = true
    reveal.value = 'scoring'
    sfx(results.player === 'correct' ? 'correct' : results.player === 'timeout' ? 'timeup' : 'wrong')
    engine?.setScreen(tr('ROUND {0} OF {1}', [s.round, s.rounds]), tr('ANSWER {0}', [LETTERS[r.correct_choice]!]), tr(results.player === 'correct' ? 'CORRECT!' : results.player === 'timeout' ? 'TIME UP' : 'INCORRECT'))
  }
  if (animated && engine) {
    reveal.value = 'suspense'
    say(HOST, r.timed_out ? LINES.timeUp : LINES.locked, 3000)
    await engine.reveal(results, s.scores, showAnswer)
  } else {
    showAnswer()
    engine?.thinking(false)
    for (const w of WHO) engine?.setPodium(w, { state: results[w], score: s.scores[w] })
  }
  reveal.value = 'shown'
  const right = WHO.filter((w) => results[w] === 'correct').length
  say(HOST, LINES.after(right, results.player === 'correct'), 5000)
  audio?.setCrowd(0.6)
  record(s)
  announce.value = `${tr(results.player === 'correct' ? 'Correct' : results.player === 'timeout' ? 'Time up' : 'Incorrect')}. ${tr('The answer was {0}, {1}.', [LETTERS[r.correct_choice]!, s.options[r.correct_choice]])} ${tr('Scores:')} ${WHO.map((w) => `${names.value[w]} ${s.scores[w]}`).join(', ')}.`
}

// round-by-round notes for the results screen (display only; kept per game on this device)
const histKey = () => `arcade.quiz.history.${g.value?.id}`
function loadHistory() { try { history.value = JSON.parse(localStorage.getItem(histKey()) || '[]') } catch { history.value = [] } }
function record(s: any) {
  if (history.value.some((h) => h.round === s.round)) return
  const r = s.recap
  history.value = [...history.value, {
    round: s.round, question: s.question, answer: s.options[r.correct_choice], your_choice: r.your_choice, correct_choice: r.correct_choice,
    right: !!r.you_were_right, timed_out: !!r.timed_out, gained: prevScores ? s.scores.player - prevScores.player : undefined,
  }]
  try { localStorage.setItem(histKey(), JSON.stringify(history.value)) } catch { /* storage full */ }
}

// ── the clock (the server's deadline, corrected by the server's time) ──
function update() {
  const s = g.value
  if (!s?.deadline || s.status !== 'answering' || local.value !== 'play') return
  const n = Math.max(0, Math.ceil((Date.parse(s.deadline) - (Date.now() + offset)) / 1000))
  if (n !== left.value) {
    left.value = n
    if (n > 0 && n <= 5 && !s.answered) sfx('urgent')
    if (n === 10 && warned10 !== s.round && !s.answered) { warned10 = s.round; say(HOST, LINES.tenLeft, 2000) }
  }
  if (n === 0 && !s.answered && !submitting.value) {
    if (!zeroAt) { zeroAt = Date.now(); sfx('timeup'); engine?.setScreen(tr('ROUND {0} OF {1}', [s.round, s.rounds]), tr('TIME UP'), tr('CHECKING WITH THE JUDGES…')) }
    // the server closes the round after its grace period; ask it, a few times if needed
    if (Date.now() - zeroAt > 2500 + reloads * 2000 && reloads < 6) { reloads++; q.reload() }
  }
}

// ── answering ──
async function choose(i: number) {
  if (!canAnswer.value) return
  const round = g.value.round
  picked.value = i
  submitting.value = true
  sfx('select')
  engine?.press('player')
  await q.answer(round, i)
  submitting.value = false
  const s = g.value
  if (error.value && s?.status === 'answering' && !s.answered) {
    picked.value = null                                   // not accepted: still open, try again
    flash(retryText(error.value))
    sfx('error')
    return
  }
  if (s?.answered) { engine?.setPodium('player', { state: 'locked' }); sfx('lock'); announce.value = tr('Answer {0} locked in.', [LETTERS[i]!]) }
  if (error.value) flash(retryText(error.value))
}
async function nextRound() {
  if (local.value !== 'play' || g.value?.status !== 'round_over' || reveal.value !== 'shown' || busy.value) return
  sfx('select')
  engine?.setScreen(tr('ROUND {0} OF {1}', [g.value.round + 1, g.value.rounds]), tr(g.value.topic).toUpperCase(), tr('WRITING THE QUESTION…'))
  say(HOST, LINES.writing, 60000)
  await q.next()
  if (error.value) { flash(retryText(error.value)); sfx('error'); subtitle.value = null }
}
async function showFinal() {
  if (!finished.value || reveal.value !== 'shown' || local.value !== 'play') return
  local.value = 'final'
  const s = g.value
  const topScore = Math.max(...WHO.map((w) => s.scores[w]))
  const winners = WHO.filter((w) => s.scores[w] === topScore)
  engine?.setScreen(tr('FINAL RESULTS'), winners.length > 1 ? tr('IT’S A TIE!') : tr('{0} WINS', [names.value[winners[0]!].toUpperCase()]), tr('{0} POINTS', [topScore]))
  say(HOST, winners.length > 1 ? 'What a finish — we have a tie at the top!' : winners[0] === 'player' ? tr('Ladies and gentlemen, your champion: {0}!', [names.value.player]) : tr('And tonight\'s champion is {0}!', [names.value[winners[0]!]]), 6000)
  sfx(winners.includes('player') ? 'fanfare' : 'applause')
  await engine?.final(winners, s.scores)
  showResults.value = true
}
function again() {
  showResults.value = false
  try { localStorage.removeItem(histKey()) } catch { /* ignore */ }
  q.clear()
  history.value = []
  currentRound = 0; revealedRound = 0; sawAnswering = 0; prevScores = null
  engine?.newShow({ player: names.value.player })
  enterLobby()
}

// ── presentation helpers ──
function sfx(c: Cue) { audio?.play(c) }
function say(who: string, text: string, ms = 4500) {
  text = tr(text)
  subtitle.value = { who, text }
  announce.value = `${who}: ${text}`
  if (who === HOST) engine?.setTalking('host')
  clearTimeout(subTimer); subTimer = window.setTimeout(() => { subtitle.value = null; if (who === HOST) engine?.setTalking(null) }, Math.min(ms, 8000))
}
function flash(t: string) { toast.value = t; clearTimeout(toastTimer); toastTimer = window.setTimeout(() => (toast.value = ''), 6000) }
function answerState(i: number) {
  const r = recap.value
  if (r && showCorrect.value) {
    if (i === r.correct_choice) return 'correct'
    if (i === r.your_choice) return 'wrong'
    return 'dim'
  }
  if (picked.value === i || (g.value?.answered && r?.your_choice === i)) return g.value?.answered || r ? 'locked' : 'selected'
  return ''
}
const verdict = computed(() => {
  const r = recap.value
  if (!r || !showCorrect.value) return null
  const h = history.value.find((x) => x.round === g.value.round)
  const pts = h?.gained
  if (r.timed_out) return { cls: 'to', text: `TIME UP — ${pts ?? 0} POINTS` }
  if (r.you_were_right) return { cls: 'ok', text: pts !== undefined ? `CORRECT! +${pts} POINTS` : 'CORRECT!' }
  return { cls: 'no', text: `INCORRECT — ${pts ?? 0} POINTS` }
})

// ── settings & keys ──
const volumes = () => ({ music: arcade.value.music ? qs.value.music : 0, audience: arcade.value.music ? qs.value.audience : 0, sfx: qs.value.sfx })
watch(qs, (v) => { engine?.setOptions({ quality: v.quality }); audio?.setVolumes(volumes()) }, { deep: true })
watch(() => [arcade.value.sound, arcade.value.music], () => {
  audio?.setEnabled(arcade.value.sound); audio?.setMusic(arcade.value.music); audio?.setVolumes(volumes())
}, { flush: 'post' })
watch(reducedMotion, (r) => engine?.setOptions({ reducedMotion: r }))
function toggleSound() { arcade.value.sound = !arcade.value.sound; if (arcade.value.sound) arcade.value.music = true }
function openPause() { paused.value = true; engine?.pause() }
function closePause() { paused.value = false; engine?.resume() }

// The "How to play" guide pauses the game while it is open (and resumes it if the guide paused it).
const help = useHowTo()
let helpPaused = false
watch(help.open, (o) => {
  if (o && !paused.value && !['loading', 'error', 'opening'].includes(local.value)) { helpPaused = true; openPause() }
  else if (!o && helpPaused) { helpPaused = false; closePause() }
})
function typing(e: Event) { const el = e.target as HTMLElement; return !!el?.closest?.('input, textarea, select') }
function onKey(e: KeyboardEvent) {
  if (typing(e)) return
  if ((local.value === 'opening' || local.value === 'introducing') && ['Escape', ' ', 'Enter'].includes(e.key)) { e.preventDefault(); skipCinematic(); return }
  if (e.key === 'Escape') { e.preventDefault(); paused.value ? closePause() : openPause(); return }
  if (paused.value || local.value !== 'play') return
  const i = ['a', 'b', 'c', 'd'].indexOf(e.key.toLowerCase()) >= 0 ? ['a', 'b', 'c', 'd'].indexOf(e.key.toLowerCase()) : ['1', '2', '3', '4'].indexOf(e.key)
  if (i >= 0 && canAnswer.value) { e.preventDefault(); choose(i); return }
  if (e.key === 'Enter' && reveal.value === 'shown' && !(e.target as HTMLElement)?.closest?.('button, a')) {
    e.preventDefault(); finished.value ? showFinal() : nextRound()
  }
}
</script>

<template>
  <div class="qs" :class="{ flat }" :style="{ top: `${top}px` }" :data-state="STATE">
    <div v-if="flat" ref="stageEl" class="view" role="img" :aria-label="$t('Cartoon television studio: the host Lumi and four contestants at their podiums. Every action is available from the on-screen buttons.')" />
    <canvas v-else ref="canvas" class="view" :aria-label="$t('3D television studio: the host, four contestant podiums and the audience. Every action is available from the on-screen buttons.')" />

    <div v-if="local === 'loading'" class="center" role="status"><span class="spin" aria-hidden="true" /> {{ flat ? $t('Opening the curtains…') : $t('Warming up the studio lights…') }}</div>
    <div v-if="local === 'error'" class="center">
      <div class="panel">
        <h2>{{ $t('The studio could not open') }}</h2>
        <p>{{ failed }}</p>
        <button type="button" class="btn" @click="emit('classic')">{{ $t('Play on the classic board') }}</button>
      </div>
    </div>

    <!-- cinematics -->
    <div v-if="local === 'opening' && (introStep === 'title' || introStep === 'podiums')" class="title" aria-hidden="true">
      <p class="t1">{{ $t('QUIZ SHOWDOWN') }}</p><p class="t2">{{ $t('BRAIN BATTLE LIVE') }}</p>
    </div>
    <button v-if="local === 'opening' || local === 'introducing'" type="button" class="skip" @click="skipCinematic">{{ $t('Skip ⏭') }}</button>

    <!-- HUD -->
    <header v-if="!['loading', 'error', 'opening'].includes(local)" class="hud">
      <div class="brand"><b>{{ $t('QUIZ SHOWDOWN') }}</b><span>{{ $t('BRAIN BATTLE LIVE') }}</span></div>
      <div v-if="local === 'play' && g" class="roundbar">
        <span class="rd">{{ $t('ROUND {0} / {1}', [(g.round), (g.rounds)]) }}</span>
        <span class="cat">{{ $t(g.topic) }}</span>
      </div>
      <div class="tools">
        <span v-if="me" class="me" :title="me.username" aria-hidden="true">{{ me.username.slice(0, 1).toUpperCase() }}</span>
        <button type="button" class="ico" :aria-pressed="arcade.sound" :aria-label="arcade.sound ? $t('Turn sound off') : $t('Turn sound on')" @click="toggleSound">
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9v6h4l5 4V5L8 9H4Z" /><path v-if="arcade.sound" d="M16 8.5a5 5 0 0 1 0 7M18.5 6a8.5 8.5 0 0 1 0 12" /><path v-else d="m16 9 5 6m0-6-5 6" /></svg>
        </button>
        <button type="button" class="ico" :aria-label="$t('How to play')" :title="$t('How to play')" @click="help.show()">?</button>
        <button type="button" class="ico" :aria-label="$t('Pause and settings')" @click="openPause"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5v14M16 5v14" /></svg></button>
        <NuxtLink to="/games/quiz/leaderboard" class="ico" :aria-label="$t('Leaderboard')"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 21h8m-4-4v4M7 4h10v5a5 5 0 0 1-10 0V4ZM7 6H4v2a3 3 0 0 0 3 3m10-5h3v2a3 3 0 0 1-3 3" /></svg></NuxtLink>
      </div>
    </header>

    <QuizLobby v-if="local === 'lobby'" v-model="topic" :topics="topics" :busy="busy" :error="lobbyError" @start="startShow" />

    <div v-if="local === 'starting'" class="writing" role="status"><span class="spin" aria-hidden="true" /> {{ $t('The quizmaster is writing round one…') }}</div>

    <!-- the question screen -->
    <section v-if="local === 'play' && g?.question" class="qscreen" :class="{ banner: roundBanner }" aria-labelledby="qs-q">
      <div class="qtop">
        <span class="chip">{{ $t('ROUND {0} OF {1}', [(g.round), (g.rounds)]) }}</span>
        <span class="chip cat">{{ $t(g.topic) }}</span>
        <QuizCountdown v-if="answering" :left="left" :total="g.answer_seconds || 30" />
      </div>
      <p v-if="roundBanner" class="rb" aria-hidden="true">{{ $t('ROUND {0}', [(g.round)]) }}</p>
      <h2 id="qs-q" class="question">{{ g.question }}</h2>
      <div class="answers" role="group" :aria-label="$t('Answers')">
        <button v-for="(o, i) in g.options" :key="`${g.round}-${i}`" type="button" class="ans" :class="answerState(i)" :disabled="!canAnswer"
                :aria-pressed="picked === i || recap?.your_choice === i" @click="choose(i)">
          <span class="L">{{ LETTERS[i] }}</span><span class="txt">{{ o }}</span>
          <span class="tag">
            <template v-if="answerState(i) === 'correct'">{{ $t('✓ Correct') }}</template>
            <template v-else-if="answerState(i) === 'wrong'">{{ $t('✕ Your answer') }}</template>
            <template v-else-if="answerState(i) === 'locked'">{{ $t('Locked in') }}</template>
            <template v-else-if="answerState(i) === 'selected'">{{ $t('Sending…') }}</template>
          </span>
        </button>
      </div>

      <div class="status" aria-live="polite">
        <p v-if="answering && !g.answered && left > 0" class="hint">{{ $t('Your rivals answer in secret — their picks are revealed after the round.') }}</p>
        <p v-else-if="answering && g.answered" class="hint">{{ $t('Answer locked. Waiting for the round to close…') }}</p>
        <p v-else-if="answering && left <= 0" class="hint">{{ $t('Time! Checking with the judges…') }}</p>
        <p v-else-if="reveal === 'suspense'" class="hint">{{ $t('All answers are locked…') }}</p>
        <template v-if="verdict">
          <p class="verdict" :class="verdict.cls">{{ verdict.text }}</p>
          <p class="corr">{{ $t('Correct answer:') }} <b>{{ LETTERS[recap.correct_choice] }} — {{ g.options[recap.correct_choice] }}</b></p>
          <ul class="rivals">
            <li v-for="w in RIVALS" :key="w" :class="recap.opponents[w].right ? 'ok' : 'no'">
              <b>{{ names[w] }}</b> {{ $t('picked {0} {1}', [(LETTERS[recap.opponents[w].choice] ?? '—'), (recap.opponents[w].right ? '✓' : '✕')]) }}
              <span class="quip">“{{ recap.opponents[w].right ? $t(QUIPS[w as 'rookie'].right) : $t(QUIPS[w as 'rookie'].wrong) }}”</span>
            </li>
          </ul>
          <details class="why">
            <summary>{{ $t('Why the rivals picked what they did') }}</summary>
            <p v-for="w in RIVALS" :key="w"><b>{{ names[w] }}:</b> {{ recap.opponents[w].reason }}</p>
            <p class="dim">{{ $t('These are the AI contestants\' own reasons, not a checked explanation.') }}</p>
          </details>
          <div class="row">
            <button v-if="g.status === 'round_over' && reveal === 'shown'" type="button" class="btn big" :disabled="busy" @click="nextRound">
              <span v-if="busy" class="spin" aria-hidden="true" />{{ busy ? $t('Next question coming…') : $t('Next round ▶') }}
            </button>
            <button v-if="finished && reveal === 'shown'" type="button" class="btn big gold" @click="showFinal">{{ $t('Final results ★') }}</button>
          </div>
        </template>
      </div>
    </section>

    <!-- scores as text (small screens show it; larger screens read the podiums) -->
    <ol v-if="local === 'play' && g" class="board" :aria-label="$t('Scores')">
      <li v-for="w in WHO" :key="w" :style="{ '--c': ({ player: '#2563eb', rookie: '#22c55e', professor: '#facc15', joker: '#a855f7' })[w] }">
        <b>{{ names[w] }}</b><span>{{ g.scores[w] }}</span>
      </li>
    </ol>

    <p v-if="subtitle && !paused" class="sub"><b>{{ subtitle.who }}</b> {{ subtitle.text }}</p>
    <p v-if="toast" class="toast" role="alert">{{ toast }}</p>

    <QuizResults v-if="local === 'final' && showResults && g" :scores="g.scores" :names="names" :history="history" :rounds="g.rounds" @again="again" />
    <QuizPause v-if="paused" :live="answering" :flat="flat" :can3d="can3d" @resume="closePause" @classic="emit('classic')" @view="(v) => emit('view', v)" />
    <p class="sr-only" aria-live="polite">{{ announce }}</p>
  </div>
</template>

<style scoped>
.qs {
  --qs-bg: #10091f; --qs-violet: #21143b; --qs-purple: #a855f7; --qs-cyan: #22d3ee; --qs-gold: #facc15; --qs-pink: #ec4899;
  --qs-blue: #2563eb; --qs-green: #22c55e; --qs-red: #ef4444; --qs-text: #f8fafc;
  position: fixed; left: 0; right: 0; bottom: 0; z-index: 20; overflow: hidden; background: var(--qs-bg); color: var(--qs-text); font-family: var(--font-ui);
}
.view { position: absolute; inset: 0; width: 100%; height: 100%; display: block; touch-action: manipulation; }
.center, .writing { position: absolute; inset: 0; display: grid; place-items: center; grid-auto-flow: column; gap: 10px; align-content: center; justify-content: center; font-weight: 800; z-index: 5; }
.writing { inset: auto 0 22% 0; font: 800 1.1rem var(--font-display); text-shadow: 0 2px 10px #000; }
.panel { background: var(--qs-violet); border: 2px solid var(--qs-red); border-radius: 16px; padding: 20px; max-width: 460px; text-align: center; }
.spin { width: 16px; height: 16px; border-radius: 50%; border: 3px solid currentColor; border-top-color: transparent; animation: spin 1s linear infinite; display: inline-block; }
@keyframes spin { to { transform: rotate(360deg); } }

.title { position: absolute; left: 0; right: 0; top: 30%; text-align: center; pointer-events: none; animation: rise .8s ease both; z-index: 6; }
.t1 { margin: 0; font: 900 clamp(2.4rem, 1.4rem + 5vw, 5.6rem) var(--font-display); letter-spacing: .04em; color: var(--qs-text); text-shadow: 0 0 30px var(--qs-purple), 0 4px 0 #581c87; }
.t2 { margin: 0; font: 900 clamp(1rem, .8rem + 1.6vw, 2rem) var(--font-display); letter-spacing: .3em; color: var(--qs-cyan); text-shadow: 0 0 18px var(--qs-cyan); }
@keyframes rise { from { opacity: 0; transform: translateY(14px) scale(.97); } }
.skip { position: absolute; right: 16px; bottom: 16px; z-index: 12; font: 800 14px var(--font-ui); background: rgb(16 9 31 / .85); color: var(--qs-text); border: 2px solid var(--qs-cyan); border-radius: 999px; padding: 8px 18px; cursor: pointer; }

.hud { position: absolute; top: 10px; left: 10px; right: 10px; display: flex; justify-content: space-between; align-items: flex-start; gap: 10px; z-index: 8; pointer-events: none; }
.hud > * { pointer-events: auto; }
.brand { display: flex; flex-direction: column; background: rgb(16 9 31 / .8); border: 1px solid rgb(168 85 247 / .6); border-radius: 12px; padding: 6px 12px; }
.brand b { font: 900 15px var(--font-display); letter-spacing: .06em; }
.brand span { font: 800 10px var(--font-mono); letter-spacing: .22em; color: var(--qs-cyan); }
.roundbar { display: flex; gap: 8px; align-items: center; background: rgb(16 9 31 / .8); border: 1px solid rgb(34 211 238 / .5); border-radius: 12px; padding: 8px 14px; }
.rd { font: 900 14px var(--font-mono); color: var(--qs-gold); }
.cat { font: 700 13px var(--font-ui); }
.tools { display: flex; gap: 6px; }
.ico, .me { width: 40px; height: 40px; border-radius: 12px; display: grid; place-items: center; background: rgb(16 9 31 / .8); border: 1px solid rgb(168 85 247 / .6); color: var(--qs-text); cursor: pointer; text-decoration: none; }
.ico svg { width: 20px; height: 20px; fill: none; stroke: currentColor; stroke-width: 2; stroke-linecap: round; stroke-linejoin: round; }
.me { background: var(--qs-blue); font-weight: 900; cursor: default; }
.ico:focus-visible, .ans:focus-visible, .btn:focus-visible, .skip:focus-visible { outline: 3px solid var(--qs-cyan); outline-offset: 2px; }

.qscreen { position: absolute; left: 50%; top: 62px; transform: translateX(-50%); width: min(760px, 94vw); z-index: 9;
  background: linear-gradient(180deg, rgb(42 22 85 / .93), rgb(16 9 31 / .93)); border: 2px solid var(--qs-purple); border-radius: 20px; padding: 12px 16px 14px;
  box-shadow: 0 0 0 1px rgb(34 211 238 / .3) inset, 0 0 40px -10px var(--qs-purple), 0 16px 40px rgb(0 0 0 / .45); display: flex; flex-direction: column; gap: 10px; max-height: calc(100% - 80px); overflow-y: auto; }
.qtop { display: flex; align-items: center; gap: 8px; }
.qtop .chip { font: 800 12px var(--font-mono); letter-spacing: .12em; padding: 4px 10px; border-radius: 999px; background: var(--qs-purple); }
.qtop .chip.cat { background: transparent; border: 1px solid var(--qs-cyan); color: var(--qs-cyan); letter-spacing: .04em; text-transform: uppercase; }
.qtop :deep(.cd) { margin-left: auto; }
.rb { position: absolute; left: 0; right: 0; top: 40%; margin: 0; text-align: center; font: 900 3rem var(--font-display); color: var(--qs-gold); text-shadow: 0 0 20px var(--qs-gold); pointer-events: none; animation: zoom 1.6s ease both; }
@keyframes zoom { 0% { opacity: 0; transform: scale(1.3); } 20%, 70% { opacity: 1; transform: scale(1); } 100% { opacity: 0; } }
.question { margin: 0; text-align: center; font: 800 clamp(1.15rem, .9rem + 1.1vw, 1.7rem) var(--font-display); line-height: 1.25; }
.answers { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }
.ans { position: relative; display: flex; align-items: center; gap: 10px; min-height: 52px; padding: 8px 12px; border-radius: 14px; cursor: pointer; text-align: left; color: var(--qs-text); font: 700 15px var(--font-ui);
  background: linear-gradient(180deg, #4c2a8a, #2e1a5a); border: 2px solid rgb(196 181 253 / .55); box-shadow: 0 4px 0 #1e1040, inset 0 1px 0 rgb(255 255 255 / .2); transition: transform .12s, box-shadow .12s, background .2s, border-color .2s; }
.ans .L { flex: none; width: 30px; height: 30px; border-radius: 8px; display: grid; place-items: center; font: 900 15px var(--font-mono); background: rgb(16 9 31 / .6); color: var(--qs-cyan); }
.ans .txt { flex: 1; }
.ans .tag { font: 800 11px var(--font-mono); letter-spacing: .06em; text-transform: uppercase; }
.ans:hover:not(:disabled) { transform: translateY(-2px); border-color: var(--qs-cyan); box-shadow: 0 6px 0 #1e1040, 0 0 18px -4px var(--qs-cyan); }
.ans:active:not(:disabled) { transform: translateY(3px); box-shadow: 0 1px 0 #1e1040; }
.ans:disabled { cursor: default; }
.ans.selected, .ans.locked { border-color: var(--qs-cyan); background: linear-gradient(180deg, #1e4f73, #12304a); box-shadow: 0 0 0 2px var(--qs-cyan) inset, 0 2px 0 #0b1d2c; }
.ans.correct { border-color: var(--qs-green); background: linear-gradient(180deg, #15803d, #14532d); box-shadow: 0 0 22px -2px var(--qs-green); animation: pop .5s ease; }
.ans.wrong { border-color: var(--qs-red); background: linear-gradient(180deg, #b91c1c, #7f1d1d); }
.ans.dim { opacity: .45; }
@keyframes pop { 40% { transform: scale(1.04); } }
.status { display: flex; flex-direction: column; gap: 6px; }
.hint { margin: 0; text-align: center; font-size: 13px; color: #c4b5fd; }
.verdict { margin: 0; text-align: center; font: 900 1.4rem var(--font-display); letter-spacing: .04em; }
.verdict.ok { color: var(--qs-green); text-shadow: 0 0 14px rgb(34 197 94 / .6); } .verdict.no { color: var(--qs-red); } .verdict.to { color: #f59e0b; }
.corr { margin: 0; text-align: center; }
.rivals { list-style: none; margin: 0; padding: 0; display: grid; grid-template-columns: repeat(3, 1fr); gap: 6px; font-size: 13px; }
.rivals li { padding: 6px 8px; border-radius: 10px; background: rgb(255 255 255 / .05); border-left: 3px solid var(--qs-green); }
.rivals li.no { border-color: var(--qs-red); }
.quip { display: block; color: #cbd5e1; font-style: italic; font-size: 12px; }
.why { font-size: 13px; color: #e2e8f0; }
.why summary { cursor: pointer; color: var(--qs-cyan); font-weight: 700; }
.why p { margin: 4px 0; }
.dim { color: #94a3b8; font-size: 12px; }
.row { display: flex; gap: 8px; justify-content: center; }
.btn { font: 800 14px var(--font-ui); border: 0; border-radius: 12px; padding: 0 18px; min-height: 44px; background: var(--qs-purple); color: #fff; cursor: pointer; display: inline-flex; align-items: center; gap: 8px; box-shadow: 0 4px 0 #6b21a8; }
.btn.big { font-size: 16px; min-height: 50px; padding: 0 26px; }
.btn.gold { background: var(--qs-gold); color: #10091f; box-shadow: 0 4px 0 #a16207; }
.btn:disabled { opacity: .6; cursor: not-allowed; }

.board { position: absolute; left: 10px; right: 10px; bottom: 8px; display: none; list-style: none; margin: 0; padding: 0; gap: 6px; z-index: 8; }
.board li { flex: 1; display: flex; justify-content: space-between; gap: 4px; padding: 6px 8px; border-radius: 10px; background: rgb(16 9 31 / .85); border-top: 3px solid var(--c); font-size: 12px; }
.board span { font: 900 14px var(--font-mono); }
.sub { position: absolute; left: 50%; bottom: 14px; transform: translateX(-50%); margin: 0; max-width: min(720px, 92vw); background: rgb(16 9 31 / .88); border: 1px solid rgb(168 85 247 / .6); padding: 8px 16px; border-radius: 14px; font-size: 15px; text-align: center; z-index: 11; }
.sub b { color: var(--qs-gold); margin-right: 6px; }
.toast { position: absolute; top: 64px; left: 50%; transform: translateX(-50%); margin: 0; z-index: 30; background: rgb(127 29 29 / .95); border: 1px solid var(--qs-red); padding: 8px 14px; border-radius: 12px; font-weight: 700; max-width: min(560px, 92vw); }

@media (max-width: 820px) {
  .board { display: flex; }
  .sub { bottom: 52px; font-size: 13.5px; }
  .answers { grid-template-columns: 1fr; }
  .rivals { grid-template-columns: 1fr; }
  .roundbar .cat, .brand span { display: none; }
  .qscreen { top: 58px; }
}
@media (prefers-reduced-motion: reduce) { .title, .rb, .ans.correct { animation: none; } .ans { transition: none; } }

/* 2D stage: the characters stand in the upper part, so the question card sits at the bottom over the floor
   (below the podium tops when there is room) and Lumi's lines appear as a speech bubble beside her. */
.qs.flat .qscreen { top: auto; bottom: 10px; max-height: max(270px, calc(100% - var(--q2-cap, 55%) - 14px)); gap: 8px; padding: 10px 14px 12px;
  background: linear-gradient(180deg, rgb(42 22 85 / .95), rgb(16 9 31 / .96)); }
.qs.flat .question { font-size: clamp(1.05rem, .85rem + .9vw, 1.5rem); }
/* the recap can be taller than the card, so "Next round" stays pinned to the bottom of the card while it scrolls */
.qs.flat .status .row { position: sticky; bottom: -12px; margin: 0 -14px -12px; padding: 10px 14px 12px; background: linear-gradient(180deg, rgb(16 9 31 / 0), rgb(16 9 31 / .97) 30%); }
.qs.flat .ans { min-height: 46px; }
.qs.flat .sub { left: var(--q2-bub-x, 50%); top: max(64px, var(--q2-bub-y, 64px)); bottom: auto; transform: none; max-width: min(400px, calc(100vw - var(--q2-bub-x, 0px) - 12px));
  text-align: left; background: #fff; color: #1e1b4b; border: 3px solid #a855f7; border-radius: 18px 18px 18px 4px; font-weight: 600; box-shadow: 0 6px 18px rgb(0 0 0 / .35); animation: q2-bubble .25s ease-out; }
.qs.flat .sub b { color: #7c3aed; display: block; font-size: 12px; letter-spacing: .1em; text-transform: uppercase; }
.qs.flat .title { top: 18%; }
.qs.flat .writing { inset: auto 0 12% 0; }
@keyframes q2-bubble { from { opacity: 0; transform: translateY(6px) scale(.96); } }
@media (max-width: 820px) {
  .qs.flat .sub { left: 50%; top: auto; bottom: 52px; transform: translateX(-50%); border-radius: 16px; max-width: 92vw; animation: none; }
  .qs.flat .qscreen { bottom: 48px; max-height: calc(100% - var(--q2-cap, 40%) - 54px); min-height: 0; }
}
@media (max-width: 820px) and (orientation: portrait) {
  .qs.flat .qscreen { top: calc(var(--q2-bottom, 40%) - 30px); bottom: 48px; max-height: none; }
}
</style>
