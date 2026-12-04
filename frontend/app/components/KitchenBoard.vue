<script setup lang="ts">
// Fridge Wars, classic board (the fallback when WebGL is missing, or by choice). The crew's progress, every score and the served/refused outcome come from the kitchen service.
// A dish is only plated when the server says "served"; a refusal is never animated as a served dish.
const props = defineProps<{ k: ReturnType<typeof useKitchen>; can3d?: boolean }>()
const emit = defineEmits<{ mode3d: [] }>()
const help = useHowTo()
const k = props.k
const { order, busy, error } = k
const { play } = useSfx()
const SUGGEST = ['rice', 'egg', 'carrot', 'onion', 'soy sauce', 'chicken', 'tofu', 'garlic', 'coconut milk', 'cabbage',
  'noodles', 'tomato', 'potato', 'anchovy', 'chili', 'eggplant', 'spinach', 'mushroom', 'prawn', 'lime']
const ALLERGIES = ['peanut', 'dairy', 'egg', 'soy', 'wheat', 'shellfish', 'fish', 'sesame']
const items = ref<string[]>(['rice', 'egg', 'carrot', 'onion', 'soy sauce'])
const typed = ref('')
const allergies = ref<string[]>([])
const servings = ref(2)
const revealClosed = ref(false)
const CREW = [
  { stage: 'inspecting', job: 'Checks the pantry' },
  { stage: 'cooking', job: 'Invents the dish' },
  { stage: 'reviewing', job: 'Estimates nutrition' },
  { stage: 'judging', job: 'Scores the plate' },
]
const LABEL: Record<string, string> = { draft: 'Ready', queued: 'Queued', inspecting: 'Inspecting', cooking: 'Cooking', reviewing: 'Nutrition', checking: 'Safety check', judging: 'Judging', served: 'Served', refused: 'Refused', failed: 'Stopped' }

const pantry = computed(() => [...SUGGEST, ...items.value.filter((i) => !SUGGEST.includes(i))])
function toggle(name: string) {
  const i = items.value.indexOf(name)
  if (i >= 0) items.value.splice(i, 1)
  else if (items.value.length < 12) items.value.push(name)
  play('select')
}
function add() {
  const v = typed.value.trim().toLowerCase()
  if (v && !items.value.includes(v) && items.value.length < 12) { items.value.push(v); play('select') }
  typed.value = ''
}
function toggleAllergy(a: string) {
  const i = allergies.value.indexOf(a)
  if (i >= 0) allergies.value.splice(i, 1); else allergies.value.push(a)
  play('click')
}
const running = computed(() => !!order.value && !['served', 'refused', 'failed', 'draft'].includes(order.value.status))
const finished = computed(() => !!order.value && ['served', 'refused', 'failed'].includes(order.value.status))
async function cook() {
  revealClosed.value = false
  play('step')
  await k.cook(items.value, allergies.value, servings.value)
}
function again() { revealClosed.value = false; k.reset(); play('click') }

watch(() => order.value?.status, (s, old) => {
  if (!old || s === old) return
  if (s === 'served') play('victory')
  else if (s === 'refused' || s === 'failed') play('failure')
  else play('step')
})
watch(error, (e) => e && play('error'))

