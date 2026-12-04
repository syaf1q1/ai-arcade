<script setup lang="ts">
// "How to play": a step-by-step brief for each game: the goal, what to do in order, the controls for the
// current view, how scoring works and a few tips. Opened automatically on a player's first visit to a game
// and from the "?" buttons / pause menus (useHowTo). Text only; it never changes the game.
import type { HowToGame } from '~/composables/useHowTo'
const props = defineProps<{ game: HowToGame; view?: '2d' | '3d' | 'classic' | null }>()
const help = useHowTo()

interface Guide {
  title: string; tagline: string; accent: string; goal: string
  steps: { h: string; p: string }[]
  controls: Partial<Record<'2d' | '3d' | 'classic', string[]>>
  scoring: string[]; tips: string[]; note?: string
}

const GUIDES: Record<HowToGame, Guide> = {
  mystery: {
    title: 'Midnight Mansion', tagline: 'A detective story at Vale Manor', accent: '#c6a15b',
    goal: 'The clockmaker is dead. Five guests are in the house and one of them did it. Find out who, and with which weapon, then make one accusation. You only get one try.',
    steps: [
      { h: 'Begin the investigation', p: 'Press "Begin the investigation" and watch the opening (you can skip it). Your case notes start in the notebook.' },
      { h: 'Search the rooms', p: 'Walk through the hall, gallery, library, greenhouse and kitchen. Look at an object and examine it. Searching is free and does not use questions. Some objects are evidence (6 to find); they go into your notebook.' },
      { h: 'Question the guests', p: 'Walk up to a guest and talk to them, then type your question. You have 12 questions for the whole case, so ask about times, places and the evidence you found.' },
      { h: 'Read the police case files', p: 'The police case files in the library answer questions about the records (times, doors, who was where). Reading them is free.' },
      { h: 'Check your notebook', p: 'The notebook keeps the suspects, the victim, every clue and every answer. Compare the stories: who was where, and who is lying?' },
      { h: 'Make your accusation', p: 'When you are sure, choose "Make accusation", pick the suspect and the weapon, then confirm "Are you sure?". Right: the case is solved. Wrong: the case is closed.' },
    ],
    controls: {
      '3d': [
        'Click the view to look around with the mouse (or drag). W A S D or the arrow keys walk, Shift runs.',
        'E: talk to a guest, examine an object or use a door. F: inspect an object up close.',
        'Tab or N: notebook · M: map (travel to any room) · Esc: menu.',
        'To accuse: press Esc and choose "Make accusation" (or open the notebook and use its button).',
        'The "Nearby" list on the left also lets you do everything with clicks.',
      ],
      classic: ['Everything is a button: pick a suspect to question them, search the rooms, read the files, and use "Accuse" when you are ready.'],
    },
    scoring: ['Only solved cases count. The leaderboard ranks most cases solved, then the fewest questions used.', 'The server decides if you are right; the AI only plays the characters.'],
    tips: ['Examine everything before you spend questions; it is free.', 'Ask each guest where they were and what they saw, then check it against the evidence.', 'A guest can lie. The evidence does not.'],
  },
  kitchen: {
    title: 'Fridge Wars', tagline: 'A cooking show with an AI kitchen crew', accent: '#ef5350',
    goal: 'Give the crew your leftovers. They invent a dish, check it is safe for your allergies, and the judge scores it. A dish is served only if it is safe and scores 7 out of 10 or more.',
    steps: [
      { h: 'Fill your bowl', p: 'Pick a category tab and click the foods to put them in your bowl (up to 12). Type anything else into "Special order". Click ✕ on an item in "Your bowl" to take it out.' },
      { h: 'Give the bowl to the waiter', p: 'Press "Give bowl to waiter" (or click the waiter or the bowl).' },
      { h: 'Answer the waiter', p: 'On the order card, choose None or every allergy that applies, and choose 1 to 4 servings. Press "Hand the bowl over" (or "Back to the counter" to change the bowl).' },
      { h: 'Watch the crew work', p: 'Inspector Hana checks the ingredients, Chef Ray cooks, Nutritionist Mei reviews it, a safety check runs against your allergies, and Judge Kai tastes and scores it.' },
      { h: 'Redo', p: 'If the judge scores it under 7, the crew cooks it again. They get up to two redos.' },
      { h: 'Served or refused', p: 'Served: you see the dish and its recipe card, and the score counts for the leaderboard. Refused: it was not safe, or still under 7 after the redos, so nothing is served.' },
    ],
    controls: {
      '2d': ['Mouse or touch for everything. Keyboard: Tab moves between buttons, Enter or Space presses, Esc opens the menu.'],
      '3d': ['Click a tray or drag food into the bowl, or use the buttons along the bottom. Esc opens the menu.'],
      classic: ['Use the tray buttons on the prep counter, then the order card.'],
    },
    scoring: ['The leaderboard adds up the judge\'s scores of your served dishes, then ranks fewer redos higher.', 'Safety and the 7/10 pass mark are checked by plain code, not by the AI.'],
    tips: ['A main ingredient, a vegetable and something tasty (cheese, herbs, a sauce) usually score well.', 'Tick every allergy that applies; the kitchen refuses anything that is not safe.'],
    note: 'A fun simulation, not medical or food-safety advice. Never rely on an AI recipe for a real allergy.',
  },
  quiz: {
    title: 'Quiz Showdown', tagline: 'Brain Battle LIVE, hosted by Lumi', accent: '#a855f7',
    goal: 'Beat three AI contestants (Dr. Vega, Riko and Jax) over 5 rounds of multiple-choice questions. Every right answer is worth 10 points.',
    steps: [
      { h: 'Pick a category', p: 'Choose a topic and press "START THE SHOW". Watch Lumi introduce the contestants (you can skip it).' },
      { h: 'Answer the question', p: 'Read the question and pick A, B, C or D before the 30-second clock runs out. Your first pick is locked in, so think first.' },
      { h: 'See the round result', p: 'The rivals answer in secret. When the round closes you see the right answer, who got it, and why each rival picked what they did.' },
      { h: 'Next round', p: 'Press "Next round" (or Enter) for the next question.' },
      { h: 'The final', p: 'After round 5 the final scores are shown. Everyone with the top score shares the win.' },
    ],
    controls: {
      '2d': ['Mouse or touch, or press A–D / 1–4 to answer. Enter: next round. Esc: menu.'],
      '3d': ['Mouse or touch, or press A–D / 1–4 to answer. Enter: next round. Esc: menu.'],
      classic: ['Click an answer, then "Next round".'],
    },
    scoring: ['+10 for each right answer; a wrong answer or no answer scores 0.', 'The server keeps the clock (30 seconds plus a 2-second grace) and the scores. The leaderboard ranks total points, then games finished.'],
    tips: ['Pausing does not stop the clock while a question is open.', 'Read all four answers before you click.'],
  },
}
const g = computed(() => GUIDES[props.game])
const controls = computed(() => g.value.controls[props.view || '2d'] || g.value.controls['2d'] || g.value.controls['3d'] || [])

