<script setup lang="ts">
// Midnight Mansion, classic board. Used when WebGL is unavailable or the player picks the classic view.
// All rules, limits and the verdict come from the mystery service; this board only stages them.
const props = defineProps<{ m: ReturnType<typeof useMystery>; can3d?: boolean }>()
const emit = defineEmits<{ mode3d: [] }>()
const help = useHowTo()
const m = props.m
const { game, busy, error, streaming } = m
const { play } = useSfx()
const suspect = ref('s1')
const question = ref('')
const mode = ref<'ask' | 'files'>('ask')
const room = ref('r1')
const searching = ref('')
const accusing = ref(false)
const pick = reactive({ suspect: '', weapon: '' })
const chat = ref<HTMLElement | null>(null)
const pendingQuestion = ref('')
const resultClosed = ref(false)
const fresh = ref<Set<string>>(new Set())
const action = ref('')

watch(() => [game.value?.history?.length, streaming.value, pendingQuestion.value], async () => {
  await nextTick()
  chat.value?.scrollTo({ top: chat.value.scrollHeight, behavior: 'smooth' })
})
// Evidence collected: highlight new cards for a few seconds.
watch(() => game.value?.clues?.map((c: any) => c.id).join(','), (now, before) => {
  if (before === undefined || now === undefined) return
  const old = new Set((before || '').split(',').filter(Boolean))
  const added = (now || '').split(',').filter((id: string) => id && !old.has(id))
  if (!added.length) return
  play('evidence')
  fresh.value = new Set(added)
  setTimeout(() => (fresh.value = new Set()), 4000)
})
watch(() => game.value?.status, (s, old) => {
  if (!old) return
  if (s === 'won') play('victory')
  else if (s === 'lost') play('failure')
  else if (s === 'confirming') play('reveal')
})
watch(error, (e) => e && play('error'))

const nameOf = (id: string, list = 'suspects') => game.value?.[list]?.find((x: any) => x.id === id)?.name || id
const idByName = (name: string) => game.value?.suspects?.find((s: any) => s.name === name)?.id
const playing = computed(() => game.value?.status === 'playing')
const over = computed(() => ['won', 'lost'].includes(game.value?.status))
const roomKind = (name: string) => {
  const n = (name || '').toLowerCase()
  return n.includes('gallery') ? 'gallery' : n.includes('library') ? 'library' : n.includes('green') ? 'greenhouse' : 'scullery'
}
const currentRoom = computed(() => game.value?.rooms?.find((r: any) => r.id === room.value) || game.value?.rooms?.[0])
const verdictLine = computed(() => [...(game.value?.history || [])].reverse().find((h: any) => h.who === 'Verdict')?.text)
const hud = computed(() => game.value ? [
  { label: tr('Questions left'), icon: '?', value: `${game.value.questions_left}/${game.value.limits.max_questions}`, tone: game.value.questions_left <= 3 ? 'warn' : 'accent' },
  { label: tr('Clues'), icon: '◆', value: `${game.value.clues.length}/6`, tone: 'good' },
  { label: tr('Rooms searched'), icon: '⌂', value: `${game.value.searched.length}/${game.value.rooms.length}` },
  { label: tr('Case'), icon: '●', value: tr({ playing: 'Open', confirming: 'Accusing', won: 'Solved', lost: 'Closed' }[game.value.status as string] || game.value.status),
    tone: game.value.status === 'won' ? 'good' : game.value.status === 'lost' ? 'bad' : undefined },
] as any[] : [])
const suspectState = (id: string) => {
  if (streaming.value && action.value === 'ask' && suspect.value === id) return 'talking'
  if (busy.value && action.value === 'ask' && suspect.value === id) return 'thinking'
  return 'idle'
}