const crewState = (stage: string) => {
  const o = order.value
  if (!o || o.status === 'draft') return 'idle'
  if (o.status === stage) return stage === 'cooking' ? 'talking' : 'thinking'
  if (o.status === 'served') return 'happy'
  if (o.status === 'refused' || o.status === 'failed') return 'sad'
  return 'idle'
}
const crewStatus = (stage: string) => {
  const o = order.value
  if (!o || o.status === 'draft') return undefined
  if (o.status === stage) return tr('Working…')
  return o.progress?.find((x: any) => x.stage === stage)?.done ? tr('Done') : undefined
}
const WHO: Record<string, string> = { inspecting: 'Hana', cooking: 'Ray', reviewing: 'Mei', checking: 'Code', judging: 'Kai' }
const STEP: Record<string, string> = { inspecting: 'Inspection', cooking: 'Recipe', reviewing: 'Nutrition', checking: 'Safety', judging: 'Critic' }
const steps = computed(() => {
  const o = order.value
  if (!o?.progress) return []
  const list = o.progress.map((p: any) => ({ key: p.stage, label: tr(STEP[p.stage] || p.stage), who: WHO[p.stage] && tr(WHO[p.stage]), state: p.active ? 'active' : p.done ? 'done' : 'todo' }))
  list.push({ key: 'end', label: tr(o.status === 'refused' ? 'Refused' : o.status === 'failed' ? 'Stopped' : 'Served'), who: undefined,
    state: o.status === 'served' ? 'done' : (o.status === 'refused' || o.status === 'failed') ? 'failed' : 'todo' })
  return list
})
const redos = computed(() => Math.max(0, (order.value?.attempt || 1) - 1))
</script>

