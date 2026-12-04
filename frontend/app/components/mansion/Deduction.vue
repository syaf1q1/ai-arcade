<script setup lang="ts">
// Deduction: pick a suspect and a weapon, review what you have, then accuse. The server pauses the case
// (LangGraph interrupt) and asks for confirmation; only the server decides whether the accusation is right.
const props = defineProps<{ game: any; portraits: Record<string, string>; busy: boolean; error: string }>()
const emit = defineEmits<{ accuse: [string, string]; confirm: [boolean]; close: [] }>()
const step = ref<'who' | 'what' | 'review'>('who')
const pick = reactive({ suspect: '', weapon: '' })
// motive/timeline: the player's own case report, never sent to the server
const report = reactive({ motive: '', timeline: '' })
const confirming = computed(() => props.game.status === 'confirming')
const nameOf = (id?: string, list = 'suspects') => props.game[list]?.find((x: any) => x.id === id)?.name || ''
const said = computed(() => {
  const s = props.game.suspects.find((x: any) => x.id === pick.suspect)
  return s ? (props.game.history || []).filter((h: any) => h.who === s.name).map((h: any) => h.text) : []
})
watch(confirming, (c) => { if (!c && props.game.status === 'playing') step.value = 'review' })
const first = ref<HTMLElement | null>(null)
onMounted(() => first.value?.focus())
</script>

<template>
  <section class="ded" role="dialog" aria-modal="true" aria-labelledby="ded-h">
    <div class="sheet">
      <template v-if="!confirming">
        <header>
          <div><p class="kicker">{{ $t('Deduction') }}</p><h2 id="ded-h">{{ step === 'who' ? $t('Who killed Adrian Vale?') : step === 'what' ? $t('With what?') : $t('Review your case') }}</h2></div>
          <button ref="first" type="button" class="x" :disabled="busy" @click="emit('close')">{{ $t('Not yet') }} <kbd>{{ $t('Esc') }}</kbd></button>
        </header>
        <ol class="steps" :aria-label="$t('Steps')">
          <li :class="{ on: step === 'who' }">{{ $t('1 Suspect') }}</li><li :class="{ on: step === 'what' }">{{ $t('2 Weapon') }}</li><li :class="{ on: step === 'review' }">{{ $t('3 Review') }}</li>
        </ol>

        <div v-if="step === 'who'" class="grid" role="radiogroup" :aria-label="$t('Suspect')">
          <button v-for="s in game.suspects" :key="s.id" type="button" role="radio" :aria-checked="pick.suspect === s.id" class="card" @click="pick.suspect = s.id">
            <img v-if="portraits[s.id]" :src="portraits[s.id]" alt="" class="ph">
            <b>{{ s.name }}</b><span>{{ s.role }}</span>
          </button>
        </div>
        <div v-else-if="step === 'what'" class="weapons" role="radiogroup" :aria-label="$t('Weapon')">
          <button v-for="w in game.weapons" :key="w.id" type="button" role="radio" :aria-checked="pick.weapon === w.id" class="wp" @click="pick.weapon = w.id">{{ w.name }}</button>
        </div>
        <div v-else class="review">
          <p class="claim">{{ $t('You will accuse') }} <b>{{ nameOf(pick.suspect) }}</b> {{ $t('with the') }} <b>{{ nameOf(pick.weapon, 'weapons') }}</b>.</p>
          <div class="cols">
            <div><h3>{{ $t('Evidence ({0}/6)', [(game.clues.length)]) }}</h3>
              <ol><li v-for="c in game.clues" :key="c.id">{{ c.text }}</li></ol>
              <p v-if="!game.clues.length" class="dim">{{ $t('You have no evidence yet.') }}</p></div>
            <div><h3>{{ $t('{0} said', [(nameOf(pick.suspect))]) }}</h3>
              <ul><li v-for="(t, i) in said" :key="i">{{ t }}</li></ul>
              <p v-if="!said.length" class="dim">{{ $t('You never questioned them.') }}</p></div>
          </div>
          <label>{{ $t('Motive (your own case report, optional)') }}<textarea v-model="report.motive" maxlength="400" rows="2" /></label>
          <label>{{ $t('How it happened (optional)') }}<textarea v-model="report.timeline" maxlength="400" rows="2" /></label>
          <p class="dim small">{{ $t('Only the suspect and the weapon are sent. The server checks them against the case.') }}</p>
        </div>
        <p v-if="error" class="err" role="alert">{{ error }}</p>
        <footer>
          <button v-if="step !== 'who'" type="button" class="btn ghost" :disabled="busy" @click="step = step === 'review' ? 'what' : 'who'">{{ $t('Back') }}</button>
          <button v-if="step === 'who'" type="button" class="btn" :disabled="!pick.suspect" @click="step = 'what'">{{ $t('Next: the weapon') }}</button>
          <button v-else-if="step === 'what'" type="button" class="btn" :disabled="!pick.weapon" @click="step = 'review'">{{ $t('Review the case') }}</button>
          <button v-else type="button" class="btn danger" :disabled="busy || !pick.suspect || !pick.weapon" @click="emit('accuse', pick.suspect, pick.weapon)">{{ busy ? $t('Submitting…') : $t('Make the accusation') }}</button>
        </footer>
      </template>

      <div v-else class="confirm">
        <img v-if="portraits[game.pending?.suspect]" :src="portraits[game.pending?.suspect]" alt="" class="big">
        <h2 id="ded-h">{{ $t('{0}, with the {1}', [(nameOf(game.pending?.suspect)), (nameOf(game.pending?.weapon, 'weapons'))]) }}</h2>
        <p class="warn">{{ $t('Once you make your accusation, there is no turning back. Are you certain?') }}</p>
        <p v-if="error" class="err" role="alert">{{ error }}</p>
        <footer>
          <button type="button" class="btn ghost" :disabled="busy" @click="emit('confirm', false)">{{ $t('No — keep investigating') }}</button>
          <button type="button" class="btn danger" :disabled="busy" @click="emit('confirm', true)">{{ busy ? $t('The verdict…') : $t('Yes, I am certain') }}</button>
        </footer>
      </div>
    </div>
  </section>
