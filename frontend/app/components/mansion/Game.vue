<script setup lang="ts">
// The 3D detective mode. The engine draws the manor; every game action still goes through useMystery to the
// server, and everything shown here (evidence, statements, verdict) comes from the server's public view.
import type { MansionEngine, Target } from '~/game/mansion/engine'
import type { MansionAudio } from '~/game/mansion/audio'

const props = defineProps<{ m: ReturnType<typeof useMystery> }>()
const emit = defineEmits<{ classic: [] }>()
const m = props.m
const { game, busy, error, streaming } = m
const ms = useMansionSettings()
const { settings: arcade, reducedMotion } = useSettings()
const { play, claimMusic } = useSfx()
const releaseMusic = claimMusic()   // this screen plays its own music and background sounds

const canvas = ref<HTMLCanvasElement | null>(null)
let engine: MansionEngine | null = null
let audio: MansionAudio | null = null
type Overlay = null | 'notebook' | 'map' | 'pause' | 'talk' | 'inspect' | 'files' | 'deduce' | 'ending'
const phase = ref<'title' | 'loading' | 'intro' | 'titlecard' | 'resume' | 'play'>('title')
const introPhase = ref('')
const overlay = ref<Overlay>(null)
const prompt = ref<Target | null>(null)
const nearby = ref<Target[]>([])
const roomKey = ref<string>('hall')
const roomName = ref('Entrance hall')
const locked = ref(false)
const portraits = ref<Record<string, string>>({})
const drawn = ref(false)          // true when the drawn portraits (public/art/mansion/) replace the 3D snapshots
const talkTo = ref('')
const pendingQuestion = ref('')
const inspecting = ref<{ id: string; name: string; text: string; evidence: boolean; fresh: boolean } | null>(null)
const subtitle = ref<{ who: string; text: string } | null>(null)
const failed = ref('')
const top = ref(64)
const touchUI = ref(false)
const player = ref({ x: 4, z: 4.6, yaw: 0 })
let subTimer = 0
let posTimer = 0

// While a suspect's answer streams in, their drawn portrait talks (the same pose for every suspect).
const talkFace = computed(() => drawn.value && streaming.value ? mansionArt(nameOf(talkTo.value), 'talking') : portraits.value[talkTo.value])
// The ending shows the accused only when the case is solved; the caught culprit looks downcast.
const endFace = computed(() => drawn.value ? mansionArt(nameOf(game.value?.accused?.suspect), 'sad') : portraits.value[game.value?.accused?.suspect])
const playing = computed(() => game.value?.status === 'playing')
const over = computed(() => ['won', 'lost'].includes(game.value?.status))
const objective = computed(() => tr(objectiveText()))
function objectiveText() {
  if (!game.value) return ''
  if (over.value) return game.value.status === 'won' ? 'Case solved' : 'Case closed — unsolved'
  if (game.value.status === 'confirming') return 'Confirm your accusation'
  if (game.value.clues.length < 6) return 'Investigate the death of Adrian Vale'
  return 'Question the guests, then make your accusation'
}
const verdictLine = computed(() => [...(game.value?.history || [])].reverse().find((h: any) => h.who === 'Verdict')?.text)
const nameOf = (id?: string, list = 'suspects') => game.value?.[list]?.find((x: any) => x.id === id)?.name || id || ''

onMounted(async () => {
  top.value = Math.round(document.querySelector('header')?.getBoundingClientRect().bottom || 64)
  touchUI.value = window.matchMedia('(pointer: coarse)').matches
  window.addEventListener('keydown', onKey)
  if (!game.value) await m.resume()
  if (game.value) await boot(false)
})
onBeforeUnmount(() => {
  releaseMusic()
  window.removeEventListener('keydown', onKey)
  clearInterval(posTimer); clearTimeout(subTimer)
  engine?.dispose(); engine = null
  audio?.dispose(); audio = null
})

async function begin() {
  play('click')
  await m.newCase()
  if (game.value && !error.value) await boot(true)
}