<template>
  <GameEnvironment :eyebrow="$t('Cooking show · CrewAI')" :title="$t('Fridge Wars')" :subtitle="$t('Hand your leftovers to the crew. The judge needs a 7 out of 10 to serve it.')">
    <template #actions>
      <GameButton variant="ghost" @click="help.show()">{{ $t('How to play') }}</GameButton>
      <GameButton variant="ghost" @click="emit('mode3d')">{{ $t('Enter the restaurant') }}</GameButton>
      <GameButton to="/games/kitchen/leaderboard" variant="ghost">{{ $t('Leaderboard') }}</GameButton>
    </template>
    <template v-if="order && order.status !== 'draft'" #hud>
      <GameHUD :items="[
        { label: $t('Status'), icon: '◉', value: $t(LABEL[order.status] || order.status), tone: order.status === 'served' ? 'good' : finished && order.status !== 'served' ? 'bad' : 'accent' },
        { label: $t('Attempt'), icon: '↻', value: `${order.attempt}/${order.max_attempts}`, tone: order.attempt >= order.max_attempts ? 'warn' : undefined },
        { label: $t('Pass mark'), icon: '★', value: `${order.pass_score}/10` },
        { label: $t('Servings'), icon: '🍽', value: order.order?.servings ?? servings },
      ]" />
    </template>

    <GameError v-if="error" :message="retryText(error)" class="err" />

    <div class="studio">
      <!-- Pantry / prep -->
      <form class="prep" @submit.prevent="cook">
        <GamePanel :title="$t('The fridge')">
          <template #actions><span class="meta">{{ $t('{0}/12 in tray', [(items.length)]) }}</span></template>
          <div class="fridge" role="group" :aria-label="$t('Ingredients — tap to add or remove')">
            <IngredientCard v-for="n in pantry" :key="n" :name="n" :selected="items.includes(n)"
                            :disabled="running || (!items.includes(n) && items.length >= 12)" @toggle="toggle(n)" />
          </div>
          <div class="addrow">
            <label class="sr-only" for="custom">{{ $t('Add your own ingredient') }}</label>
            <input id="custom" v-model="typed" class="input" maxlength="40" :placeholder="$t('Something else? Type it…')" list="foods"
                   :disabled="items.length >= 12 || running" @keydown.enter.prevent="add">
            <datalist id="foods"><option v-for="s in SUGGEST" :key="s" :value="s" /></datalist>
            <GameButton :disabled="!typed.trim() || items.length >= 12 || running" :sound="null" @click="add">{{ $t('Add') }}</GameButton>
          </div>
        </GamePanel>

        <section class="counter" :aria-label="$t('Prep counter')">
          <h2 class="panel-title">{{ $t('Prep counter · your tray') }}</h2>
          <TransitionGroup tag="div" name="fade" class="tray">
            <IngredientCard v-for="(it, i) in items" :key="it" :name="it" removable :disabled="running" @toggle="items.splice(i, 1); play('click')" />
          </TransitionGroup>
          <p v-if="!items.length" class="dim small empty">{{ $t('Your tray is empty. Pick something from the fridge.') }}</p>
        </section>

        <GamePanel :title="$t('Allergies & servings')">
          <div class="allergy" role="group" :aria-label="$t('Allergies')">
            <button type="button" class="toggle" :aria-pressed="!allergies.length" :disabled="running" @click="allergies = []; play('click')">{{ $t('{0}None', [(!allergies.length ? '✓ ' : '')]) }}</button>
            <button v-for="a in ALLERGIES" :key="a" type="button" class="toggle" :aria-pressed="allergies.includes(a)" :disabled="running" @click="toggleAllergy(a)">
              {{ allergies.includes(a) ? '⚠ ' : '' }}{{ $t(a) }}
            </button>
          </div>
          <div class="serv">
            <span id="servl" class="meta">{{ $t('Servings') }}</span>
            <div class="stepper" role="group" aria-labelledby="servl">
              <button type="button" class="gbtn sm" :disabled="servings <= 1 || running" :aria-label="$t('Fewer servings')" @click="servings--">−</button>
              <output class="mono" aria-live="polite">{{ servings }}</output>
              <button type="button" class="gbtn sm" :disabled="servings >= 4 || running" :aria-label="$t('More servings')" @click="servings++">+</button>
            </div>
          </div>
        </GamePanel>

        <GameButton type="submit" variant="primary" size="lg" wide :loading="busy || running" :disabled="!items.length || running" :sound="null">
          {{ running ? $t('The crew is cooking…') : $t('🔥 Send to the kitchen') }}
        </GameButton>
        <p class="disclaimer"><span aria-hidden="true">ⓘ</span> {{ $t('A fun simulation, not medical or food-safety advice.') }}</p>
      </form>

      <!-- Crew + pass -->
      <div class="pass">
        <GamePanel :title="$t('The crew')" raised>
          <div class="crew">
            <CharacterCard v-for="c in CREW" :id="c.stage" :key="c.stage" :state="crewState(c.stage) as any"
                           :status="crewStatus(c.stage) || $t(c.job)" />
          </div>
          <ProgressTracker v-if="steps.length" :steps="steps as any" :label="$t('Kitchen progress')" class="trk" />
          <p v-else class="dim small">{{ $t('The crew is waiting for your order.') }}</p>
          <p v-if="order?.status === 'checking'" class="msg info" role="status"><span aria-hidden="true">🛡</span>{{ $t('The code is checking the recipe against your allergies.') }}</p>
          <p v-if="order?.order?.rejected?.length" class="msg info small"><span aria-hidden="true">🔍</span>{{ $t('Inspector Hana left out: {0}', [(order.order.rejected.join(', '))]) }}</p>
        </GamePanel>

        <GamePanel v-if="order?.attempts?.length" :title="$t('Critic\'s notes')">
          <ol class="attempts">
            <li v-for="a in order.attempts" :key="a.attempt" :class="{ fail: !a.safe || a.score < order.pass_score }">
              <span class="meta">{{ $t('Attempt {0}', [(a.attempt)]) }}</span>
              <template v-if="a.safe">
                <b class="mono">{{ a.score }}/10</b>
                <span v-if="a.score >= order.pass_score">{{ $t('✓ Passed') }}</span>
                <span v-else>{{ $t('✕ Below pass mark') }}<span v-if="a.improvement && a.improvement !== 'none'"> {{ $t('— needs better {0}', [(a.improvement)]) }}</span></span>
              </template>
              <span v-else>{{ $t('✕ Refused by the safety check') }}</span>
            </li>
          </ol>
        </GamePanel>

        <!-- Plated dish: only for a server-confirmed "served" order -->
        <article v-if="order?.status === 'served' && order.dish" class="dish panel raised" aria-labelledby="dishname">
          <div class="plate" aria-hidden="true">
            <svg viewBox="0 0 200 120"><ellipse cx="100" cy="70" rx="92" ry="40" fill="#f4f1ea" /><ellipse cx="100" cy="66" rx="70" ry="28" fill="#e6e1d6" />
              <g><ellipse cx="100" cy="60" rx="46" ry="18" fill="#e9b25a" /><circle cx="84" cy="54" r="8" fill="#e5412f" /><circle cx="110" cy="52" r="7" fill="#7ac943" /><circle cx="98" cy="62" r="6" fill="#f2862e" /><circle cx="120" cy="62" r="5" fill="#fbf3e4" /></g>
              <path d="M80 30 q-6 -12 2 -22 M100 28 q-6 -14 2 -24 M120 30 q-6 -12 2 -22" stroke="#fff" stroke-opacity=".5" stroke-width="3" fill="none" stroke-linecap="round" /></svg>
          </div>
          <p class="eyebrow">{{ $t('Served · attempt {0}', [(order.attempt)]) }}</p>
          <h2 id="dishname" class="dname">{{ order.dish.recipe.title }}</h2>
          <div class="row chips"><span v-for="i in order.dish.recipe.ingredients" :key="i" class="chip">{{ $t(i) }}</span></div>
          <ol class="steps"><li v-for="(s, i) in order.dish.recipe.steps" :key="i">{{ s }}</li></ol>
          <div class="nutri">
            <span class="meta">{{ $t('Nutrition (estimate)') }}</span>
            <p>~<b class="mono">{{ order.dish.nutrition.calories_per_serving }}</b> {{ $t('kcal per serving. {0}', [(order.dish.nutrition.tip)]) }}</p>
            <p v-if="order.dish.nutrition.allergens?.length" class="small dim">{{ $t('Contains: {0}', [(order.dish.nutrition.allergens.join(', '))]) }}</p>
          </div>
          <div class="verdict">
            <span class="judge" aria-hidden="true"><CharacterPortrait id="judging" state="happy" /></span>
            <div><span class="meta">{{ $t('Judge Kai') }}</span><p class="quote">“{{ order.dish.verdict.comment }}”</p></div>
            <ScoreDisplay :value="order.dish.verdict.score" :max="10" :label="$t('Score')" size="lg" />
          </div>
          <p class="small dim">{{ $t('Redos: {0}', [(redos)]) }}<template v-if="order.set_aside?.length"> {{ $t('· Set aside for your allergies: {0}', [(order.set_aside.join(', '))]) }}</template></p>
        </article>

        <div v-else-if="order?.status === 'refused' || order?.status === 'failed'" class="refused panel raised" role="alert">
          <span class="stamp" aria-hidden="true">{{ order.status === 'refused' ? $t('REFUSED') : $t('STOPPED') }}</span>
          <h2>{{ order.status === 'refused' ? $t('Dish refused') : $t('Kitchen problem') }}</h2>
          <p>{{ order.reason }}</p>
          <p class="small dim">{{ $t('Nothing was served. Redos used: {0}.', [(redos)]) }}</p>
        </div>

        <div v-if="finished" class="row">
          <GameButton variant="primary" @click="again">{{ $t('Cook again') }}</GameButton>
          <GameButton to="/games/kitchen/leaderboard" variant="ghost">{{ $t('Leaderboard') }}</GameButton>
        </div>
      </div>
    </div>
  </GameEnvironment>
