<script setup lang="ts">
// Fridge Wars. A renderer draws the restaurant — the 2D cartoon kitchen (game/kitchen/stage2d.ts, default) or the
// 3D restaurant (game/kitchen/engine.ts) — and reports clicks; this component owns the game state
// machine. Everything that matters (accepting the order, each crew stage, redos, the score, served or refused)
// comes from the kitchen service through useKitchen. The scene only ever shows what the server has said:
// the waiter leaves with the bowl only after the server accepts it, and a plate appears only when it is served.
import type { KitchenView } from '~/game/kitchen/stage'
import type { KitchenAudio, Cue } from '~/game/kitchen/audio'
import { CATEGORIES, FOOD, FOODS, MAX_INGREDIENTS, iconOf, labelOf, type Category } from '~/game/kitchen/catalog'

const props = defineProps<{ k: ReturnType<typeof useKitchen>; flat?: boolean; can3d?: boolean }>()
const emit = defineEmits<{ classic: []; view: [v: '2d' | '3d']; noart: [] }>()
const ART = '/art/fridge/'
const k = props.k
const { order, busy, error } = k
const ks = useKitchenSettings()
const { settings: arcade, reducedMotion } = useSettings()
const { claimMusic } = useSfx()
const releaseMusic = claimMusic()   // this screen plays its own music and background sounds
const { me } = useAuth()

type Local = 'loading' | 'intro' | 'select' | 'confirm' | 'submitting' | 'collect' | 'live' | 'reveal' | 'dish' | 'tasting' | 'score' | 'refused' | 'results' | 'error'
const TERMINAL = ['served', 'refused', 'failed']
const LINES = {
  welcome: "Welcome to Fridge Wars! Pick what's left in your fridge and drop it in the bowl.",
  back: 'Welcome back! Fresh bowl, fresh chances.',
  ask: 'Before we begin, do you have any food allergies or special dietary requirements?',
  full: "That's twelve — the bowl is full. Take something out to swap it.",
  empty: 'The bowl is empty! Add at least one ingredient first.',
  take: "Lovely. I'll take this straight to the kitchen.",
  sorry: "Sorry, the kitchen couldn't take that order. Your bowl is right here.",
  served: 'Order up! Your signature dish is ready.',
  refused: "I'm sorry — the kitchen couldn't serve this one.",
  custom: 'Special order noted. Inspector Hana will check it.',
  redo: 'Not good enough yet. Back to the stove!',
}
const STAGE_TEXT: Record<string, string> = {
  queued: 'Your order is waiting for the kitchen…',
  inspecting: 'Inspecting your ingredients…',
  cooking: 'Creating a unique recipe…',
  retrying: 'Sent back by the judge — preparing a redo…',
  reviewing: 'Reviewing nutrition and ingredients…',
  checking: 'Checking the recipe against your allergies…',
  judging: 'Judge Kai is scoring the recipe…',
}
const STAGE_WHO: Record<string, string> = {
  queued: 'The pass', inspecting: 'Inspector Hana', cooking: 'Chef Ray', retrying: 'Chef Ray', reviewing: 'Nutritionist Mei',
  checking: 'Safety check (rules, not AI)', judging: 'Judge Kai',
}
const STEP_LABEL: Record<string, string> = { inspecting: 'Inspect', cooking: 'Cook', reviewing: 'Nutrition', checking: 'Safety', judging: 'Judge' }

const canvas = ref<HTMLCanvasElement | null>(null)
const stageEl = ref<HTMLDivElement | null>(null)
let engine: KitchenView | null = null
let audio: KitchenAudio | null = null
const local = ref<Local>('loading')
const introStep = ref('')
const items = ref<string[]>([])
const cat = ref<Category>('veg')
const custom = ref('')
const answer = ref<{ none: boolean; list: string[] }>({ none: false, list: [] })
const servings = ref(2)
const subtitle = ref<{ who: string; text: string } | null>(null)
const hoverLabel = ref<string | null>(null)
const pointer = ref({ x: 0, y: 0 })
const announce = ref('')
const toast = ref('')
const failed = ref('')
const paused = ref(false)
const showRecipe = ref(false)
const redoFlash = ref(false)
const shownScore = ref(0)
const top = ref(64)
const ready = ref(false)
let subTimer = 0
let toastTimer = 0
let shown = ''
let lastAttempt = 0
let chain: Promise<void> = Promise.resolve()
const run = (fn: () => Promise<void> | void) => { chain = chain.then(fn).catch((e) => console.warn('[fridge-wars]', e)) }

