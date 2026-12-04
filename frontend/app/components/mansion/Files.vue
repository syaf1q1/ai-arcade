<script setup lang="ts">
// Police case files on the library table. Free to consult; answers come from the server's document search.
const props = defineProps<{ game: any; busy: boolean; streaming: string; error: string }>()
const emit = defineEmits<{ ask: [string]; close: [] }>()
const q = ref('')
const input = ref<HTMLInputElement | null>(null)
const entries = computed(() => {
  const h = props.game.history || []
  const out: { q: string; a: string; sources: any[] }[] = []
  h.forEach((x: any, i: number) => { if (x.who === 'Case files') out.push({ q: h[i - 1]?.to === 'Case files' ? h[i - 1].text : '', a: x.text, sources: x.sources || [] }) })
  return out.reverse()
})
function send() {
  const v = q.value.trim()
  if (!v || props.busy) return
  emit('ask', v.slice(0, props.game.limits.max_question_length))
  q.value = ''
}
onMounted(() => input.value?.focus())
</script>

<template>
  <section class="files" role="dialog" aria-modal="true" aria-labelledby="files-h">
    <div class="sheet">
      <header>
        <div><p class="kicker">{{ $t('Police case files') }}</p><h2 id="files-h">{{ $t('What do the records say?') }}</h2></div>
        <button type="button" class="x" @click="emit('close')">{{ $t('Close') }} <kbd>{{ $t('Esc') }}</kbd></button>
      </header>
      <form class="ask" @submit.prevent="send">
        <label class="sr-only" for="files-q">{{ $t('Question for the case files') }}</label>
        <input id="files-q" ref="input" v-model="q" class="in" :maxlength="game.limits.max_question_length" :disabled="busy || game.status !== 'playing'"
               :placeholder="$t('e.g. What does the access reader record?')" autocomplete="off">
        <button type="submit" class="btn" :disabled="busy || !q.trim() || game.status !== 'playing'">{{ $t('Search') }}</button>
      </form>
      <p class="dim small">{{ $t('Consulting the files does not use a question.') }}</p>
      <p v-if="busy" class="dim" role="status">{{ $t('Leafing through the files…') }}</p>
      <p v-if="error" class="err" role="alert">{{ error }}</p>
      <ol class="list">
        <li v-for="(e, i) in entries" :key="i">
          <p v-if="e.q" class="mine">“{{ e.q }}”</p>
          <p>{{ e.a }}</p>
          <details v-if="e.sources.length"><summary>{{ $t('Sources ({0})', [(e.sources.length)]) }}</summary>
            <p v-for="(s, j) in e.sources" :key="j" class="src"><b>{{ s.title }}<span v-if="s.heading"> — {{ s.heading }}</span>:</b> {{ s.excerpt }}</p>
          </details>
        </li>
      </ol>
    </div>
  </section>
</template>

<style scoped>
.files { position: absolute; inset: 0; z-index: 14; display: grid; place-items: center; background: rgb(4 6 11 / .6); padding: 16px; }
.sheet { width: min(760px, 100%); max-height: 86vh; overflow-y: auto; background: #efe7d4; color: #2a1b13; border-radius: 4px; padding: 26px 30px; box-shadow: 0 30px 90px #000d, inset 0 0 60px rgb(120 90 50 / .25); font-family: var(--m-serif); }
header { display: flex; justify-content: space-between; align-items: flex-start; gap: 12px; border-bottom: 2px solid #8a6a3a; padding-bottom: 10px; margin-bottom: 14px; }
.kicker { margin: 0; font: 600 11px var(--font-mono); letter-spacing: .2em; text-transform: uppercase; color: #641f2a; }
h2 { margin: 2px 0 0; font: 600 1.5rem var(--m-serif); color: #352219; }
.x { font: 600 12px var(--font-ui); background: transparent; border: 1px solid #8a6a3a; color: #352219; border-radius: 6px; padding: 6px 10px; cursor: pointer; min-height: 36px; }
kbd { font: 500 10px var(--font-mono); opacity: .7; }
.ask { display: flex; gap: 8px; }
.in { flex: 1; min-width: 0; font: 1rem var(--font-ui); background: #fffaf0; border: 1px solid #b59a6a; border-radius: 6px; padding: 10px; color: #2a1b13; }
.in:focus { outline: 2px solid #641f2a; }
.btn { font: 600 var(--fs-small) var(--font-ui); color: #fff; background: #352219; border: 0; border-radius: 6px; padding: 0 16px; cursor: pointer; min-height: 42px; }
.btn:disabled { opacity: .45; }
.dim { color: #6e5a40; } .small { font-size: 13px; }
.err { color: #8a1f2a; font: 500 var(--fs-small) var(--font-ui); }
.list { list-style: none; padding: 0; margin: 12px 0 0; display: flex; flex-direction: column; gap: 14px; }
.list li { border-left: 3px solid #c6a15b; padding-left: 12px; }
.list p { margin: 0 0 4px; line-height: 1.5; }
.mine { font-style: italic; color: #6e5a40; }
summary { cursor: pointer; color: #641f2a; font: 500 13px var(--font-ui); }
.src { font-size: 13px; color: #4a3828; }
</style>