async function newCase() {
  resultClosed.value = false
  pick.suspect = pick.weapon = ''
  action.value = 'new'
  await m.newCase()
  room.value = game.value?.rooms?.[0]?.id || 'r1'
}
async function send() {
  const q = question.value.trim()
  if (!q || busy.value) return
  pendingQuestion.value = q
  action.value = mode.value
  play('click')
  if (mode.value === 'ask') await m.ask(suspect.value, q)
  else await m.files(q)
  if (!error.value) question.value = ''
  pendingQuestion.value = ''
}
async function search(id: string) {
  room.value = id
  searching.value = id
  action.value = 'search'
  play('step')
  await m.search(id)
  searching.value = ''
}
async function accuse() {
  if (!pick.suspect || !pick.weapon) return
  accusing.value = false
  action.value = 'accuse'
  await m.accuse(pick.suspect, pick.weapon)
}
function speaker(h: any) {
  if (h.who === 'Detective') return { kind: 'player' as const, side: 'right' as const, portrait: undefined }
  const id = idByName(h.who)
  if (id) return { kind: 'speech' as const, side: 'left' as const, portrait: id }
  return { kind: 'narration' as const, side: 'left' as const, portrait: undefined }
}
</script>

<template>
  <GameEnvironment :eyebrow="$t('Detective · LangChain + LangGraph')" :title="game?.title || $t('Midnight Mansion')"
                   :subtitle="game ? undefined : $t('Storm night at Vale Manor.')">
    <template #actions>
      <GameButton variant="ghost" @click="help.show()">{{ $t('How to play') }}</GameButton>
      <GameButton v-if="can3d" variant="ghost" @click="emit('mode3d')">{{ $t('Enter the 3D mansion') }}</GameButton>
      <GameButton to="/games/mystery/leaderboard" variant="ghost">{{ $t('Leaderboard') }}</GameButton>
      <GameButton v-if="game" :loading="busy && action === 'new'" :disabled="busy" @click="newCase">{{ $t('New case') }}</GameButton>
    </template>
    <template v-if="game" #hud><GameHUD :items="hud" /></template>

    <GameError v-if="error" :message="retryText(error)" class="err" />

    <!-- Title card -->
    <div v-if="!game" class="opening panel raised">
      <div class="op-art" aria-hidden="true"><SceneArt kind="mansion" /></div>
      <div class="op-txt">
        <p class="eyebrow">{{ $t('Case file №1') }}</p>
        <h2 class="op-title">{{ $t('The Clockmaker\'s Last Chime') }}</h2>
        <p class="dim">{{ $t('Storm night at Vale Manor. You have twelve questions, four rooms to search and the police case files. When you are sure, name the culprit and the weapon. A wrong accusation closes the case for good.') }}</p>
        <div class="faces" aria-hidden="true"><span v-for="id in ['s1', 's2', 's3', 's4', 's5']" :key="id"><CharacterPortrait :id="id" /></span></div>
        <GameButton variant="primary" size="lg" :loading="busy" @click="newCase"><span aria-hidden="true">🕯</span> {{ $t('Begin the investigation') }}</GameButton>
      </div>
    </div>

    <div v-else class="board">
      <!-- Suspects -->
      <aside class="col suspects" :aria-label="$t('Suspects')">
        <h2 class="panel-title">{{ $t('Suspects') }}</h2>
        <div class="stack">
          <CharacterCard v-for="s in game.suspects" :id="s.id" :key="s.id" as="button" :name="s.name" :title="s.role"
                         :selected="mode === 'ask' && suspect === s.id" :state="suspectState(s.id)"
                         :status="suspectState(s.id) === 'talking' ? $t('Speaking…') : suspectState(s.id) === 'thinking' ? $t('Thinking…') : undefined"
                         :disabled="!playing" @select="suspect = s.id; mode = 'ask'; play('select')" />
        </div>
        <p v-if="game.suspects.find((s: any) => s.id === suspect)" class="alibi dim small">
          <span class="meta">{{ $t('Alibi · {0}', [(nameOf(suspect))]) }}</span>
          “{{ game.suspects.find((s: any) => s.id === suspect).alibi }}”
        </p>
      </aside>

      <!-- Scene + dialogue -->
      <div class="col centre">
        <div class="scene" :class="{ searching: !!searching }">
          <Transition name="fade" mode="out-in"><SceneArt :key="currentRoom?.id" :kind="roomKind(currentRoom?.name)" /></Transition>
          <div class="sweep" aria-hidden="true" />
          <div class="scene-ui">
            <div>
              <p class="eyebrow">{{ $t('Now viewing') }}</p>
              <h2 class="room-name">{{ currentRoom?.name }}</h2>
            </div>
            <GameButton v-if="currentRoom" variant="secondary" :disabled="!playing || busy || game.searched.includes(currentRoom.id)"
                        :loading="searching === currentRoom.id" :state="game.searched.includes(currentRoom.id) ? 'success' : null" @click="search(currentRoom.id)">
              {{ game.searched.includes(currentRoom.id) ? $t('Searched') : searching === currentRoom.id ? $t('Searching…') : $t('Search this room') }}
            </GameButton>
          </div>
        </div>
        <div class="rooms" role="group" :aria-label="$t('Rooms')">
          <button v-for="r in game.rooms" :key="r.id" type="button" class="roomtile" :class="{ on: room === r.id, done: game.searched.includes(r.id) }"
                  :aria-pressed="room === r.id" @click="room = r.id; play('click')">
            <span class="thumb" aria-hidden="true"><SceneArt :kind="roomKind(r.name)" /></span>
            <span class="rn">{{ r.name }}</span>
            <span class="rs">{{ game.searched.includes(r.id) ? $t('✓ Searched') : $t('Not searched') }}</span>
          </button>
        </div>

        <div class="dialogue panel">
          <p class="intro dim small">{{ game.intro }}</p>
          <div ref="chat" class="log" role="log" aria-live="polite" :aria-label="$t('Investigation log')">
            <CharacterDialogue v-for="(h, i) in game.history" :key="i" v-bind="speaker(h)" :who="h.who" :text="h.text" :to="h.to">
              <details v-if="h.sources?.length" class="sources">
                <summary>{{ $t('Sources ({0})', [(h.sources.length)]) }}</summary>
                <p v-for="(s, j) in h.sources" :key="j"><b>{{ s.title }}<span v-if="s.heading"> — {{ s.heading }}</span>:</b> {{ s.excerpt }}</p>
              </details>
            </CharacterDialogue>
            <CharacterDialogue v-if="pendingQuestion" :who="$t('Detective')" :text="pendingQuestion" kind="player" side="right"
                               :to="mode === 'ask' ? nameOf(suspect) : 'Case files'" />
            <CharacterDialogue v-if="streaming && action === 'ask'" :who="nameOf(suspect)" :text="streaming" :portrait="suspect" streaming />
            <p v-if="busy && !streaming && (action === 'ask' || action === 'files')" class="thinking dim small" role="status">
              <span class="dots" aria-hidden="true"><i /><i /><i /></span>{{ action === 'ask' ? $t('{0} is thinking…', [(nameOf(suspect))]) : $t('Checking the case files…') }}
            </p>
          </div>
          <form v-if="playing" class="ask" @submit.prevent="send">
            <div class="seg" role="tablist" :aria-label="$t('Who to ask')">
              <button type="button" role="tab" :aria-selected="mode === 'ask'" @click="mode = 'ask'">{{ $t('Ask {0}', [(nameOf(suspect))]) }}</button>
              <button type="button" role="tab" :aria-selected="mode === 'files'" @click="mode = 'files'">{{ $t('Consult case files') }}</button>
            </div>
            <div class="askrow">
              <label class="sr-only" for="q">{{ mode === 'ask' ? $t('Question for {0}', [(nameOf(suspect))]) : $t('Question for the case files') }}</label>
              <input id="q" v-model="question" class="input" :maxlength="game.limits.max_question_length"
                     :placeholder="mode === 'ask' ? $t('Where were you when the lights went out?') : $t('What does the access reader record?')"
                     :disabled="busy || (mode === 'ask' && game.questions_left === 0)">
              <GameButton type="submit" variant="primary" :loading="busy && (action === 'ask' || action === 'files')" :disabled="busy || !question.trim() || (mode === 'ask' && game.questions_left === 0)" :sound="null">{{ $t('Send') }}</GameButton>
            </div>
            <div class="spread small dim">
              <span>{{ mode === 'ask' ? $t('Uses one question.') : $t('Case files are free to consult.') }}<template v-if="mode === 'ask' && game.questions_left === 0"> {{ $t('No questions left — search, read the files or accuse.') }}</template></span>
              <span class="mono">{{ question.length }}/{{ game.limits.max_question_length }}</span>
            </div>
          </form>
        </div>
      </div>

      <!-- Evidence -->
      <aside class="col evidence" :aria-label="$t('Evidence board')">
        <h2 class="panel-title">{{ $t('Evidence board') }}</h2>
        <div class="corkboard">
          <TransitionGroup name="fade">
            <EvidenceCard v-for="(c, i) in game.clues" :key="c.id" :text="c.text" :index="i + 1" :fresh="fresh.has(c.id)" />
          </TransitionGroup>
          <p v-if="!game.clues.length" class="empty small">{{ $t('Search the rooms to find evidence. Up to six clues are hidden in the manor.') }}</p>
        </div>
        <GameButton v-if="playing" variant="danger" size="lg" wide :disabled="busy" @click="accusing = true; play('reveal')">
          <span aria-hidden="true">⚖</span> {{ $t('Make accusation') }}
        </GameButton>
      </aside>
    </div>

    <!-- Accusation: pick suspect + weapon -->
    <ConfirmationDialog :open="accusing" :title="$t('Name the culprit')" :confirm-label="$t('Accuse')" tone="danger" wide
                        :confirm-disabled="!pick.suspect || !pick.weapon" @confirm="accuse" @cancel="accusing = false">
      <p>{{ $t('Choose who did it and with what. The server checks your answer — you will get one more chance to back out.') }}</p>
      <fieldset class="pickset">
        <legend class="meta">{{ $t('Who?') }}</legend>
        <div class="pickgrid">
          <CharacterCard v-for="s in game?.suspects" :id="s.id" :key="s.id" as="button" compact :name="s.name" :title="s.role"
                         :selected="pick.suspect === s.id" @select="pick.suspect = s.id; play('select')" />
        </div>
      </fieldset>
      <fieldset class="pickset">
        <legend class="meta">{{ $t('With what?') }}</legend>
        <div class="weapons">
          <button v-for="w in game?.weapons" :key="w.id" type="button" class="toggle" :aria-pressed="pick.weapon === w.id"
                  @click="pick.weapon = w.id; play('select')">{{ pick.weapon === w.id ? '✓ ' : '' }}{{ w.name }}</button>
        </div>
      </fieldset>
    </ConfirmationDialog>

    <!-- Server asks for confirmation -->
    <ConfirmationDialog :open="game?.status === 'confirming'" :title="$t('Are you sure?')" :confirm-label="$t('Yes, I am sure')" :cancel-label="$t('No, keep investigating')"
                        tone="danger" :busy="busy" :dismissable="false" @confirm="action = 'confirm'; m.confirm(true)" @cancel="action = 'confirm'; m.confirm(false)">
      <template #art>
        <div v-if="game?.pending" class="accused" aria-hidden="true"><CharacterPortrait :id="game.pending.suspect" state="sad" /></div>
      </template>
      {{ $t('You are about to accuse') }} <b>{{ nameOf(game?.pending?.suspect) }}</b> {{ $t('with the') }} <b>{{ nameOf(game?.pending?.weapon, 'weapons') }}</b>{{ $t('. A wrong accusation ends the case.') }}
    </ConfirmationDialog>

    <!-- Verdict (from the server) -->
    <GameResult :open="over && !resultClosed" :outcome="game?.status === 'won' ? 'win' : 'lose'" :eyebrow="$t('Verdict')"
                :title="game?.status === 'won' ? $t('Case solved!') : $t('Case closed — not solved')" @close="resultClosed = true">
      <p class="dim">{{ game?.status === 'won' ? $t('Your evidence held up.') : $t('Your accusation did not match the evidence.') }}</p>
      <p v-if="verdictLine" class="verdict-line">{{ verdictLine }}</p>
      <div class="row stats">
        <ScoreDisplay :value="game?.questions_used || 0" :label="$t('Questions used')" />
        <ScoreDisplay :value="game?.clues?.length || 0" :max="6" :label="$t('Clues found')" />
      </div>
      <template #actions>
        <GameButton variant="ghost" @click="resultClosed = true">{{ $t('Review the case') }}</GameButton>
        <GameButton to="/games/mystery/leaderboard" variant="secondary">{{ $t('Leaderboard') }}</GameButton>
        <GameButton variant="primary" :loading="busy" @click="newCase">{{ $t('Open a new case') }}</GameButton>
      </template>
    </GameResult>
  </GameEnvironment>