async function boot(fresh: boolean) {
  failed.value = ''
  phase.value = 'loading'
  await nextTick()
  try {
    if (!engine) {
      const [{ MansionEngine }, { MansionAudio }] = await Promise.all([import('~/game/mansion/engine'), import('~/game/mansion/audio')])
      engine = new MansionEngine(canvas.value!, { quality: ms.value.quality, reducedMotion: reducedMotion.value, sensitivity: ms.value.sensitivity, invertY: ms.value.invertY })
      wire(engine)
      await engine.init(game.value, game.value.examined || [])
      portraits.value = engine.portraits()
      const art = await loadMansionPortraits(game.value.suspects || []).catch(() => null)
      if (art) { portraits.value = art; drawn.value = true }
      audio = new MansionAudio()
      audio.setVolumes(volumes())
      audio.setEnabled(arcade.value.sound)
      posTimer = window.setInterval(() => { if (engine) player.value = engine.playerPosition }, 250)
    } else engine.setExamined(game.value.examined || [])
    if (over.value) { engine.startExploring(); phase.value = 'play'; runEnding(true); return }
    if (fresh && ms.value.intro && !reducedMotion.value) {
      phase.value = 'intro'
      audio?.setRoom('outside')
      engine.playIntro()
    } else {
      engine.startExploring()
      phase.value = fresh ? 'titlecard' : 'resume'
    }
  } catch (e: any) {
    failed.value = e?.message || tr('The 3D view could not start on this device.')
    phase.value = 'title'
  }
}

function wire(e: MansionEngine) {
  e.on('prompt', (t) => (prompt.value = t))
  e.on('nearby', (l) => (nearby.value = l))
  e.on('room', (k, name) => { roomKey.value = k; roomName.value = name; audio?.setRoom(k) })
  e.on('lock', (l) => {
    locked.value = l
    if (!l && phase.value === 'play' && overlay.value === null) overlay.value = 'pause'
  })
  e.on('interact', onInteract)
  e.on('sound', (cue, s) => {
    if (cue === 'step') audio?.step()
    else if (cue === 'door') audio?.door()
    else if (cue === 'thunder') audio?.thunder(s)
    else audio?.whoosh()
  })
  e.on('intro', (p) => {
    introPhase.value = p
    if (p === 'inside') audio?.setRoom('hall')
    if (p === 'done') phase.value = 'titlecard'
  })
}

/** Start (or resume) walking. Called from a click, so pointer lock is allowed. */
function enter() {
  phase.value = 'play'
  overlay.value = null
  engine?.startExploring()
  relock()
}
function relock() { if (!touchUI.value) setTimeout(() => engine?.lock(), 0) }
// The "How to play" guide opens over the pause menu, so walking stops and the mouse is free while reading.
const help = useHowTo()
watch(help.open, (o) => { if (o && phase.value === 'play' && overlay.value === null) overlay.value = 'pause' })
function skipIntro() { engine?.skipIntro(); audio?.setRoom('hall') }

// Movement only while nothing else is open.
watch([overlay, phase], () => engine?.setEnabled(phase.value === 'play' && overlay.value === null))

function close() {
  const o = overlay.value
  if (o === 'talk') { engine?.releaseFocus(); engine?.setTalking(null) }
  if (o === 'inspect') engine?.endInspect()
  if (o === 'ending') engine?.endEnding()
  overlay.value = null
  if (phase.value === 'play') relock()
}
function open(o: Exclude<Overlay, null>) {
  if (phase.value !== 'play') return
  if (overlay.value === 'talk' || overlay.value === 'inspect') close()
  overlay.value = o
  play('click')
}

function say(who: string, text: string, ms_ = 5000) {
  if (!ms.value.subtitles && who) return
  subtitle.value = { who, text }
  clearTimeout(subTimer)
  subTimer = window.setTimeout(() => (subtitle.value = null), ms_)
}

function onInteract(t: Target) {
  if (phase.value !== 'play' || overlay.value) return
  if (t.kind === 'suspect') {
    talkTo.value = t.id
    overlay.value = 'talk'
    engine?.focusSuspect(t.id)
    return
  }
  if (t.kind === 'files') { overlay.value = 'files'; return }
  if (t.kind === 'object') examine(t.id, t.label)
}