// ── the state machine, as named in the design brief ──
const status = computed<string>(() => order.value?.status || '')
const STATE = computed(() => {
  switch (local.value) {
    case 'loading': case 'intro': return 'INTRO'
    case 'select': return 'SELECTING_INGREDIENTS'
    case 'confirm': return 'CONFIRMING_ORDER'
    case 'submitting': return 'SUBMITTING_ORDER'
    case 'collect': return 'WAITER_COLLECTING'
    case 'live':
      if (redoFlash.value || status.value === 'retrying') return 'REDO_REQUIRED'
      return ({ queued: 'PANTRY_INSPECTION', inspecting: 'PANTRY_INSPECTION', cooking: 'COOKING', reviewing: 'NUTRITION_REVIEW',
        checking: 'SAFETY_VALIDATION', judging: 'JUDGING' } as Record<string, string>)[status.value] || 'PANTRY_INSPECTION'
    case 'reveal': case 'dish': case 'tasting': case 'score': return 'DISH_SERVED'
    case 'refused': return 'DISH_REFUSED'
    case 'results': return 'RESULTS'
    default: return 'ERROR'
  }
})
const objective = computed(() => tr(({
  INTRO: 'Welcome to Fridge Wars', SELECTING_INGREDIENTS: 'Select your ingredients', CONFIRMING_ORDER: 'Fill in the order card',
  SUBMITTING_ORDER: 'Sending your order…', WAITER_COLLECTING: 'The waiter takes your bowl', PANTRY_INSPECTION: 'Watch the kitchen',
  COOKING: 'Watch the kitchen', NUTRITION_REVIEW: 'Watch the kitchen', SAFETY_VALIDATION: 'Watch the kitchen', JUDGING: 'Wait for the verdict',
  REDO_REQUIRED: 'The judge asked for a redo', DISH_SERVED: 'Your dish is served', DISH_REFUSED: 'The dish was not served',
  RESULTS: 'Results', ERROR: 'Something went wrong',
} as Record<string, string>)[STATE.value] || ''))
const live = computed(() => local.value === 'live')
const stageText = computed(() => tr(STAGE_TEXT[status.value] || 'Waiting for the kitchen…'))
const progress = computed(() => (order.value?.progress || []) as { stage: string; done: boolean; active: boolean }[])
const redoNo = computed(() => Math.max(0, (order.value?.attempt || 1) - 1))
const dish = computed(() => order.value?.status === 'served' ? order.value.dish : null)
const verdictScore = computed<number | undefined>(() => dish.value?.verdict?.score)
const shelf = computed(() => FOODS.filter((f) => f.cat === cat.value))
const full = computed(() => items.value.length >= MAX_INGREDIENTS)

onMounted(async () => {
  top.value = Math.round(document.querySelector('header')?.getBoundingClientRect().bottom || 64)
  window.addEventListener('keydown', onKey)
  document.addEventListener('fullscreenchange', onFullscreen); onFullscreen()
  await boot()
  if (!order.value) await k.resume()
})
onBeforeUnmount(() => {
  releaseMusic()
  window.removeEventListener('keydown', onKey)
  document.removeEventListener('fullscreenchange', onFullscreen)
  clearTimeout(subTimer); clearTimeout(toastTimer)
  engine?.dispose(); engine = null
  audio?.dispose(); audio = null
})

async function boot() {
  local.value = 'loading'
  await nextTick()
  try {
    const { KitchenAudio } = await import('~/game/kitchen/audio')
    if (props.flat) {
      const { KitchenStage2D } = await import('~/game/kitchen/stage2d')
      engine = new KitchenStage2D(stageEl.value!, { reducedMotion: reducedMotion.value })
    } else {
      const { KitchenEngine } = await import('~/game/kitchen/engine')
      engine = new KitchenEngine(canvas.value!, { quality: ks.value.quality, reducedMotion: reducedMotion.value })
    }
    wire(engine)
    await engine.init()
    audio = new KitchenAudio()
    audio.setVolumes(volumes()); audio.setMusic(arcade.value.music); audio.setEnabled(arcade.value.sound)
    ready.value = true
  } catch (e: any) {
    if (props.flat) { console.warn('[fridge-wars] 2D kitchen art not available', e); engine?.dispose(); engine = null; emit('noart'); return }
    failed.value = e?.message || tr('The 3D view could not start on this device.')
    local.value = 'error'
    return
  }
  if (order.value && order.value.status !== 'draft') { restore(); return }
  await help.whenClosed()                           // a first-time player reads the guide before the opening
  if (ks.value.intro && !reducedMotion.value) { local.value = 'intro'; engine.playIntro() }
  else { local.value = 'intro'; engine.skipIntro() }
}

function wire(e: KitchenView) {
  e.on('pick', (id, from) => addItem(id, from))
  e.on('unpick', (id) => removeItem(id))
  e.on('give', () => give())
  e.on('hover', (l) => (hoverLabel.value = l))
  e.on('sound', (c) => sfx(c as Cue))
  e.on('intro', (p) => {
    introStep.value = p
    if (p === 'welcome') say('Waiter', LINES.welcome, 5000)
    if (p === 'done' && local.value === 'intro') enterCounter(false)
  })
}
function sfx(c: Cue) { audio?.play(c) }
function say(who: string, text: string, ms = 4500) {
  subtitle.value = { who: tr(who), text: tr(text) }
  announce.value = `${tr(who)}: ${tr(text)}`
  if (props.flat && who === 'Waiter' && ['intro', 'select', 'confirm'].includes(local.value)) engine?.setTalking('waiter')
  clearTimeout(subTimer)
  subTimer = window.setTimeout(() => (subtitle.value = null), ms)
}
function flash(text: string) { toast.value = text; clearTimeout(toastTimer); toastTimer = window.setTimeout(() => (toast.value = ''), 6000) }
function enterCounter(again: boolean) {
  local.value = 'select'
  engine?.setInteractive(true)
  if (again || introStep.value !== 'done' || !subtitle.value) say('Waiter', again ? LINES.back : LINES.welcome)
}
function skipIntro() { engine?.skipIntro() }