</template>

<style scoped>
.err { margin-bottom: var(--s4); }
.opening { display: grid; grid-template-columns: 1.2fr 1fr; gap: 0; padding: 0; overflow: hidden; }
.op-art { min-height: 360px; position: relative; }
.op-art :deep(.scene) { position: absolute; inset: 0; }
.op-txt { padding: var(--s6); display: flex; flex-direction: column; gap: var(--s3); justify-content: center; }
.op-title { font-size: var(--fs-page); color: var(--accent-2); }
.faces { display: flex; margin: var(--s2) 0 var(--s3); }
.faces span { width: 64px; height: 72px; margin-right: -12px; border-radius: 50%; overflow: hidden; border: 2px solid var(--accent-2); background: #0b1020; }
.faces :deep(svg) { transform: translateY(6px) scale(1.2); }

.board { display: grid; grid-template-columns: minmax(220px, 3fr) minmax(0, 6fr) minmax(240px, 3fr); gap: var(--s5); align-items: start; }
.col { min-width: 0; }
.suspects, .evidence { position: sticky; top: 88px; }
.alibi { margin-top: var(--s3); padding: var(--s3); border-left: 2px solid var(--accent-2); background: color-mix(in srgb, var(--surface) 60%, transparent); border-radius: 0 var(--r-md) var(--r-md) 0; font-style: italic; }
.alibi .meta { display: block; font-style: normal; margin-bottom: 4px; }

.scene { position: relative; aspect-ratio: 16 / 7; border-radius: var(--r-lg); overflow: hidden; border: 1px solid color-mix(in srgb, var(--accent-2) 35%, var(--border)); box-shadow: var(--e3); }
.scene > :deep(.scene) { position: absolute; inset: 0; }
.scene::after { content: ''; position: absolute; inset: 0; background: linear-gradient(0deg, rgb(5 8 15 / .9), transparent 55%); pointer-events: none; }
.scene-ui { position: absolute; z-index: 2; left: 0; right: 0; bottom: 0; display: flex; align-items: flex-end; justify-content: space-between; gap: var(--s3); padding: var(--s4); flex-wrap: wrap; }
.room-name { margin: 0; font-size: var(--fs-section); }
.sweep { position: absolute; inset: 0; z-index: 1; opacity: 0; background: radial-gradient(160px circle at var(--x, 20%) 55%, rgb(255 236 180 / .4), transparent 70%); mix-blend-mode: screen; pointer-events: none; }
.searching .sweep { opacity: 1; animation: torch 1.6s ease-in-out infinite alternate; }
@keyframes torch { 0% { --x: 15%; background-position: -200px 0; } 100% { background-position: 200px 0; } }
.rooms { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: var(--s2); margin: var(--s3) 0 var(--s4); }
.roomtile { display: flex; flex-direction: column; gap: 2px; padding: 4px 4px var(--s2); border-radius: var(--r-md); border: 1px solid var(--border); background: var(--surface); color: var(--text); cursor: pointer; text-align: left; transition: all var(--t-button) var(--ease); }
.roomtile:hover { transform: translateY(-2px); border-color: var(--accent); }
.roomtile.on { border-color: var(--accent-2); box-shadow: 0 0 0 1px var(--accent-2) inset, 0 0 20px -8px var(--accent-2); }
.thumb { aspect-ratio: 16 / 9; border-radius: 6px; overflow: hidden; }
.rn { font-weight: 600; font-size: var(--fs-small); padding: 0 4px; }
.rs { font-size: 11px; color: var(--text-2); padding: 0 4px; }
.done .rs { color: var(--good); }

.dialogue { padding: var(--s4); }
.intro { margin-bottom: var(--s3); padding-bottom: var(--s3); border-bottom: 1px dashed var(--border); }
.log { display: flex; flex-direction: column; gap: var(--s3); max-height: 440px; min-height: 200px; overflow-y: auto; padding-right: var(--s2); scrollbar-width: thin; }
.sources { margin-top: var(--s2); font-size: var(--fs-small); color: var(--text-2); }
.sources summary { cursor: pointer; color: var(--accent-2); }
.thinking { display: flex; align-items: center; gap: var(--s2); }
.dots { display: inline-flex; gap: 4px; }
.dots i { width: 6px; height: 6px; border-radius: 50%; background: var(--accent-2); animation: pulse 1s infinite; }
.dots i:nth-child(2) { animation-delay: .15s; } .dots i:nth-child(3) { animation-delay: .3s; }
.ask { margin-top: var(--s4); display: flex; flex-direction: column; gap: var(--s2); }
.askrow { display: flex; gap: var(--s2); }
.askrow .input { flex: 1; }

.corkboard { display: flex; flex-direction: column; gap: var(--s4); padding: var(--s4); margin-bottom: var(--s4); border-radius: var(--r-lg); min-height: 200px;
  background: radial-gradient(circle at 30% 20%, #4a3420, #2e2014); border: 6px solid #3a2616; box-shadow: inset 0 0 30px #0009, var(--e3); max-height: 560px; overflow-y: auto; }
.empty { color: #d8c4a0; text-align: center; margin: auto; }

.pickset { border: 0; padding: 0; margin: var(--s4) 0 0; }
.pickset legend { margin-bottom: var(--s2); }
.pickgrid { display: grid; grid-template-columns: repeat(auto-fill, minmax(200px, 1fr)); gap: var(--s2); }
.weapons { display: flex; flex-wrap: wrap; gap: var(--s2); }
.accused { width: 120px; height: 140px; margin: 0 auto var(--s3); border-radius: 50%; overflow: hidden; border: 3px solid var(--bad); box-shadow: 0 0 40px -6px var(--bad); background: #0b1020; }
.verdict-line { font-style: italic; padding: var(--s3); border-radius: var(--r-md); background: color-mix(in srgb, var(--bg) 60%, transparent); }
.stats { justify-content: center; gap: var(--s7); margin-top: var(--s4); }

@media (max-width: 1180px) {
  .board { grid-template-columns: minmax(200px, 1fr) minmax(0, 2fr); }
  .evidence { grid-column: 1 / -1; position: static; }
  .suspects { position: static; }
  .corkboard { display: grid; grid-template-columns: repeat(auto-fill, minmax(220px, 1fr)); max-height: none; }
}
@media (max-width: 820px) {
  .board { grid-template-columns: 1fr; }
  .suspects { position: static; }
  .suspects .stack { display: grid; grid-template-columns: repeat(auto-fill, minmax(200px, 1fr)); }
  .opening { grid-template-columns: 1fr; }
  .op-art { min-height: 200px; }
  .rooms { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .scene { aspect-ratio: 16 / 9; }
}
</style>