const closeBtn = ref<HTMLButtonElement | null>(null)
// While the guide is open it takes the keyboard: Esc closes it and no key reaches the game underneath.
function onKey(e: KeyboardEvent) {
  if (!help.open.value) return
  if (e.key === 'Escape') { e.preventDefault(); help.hide() }
  if (e.key !== 'Tab') e.stopImmediatePropagation()
}
onMounted(() => window.addEventListener('keydown', onKey, true))
onBeforeUnmount(() => window.removeEventListener('keydown', onKey, true))
watch(help.open, (o) => { if (o) nextTick(() => closeBtn.value?.focus()) })
</script>

<template>
  <div v-if="help.open.value" class="howto" :style="{ '--ht-a': g.accent }" role="dialog" aria-modal="true" aria-labelledby="howto-h" @click.self="help.hide()">
    <article class="card">
      <header class="top">
        <p class="kick">{{ $t('How to play') }}</p>
        <h2 id="howto-h">{{ $t(g.title) }}</h2>
        <p class="tag">{{ $t(g.tagline) }}</p>
      </header>

      <section>
        <h3>{{ $t('Your goal') }}</h3>
        <p class="goal">{{ $t(g.goal) }}</p>
      </section>

      <section>
        <h3>{{ $t('Step by step') }}</h3>
        <ol class="steps">
          <li v-for="(s, i) in g.steps" :key="i"><span class="n" aria-hidden="true">{{ i + 1 }}</span><div><b>{{ $t(s.h) }}</b><p>{{ $t(s.p) }}</p></div></li>
        </ol>
      </section>

      <section v-if="controls.length">
        <h3>{{ $t('Controls') }}</h3>
        <ul class="list"><li v-for="(c, i) in controls" :key="i">{{ $t(c) }}</li></ul>
      </section>

      <section>
        <h3>{{ $t('Scoring') }}</h3>
        <ul class="list"><li v-for="(c, i) in g.scoring" :key="i">{{ $t(c) }}</li></ul>
      </section>

      <section>
        <h3>{{ $t('Tips') }}</h3>
        <ul class="list"><li v-for="(c, i) in g.tips" :key="i">{{ $t(c) }}</li></ul>
      </section>

      <p v-if="g.note" class="note"><span aria-hidden="true">ⓘ</span> {{ $t(g.note) }}</p>

      <footer class="bottom">
        <p class="again">{{ $t('Open this guide again any time with the') }} <b>?</b> {{ $t('button or from the menu.') }}</p>
        <button ref="closeBtn" type="button" class="go" @click="help.hide()">{{ $t('Got it, let\'s play') }}</button>
      </footer>
    </article>
  </div>
