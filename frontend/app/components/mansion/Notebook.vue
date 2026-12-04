<script setup lang="ts">
// The detective's leather notebook. Facts come from the server's view; contradictions, timeline and notes
// are the player's own and are kept in this browser only. Nothing here judges whether a theory is right.
const props = defineProps<{ game: any; portraits: Record<string, string>; victim?: string }>()
const emit = defineEmits<{ close: []; accuse: [] }>()
const pages = [
  ['overview', 'Overview'], ['victim', 'Victim'], ['suspects', 'Suspects'], ['statements', 'Statements'], ['evidence', 'Evidence'],
  ['contradictions', 'Contradictions'], ['documents', 'Documents'], ['timeline', 'Timeline'], ['notes', 'Notes'],
] as const
type Page = typeof pages[number][0]
const page = ref<Page>('overview')
const turning = ref<'fwd' | 'back' | ''>('')
function go(p: Page) {
  if (p === page.value) return
  const a = pages.findIndex((x) => x[0] === page.value), b = pages.findIndex((x) => x[0] === p)
  turning.value = b > a ? 'fwd' : 'back'
  page.value = p
  setTimeout(() => (turning.value = ''), 420)
}

// player's own notes, per case
const KEY = computed(() => `arcade.mansion.notes.${props.game.id}`)
const mine = ref<{ notes: string; timeline: { time: string; text: string }[]; links: { statement: string; clue: string; note: string }[] }>({ notes: '', timeline: [], links: [] })
onMounted(() => { try { mine.value = { ...mine.value, ...JSON.parse(localStorage.getItem(KEY.value) || '{}') } } catch { /* fresh */ } })
watch(mine, (v) => localStorage.setItem(KEY.value, JSON.stringify(v)), { deep: true })

const h = computed(() => props.game.history || [])
const statements = computed(() => props.game.suspects.map((s: any) => ({
  s,
  lines: h.value.flatMap((x: any, i: number) => x.who === s.name ? [{ q: h.value[i - 1]?.who === 'Detective' ? h.value[i - 1].text : '', a: x.text }] : []),
})))
const notesFound = computed(() => h.value.filter((x: any) => x.who === 'Detective notes'))
const objectName = (id: string) => props.game.rooms.flatMap((r: any) => r.objects || []).find((o: any) => o.id === id)?.name || ''
const victimNote = computed(() => notesFound.value.find((x: any) => x.object === 'g_victim')?.text)
const files = computed(() => h.value.flatMap((x: any, i: number) => x.who === 'Case files' ? [{ q: h.value[i - 1]?.text, a: x.text }] : []))
const totalObjects = computed(() => props.game.rooms.reduce((n: number, r: any) => n + (r.objects?.length || 0), 0))

// contradiction builder
const pick = reactive({ statement: '', clue: '', note: '' })
const statementOptions = computed(() => [
  ...props.game.suspects.map((s: any) => ({ v: `${s.name} (alibi): ${s.alibi}` })),
  ...statements.value.flatMap((x: any) => x.lines.map((l: any) => ({ v: `${x.s.name}: ${l.a}` }))),
])
function link() {
  if (!pick.statement || !pick.clue) return
  mine.value.links.push({ ...pick }); pick.statement = pick.clue = pick.note = ''
}
const tl = reactive({ time: '', text: '' })
function addTime() {
  if (!tl.text.trim()) return
  mine.value.timeline.push({ time: tl.time.trim(), text: tl.text.trim() })
  mine.value.timeline.sort((a, b) => a.time.localeCompare(b.time))
  tl.time = tl.text = ''
}
const short = (t: string, n = 110) => t.length > n ? t.slice(0, n - 1) + '…' : t
const box = ref<HTMLElement | null>(null)
onMounted(() => box.value?.querySelector<HTMLElement>('.tab[aria-selected="true"]')?.focus())
</script>

