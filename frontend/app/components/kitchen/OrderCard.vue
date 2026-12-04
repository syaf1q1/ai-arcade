<script setup lang="ts">
// The order card the waiter holds out before taking the bowl: allergies (None must be chosen explicitly and
// excludes the others) and servings. The warnings here are only friendly hints; the kitchen service's own
// safety check makes the real decision after the recipe is written.
import { ALLERGIES, CONTAINS, FOOD, labelOf } from '~/game/kitchen/catalog'

const props = defineProps<{ items: string[]; busy: boolean; error: string }>()
const emit = defineEmits<{ back: []; send: [allergies: string[], servings: number] }>()
const answer = defineModel<{ none: boolean; list: string[] }>('answer', { required: true })
const servings = defineModel<number>('servings', { required: true })

const answered = computed(() => answer.value.none || answer.value.list.length > 0)
function pickNone() { answer.value = { none: !answer.value.none, list: [] } }
function pick(a: string) {
  const list = answer.value.list.includes(a) ? answer.value.list.filter((x) => x !== a) : [...answer.value.list, a]
  answer.value = { none: false, list }
}
const warnings = computed(() => props.items.flatMap((i) => {
  const hit = (CONTAINS[i] || []).filter((a) => answer.value.list.includes(a))
  return hit.length ? [tr('{0} usually contains {1}.', [labelOf(i), hit.map((x) => tr(x)).join(tr(' and '))])] : []
}))
const custom = computed(() => props.items.filter((i) => !FOOD[i]))
const first = ref<HTMLButtonElement | null>(null)
onMounted(() => first.value?.focus())
</script>

<template>
  <section class="order" role="dialog" aria-modal="true" aria-labelledby="order-h">
    <div class="card">
      <p class="tag">{{ $t('Order card') }}</p>
      <h2 id="order-h">{{ $t('Any allergies or dietary needs?') }}</h2>
      <p class="dim">{{ $t('Choose') }} <b>{{ $t('None') }}</b>{{ $t(', or every allergy that applies. The kitchen checks the finished recipe against these.') }}</p>

      <div class="chips" role="group" :aria-label="$t('Allergies')">
        <button ref="first" type="button" class="chip none" :aria-pressed="answer.none" @click="pickNone">
          <span aria-hidden="true">{{ answer.none ? '✓' : '○' }}</span> {{ $t('None') }}
        </button>
        <button v-for="a in ALLERGIES" :key="a" type="button" class="chip" :aria-pressed="answer.list.includes(a)" @click="pick(a)">
          <span aria-hidden="true">{{ answer.list.includes(a) ? '⚠' : '+' }}</span> {{ $t(a) }}
        </button>
      </div>

      <div class="serv">
        <span id="serv-l">{{ $t('Servings') }}</span>
        <div class="stepper" role="group" aria-labelledby="serv-l">
          <button type="button" :disabled="servings <= 1" :aria-label="$t('Fewer servings')" @click="servings--">−</button>
          <output aria-live="polite">{{ servings }}</output>
          <button type="button" :disabled="servings >= 4" :aria-label="$t('More servings')" @click="servings++">+</button>
        </div>
      </div>

      <ul v-if="warnings.length" class="warn" role="status">
        <li v-for="w in warnings" :key="w">{{ $t('⚠ {0} The safety check will decide whether this dish can be served.', [(w)]) }}</li>
      </ul>
      <p v-if="custom.length" class="dim small">{{ $t('Special orders are checked by Inspector Hana; anything the kitchen does not recognise is set aside.') }}</p>

      <p v-if="error" class="err" role="alert">{{ error }}</p>
      <p class="disclaimer"><span aria-hidden="true">ⓘ</span> {{ $t('A fun simulation, not medical or food-safety advice. Never rely on an AI recipe for a real allergy.') }}</p>

      <div class="row">
        <button type="button" class="btn ghost" :disabled="busy" @click="emit('back')">{{ $t('Back to the counter') }}</button>
        <button type="button" class="btn" :disabled="!answered || !items.length || busy" @click="emit('send', answer.none ? [] : answer.list, servings)">
          <span v-if="busy" class="spin" aria-hidden="true" />{{ busy ? $t('Sending…') : $t('Hand the bowl over') }}
        </button>
      </div>
      <p v-if="!answered" class="dim small">{{ $t('Pick “None” or at least one allergy to continue.') }}</p>
    </div>
  </section>