</template>

<style scoped>
.howto { position: fixed; inset: 0; z-index: 60; display: grid; place-items: center; padding: max(72px, 6vh) 14px 14px; background: rgb(6 6 14 / .72); backdrop-filter: blur(3px); }
.card { width: min(680px, 100%); max-height: 100%; overflow-y: auto; background: linear-gradient(180deg, #1c1630, #120e20); color: #ece8f6; border: 2px solid var(--ht-a);
  border-radius: 18px; padding: 20px 22px 16px; box-shadow: 0 20px 60px rgb(0 0 0 / .55); display: flex; flex-direction: column; gap: 14px; font-family: var(--font-ui, system-ui, sans-serif); }
.kick { margin: 0; font: 800 11px var(--font-mono, monospace); letter-spacing: .22em; text-transform: uppercase; color: var(--ht-a); }
h2 { margin: 2px 0 0; font: 900 clamp(1.5rem, 1.1rem + 1.6vw, 2.1rem) var(--font-display, inherit); line-height: 1.1; }
.tag { margin: 2px 0 0; color: #b9b2cc; font-size: 14px; }
h3 { margin: 0 0 6px; font: 800 12px var(--font-mono, monospace); letter-spacing: .16em; text-transform: uppercase; color: var(--ht-a); }
.goal { margin: 0; font-size: 15.5px; line-height: 1.5; }
.steps { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 8px; }
.steps li { display: flex; gap: 10px; align-items: flex-start; background: rgb(255 255 255 / .04); border-radius: 12px; padding: 8px 10px; }
.steps .n { flex: none; width: 26px; height: 26px; border-radius: 50%; display: grid; place-items: center; background: var(--ht-a); color: #14101f; font: 900 13px var(--font-mono, monospace); }
.steps b { font-size: 15px; }
.steps p { margin: 2px 0 0; font-size: 14px; line-height: 1.45; color: #d6d0e4; }
.list { margin: 0; padding-left: 18px; display: flex; flex-direction: column; gap: 4px; font-size: 14px; line-height: 1.45; color: #d6d0e4; }
.note { margin: 0; font-size: 13px; color: #f3c9a8; background: rgb(239 83 80 / .12); border-radius: 10px; padding: 8px 10px; }
.bottom { display: flex; align-items: center; justify-content: space-between; gap: 10px; flex-wrap: wrap; border-top: 1px solid rgb(255 255 255 / .1); padding-top: 12px; }
.again { margin: 0; font-size: 12.5px; color: #a49cba; }
.go { font: 800 15px var(--font-ui, inherit); border: 0; border-radius: 12px; min-height: 46px; padding: 0 20px; background: var(--ht-a); color: #14101f; cursor: pointer; }
.go:hover { filter: brightness(1.08); }
.go:focus-visible { outline: 3px solid #fff; outline-offset: 2px; }
</style>