<template>
  <section class="nb-wrap" role="dialog" aria-modal="true" :aria-label="$t('Detective notebook')" @click.self="emit('close')">
    <div ref="box" class="book">
      <nav class="tabs" role="tablist" :aria-label="$t('Notebook pages')">
        <button v-for="[id, label] in pages" :key="id" type="button" role="tab" class="tab" :aria-selected="page === id" @click="go(id)">{{ $t(label) }}</button>
      </nav>
      <div class="spread" :class="turning">
        <article class="pg" role="tabpanel" :aria-label="pages.find((p) => p[0] === page)?.[1]">
          <!-- OVERVIEW -->
          <template v-if="page === 'overview'">
            <h2>{{ game.title }}</h2>
            <p class="lead">{{ game.intro }}</p>
            <dl class="facts">
              <div><dt>{{ $t('Questions used') }}</dt><dd>{{ game.questions_used }} / {{ game.limits.max_questions }}</dd></div>
              <div><dt>{{ $t('Evidence') }}</dt><dd>{{ game.clues.length }} / 6</dd></div>
              <div><dt>{{ $t('Objects examined') }}</dt><dd>{{ game.examined?.length || 0 }} / {{ totalObjects }}</dd></div>
              <div><dt>{{ $t('Rooms fully searched') }}</dt><dd>{{ game.searched.length }} / {{ game.rooms.length }}</dd></div>
            </dl>
            <p class="hand">{{ $t('Name the culprit and the weapon. One accusation only — a wrong one closes the case.') }}</p>
            <button v-if="game.status === 'playing'" type="button" class="accuse" @click="emit('accuse')">{{ $t('⚖ Make accusation') }}</button>
          </template>

          <!-- VICTIM -->
          <template v-else-if="page === 'victim'">
            <img v-if="victim" :src="victim" alt="" class="victim">
            <h2>{{ $t('Adrian Vale') }}</h2>
            <p class="meta">{{ $t('Master clockmaker · found in the gallery') }}</p>
            <p>{{ game.intro }}</p>
            <p v-if="victimNote" class="hand">{{ $t('My notes: {0}', [(victimNote)]) }}</p>
            <p v-else class="dim">{{ $t('Examine the body in the gallery to add your own observations.') }}</p>
          </template>

          <!-- SUSPECTS -->
          <template v-else-if="page === 'suspects'">
            <h2>{{ $t('The guests') }}</h2>
            <ul class="people">
              <li v-for="s in game.suspects" :key="s.id">
                <img v-if="portraits[s.id]" :src="portraits[s.id]" alt="" class="ph">
                <div><b>{{ s.name }}</b> <span class="meta">{{ s.role }}</span><p class="alibi">{{ $t('Alibi: “{0}”', [(s.alibi)]) }}</p></div>
              </li>
            </ul>
          </template>

          <!-- STATEMENTS -->
          <template v-else-if="page === 'statements'">
            <h2>{{ $t('Statements') }}</h2>
            <div v-for="x in statements" :key="x.s.id" class="stm">
              <h3>{{ x.s.name }}</h3>
              <p v-if="!x.lines.length" class="dim">{{ $t('Not questioned yet.') }}</p>
              <div v-for="(l, i) in x.lines" :key="i" class="qa"><p v-if="l.q" class="q">“{{ l.q }}”</p><p>{{ l.a }}</p></div>
            </div>
          </template>

          <!-- EVIDENCE -->
          <template v-else-if="page === 'evidence'">
            <h2>{{ $t('Evidence') }}</h2>
            <p v-if="!game.clues.length" class="dim">{{ $t('Nothing yet. Examine objects around the manor.') }}</p>
            <ol class="ev">
              <li v-for="(c, i) in game.clues" :key="c.id"><span class="num">{{ i + 1 }}</span> {{ c.text }}</li>
            </ol>
            <p class="dim small">{{ $t('{0} of 6 pieces of evidence found.', [(game.clues.length)]) }}</p>
          </template>

          <!-- CONTRADICTIONS -->
          <template v-else-if="page === 'contradictions'">
            <h2>{{ $t('Contradictions') }}</h2>
            <p class="dim small">{{ $t('Pin a statement against a piece of evidence that does not fit. This is your own reasoning — the notebook does not tell you whether you are right.') }}</p>
            <div class="builder">
              <label>{{ $t('Statement') }}
                <select v-model="pick.statement"><option value="">{{ $t('Choose a statement…') }}</option><option v-for="o in statementOptions" :key="o.v" :value="o.v">{{ short(o.v) }}</option></select>
              </label>
              <label>{{ $t('Evidence') }}
                <select v-model="pick.clue" :disabled="!game.clues.length"><option value="">{{ $t('Choose evidence…') }}</option><option v-for="(c, i) in game.clues" :key="c.id" :value="`#${i + 1} ${c.text}`">#{{ i + 1 }} {{ short(c.text, 90) }}</option></select>
              </label>
              <label>{{ $t('Why?') }} <input v-model="pick.note" maxlength="200" :placeholder="$t('optional')"></label>
              <button type="button" class="pin" :disabled="!pick.statement || !pick.clue" @click="link">{{ $t('Pin it') }}</button>
            </div>
            <ul class="links">
              <li v-for="(l, i) in mine.links" :key="i">
                <p><b>{{ $t('Said:') }}</b> {{ l.statement }}</p><p><b>{{ $t('But:') }}</b> {{ l.clue }}</p><p v-if="l.note" class="hand">{{ l.note }}</p>
                <button type="button" class="rm" :aria-label="$t('Remove contradiction {0}', [(i + 1)])" @click="mine.links.splice(i, 1)">✕</button>
              </li>
            </ul>
          </template>

          <!-- DOCUMENTS -->
          <template v-else-if="page === 'documents'">
            <h2>{{ $t('Documents & observations') }}</h2>
            <h3>{{ $t('Case files consulted') }}</h3>
            <p v-if="!files.length" class="dim">{{ $t('None yet. The police case files are on a table in the library.') }}</p>
            <div v-for="(f, i) in files" :key="i" class="qa"><p class="q">“{{ f.q }}”</p><p>{{ f.a }}</p></div>
            <h3>{{ $t('Things I examined') }}</h3>
            <p v-if="!notesFound.length" class="dim">{{ $t('Nothing noted yet.') }}</p>
            <div v-for="(n, i) in notesFound" :key="i" class="qa"><p class="q">{{ objectName(n.object) }}</p><p>{{ n.text }}</p></div>
          </template>

          <!-- TIMELINE -->
          <template v-else-if="page === 'timeline'">
            <h2>{{ $t('Timeline') }}</h2>
            <p class="dim small">{{ $t('Build the night as you understand it. Only you see this.') }}</p>
            <form class="tlf" @submit.prevent="addTime">
              <input v-model="tl.time" maxlength="12" :placeholder="$t('time')" :aria-label="$t('Time')">
              <input v-model="tl.text" maxlength="160" :placeholder="$t('what happened')" :aria-label="$t('Event')">
              <button type="submit" class="pin" :disabled="!tl.text.trim()">{{ $t('Add') }}</button>
            </form>
            <ol class="tl">
              <li v-for="(e, i) in mine.timeline" :key="i"><span class="t">{{ e.time || '—' }}</span> {{ e.text }}
                <button type="button" class="rm" :aria-label="$t('Remove event {0}', [(i + 1)])" @click="mine.timeline.splice(i, 1)">✕</button></li>
            </ol>
          </template>

          <!-- NOTES -->
          <template v-else>
            <h2>{{ $t('Personal notes') }}</h2>
            <label class="sr-only" for="nb-notes">{{ $t('Personal notes') }}</label>
            <textarea id="nb-notes" v-model="mine.notes" class="ta" maxlength="4000" :placeholder="$t('Theories, hunches, things to ask…')" />
          </template>
        </article>
      </div>
      <button type="button" class="close" @click="emit('close')">{{ $t('Close notebook') }} <kbd>{{ $t('Esc') }}</kbd></button>
    </div>
  </section>