</template>

<style scoped>
.order { position: absolute; inset: 0; z-index: 25; display: grid; place-items: end center; padding: 16px; background: linear-gradient(transparent 30%, rgb(56 37 27 / .45)); }
.card { width: min(560px, 100%); background: var(--fw-paper); color: var(--fw-ink); border-radius: 18px; padding: 20px 22px; box-shadow: 0 18px 50px rgb(56 37 27 / .35); border: 3px solid var(--fw-orange); display: flex; flex-direction: column; gap: 10px; animation: up .35s var(--ease-back, ease) both; }
@keyframes up { from { transform: translateY(30px); opacity: 0; } }
.tag { margin: 0; font: 800 11px var(--font-mono); letter-spacing: .2em; text-transform: uppercase; color: var(--fw-red); }
h2 { margin: 0; font: 800 1.4rem var(--font-display); }
.dim { margin: 0; color: #6d5a4b; }
.small { font-size: 13px; }
.chips { display: flex; flex-wrap: wrap; gap: 8px; }
.chip { text-transform: capitalize; font: 700 14px var(--font-ui); border: 2px solid #e3cfb0; background: #fff; color: var(--fw-ink); border-radius: 999px; padding: 6px 14px; min-height: 40px; cursor: pointer; }
.chip[aria-pressed='true'] { border-color: var(--fw-red); background: #ffe3e0; }
.chip.none[aria-pressed='true'] { border-color: var(--fw-green); background: #e5f5dc; }
.chip:focus-visible, .btn:focus-visible, .stepper button:focus-visible { outline: 3px solid var(--fw-teal); outline-offset: 2px; }
.serv { display: flex; align-items: center; justify-content: space-between; font-weight: 700; }
.stepper { display: flex; align-items: center; gap: 10px; }
.stepper button { width: 42px; height: 42px; border-radius: 50%; border: 0; background: var(--fw-orange); color: var(--fw-ink); font: 800 1.3rem var(--font-ui); cursor: pointer; }
.stepper button:disabled { opacity: .4; cursor: not-allowed; }
.stepper output { font: 800 1.5rem var(--font-display); min-width: 2ch; text-align: center; }
.warn { margin: 0; padding: 8px 12px; list-style: none; border-radius: 10px; background: #fff0d6; border: 1px solid var(--fw-orange); font-size: 13px; }
.err { margin: 0; padding: 8px 12px; border-radius: 10px; background: #ffe3e0; color: #9b1c1c; font-weight: 600; }
.disclaimer { margin: 0; font-size: 12px; color: #6d5a4b; }
.row { display: flex; gap: 10px; justify-content: flex-end; flex-wrap: wrap; }
.btn { font: 800 15px var(--font-ui); border: 0; border-radius: 12px; padding: 0 18px; min-height: 46px; background: var(--fw-red); color: #fff; cursor: pointer; display: inline-flex; gap: 8px; align-items: center; box-shadow: 0 4px 0 #b53a37; }
.btn:disabled { opacity: .5; cursor: not-allowed; box-shadow: none; }
.btn.ghost { background: transparent; color: var(--fw-ink); border: 2px solid #d8c3a3; box-shadow: none; }
.spin { width: 14px; height: 14px; border-radius: 50%; border: 2px solid #fff; border-top-color: transparent; animation: spin 1s linear infinite; }
@keyframes spin { to { transform: rotate(360deg); } }
</style>