async function examine(id: string, name: string) {
  if (!game.value) return
  const already = (game.value.examined || []).includes(id)
  if (!already) {
    if (!playing.value) { say('', tr('The case is closed. Nothing more can be examined.')); return }
    if (busy.value) return
    say('', tr('Examining the {0}…', [tr(name).toLowerCase()]), 2500)
    await m.examine(id)
    if (error.value) return
  }
  const h = [...(game.value.history || [])].reverse().find((x: any) => x.object === id)
  const text = h?.text || tr('You have already examined this closely.')
  const evidence = h?.who === 'Evidence'
  inspecting.value = { id, name, text, evidence, fresh: !already && evidence }
  if (!already && evidence) play('evidence')
  engine?.setExamined(game.value.examined || [])
  engine?.inspect(id, text, window.innerWidth > 820)
  overlay.value = 'inspect'
  subtitle.value = null
}

async function ask(q: string) {
  pendingQuestion.value = q
  play('click')
  await m.ask(talkTo.value, q)
  pendingQuestion.value = ''
}
watch(streaming, (s) => engine?.setTalking(s && overlay.value === 'talk' ? talkTo.value : null))

async function consult(q: string) { await m.files(q) }
async function accuse(s: string, w: string) { await m.accuse(s, w) }
async function confirm(yes: boolean) { await m.confirm(yes) }

watch(() => game.value?.status, (s, old) => {
  if (!old) return
  if (s === 'confirming') play('reveal')
  if ((s === 'won' || s === 'lost') && old !== s) runEnding(false)
})
function runEnding(instant: boolean) {
  overlay.value = null
  engine?.playEnding(game.value.status, game.value.accused?.suspect)
  play(game.value.status === 'won' ? 'victory' : 'failure')
  setTimeout(() => { if (over.value) overlay.value = 'ending' }, instant || reducedMotion.value ? 300 : 6500)
}
async function newCase() {
  overlay.value = null
  engine?.endEnding()
  await m.newCase()
  if (!game.value || error.value) return
  engine?.setExamined([])
  await boot(true)
}

// Subtitles for new history lines (when not already shown in a dialogue panel).
watch(() => game.value?.history?.length, (n, before) => {
  if (!n || before === undefined || n <= before) return
  const h = game.value.history[n - 1]
  if (overlay.value === 'talk' || overlay.value === 'files' || overlay.value === 'inspect') return
  if (h.who === 'Detective') return
  say(h.who === 'Detective notes' ? '' : h.who, h.text, 7000)
})
watch(error, (e) => e && play('error'))

const volumes = () => ({ music: arcade.value.music ? ms.value.music : 0, ambience: arcade.value.music ? ms.value.ambience : 0, sfx: ms.value.sfx })
watch(ms, (v) => {
  engine?.setOptions({ quality: v.quality, sensitivity: v.sensitivity, invertY: v.invertY })
  audio?.setVolumes(volumes())
}, { deep: true })
watch(() => [arcade.value.sound, arcade.value.music], () => {
  audio?.setEnabled(arcade.value.sound)
  audio?.setVolumes(volumes())
}, { flush: 'post' })
watch(reducedMotion, (r) => engine?.setOptions({ reducedMotion: r }))