</template>

<style scoped>
.nb-wrap { position: absolute; inset: 0; z-index: 14; display: grid; place-items: center; background: rgb(4 6 11 / .62); padding: 14px; }
.book { position: relative; width: min(980px, 100%); height: min(680px, 90vh); display: grid; grid-template-columns: 170px 1fr; gap: 0;
  background: linear-gradient(135deg, #4a2e1f, #2d1b12); border-radius: 14px; padding: 16px 16px 16px 0; box-shadow: 0 40px 100px #000e, inset 0 0 0 2px #1d110a, inset 0 0 0 5px #6b4a2e33; }
.tabs { display: flex; flex-direction: column; gap: 4px; padding: 18px 0 18px 12px; overflow-y: auto; }
.tab { text-align: left; font: 600 13px var(--font-ui); color: #e8d9bb; background: rgb(0 0 0 / .2); border: 1px solid transparent; border-right: 0; border-radius: 6px 0 0 6px; padding: 8px 12px; cursor: pointer; min-height: 36px; }
.tab[aria-selected='true'] { background: #efe6d1; color: #352219; }
.tab:focus-visible { outline: 2px solid var(--m-candle); }
.spread { position: relative; background: #efe6d1; border-radius: 4px 8px 8px 4px; overflow: hidden; perspective: 1600px;
  background-image: repeating-linear-gradient(180deg, transparent 0 31px, rgb(90 120 160 / .16) 31px 32px), linear-gradient(90deg, rgb(120 80 40 / .18), transparent 6%); }
.pg { position: absolute; inset: 0; overflow-y: auto; padding: 26px 34px 70px 44px; color: #2a1b13; font: 1rem/2rem var(--m-serif); transform-origin: left center; }
.fwd .pg { animation: turn .42s var(--ease); } .back .pg { animation: turnb .42s var(--ease); }
@keyframes turn { from { transform: rotateY(-14deg); opacity: .3; } }
@keyframes turnb { from { transform: rotateY(10deg); opacity: .3; } }
[data-motion='reduced'] .pg { animation: none !important; }
h2 { font: 600 1.6rem/2rem var(--m-serif); margin: 0 0 8px; color: #352219; }
h3 { font: 600 1.1rem/2rem var(--m-serif); margin: 8px 0 0; color: #641f2a; }
p { margin: 0 0 4px; }
.lead { font-style: italic; }
.meta { font: 500 12px var(--font-ui); color: #7a6448; }
.dim { color: #7a6448; } .small { font-size: 13px; line-height: 1.5; }
.hand { font-family: 'Segoe Print', 'Bradley Hand', 'Comic Sans MS', cursive; color: #24382b; }
.facts { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 4px 20px; margin: 10px 0; }
.facts dt { font: 600 11px/1.4 var(--font-mono); letter-spacing: .1em; text-transform: uppercase; color: #7a6448; }
.facts dd { margin: 0 0 6px; font: 600 1.2rem/1.4 var(--m-serif); }
.accuse { margin-top: 12px; font: 600 var(--fs-small) var(--font-ui); color: #fff; background: #641f2a; border: 0; border-radius: 8px; padding: 10px 16px; cursor: pointer; min-height: 44px; }
.people { list-style: none; padding: 0; margin: 0; display: flex; flex-direction: column; gap: 10px; }
.people li { display: flex; gap: 12px; align-items: flex-start; line-height: 1.5; }
.victim { float: right; width: 110px; height: 110px; margin: 0 0 8px 12px; border-radius: 8px; background: #2b1d3a; border: 3px solid #fff; box-shadow: 0 2px 6px #0005; transform: rotate(2deg); }
.ph { width: 64px; height: 74px; object-fit: cover; border-radius: 4px; border: 3px solid #fff; box-shadow: 0 2px 6px #0005; transform: rotate(-2deg); flex: none; }
.alibi { font-style: italic; }
.stm { margin-bottom: 6px; }
.qa { line-height: 1.5; margin: 4px 0 10px; }
.q { font-style: italic; color: #6e5a40; }
.ev { padding: 0; list-style: none; display: flex; flex-direction: column; gap: 10px; line-height: 1.5; }
.num { display: inline-grid; place-items: center; width: 24px; height: 24px; border-radius: 50%; background: #641f2a; color: #fff; font: 600 12px var(--font-mono); margin-right: 6px; }
.builder { display: grid; gap: 8px; margin: 10px 0; line-height: 1.4; }
.builder label { display: flex; flex-direction: column; font: 600 12px var(--font-ui); color: #5a4630; gap: 2px; }
select, input, .ta { font: 14px var(--font-ui); color: #2a1b13; background: #fffaf0; border: 1px solid #b59a6a; border-radius: 6px; padding: 8px; max-width: 100%; }
.pin { justify-self: start; font: 600 13px var(--font-ui); color: #fff; background: #352219; border: 0; border-radius: 6px; padding: 8px 14px; cursor: pointer; min-height: 38px; }
.pin:disabled { opacity: .45; }
.links { list-style: none; padding: 0; display: flex; flex-direction: column; gap: 10px; }
.links li { position: relative; background: #fff8e6; border: 1px solid #d8c49a; padding: 10px 34px 10px 12px; line-height: 1.5; box-shadow: 0 2px 4px #0002; }
.rm { position: absolute; right: 6px; top: 6px; background: none; border: 0; color: #641f2a; cursor: pointer; font-size: 14px; min-width: 28px; min-height: 28px; }
.tl li .rm { position: static; }
.tlf { display: flex; gap: 6px; margin: 8px 0; }
.tlf input:first-child { width: 90px; }
.tlf input:nth-child(2) { flex: 1; }
.tl { padding-left: 0; list-style: none; border-left: 2px solid #641f2a; margin-left: 6px; }
.tl li { padding-left: 12px; line-height: 1.6; }
.t { font: 600 12px var(--font-mono); color: #641f2a; margin-right: 6px; }
.ta { width: 100%; min-height: 380px; background: transparent; border: 0; font: 1rem/2rem var(--m-serif); resize: vertical; }
.ta:focus { outline: 1px dashed #8a6a3a; }
.close { position: absolute; right: 30px; bottom: 26px; font: 600 13px var(--font-ui); color: #efe6d1; background: #352219; border: 0; border-radius: 8px; padding: 10px 14px; cursor: pointer; min-height: 40px; z-index: 2; }
kbd { font: 500 10px var(--font-mono); opacity: .7; }
@media (max-width: 720px) {
  .book { grid-template-columns: 1fr; grid-template-rows: auto 1fr; padding: 10px; }
  .tabs { flex-direction: row; padding: 0 0 8px; overflow-x: auto; }
  .tab { border-radius: 6px; border-right: 1px solid transparent; white-space: nowrap; }
  .pg { padding: 18px 18px 70px; }
}
</style>