</template>

<style scoped>
.err { margin-bottom: var(--s4); }
.studio { display: grid; grid-template-columns: minmax(0, 7fr) minmax(0, 5fr); gap: var(--s5); align-items: start; }
.prep, .pass { display: flex; flex-direction: column; gap: var(--s4); min-width: 0; }

.fridge { display: grid; grid-template-columns: repeat(auto-fill, minmax(92px, 1fr)); gap: var(--s2); padding: var(--s3); border-radius: var(--r-md);
  background: linear-gradient(180deg, #d9e1e8 0 2px, transparent 2px) 0 0 / 100% 120px, linear-gradient(180deg, #2c3a44, #1f2a32); border: 3px solid #8a96a0; box-shadow: inset 0 0 40px #000a, inset 0 2px 0 #fff3; }
.addrow { display: flex; gap: var(--s2); margin-top: var(--s3); }
.addrow .input { flex: 1; }
.counter { padding: var(--s4); border-radius: var(--r-lg); background: linear-gradient(180deg, #b88552 0 6px, #8a5a32 6px, #5c3a1e); box-shadow: var(--e3); }
.counter .panel-title { color: #fff3e0; }
.tray { display: grid; grid-template-columns: repeat(auto-fill, minmax(88px, 1fr)); gap: var(--s2); min-height: 100px; }
.empty { color: #f3dcc0; }
.allergy { display: flex; flex-wrap: wrap; gap: var(--s2); }
.allergy .toggle { text-transform: capitalize; }
.allergy .toggle[aria-pressed='true'] { border-color: var(--warn); background: color-mix(in srgb, var(--warn) 18%, var(--surface)); box-shadow: 0 0 0 1px var(--warn) inset; }
.serv { display: flex; align-items: center; justify-content: space-between; gap: var(--s3); margin-top: var(--s4); }
.stepper { display: flex; align-items: center; gap: var(--s3); }
.stepper .gbtn { width: 44px; min-height: 44px; padding: 0; font-size: 1.2rem; }
.stepper output { font-size: 1.4rem; font-weight: 800; min-width: 2ch; text-align: center; }
.crew { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: var(--s2); margin-bottom: var(--s4); }
.trk { margin-bottom: var(--s3); flex-wrap: wrap; }
.trk :deep(li) { flex: 1 1 30%; }
.attempts { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: var(--s2); }
.attempts li { display: flex; gap: var(--s3); align-items: center; flex-wrap: wrap; padding: var(--s2) var(--s3); border-radius: var(--r-md); background: color-mix(in srgb, var(--good) 10%, var(--surface)); border: 1px solid color-mix(in srgb, var(--good) 35%, var(--border)); }
.attempts li.fail { background: color-mix(in srgb, var(--bad) 10%, var(--surface)); border-color: color-mix(in srgb, var(--bad) 35%, var(--border)); }
.dish { text-align: center; animation: pop var(--t-scene) var(--ease-back) both; border-color: var(--accent-2); box-shadow: var(--e4); }
.plate { width: 220px; margin: -8px auto var(--s2); animation: rise var(--t-scene) var(--ease) both; }
.dname { font-size: var(--fs-section); color: var(--accent-2); }
.chips { justify-content: center; margin-bottom: var(--s3); }
.chip { text-transform: capitalize; }
.steps { text-align: left; padding-left: 1.4em; margin: 0 0 var(--s3); }
.steps li { margin-bottom: 4px; }
.nutri { text-align: left; padding: var(--s3); border-radius: var(--r-md); background: color-mix(in srgb, var(--good) 10%, transparent); border: 1px solid color-mix(in srgb, var(--good) 30%, var(--border)); margin-bottom: var(--s3); }
.nutri p { margin: 4px 0 0; }
.verdict { display: flex; align-items: center; gap: var(--s3); text-align: left; padding: var(--s3); border-radius: var(--r-md); background: var(--bg); margin-bottom: var(--s3); }
.verdict > div { flex: 1; }
.judge { flex: none; width: 56px; height: 64px; border-radius: 50%; overflow: hidden; border: 2px solid var(--accent-2); background: #1a1108; }
.judge :deep(svg) { transform: translateY(4px) scale(1.2); }
.quote { margin: 2px 0 0; font-style: italic; }
.refused { position: relative; overflow: hidden; border-color: var(--bad); animation: shake var(--t-comp) var(--ease); }
.stamp { position: absolute; right: -10px; top: 18px; transform: rotate(12deg); font: 800 1.4rem var(--font-display); letter-spacing: .1em; color: var(--bad); border: 3px solid var(--bad); padding: 2px 12px; border-radius: 6px; opacity: .8; }
@media (max-width: 980px) { .studio { grid-template-columns: 1fr; } .pass { position: static; } }
@media (max-width: 480px) { .crew { grid-template-columns: 1fr; } }
</style>