function typing(e: Event) { const el = e.target as HTMLElement; return el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT' || el.isContentEditable) }
function onKey(e: KeyboardEvent) {
  if (phase.value === 'intro' && (e.key === 'Escape' || e.key === ' ' || e.key === 'Enter')) { e.preventDefault(); skipIntro(); return }
  if (phase.value !== 'play' || typing(e)) return
  const o = overlay.value
  if (e.key === 'Escape') {
    if (o === 'ending') return
    e.preventDefault()
    if (o) close(); else overlay.value = 'pause'
    return
  }
  if (e.code === 'Tab' && (o === null && (locked.value || document.activeElement === document.body || document.activeElement === canvas.value))) {
    e.preventDefault(); open('notebook'); return
  }
  if (e.code === 'KeyM' && (o === null || o === 'map')) { e.preventDefault(); o === 'map' ? close() : open('map'); return }
  if (e.code === 'KeyN' && (o === null || o === 'notebook')) { e.preventDefault(); o === 'notebook' ? close() : open('notebook'); return }
  if ((e.code === 'KeyE' || e.code === 'KeyF') && o === 'inspect') { e.preventDefault(); close() }
}
function travel(k: string) {
  engine?.teleport(k as any)
  close()
}
function useNearby(t: Target) { engine?.useById(t.kind, t.id) }
</script>

<template>
  <div class="mansion" :style="{ top: `${top}px` }" :data-phase="phase">
    <canvas ref="canvas" class="view" :class="{ hidden: phase === 'title' }" :aria-label="$t('First-person view of Vale Manor. Use the Nearby list or the map to move without a mouse.')" />

    <!-- Title screen (no case yet) -->
    <div v-if="phase === 'title'" class="card-screen">
      <div class="title-art" aria-hidden="true"><SceneArt kind="mansion" /></div>
      <div class="title-card">
        <p class="kicker">{{ $t('Case file №1 · a 3D detective story') }}</p>
        <h1 class="logo">{{ $t('Midnight Mansion') }}</h1>
        <p class="sub">{{ $t('The Clockmaker\'s Last Chime') }}</p>
        <p class="blurb">{{ $t('A storm, a dead clockmaker and five guests who all have something to hide. Walk the manor, examine what you find, question the guests face to face, and name the killer and the weapon. Twelve questions. One accusation.') }}</p>
        <GameError v-if="error" :message="retryText(error)" />
        <p v-if="failed" class="warnline">{{ $t('The 3D view could not start ({0}). You can still play on the classic board.', [(failed)]) }}</p>
        <div class="row">
          <GameButton variant="primary" size="lg" :loading="busy" @click="begin">{{ $t('Begin the investigation') }}</GameButton>
          <GameButton variant="ghost" @click="help.show()">{{ $t('How to play') }}</GameButton>
          <GameButton variant="ghost" @click="emit('classic')">{{ $t('Classic board') }}</GameButton>
        </div>
        <p class="keys">{{ $t('WASD move · Mouse look · E interact · F inspect · Tab / N notebook · M map · Esc pause') }}</p>
      </div>
    </div>

    <div v-if="phase === 'loading'" class="center-card" role="status">
      <span class="spin" aria-hidden="true" /> {{ $t('Building Vale Manor…') }}
    </div>

    <!-- Opening cinematic -->
    <MansionIntro v-if="phase === 'intro' || phase === 'titlecard' || phase === 'resume'" :phase="phase" :step="introPhase"
                  :intro="game?.intro || ''" :title="game?.title || ''" :touch="touchUI" @skip="skipIntro" @begin="enter" />

    <template v-if="phase === 'play' && game">
      <MansionHud :game="game" :objective="objective" :room="roomName" :prompt="overlay ? null : prompt" :nearby="overlay ? [] : nearby"
                  :subtitle="overlay ? null : subtitle" :locked="locked" :touch="touchUI" :busy="busy"
                  @use="useNearby" @open="open" />
      <div v-if="error && overlay !== 'talk' && overlay !== 'files' && overlay !== 'deduce'" class="toast"><GameError :message="retryText(error)" /></div>

      <MansionInterrogation v-if="overlay === 'talk'" :game="game" :suspect="talkTo" :portrait="talkFace" :streaming="streaming"
                            :busy="busy" :pending="pendingQuestion" :error="error ? retryText(error) : ''" @ask="ask" @close="close" />
      <MansionInspector v-if="overlay === 'inspect' && inspecting" v-bind="inspecting" @close="close" />
      <MansionFiles v-if="overlay === 'files'" :game="game" :busy="busy" :streaming="streaming" :error="error ? retryText(error) : ''" @ask="consult" @close="close" />
      <MansionNotebook v-if="overlay === 'notebook'" :game="game" :portraits="portraits" :victim="drawn ? VICTIM_CARD : ''" @close="close" @accuse="open('deduce')" />
      <MansionMap v-if="overlay === 'map'" :game="game" :room="roomKey" :player="player" @travel="travel" @close="close" />
      <MansionDeduction v-if="overlay === 'deduce' || game.status === 'confirming'" :game="game" :portraits="portraits" :busy="busy"
                        :error="error ? retryText(error) : ''" @accuse="accuse" @confirm="confirm" @close="close" />
      <MansionPause v-if="overlay === 'pause'" :can-accuse="game.status === 'playing'" @resume="close" @classic="emit('classic')" @open="open" />
      <MansionEnding v-if="overlay === 'ending'" :game="game" :verdict="verdictLine" :portrait="endFace"
                     :accused="nameOf(game.accused?.suspect)" :weapon="nameOf(game.accused?.weapon, 'weapons')" :busy="busy"
                     @new-case="newCase" @review="close" />
      <MansionTouch v-if="touchUI && overlay === null" :prompt="prompt" @move="(x, y) => engine?.setMove(x, y)" @look="(x, y) => engine?.look(x, y)"
                    @interact="engine?.interactCenter()" @open="open" />
    </template>
  </div>
</template>

<style scoped>
.mansion {
  --m-wood: #352219; --m-gold: #c6a15b; --m-candle: #f5c780; --m-green: #24382b; --m-wine: #641f2a; --m-night: #080d19; --m-paper: #ede6d6;
  --m-serif: 'Iowan Old Style', 'Palatino Linotype', Palatino, Georgia, serif;
  position: fixed; left: 0; right: 0; bottom: 0; z-index: 20; background: var(--m-night); overflow: hidden; color: var(--m-paper);
}
.view { position: absolute; inset: 0; width: 100%; height: 100%; display: block; touch-action: none; outline: none; }
.view.hidden { visibility: hidden; }
.card-screen { position: absolute; inset: 0; display: grid; place-items: center; padding: var(--s5); }
.title-art { position: absolute; inset: 0; opacity: .55; }
.title-art :deep(.scene) { position: absolute; inset: 0; }
.title-art::after { content: ''; position: absolute; inset: 0; background: radial-gradient(ellipse at center, rgb(8 13 25 / .55), rgb(8 13 25 / .95)); }
.title-card { position: relative; max-width: 640px; text-align: center; display: flex; flex-direction: column; gap: var(--s3); align-items: center; }
.kicker { font: 600 var(--fs-meta) var(--font-mono); letter-spacing: .24em; text-transform: uppercase; color: var(--m-gold); margin: 0; }
.logo { font: 600 clamp(2.4rem, 1.4rem + 4vw, 4.6rem) var(--m-serif); letter-spacing: .08em; text-transform: uppercase; margin: 0; color: var(--m-candle); text-shadow: 0 0 40px rgb(245 199 128 / .35); }
.sub { font: italic 1.3rem var(--m-serif); margin: 0; color: var(--m-paper); }
.blurb { color: #cbbfa8; max-width: 52ch; }
.warnline { color: #f3b27a; }
.row { display: flex; gap: var(--s3); flex-wrap: wrap; justify-content: center; }
.keys { font: 500 var(--fs-meta) var(--font-mono); color: #a89a80; letter-spacing: .06em; }
.center-card { position: absolute; inset: 0; display: grid; place-items: center; font: 1.1rem var(--m-serif); color: var(--m-candle); grid-auto-flow: column; gap: var(--s3); align-content: center; justify-content: center; }
.spin { width: 18px; height: 18px; border-radius: 50%; border: 2px solid var(--m-gold); border-top-color: transparent; animation: spin 1s linear infinite; }
@keyframes spin { to { transform: rotate(360deg); } }
.toast { position: absolute; top: 64px; left: 50%; transform: translateX(-50%); z-index: 30; max-width: min(560px, 92vw); }
</style>