</template>

<style scoped>
.ded { position: absolute; inset: 0; z-index: 16; display: grid; place-items: center; background: rgb(4 6 11 / .78); padding: 14px; }
.sheet { width: min(900px, 100%); max-height: 92vh; overflow-y: auto; background: linear-gradient(180deg, #24160f, #160e09); border: 1px solid rgb(198 161 91 / .5); border-radius: 12px; padding: 22px; color: var(--m-paper); }
header { display: flex; justify-content: space-between; gap: 12px; align-items: flex-start; }
.kicker { margin: 0; font: 600 11px var(--font-mono); letter-spacing: .2em; text-transform: uppercase; color: var(--m-gold); }
h2 { margin: 2px 0 0; font: 600 1.6rem var(--m-serif); color: var(--m-candle); }
h3 { font: 600 1rem var(--m-serif); color: var(--m-gold); margin: 0 0 6px; }
.x { font: 600 12px var(--font-ui); color: var(--m-paper); background: transparent; border: 1px solid rgb(237 230 214 / .3); border-radius: 8px; padding: 6px 10px; cursor: pointer; min-height: 36px; }
kbd { font: 500 10px var(--font-mono); opacity: .7; }
.steps { display: flex; gap: 14px; list-style: none; padding: 0; margin: 12px 0 16px; font: 500 12px var(--font-mono); color: #8f826b; }
.steps .on { color: var(--m-candle); }
.grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(150px, 1fr)); gap: 10px; }
.card { display: flex; flex-direction: column; align-items: center; gap: 4px; padding: 10px; background: rgb(237 230 214 / .05); border: 1px solid rgb(237 230 214 / .15); border-radius: 10px; color: var(--m-paper); cursor: pointer; font: 13px var(--font-ui); }
.card span { color: #b9ab90; font-size: 12px; }
.card[aria-checked='true'] { border-color: var(--m-candle); background: rgb(245 199 128 / .12); box-shadow: 0 0 0 1px var(--m-candle) inset; }
.card:focus-visible, .wp:focus-visible { outline: 2px solid var(--m-candle); }
.ph { width: 100px; height: 116px; object-fit: cover; border-radius: 6px; }
.weapons { display: flex; flex-wrap: wrap; gap: 10px; }
.wp { font: 600 1rem var(--m-serif); color: var(--m-paper); background: rgb(237 230 214 / .05); border: 1px solid rgb(237 230 214 / .2); border-radius: 10px; padding: 18px 22px; cursor: pointer; min-height: 56px; }
.wp[aria-checked='true'] { border-color: var(--m-candle); background: rgb(245 199 128 / .12); }
.review { display: flex; flex-direction: column; gap: 12px; }
.claim { font: 1.15rem var(--m-serif); margin: 0; }
.claim b { color: var(--m-candle); }
.cols { display: grid; grid-template-columns: 1fr 1fr; gap: 18px; font: .95rem/1.45 var(--m-serif); }
.cols ol, .cols ul { margin: 0; padding-left: 18px; display: flex; flex-direction: column; gap: 6px; }
label { display: flex; flex-direction: column; gap: 4px; font: 600 12px var(--font-ui); color: #b9ab90; }
textarea { font: 14px var(--font-ui); color: var(--m-paper); background: rgb(0 0 0 / .35); border: 1px solid rgb(237 230 214 / .2); border-radius: 6px; padding: 8px; }
.dim { color: #8f826b; } .small { font-size: 12px; }
.err { color: #ff9a7a; font: 500 var(--fs-small) var(--font-ui); }
footer { display: flex; justify-content: flex-end; gap: 10px; margin-top: 18px; flex-wrap: wrap; }
.btn { font: 600 var(--fs-small) var(--font-ui); color: #1a0f05; background: var(--m-candle); border: 0; border-radius: 8px; padding: 0 18px; cursor: pointer; min-height: 44px; }
.btn.ghost { color: var(--m-paper); background: transparent; border: 1px solid rgb(198 161 91 / .5); }
.btn.danger { color: #fff; background: #8a2a36; border: 1px solid #b24a56; }
.btn:disabled { opacity: .45; cursor: default; }
.confirm { text-align: center; display: flex; flex-direction: column; align-items: center; gap: 10px; padding: 10px 0; }
.big { width: 150px; height: 174px; object-fit: cover; border-radius: 8px; border: 2px solid #8a2a36; }
.warn { font: italic 1.2rem var(--m-serif); max-width: 40ch; }
@media (max-width: 640px) { .cols { grid-template-columns: 1fr; } }
</style>
