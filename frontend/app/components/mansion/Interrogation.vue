<script setup lang="ts">
// Face-to-face interrogation. The camera is on the suspect; this is the dialogue bar at the bottom.
// Answers stream from the server. The suspect's animation is the same for everyone and means nothing.
const props = defineProps<{ game: any; suspect: string; portrait?: string; streaming: string; busy: boolean; pending: string; error: string }>()
const emit = defineEmits<{ ask: [string]; close: [] }>()
const q = ref('')
const showLog = ref(false)
const presenting = ref(false)
const input = ref<HTMLInputElement | null>(null)
const s = computed(() => props.game.suspects.find((x: any) => x.id === props.suspect))
const max = computed(() => props.game.limits.max_question_length)
const out = computed(() => props.game.questions_left <= 0 || props.game.status !== 'playing')
// Statements by this suspect, paired with the question that prompted them.
const exchanges = computed(() => {
  const h = props.game.history || []
  const list: { q: string; a: string }[] = []
  h.forEach((x: any, i: number) => {
    if (x.who === s.value?.name) list.push({ q: h[i - 1]?.who === 'Detective' ? h[i - 1].text : '', a: x.text })
  })
  return list
})
const last = computed(() => exchanges.value[exchanges.value.length - 1])
const SUGGESTIONS = [
  'Where were you when the lights went out?',
  'What did you see or hear during the blackout?',
  'Who can confirm where you were?',
  'How well did you know Adrian Vale?',
  'Did anyone act strangely tonight?',
  'Is there anything you have not told me?',
]
const suggestions = computed(() => SUGGESTIONS.map((x) => tr(x)))
function present(c: any) {
  const head = tr('I found this: "')
  const tail = tr('" What can you tell me about it?')
  const room = max.value - head.length - tail.length
  const text = c.text.length > room ? c.text.slice(0, room - 1) + '…' : c.text
  q.value = head + text + tail
  presenting.value = false
  input.value?.focus()
}
function send(text?: string) {
  const v = (text ?? q.value).trim()
  if (!v || props.busy || out.value) return
  emit('ask', v.slice(0, max.value))
  q.value = ''
}
onMounted(() => setTimeout(() => input.value?.focus(), 400))
</script>

<template>
  <section class="talk" role="dialog" aria-modal="false" :aria-label="$t('Interrogation: {0}', [(s?.name)])">
    <div class="bar">
      <div class="who">
        <img v-if="portrait" :src="portrait" alt="" class="face">
        <div>
          <p class="name">{{ s?.name }}</p>
          <p class="role">{{ s?.role }}</p>
        </div>
        <span class="left" :class="{ warn: game.questions_left <= 3 }">{{ $t('{0} questions left', [(game.questions_left)]) }}</span>
        <button type="button" class="x" @click="emit('close')">{{ $t('Step back') }} <kbd>{{ $t('Esc') }}</kbd></button>
      </div>

      <div class="speech" aria-live="polite">
        <template v-if="pending">
          <p class="mine">“{{ pending }}”</p>
          <p v-if="streaming" class="ans">{{ streaming }}<span class="caret" aria-hidden="true" /></p>
          <p v-else class="ans dim">{{ $t('{0} considers the question…', [(s?.name)]) }}</p>
        </template>
        <template v-else-if="last">
          <p v-if="last.q" class="mine">“{{ last.q }}”</p>
          <p class="ans">{{ last.a }}</p>
        </template>
        <p v-else class="ans dim">{{ $t('Alibi on record: “{0}”', [(s?.alibi)]) }}</p>
        <p v-if="error" class="err" role="alert">{{ error }}</p>
      </div>

      <div v-if="!out" class="chips" :aria-label="$t('Suggested questions')">
        <button v-for="t in suggestions" :key="t" type="button" class="chip" :disabled="busy" @click="send(t)">{{ t }}</button>
      </div>
      <form v-if="!out" class="ask" @submit.prevent="send()">
        <label class="sr-only" :for="`q-${suspect}`">{{ $t('Your question for {0}', [(s?.name)]) }}</label>
        <input :id="`q-${suspect}`" ref="input" v-model="q" class="in" :maxlength="max" :disabled="busy" :placeholder="$t('Ask your own question…')" autocomplete="off">
        <button type="button" class="btn ghost" :disabled="!game.clues.length || busy" :aria-expanded="presenting" @click="presenting = !presenting">{{ $t('Present evidence') }}</button>
        <button type="submit" class="btn" :disabled="busy || !q.trim()">{{ $t('Ask') }}</button>
      </form>
      <p v-else class="dim small">{{ game.status !== 'playing' ? $t('The case is closed.') : $t('You have used all twelve questions. Examine, read the files, or make your accusation.') }}</p>
      <ul v-if="presenting" class="evlist">
        <li v-for="(c, i) in game.clues" :key="c.id"><button type="button" @click="present(c)"><b>#{{ i + 1 }}</b> {{ c.text }}</button></li>
      </ul>
      <button type="button" class="logbtn" :aria-expanded="showLog" @click="showLog = !showLog">{{ $t('{0} earlier statements ({1})', [(showLog ? $t('Hide') : $t('Show')), (exchanges.length)]) }}</button>
      <ol v-if="showLog" class="log">
        <li v-for="(e, i) in exchanges" :key="i"><p v-if="e.q" class="mine">“{{ e.q }}”</p><p>{{ e.a }}</p></li>
      </ol>
    </div>
  </section>
