<script setup lang="ts">
// The recipe card of a served dish. Everything here is the server's dish payload, shown as-is.
import { labelOf } from '~/game/kitchen/catalog'
const props = defineProps<{ dish: any; servings: number; setAside?: string[]; illustrative?: boolean; showVerdict?: boolean }>()
const emit = defineEmits<{ close: [] }>()
const r = computed(() => props.dish?.recipe || {})
const n = computed(() => props.dish?.nutrition || {})
</script>

<template>
  <article class="recipe" aria-labelledby="rc-h">
    <header>
      <p class="tag">{{ $t('Signature dish · recipe card') }}</p>
      <h2 id="rc-h">{{ r.title }}</h2>
      <button type="button" class="x" :aria-label="$t('Close the recipe card')" @click="emit('close')">✕</button>
    </header>
    <div class="body">
      <section>
        <h3>{{ $t('Ingredients') }} <span class="meta">{{ $t('· serves {0}', [(servings)]) }}</span></h3>
        <ul class="ing"><li v-for="i in r.ingredients" :key="i">{{ labelOf(i) }}</li></ul>
        <p v-if="setAside?.length" class="dim small">{{ $t('Set aside by the crew: {0}', [(setAside.map(labelOf).join(', '))]) }}</p>
      </section>
      <section>
        <h3>{{ $t('Method') }}</h3>
        <ol class="steps"><li v-for="(s, i) in r.steps" :key="i">{{ s }}</li></ol>
      </section>
      <section class="nut">
        <h3>{{ $t('Nutrition') }} <span class="meta">{{ $t('· estimated by Nutritionist Mei') }}</span></h3>
        <p><b>{{ n.calories_per_serving }}</b> {{ $t('kcal per serving') }}</p>
        <p v-if="n.tip" class="dim">{{ n.tip }}</p>
        <p v-if="n.allergens?.length" class="small">{{ $t('Allergens noted: {0}', [(n.allergens.join(', '))]) }}</p>
      </section>
      <section v-if="showVerdict && dish?.verdict" class="judge">
        <h3>{{ $t('Judge Kai') }}</h3>
        <p class="quote">“{{ dish.verdict.comment }}”</p>
        <p class="small"><b>{{ dish.verdict.score }}/10</b></p>
      </section>
      <p v-if="illustrative" class="dim small">{{ $t('The 3D plate is an illustration built from the recipe\'s ingredients, not a photo of the dish.') }}</p>
      <p class="dim small"><span aria-hidden="true">ⓘ</span> {{ $t('A fun simulation, not medical or food-safety advice.') }}</p>
    </div>
  </article>
</template>

<style scoped>
.recipe { background: var(--fw-paper); color: var(--fw-ink); border-radius: 16px; border: 3px solid var(--fw-orange); box-shadow: 0 16px 40px rgb(56 37 27 / .3); max-height: 100%; display: flex; flex-direction: column; overflow: hidden; }
header { position: relative; padding: 14px 48px 10px 18px; background: var(--fw-orange); }
.tag { margin: 0; font: 800 11px var(--font-mono); letter-spacing: .2em; text-transform: uppercase; color: var(--fw-brown); }
h2 { margin: 2px 0 0; font: 800 1.35rem var(--font-display); }
.x { position: absolute; right: 8px; top: 8px; width: 36px; height: 36px; border-radius: 50%; border: 0; background: rgb(255 255 255 / .6); cursor: pointer; font-weight: 800; color: var(--fw-ink); }
.body { padding: 12px 18px 16px; overflow-y: auto; display: flex; flex-direction: column; gap: 12px; }
h3 { margin: 0 0 4px; font: 800 13px var(--font-ui); text-transform: uppercase; letter-spacing: .08em; color: var(--fw-red); }
.meta { color: #8a7461; text-transform: none; letter-spacing: 0; font-weight: 600; }
.ing { display: flex; flex-wrap: wrap; gap: 6px; list-style: none; padding: 0; margin: 0; }
.ing li { background: #fff; border: 1px solid #e3cfb0; border-radius: 999px; padding: 3px 10px; font-size: 13px; font-weight: 600; }
.steps { margin: 0; padding-left: 1.3em; }
.steps li { margin-bottom: 4px; }
.nut { background: #eaf6e3; border-radius: 10px; padding: 8px 12px; }
.nut p { margin: 2px 0; }
.judge { background: #fff3e0; border-radius: 10px; padding: 8px 12px; }
.quote { font-style: italic; margin: 0; }
.dim { color: #6d5a4b; margin: 0; }
.small { font-size: 12.5px; margin: 0; }
.x:focus-visible { outline: 3px solid var(--fw-teal); }
</style>
