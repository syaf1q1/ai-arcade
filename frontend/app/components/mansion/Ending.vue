<script setup lang="ts">
// Ending card. Everything here is the server's verdict: outcome, the accused, and the verdict line.
const props = defineProps<{ game: any; verdict?: string; portrait?: string; accused: string; weapon: string; busy: boolean }>()
const emit = defineEmits<{ newCase: []; review: [] }>()
const won = computed(() => props.game.status === 'won')
const btn = ref<HTMLButtonElement | null>(null)
onMounted(() => btn.value?.focus())
</script>

<template>
  <section class="end" :class="{ won }" role="dialog" aria-modal="true" aria-labelledby="end-h">
    <div class="card">
      <p class="kicker">{{ $t('Verdict') }}</p>
      <h2 id="end-h">{{ won ? $t('Case Solved') : $t('Case Unsolved') }}</h2>
      <img v-if="won && portrait" :src="portrait" alt="" class="ph">
      <p class="who">{{ $t('You accused') }} <b>{{ accused }}</b> {{ $t('with the') }} <b>{{ weapon }}</b>.</p>
      <p v-if="verdict" class="line">{{ verdict }}</p>
      <p v-if="!won" class="dim">{{ $t('The evidence did not support your accusation, and the case is closed. Another night, another case.') }}</p>
      <dl class="stats">
        <div><dt>{{ $t('Questions used') }}</dt><dd>{{ game.questions_used }}</dd></div>
        <div><dt>{{ $t('Evidence found') }}</dt><dd>{{ game.clues.length }}/6</dd></div>
        <div><dt>{{ $t('Objects examined') }}</dt><dd>{{ game.examined?.length || 0 }}</dd></div>
      </dl>
      <div class="row">
        <button type="button" class="btn ghost" @click="emit('review')">{{ $t('Walk the manor') }}</button>
        <NuxtLink to="/games/mystery/leaderboard" class="btn ghost">{{ $t('Leaderboard') }}</NuxtLink>
        <button ref="btn" type="button" class="btn" :disabled="busy" @click="emit('newCase')">{{ busy ? $t('Opening…') : $t('Open a new case') }}</button>
      </div>
    </div>
  </section>
</template>

<style scoped>
.end { position: absolute; inset: 0; z-index: 18; display: grid; place-items: center; padding: 16px; background: radial-gradient(ellipse at center, rgb(8 13 25 / .55), rgb(8 13 25 / .92)); animation: fade 1s var(--ease) both; }
.card { width: min(620px, 100%); text-align: center; display: flex; flex-direction: column; align-items: center; gap: 10px; color: var(--m-paper); }
.kicker { margin: 0; font: 600 11px var(--font-mono); letter-spacing: .26em; text-transform: uppercase; color: var(--m-gold); }
h2 { margin: 0; font: 600 clamp(2.2rem, 1.5rem + 3vw, 3.6rem) var(--m-serif); letter-spacing: .08em; text-transform: uppercase; color: #c9c0b0; }
.won h2 { color: var(--m-candle); text-shadow: 0 0 40px rgb(245 199 128 / .4); }
.ph { width: 130px; height: 150px; object-fit: cover; border-radius: 8px; border: 2px solid var(--m-gold); }
.who { font: 1.1rem var(--m-serif); margin: 0; }
.who b { color: var(--m-candle); }
.line { font: italic 1.05rem/1.5 var(--m-serif); background: rgb(0 0 0 / .35); border-left: 3px solid var(--m-gold); padding: 10px 14px; text-align: left; margin: 0; }
.dim { color: #a89a80; margin: 0; }
.stats { display: flex; gap: 28px; margin: 8px 0; }
dt { font: 600 10px var(--font-mono); letter-spacing: .14em; text-transform: uppercase; color: #a89a80; }
dd { margin: 0; font: 600 1.5rem var(--m-serif); color: var(--m-candle); }
.row { display: flex; gap: 10px; flex-wrap: wrap; justify-content: center; }
.btn { font: 600 var(--fs-small) var(--font-ui); color: #1a0f05; background: var(--m-candle); border: 0; border-radius: 8px; padding: 0 18px; cursor: pointer; min-height: 44px; display: inline-flex; align-items: center; text-decoration: none; }
.btn.ghost { color: var(--m-paper); background: transparent; border: 1px solid rgb(198 161 91 / .5); }
.btn:disabled { opacity: .5; }
@keyframes fade { from { opacity: 0; } }
</style>