</template>

<style scoped>
.talk { position: absolute; left: 0; right: 0; bottom: 0; z-index: 12; display: flex; justify-content: center; padding: 0 16px 16px; pointer-events: none; }
.bar { pointer-events: auto; width: min(980px, 100%); max-height: 62vh; overflow-y: auto; background: linear-gradient(180deg, rgb(8 13 25 / .88), rgb(8 13 25 / .96)); border: 1px solid rgb(198 161 91 / .4); border-radius: 12px; padding: 14px 18px; box-shadow: 0 20px 60px #000a; }
.who { display: flex; align-items: center; gap: 12px; }
.face { width: 64px; height: 64px; object-fit: cover; object-position: 50% 20%; border-radius: 10px; border: 1px solid var(--m-gold); }
.name { margin: 0; font: 600 1.15rem var(--m-serif); color: var(--m-candle); }
.role { margin: 0; font-size: 12px; color: #b9ab90; }
.left { margin-left: auto; font: 500 12px var(--font-mono); color: #d8ccb4; }
.left.warn { color: #ff9a7a; }
.x { font: 600 12px var(--font-ui); color: var(--m-paper); background: transparent; border: 1px solid rgb(237 230 214 / .3); padding: 6px 10px; border-radius: 8px; cursor: pointer; min-height: 36px; }
kbd { font: 500 10px var(--font-mono); opacity: .7; margin-left: 4px; }
.speech { margin: 12px 0; font: 1.08rem/1.5 var(--m-serif); min-height: 3.2em; }
.mine { margin: 0 0 6px; color: #9fb4d8; font-style: italic; font-size: .95rem; }
.ans { margin: 0; color: #fff; }
.dim { color: #a89a80; }
.small { font-size: var(--fs-small); }
.caret { display: inline-block; width: 7px; height: 1em; background: var(--m-candle); margin-left: 3px; vertical-align: -2px; animation: pulse .8s infinite; }
.err { color: #ff9a7a; font: 500 var(--fs-small) var(--font-ui); margin: 8px 0 0; }
.chips { display: flex; flex-wrap: wrap; gap: 6px; margin-bottom: 10px; }
.chip { font: 500 12px var(--font-ui); color: var(--m-paper); background: rgb(53 34 25 / .7); border: 1px solid rgb(198 161 91 / .35); border-radius: 999px; padding: 6px 12px; cursor: pointer; min-height: 32px; }
.chip:hover:not(:disabled), .chip:focus-visible { border-color: var(--m-candle); }
.chip:disabled { opacity: .5; cursor: default; }
.ask { display: flex; gap: 8px; }
.in { flex: 1; min-width: 0; font: 1rem var(--font-ui); color: var(--m-paper); background: rgb(0 0 0 / .4); border: 1px solid rgb(237 230 214 / .25); border-radius: 8px; padding: 10px 12px; }
.in:focus { outline: 2px solid var(--m-gold); outline-offset: 1px; }
.btn { font: 600 var(--fs-small) var(--font-ui); color: #1a0f05; background: var(--m-candle); border: 0; border-radius: 8px; padding: 0 16px; cursor: pointer; min-height: 42px; }
.btn.ghost { color: var(--m-paper); background: transparent; border: 1px solid rgb(198 161 91 / .5); }
.btn:disabled { opacity: .45; cursor: default; }
.evlist { list-style: none; padding: 0; margin: 10px 0 0; display: flex; flex-direction: column; gap: 4px; }
.evlist button { width: 100%; text-align: left; font: .92rem var(--m-serif); color: var(--m-paper); background: rgb(237 230 214 / .06); border: 1px solid rgb(237 230 214 / .15); border-radius: 6px; padding: 8px 10px; cursor: pointer; }
.evlist button:hover, .evlist button:focus-visible { border-color: var(--m-gold); }
.evlist b { color: var(--m-gold); margin-right: 6px; }
.logbtn { margin-top: 10px; background: none; border: 0; color: var(--m-gold); font: 500 12px var(--font-ui); cursor: pointer; padding: 4px 0; }
.log { margin: 6px 0 0; padding-left: 18px; font: .95rem/1.45 var(--m-serif); color: #e6dcc6; display: flex; flex-direction: column; gap: 8px; }
.log p { margin: 0; }
@media (max-width: 640px) { .ask { flex-wrap: wrap; } .in { flex-basis: 100%; } .left { display: none; } }
</style>