// ── the bowl ──
function addItem(id: string, from?: any) {
  if (local.value !== 'select') return
  if (items.value.includes(id)) { if (!from) removeItem(id); return }
  if (full.value) { say('Waiter', LINES.full); sfx('error'); return }
  items.value = [...items.value, id]
  engine?.setBowl(items.value, from)
  announce.value = tr('{0} added to the bowl, {1} of {2}.', [labelOf(id), items.value.length, MAX_INGREDIENTS])
}
function removeItem(id: string) {
  if (local.value !== 'select') return
  items.value = items.value.filter((x) => x !== id)
  engine?.setBowl(items.value)
  sfx('click')
  announce.value = tr('{0} removed, {1} of {2}.', [labelOf(id), items.value.length, MAX_INGREDIENTS])
}
function clearBowl() { if (local.value !== 'select') return; items.value = []; engine?.setBowl([]); announce.value = tr('The bowl is empty.') }
function addCustom() {
  const raw = custom.value.trim().toLowerCase().replace(/\s+/g, ' ').slice(0, 40)
  custom.value = ''
  if (!raw || !/^[a-z][a-z \-']*$/.test(raw)) { if (raw) flash('Special orders can use letters and spaces only.'); return }
  const known = FOODS.find((f) => f.id === raw || f.label.toLowerCase() === raw)
  const id = known?.id || raw
  if (items.value.includes(id)) return
  addItem(id)
  if (!known && items.value.includes(id)) say('Waiter', LINES.custom)
}
function setCat(c: Category) { cat.value = c; engine?.setCategory(c); sfx('click') }

// ── handing the bowl over ──
function give() {
  if (local.value !== 'select') return
  if (!items.value.length) { say('Waiter', LINES.empty); sfx('error'); return }
  answer.value = { none: false, list: [] }
  local.value = 'confirm'
  engine?.setInteractive(false)
  say('Waiter', LINES.ask, 8000)
}
function backToCounter() { if (local.value === 'confirm') enterCounter(false) }
async function send(allergies: string[], n: number) {
  if (local.value !== 'confirm' || busy.value) return
  local.value = 'submitting'
  await k.cook([...items.value], allergies, n)
  const accepted = !error.value && order.value && order.value.status !== 'draft'
  if (!accepted) {
    // nothing left the counter: the bowl stays, still editable
    local.value = 'select'
    engine?.setInteractive(true)
    say('Waiter', LINES.sorry, 6000)
    flash(retryText(error.value) || 'The kitchen could not take the order. Please try again.')
    sfx('error')
    return
  }
  say('Waiter', LINES.take)
  shown = ''
  lastAttempt = order.value.attempt || 0
  local.value = 'collect'
  await engine?.collect()
  if (local.value !== 'collect') return
  local.value = 'live'
  sync()
}

/** A page refresh while the kitchen was busy: put the bowl back at the pass and follow the job. */
function restore() {
  const o = order.value
  if (!o || !engine) return
  items.value = [...(o.order?.ingredients || [])]
  local.value = 'live'
  engine.skipIntro()
  engine.setBowl(items.value, undefined, true)
  engine.atPass()
  servings.value = o.order?.servings || servings.value
  shown = ''
  lastAttempt = o.attempt || 0
  flash('Welcome back — your order is still in the kitchen.')
  sync()
}
watch(() => order.value?.id, (id) => {
  if (id && engine && ['loading', 'intro', 'select'].includes(local.value) && order.value?.status !== 'draft') restore()
})

// ── following the server ──
function sync() {
  const o = order.value
  if (!o || !engine || local.value !== 'live') return
  const key = `${o.status}:${o.attempt}`
  if (key === shown) return
  shown = key
  const s = o.status as string, attempt = o.attempt || 0
  run(async () => {
    const e = engine
    if (!e) return
    if (TERMINAL.includes(order.value?.status) && !TERMINAL.includes(s)) return   // already finished: skip stale stages
    if (attempt >= 2 && attempt > lastAttempt && !TERMINAL.includes(s)) {
      lastAttempt = attempt
      redoFlash.value = true
      say('Judge Kai', LINES.redo)
      sfx('fail')
      await e.redo()
      redoFlash.value = false
    }
    lastAttempt = Math.max(lastAttempt, attempt)
    if (s === 'queued' || s === 'inspecting') { e.focus('hana'); audio?.setKitchen('busy'); if (s === 'inspecting') sfx('chop') }
    else if (s === 'cooking' || s === 'retrying') { e.focus('ray'); audio?.setKitchen('cooking') }
    else if (s === 'reviewing') { e.focus('mei'); audio?.setKitchen('busy'); sfx('boil') }
    else if (s === 'checking') { e.focus('safety'); audio?.setKitchen('busy') }
    else if (s === 'judging') { e.judging(); audio?.setKitchen('idle'); sfx('suspense') }
    else if (s === 'served') await served()
    else if (s === 'refused' || s === 'failed') await refused()
  })
}
watch(() => [order.value?.status, order.value?.attempt], () => sync())

async function served() {
  const d = order.value?.dish
  if (!engine || !d) return
  local.value = 'reveal'
  audio?.setKitchen('idle')
  sfx('bell')
  say('Waiter', LINES.served)
  await engine.reveal(d.recipe?.title || tr('Signature dish'), d.recipe?.ingredients || items.value)
  if (local.value !== 'reveal') return
  sfx('reveal')
  local.value = 'dish'
}
async function present() {
  if (local.value !== 'dish' || !engine) return
  showRecipe.value = false
  local.value = 'tasting'
  sfx('suspense')
  await engine.tasting(true)
  if (local.value !== 'tasting') return
  local.value = 'score'
  countUp(verdictScore.value || 0)
}
function countUp(to: number) {
  shownScore.value = 0
  if (reducedMotion.value) { shownScore.value = to; sfx('victory'); return }
  const t0 = performance.now(), d = 1400
  const step = (now: number) => {
    const u = Math.min(1, (now - t0) / d)
    shownScore.value = Math.round(to * u * u)
    if (u < 1) requestAnimationFrame(step); else { shownScore.value = to; sfx('victory') }
  }
  requestAnimationFrame(step)
}
async function refused() {
  if (!engine) return
  local.value = 'refused'
  audio?.setKitchen('idle')
  sfx('fail')
  say('Waiter', LINES.refused, 6000)
  await engine.refused()
}
function results() { showRecipe.value = false; local.value = 'results' }
function again() {
  k.reset()
  items.value = []
  shown = ''; lastAttempt = 0; showRecipe.value = false
  engine?.newOrder()
  audio?.setKitchen('idle')
  enterCounter(true)
}

// polling trouble while the kitchen works
watch(error, (e) => {
  if (!e || !['live', 'reveal', 'dish'].includes(local.value)) return
  if (e.status === 404) { failed.value = tr('This order could not be found any more.'); local.value = 'error' }
})

// ── settings, sound, keys ──
const volumes = () => ({ music: arcade.value.music ? ks.value.music : 0, ambience: arcade.value.music ? ks.value.ambience : 0, sfx: ks.value.sfx })
watch(ks, (v) => { engine?.setOptions({ quality: v.quality }); audio?.setVolumes(volumes()) }, { deep: true })
watch(() => [arcade.value.sound, arcade.value.music], () => {
  audio?.setEnabled(arcade.value.sound); audio?.setMusic(arcade.value.music); audio?.setVolumes(volumes())
}, { flush: 'post' })
watch(reducedMotion, (r) => engine?.setOptions({ reducedMotion: r }))
// Full screen hides the browser's tabs and address bar, so more of the kitchen fits above the ingredient counter.
const fullscreen = ref(false)
const canFullscreen = ref(false)
function onFullscreen() { fullscreen.value = !!document.fullscreenElement; canFullscreen.value = !!document.fullscreenEnabled }
function toggleFullscreen() {
  if (document.fullscreenElement) document.exitFullscreen().catch(() => {})
  else document.documentElement.requestFullscreen().catch(() => {})
}
function toggleSound() { arcade.value.sound = !arcade.value.sound; if (arcade.value.sound) arcade.value.music = true }
function openPause() { paused.value = true; engine?.pause() }
function closePause() { paused.value = false; engine?.resume() }

// The "How to play" guide pauses the game while it is open (and resumes it if the guide paused it).
const help = useHowTo()
let helpPaused = false
watch(help.open, (o) => {
  if (o && !paused.value && !['loading', 'error', 'intro'].includes(local.value)) { helpPaused = true; openPause() }
  else if (!o && helpPaused) { helpPaused = false; closePause() }
})
function typing(e: Event) { const el = e.target as HTMLElement; return el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT') }
function onKey(e: KeyboardEvent) {
  if (local.value === 'intro' && ['Escape', ' ', 'Enter'].includes(e.key)) { e.preventDefault(); skipIntro(); return }
  if (e.key !== 'Escape' || typing(e)) return
  e.preventDefault()
  if (paused.value) closePause()
  else if (showRecipe.value) showRecipe.value = false
  else if (local.value === 'confirm') backToCounter()
  else openPause()
}
function onPointer(e: PointerEvent) { const r = (e.currentTarget as HTMLElement).getBoundingClientRect(); pointer.value = { x: e.clientX - r.left, y: e.clientY - r.top } }
const confetti = Array.from({ length: 28 }, (_, i) => ({ left: `${(i * 37) % 100}%`, delay: `${(i % 7) * 0.12}s`, color: ['#ef5350', '#ffb84d', '#65b741', '#32b8b2', '#ff9d42'][i % 5] }))
</script>

<template>
  <div class="fw" :class="{ flat }" :style="{ top: `${top}px` }" :data-state="STATE" @pointermove="onPointer">
    <div v-if="flat" ref="stageEl" class="view" role="img"
         :aria-label="$t('Cartoon kitchen: the waiter, Inspector Hana at the pass, Chef Ray and Nutritionist Mei at the island, and Judge Kai\'s table. Every action is also available from the buttons on screen.')" />
    <canvas v-else ref="canvas" class="view" tabindex="-1"
            :aria-label="$t('3D view of the Fridge Wars restaurant. Every action is also available from the buttons on screen.')" />

    <!-- loading / failure -->
    <div v-if="local === 'loading'" class="center" role="status"><span class="spin" aria-hidden="true" /> {{ $t('Opening the restaurant…') }}</div>
    <div v-if="local === 'error'" class="center">
      <div class="panel">
        <h2>{{ $t('Something went wrong') }}</h2>
        <p>{{ failed || $t('The restaurant could not load.') }}</p>
        <div class="row">
          <button v-if="ready" type="button" class="btn" @click="again">{{ $t('Start a new order') }}</button>
          <button type="button" class="btn ghost" @click="emit('classic')">{{ $t('Use the classic board') }}</button>
        </div>
      </div>
    </div>

    <!-- opening cinematic -->
    <template v-if="local === 'intro'">
      <div v-if="introStep === 'outside' || introStep === ''" class="title-card" aria-hidden="true">
        <p class="logo">{{ $t('FRIDGE WARS') }}</p><p class="subl">{{ $t('Leftover Legends') }}</p>
      </div>
      <button type="button" class="skip" @click="skipIntro">{{ $t('Skip intro ⏭') }}</button>
    </template>

    <!-- HUD -->
    <header v-if="!['loading', 'error', 'intro'].includes(local)" class="hud">
      <div class="brand">
        <b>{{ $t('FRIDGE WARS') }}</b>
        <span class="obj">{{ objective }}</span>
      </div>
      <div v-if="live" class="stage" role="status" aria-live="polite">
        <span class="who">{{ $t(STAGE_WHO[status] || 'Kitchen') }}<template v-if="redoNo"> {{ $t('· redo {0} of 2', [(redoNo)]) }}</template></span>
        <span class="what">{{ stageText }}</span>
        <ol class="dots" :aria-label="$t('Kitchen progress')">
          <li v-for="p in progress" :key="p.stage" :class="{ done: p.done, active: p.active }">
            <span class="sr-only">{{ $t(STEP_LABEL[p.stage] || p.stage) }}: {{ p.active ? $t('in progress') : p.done ? $t('done') : $t('waiting') }}</span>
            <i aria-hidden="true" />{{ $t(STEP_LABEL[p.stage] || p.stage) }}
          </li>
        </ol>
      </div>
      <div class="tools">
        <span v-if="me" class="me" :title="me.username">{{ me.username.slice(0, 1).toUpperCase() }}</span>
        <button type="button" class="ico" :aria-pressed="arcade.sound" :aria-label="arcade.sound ? $t('Turn sound off') : $t('Turn sound on')" @click="toggleSound">{{ arcade.sound ? '🔊' : '🔇' }}</button>
        <button v-if="canFullscreen" type="button" class="ico" :aria-pressed="fullscreen" :aria-label="fullscreen ? $t('Exit full screen') : $t('Full screen')"
                :title="fullscreen ? $t('Exit full screen') : $t('Full screen')" @click="toggleFullscreen">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <path v-if="fullscreen" d="M9 3v6H3M15 3v6h6M9 21v-6H3M15 21v-6h6" /><path v-else d="M3 9V3h6M21 9V3h-6M3 15v6h6M21 15v6h-6" />
          </svg>
        </button>
        <button type="button" class="ico" :aria-label="$t('How to play')" :title="$t('How to play')" @click="help.show()">?</button>
        <button type="button" class="ico" :aria-label="$t('Pause and settings')" @click="openPause">⏸</button>
        <NuxtLink to="/games/kitchen/leaderboard" class="ico" :aria-label="$t('Leaderboard')">🏆</NuxtLink>
      </div>
    </header>

    <!-- waiter / crew subtitles -->
    <p v-if="subtitle && !paused" class="sub" :class="{ high: local === 'confirm' }"><b>{{ subtitle.who }}</b> {{ subtitle.text }}</p>
    <p v-if="hoverLabel && local === 'select'" class="tip" :style="{ left: `${pointer.x + 14}px`, top: `${pointer.y + 14}px` }" aria-hidden="true">{{ hoverLabel }}</p>
    <p v-if="toast" class="toast" role="alert">{{ toast }}</p>
    <p v-if="live && error && error.status !== 404" class="toast soft" role="status">{{ $t('Connection hiccup — still checking on your order…') }}</p>
    <p v-if="live && order?.order?.rejected?.length" class="setaside">{{ $t('🔍 Inspector Hana set aside: {0}', [(order.order.rejected.map(labelOf).join(', '))]) }}</p>

    <!-- ingredient counter controls (keyboard / touch twin of the 3D trays) -->
    <section v-if="local === 'select' || local === 'submitting'" class="dock" :aria-label="$t('Ingredient counter')">
      <div class="left">
        <div class="tabs" role="tablist" :aria-label="$t('Ingredient categories')">
          <button v-for="c in CATEGORIES" :key="c.id" type="button" role="tab" :aria-selected="cat === c.id" @click="setCat(c.id)">{{ $t(c.label) }}</button>
        </div>
        <div class="shelf" role="group" :aria-label="$t('{0} — press to add or remove', [$t(CATEGORIES.find((c) => c.id === cat)?.label || '')])">
          <button v-for="f in shelf" :key="f.id" type="button" class="food" :aria-pressed="items.includes(f.id)"
                  :disabled="local !== 'select' || (full && !items.includes(f.id))" @click="addItem(f.id)">
            <img :src="iconOf(f.id)" alt="" aria-hidden="true" draggable="false">{{ $t(f.label) }}
          </button>
        </div>
        <form class="special" @submit.prevent="addCustom">
          <label for="fw-special" class="sr-only">{{ $t('Special order: type another ingredient') }}</label>
          <input id="fw-special" v-model="custom" maxlength="40" :placeholder="$t('Special order… type an ingredient')" :disabled="full || local !== 'select'" autocomplete="off">
          <button type="submit" class="btn sm ghost" :disabled="!custom.trim() || full || local !== 'select'">{{ $t('Add') }}</button>
        </form>
      </div>
      <div class="bowlbox">
        <div class="bowlhead"><b>{{ $t('Your bowl') }}</b> <span class="count" :class="{ full }">{{ items.length }}/{{ MAX_INGREDIENTS }}</span>
          <button v-if="items.length" type="button" class="link" :disabled="local !== 'select'" @click="clearBowl">{{ $t('Clear') }}</button></div>
        <ul class="inbowl">
          <li v-for="i in items" :key="i"><span>{{ labelOf(i) }}<em v-if="!FOOD[i]" :title="$t('Special order')"> ✦</em></span>
            <button type="button" :aria-label="$t('Remove {0}', [(labelOf(i))])" :disabled="local !== 'select'" @click="removeItem(i)">✕</button></li>
          <li v-if="!items.length" class="empty">{{ $t('Empty — click a tray, drag food into the bowl, or use the buttons.') }}</li>
        </ul>
        <button type="button" class="give" :disabled="local !== 'select'" @click="give">
          <span v-if="local === 'submitting'" class="spin" aria-hidden="true" />{{ $t('GIVE BOWL TO WAITER') }}
        </button>
      </div>
    </section>

    <KitchenOrderCard v-if="local === 'confirm' || local === 'submitting'" v-model:answer="answer" v-model:servings="servings"
                      :items="items" :busy="local === 'submitting'" error="" @back="backToCounter" @send="send" />

    <!-- served: inspect the plate -->
    <section v-if="local === 'dish' && dish" class="dishbar" :aria-label="$t('Your served dish')">
      <p class="kick">{{ $t('Signature dish') }}</p>
      <h2>{{ dish.recipe?.title }}</h2>
      <p class="hint">{{ flat ? $t('The plate is an illustration of the recipe') : $t('Drag to turn the plate · scroll to zoom · the plate is an illustration of the recipe') }}</p>
      <div class="row">
        <button type="button" class="btn ghost" @click="showRecipe = !showRecipe">{{ showRecipe ? $t('Hide recipe') : $t('Recipe card') }}</button>
        <button type="button" class="btn" @click="present">{{ $t('Present to Judge Kai ▶') }}</button>
      </div>
    </section>

    <!-- served: the verdict (the server's score, revealed) -->
    <section v-if="local === 'score' && dish" class="verdict" role="dialog" aria-modal="true" aria-labelledby="fw-v">
      <div v-if="!reducedMotion" class="confetti" aria-hidden="true"><i v-for="(c, n) in confetti" :key="n" :style="{ left: c.left, animationDelay: c.delay, background: c.color }" /></div>
      <div class="vcard">
        <template v-if="flat"><img :src="`${ART}diner1_happy.webp`" alt="" class="diner l"><img :src="`${ART}diner2_happy.webp`" alt="" class="diner r"></template>
        <p class="kick">{{ $t('Judge Kai\'s verdict') }}</p>
        <h2 id="fw-v">{{ dish.recipe?.title }}</h2>
        <p class="big" :aria-label="$t('{0} out of 10', [(verdictScore)])"><b>{{ shownScore }}</b>/10</p>
        <p class="quote">“{{ dish.verdict?.comment }}”</p>
        <p class="ok">{{ $t('✓ Passed (pass mark {0}) · served', [(order?.pass_score)]) }}</p>
        <button type="button" class="btn" @click="results">{{ $t('See results') }}</button>
      </div>
    </section>

    <!-- refused or failed: explained, never plated -->
    <section v-if="local === 'refused' && order" class="verdict" role="dialog" aria-modal="true" aria-labelledby="fw-r">
      <div class="vcard bad">
        <template v-if="flat"><img :src="`${ART}diner1_sad.webp`" alt="" class="diner l"><img :src="`${ART}diner2_sad.webp`" alt="" class="diner r"></template>
        <p class="kick">{{ order.status === 'failed' ? $t('Kitchen problem') : $t('Not served') }}</p>
        <h2 id="fw-r">{{ order.status === 'failed' ? $t('The kitchen could not finish') : $t('The dish was refused') }}</h2>
        <p class="why">{{ order.reason }}</p>
        <p v-if="order.order?.rejected?.length" class="small">{{ $t('Set aside by Inspector Hana: {0}', [(order.order.rejected.map(labelOf).join(', '))]) }}</p>
        <p class="small">{{ $t('No dish was served, so there is no plate to show.') }}</p>
        <button type="button" class="btn" @click="results">{{ $t('See results') }}</button>
      </div>
    </section>

    <KitchenResults v-if="local === 'results' && order" :order="order" @recipe="showRecipe = true" @again="again" />
    <div v-if="showRecipe && dish" class="recipewrap">
      <KitchenRecipeCard :dish="dish" :servings="order?.order?.servings || servings" :set-aside="order?.set_aside" illustrative :show-verdict="local === 'results'" @close="showRecipe = false" />
    </div>

    <p v-if="['select', 'confirm'].includes(local)" class="disc"><span aria-hidden="true">ⓘ</span> {{ $t('A fun simulation, not medical or food-safety advice.') }}</p>
    <KitchenPause v-if="paused" :flat="flat" :can3d="can3d" @resume="closePause" @classic="emit('classic')" @view="(v) => emit('view', v)" />
    <p class="sr-only" aria-live="polite">{{ announce }}</p>
  </div>
</template>

<style scoped>
.fw {
  --fw-paper: #fff2dc; --fw-orange: #ffb84d; --fw-red: #ef5350; --fw-green: #65b741; --fw-teal: #32b8b2; --fw-brown: #70452c;
  --fw-steel: #c5ced6; --fw-ink: #38251b; --fw-amber: #ff9d42;
  position: fixed; left: 0; right: 0; bottom: 0; z-index: 20; overflow: hidden; background: #fbe7c6; color: var(--fw-ink); font-family: var(--font-ui);
}
.view { position: absolute; inset: 0; width: 100%; height: 100%; display: block; touch-action: none; outline: none; }
.center { position: absolute; inset: 0; display: grid; place-items: center; font-weight: 800; color: var(--fw-brown); grid-auto-flow: column; gap: 10px; align-content: center; justify-content: center; z-index: 5; }
.panel { background: var(--fw-paper); border: 3px solid var(--fw-red); border-radius: 16px; padding: 20px; max-width: 460px; text-align: center; }
.panel h2 { margin: 0 0 6px; }
.spin { width: 16px; height: 16px; border-radius: 50%; border: 3px solid currentColor; border-top-color: transparent; animation: spin 1s linear infinite; display: inline-block; }
@keyframes spin { to { transform: rotate(360deg); } }

.title-card { position: absolute; left: 0; right: 0; bottom: 18%; text-align: center; pointer-events: none; animation: fadein 1.2s ease both; }
.logo { margin: 0; font: 900 clamp(2.6rem, 1.6rem + 5vw, 5.5rem) var(--font-display); color: var(--fw-orange); letter-spacing: .04em; text-shadow: 0 4px 0 #b5651d, 0 0 40px rgb(255 184 77 / .6); }
.subl { margin: 0; font: italic 700 1.4rem Georgia, serif; color: var(--fw-paper); text-shadow: 0 2px 8px #000a; }
@keyframes fadein { from { opacity: 0; transform: translateY(12px); } }
.skip { position: absolute; right: 16px; bottom: 16px; z-index: 10; font: 800 14px var(--font-ui); background: rgb(255 242 220 / .92); color: var(--fw-ink); border: 2px solid var(--fw-orange); border-radius: 999px; padding: 8px 16px; cursor: pointer; }

.hud { position: absolute; top: 10px; left: 10px; right: 10px; display: flex; align-items: flex-start; justify-content: space-between; gap: 10px; pointer-events: none; z-index: 8; }
.hud > * { pointer-events: auto; }
.brand { background: var(--fw-ink); color: var(--fw-paper); border-radius: 12px; padding: 6px 12px; display: flex; flex-direction: column; box-shadow: 0 4px 0 #1f140e; }
.brand b { font: 900 15px var(--font-display); color: var(--fw-orange); letter-spacing: .06em; }
.obj { font: 700 12px var(--font-ui); text-transform: uppercase; letter-spacing: .08em; }
.stage { background: rgb(255 242 220 / .95); border: 3px solid var(--fw-teal); border-radius: 14px; padding: 6px 14px; text-align: center; max-width: min(520px, 50vw); }
.stage .who { display: block; font: 800 11px var(--font-mono); text-transform: uppercase; letter-spacing: .14em; color: var(--fw-teal); }
.stage .what { display: block; font: 800 15px var(--font-ui); }
.dots { display: flex; gap: 6px; justify-content: center; list-style: none; margin: 4px 0 0; padding: 0; font: 700 10.5px var(--font-ui); color: #9b8670; }
.dots li { display: flex; align-items: center; gap: 3px; }
.dots i { width: 9px; height: 9px; border-radius: 50%; background: #e3cfb0; }
.dots li.done { color: var(--fw-green); } .dots li.done i { background: var(--fw-green); }
.dots li.active { color: var(--fw-ink); } .dots li.active i { background: var(--fw-orange); box-shadow: 0 0 0 3px rgb(255 184 77 / .4); animation: pulse 1s ease-in-out infinite alternate; }
@keyframes pulse { to { transform: scale(1.3); } }
.tools { display: flex; gap: 6px; align-items: center; }
.ico, .me { width: 40px; height: 40px; border-radius: 12px; border: 0; background: var(--fw-paper); color: var(--fw-ink); display: grid; place-items: center; font-size: 18px; cursor: pointer; text-decoration: none; box-shadow: 0 3px 0 #d9bf98; }
.me { background: var(--fw-teal); color: #fff; font-weight: 900; cursor: default; }
.ico:focus-visible, .btn:focus-visible, .give:focus-visible, .tabs button:focus-visible, .food:focus-visible, .skip:focus-visible { outline: 3px solid var(--fw-teal); outline-offset: 2px; }

.sub { position: absolute; left: 50%; transform: translateX(-50%); bottom: 230px; max-width: min(640px, 92vw); margin: 0; background: rgb(56 37 27 / .9); color: var(--fw-paper); padding: 8px 16px; border-radius: 14px; font-size: 15px; z-index: 9; text-align: center; }
.sub b { color: var(--fw-orange); margin-right: 6px; }
.sub.high { bottom: auto; top: 70px; }
[data-state='INTRO'] .sub { bottom: 70px; }
.fw:not([data-state='SELECTING_INGREDIENTS']):not([data-state='SUBMITTING_ORDER']):not([data-state='INTRO']) .sub:not(.high) { bottom: 24px; }
.tip { position: absolute; margin: 0; background: var(--fw-ink); color: var(--fw-paper); font: 700 12px var(--font-ui); padding: 4px 8px; border-radius: 8px; pointer-events: none; z-index: 9; }
.toast { position: absolute; top: 70px; left: 50%; transform: translateX(-50%); margin: 0; background: #ffe3e0; color: #7f1d1d; border: 2px solid var(--fw-red); padding: 8px 14px; border-radius: 12px; font-weight: 700; z-index: 12; max-width: min(560px, 92vw); }
.toast.soft { background: var(--fw-paper); color: var(--fw-ink); border-color: var(--fw-orange); top: 116px; }
.setaside { position: absolute; left: 10px; bottom: 10px; margin: 0; background: rgb(255 242 220 / .95); border-radius: 10px; padding: 6px 12px; font-size: 13px; font-weight: 600; z-index: 8; }

.dock { position: absolute; left: 10px; right: 10px; bottom: 10px; display: grid; grid-template-columns: minmax(0, 1fr) 300px; gap: 10px; z-index: 8; }
.left, .bowlbox { background: rgb(255 242 220 / .94); border-radius: 16px; padding: 8px 10px; box-shadow: 0 6px 20px rgb(56 37 27 / .25); border: 2px solid #f0d9b5; min-width: 0; }
.left { display: flex; flex-direction: column; gap: 6px; }
.tabs { display: flex; gap: 6px; overflow-x: auto; }
.tabs button { flex: none; font: 800 13px var(--font-ui); border: 0; border-radius: 999px; padding: 6px 14px; min-height: 36px; background: #fff; color: var(--fw-ink); cursor: pointer; box-shadow: inset 0 0 0 2px #ecd6b3; }
.tabs button[aria-selected='true'] { background: var(--fw-orange); box-shadow: 0 3px 0 #d68a1f; }
.shelf { display: flex; gap: 6px; overflow-x: auto; padding-bottom: 2px; }
.food { flex: none; display: inline-flex; align-items: center; gap: 6px; font: 700 13px var(--font-ui); border: 2px solid #ecd6b3; background: #fff; color: var(--fw-ink); border-radius: 10px; padding: 4px 10px; min-height: 36px; cursor: pointer; }
.food img { width: 22px; height: 22px; flex: none; }
.food[aria-pressed='true'] { border-color: var(--fw-green); background: #e8f6df; }
.food[aria-pressed='true']::after { content: '✓'; color: var(--fw-green); font-weight: 900; }
.food:disabled { opacity: .45; cursor: not-allowed; }
.special { display: flex; gap: 6px; }
.special input { flex: 1; min-width: 0; border: 2px solid #ecd6b3; border-radius: 10px; padding: 6px 10px; font: 600 13px var(--font-ui); background: #fff; color: var(--fw-ink); }
.bowlbox { display: flex; flex-direction: column; gap: 6px; }
.bowlhead { display: flex; align-items: center; gap: 8px; }
.count { font: 900 14px var(--font-mono); background: var(--fw-teal); color: #fff; border-radius: 999px; padding: 1px 8px; }
.count.full { background: var(--fw-red); }
.link { margin-left: auto; border: 0; background: none; color: var(--fw-red); font-weight: 800; cursor: pointer; text-decoration: underline; }
.inbowl { list-style: none; margin: 0; padding: 0; display: flex; flex-wrap: wrap; gap: 4px; max-height: 64px; overflow-y: auto; }
.inbowl li { display: inline-flex; align-items: center; gap: 2px; background: #fff; border-radius: 999px; padding: 1px 2px 1px 9px; font-size: 12px; font-weight: 700; border: 1px solid #ecd6b3; }
.inbowl li button { border: 0; background: none; cursor: pointer; color: #9b8670; width: 22px; height: 22px; border-radius: 50%; }
.inbowl li.empty { border: 0; background: none; padding: 0; font-weight: 500; color: #8a7461; }
.give { font: 900 15px var(--font-display); letter-spacing: .04em; border: 0; border-radius: 14px; min-height: 48px; background: var(--fw-red); color: #fff; cursor: pointer; box-shadow: 0 5px 0 #b53a37; display: inline-flex; gap: 8px; align-items: center; justify-content: center; }
.give:hover:not(:disabled) { filter: brightness(1.06); transform: translateY(-1px); }
.give:disabled { opacity: .6; cursor: not-allowed; }
.disc { position: absolute; right: 12px; bottom: 6px; margin: 0; font-size: 11px; color: #6d5a4b; z-index: 9; pointer-events: none; }
.dock ~ .disc { bottom: auto; top: 58px; }

.btn { font: 800 14px var(--font-ui); border: 0; border-radius: 12px; padding: 0 16px; min-height: 44px; background: var(--fw-red); color: #fff; cursor: pointer; box-shadow: 0 4px 0 #b53a37; display: inline-flex; align-items: center; text-decoration: none; }
.btn.ghost { background: #fff; color: var(--fw-ink); border: 2px solid #d8c3a3; box-shadow: none; }
.btn.sm { min-height: 34px; padding: 0 12px; }
.btn:disabled { opacity: .5; cursor: not-allowed; }
.row { display: flex; gap: 8px; justify-content: center; flex-wrap: wrap; }

.dishbar { position: absolute; left: 50%; bottom: 16px; transform: translateX(-50%); width: min(560px, 94vw); background: rgb(255 242 220 / .96); border: 3px solid var(--fw-orange); border-radius: 18px; padding: 10px 16px 14px; text-align: center; z-index: 8; animation: fadein .6s ease both; }
.kick { margin: 0; font: 900 12px var(--font-mono); letter-spacing: .24em; text-transform: uppercase; color: var(--fw-red); }
.dishbar h2, .vcard h2 { margin: 2px 0; font: 900 1.5rem var(--font-display); }
.hint { margin: 0 0 8px; font-size: 12px; color: #6d5a4b; }
.verdict { position: absolute; inset: 0; display: grid; place-items: center; z-index: 20; background: rgb(56 37 27 / .35); padding: 16px; }
.vcard { position: relative; width: min(440px, 100%); background: var(--fw-paper); border: 4px solid var(--fw-green); border-radius: 20px; padding: 20px; text-align: center; display: flex; flex-direction: column; gap: 6px; align-items: center; animation: pop .5s var(--ease-back, ease) both; }
.vcard.bad { border-color: var(--fw-red); }
@keyframes pop { from { transform: scale(.8); opacity: 0; } }
.big { margin: 0; font: 900 1.6rem var(--font-display); }
.big b { font-size: 4.6rem; color: var(--fw-green); line-height: 1; }
.quote { margin: 0; font-style: italic; }
.ok { margin: 0; font-weight: 800; color: #3d8a1f; }
.why { margin: 0; padding: 8px 12px; background: #ffe3e0; color: #7f1d1d; border-radius: 10px; font-weight: 700; }
.small { margin: 0; font-size: 13px; color: #6d5a4b; }
.confetti { position: absolute; inset: 0; overflow: hidden; pointer-events: none; }
.confetti i { position: absolute; top: -20px; width: 10px; height: 16px; border-radius: 2px; animation: fall 2.6s linear infinite; }
@keyframes fall { to { transform: translateY(110vh) rotate(720deg); } }
.recipewrap { position: absolute; z-index: 27; right: 12px; top: 64px; bottom: 12px; width: min(420px, calc(100vw - 24px)); display: flex; flex-direction: column; justify-content: flex-start; }
[data-state='DISH_SERVED'] .recipewrap { bottom: 190px; }

@media (max-width: 820px) {
  .dock { grid-template-columns: 1fr; }
  .stage { max-width: none; order: 3; flex-basis: 100%; }
  .hud { flex-wrap: wrap; }
  .sub { bottom: 300px; font-size: 14px; }
  .brand .obj { display: none; }
}
@media (prefers-reduced-motion: reduce) { .dots li.active i, .confetti i, .title-card, .vcard, .dishbar { animation: none; } }

/* 2D kitchen: the crew stand in the middle of the picture, so the kitchen status sits under the logo on the left,
   and the diners react beside the verdict card. */
.fw.flat .hud { flex-wrap: wrap; }
.fw.flat .stage { position: absolute; left: 0; top: 56px; max-width: min(360px, 60vw); text-align: left; }
.fw.flat .stage .dots { justify-content: flex-start; flex-wrap: wrap; }
.fw.flat .toast.soft { top: 150px; }
.diner { position: absolute; bottom: -8px; width: 150px; height: 225px; object-fit: contain; pointer-events: none; z-index: -1; }
.diner.l { left: -150px; } .diner.r { right: -150px; }
@media (max-width: 820px) { .diner { display: none; } .fw.flat .stage { position: static; max-width: none; } }
</style>
