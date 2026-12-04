<script setup lang="ts">
// English / Bahasa Malaysia. Remembered in this browser.
import { lang, setLang } from '~/utils/i18n'
const { play } = useSfx()
function pick(l: 'en' | 'ms') { if (lang.value !== l) { setLang(l); play('click') } }
</script>

<template>
  <div class="lang" role="radiogroup" :aria-label="$t('Language')">
    <button type="button" role="radio" :aria-checked="lang === 'en'" title="English" @click="pick('en')">EN</button>
    <button type="button" role="radio" :aria-checked="lang === 'ms'" title="Bahasa Malaysia" @click="pick('ms')">BM</button>
  </div>
</template>

<style scoped>
.lang { display: inline-flex; gap: 2px; padding: 3px; border-radius: var(--r-md); border: 1px solid var(--border); background: color-mix(in srgb, var(--bg) 70%, transparent); }
.lang button { min-width: 40px; height: 40px; border: 0; border-radius: 7px; background: transparent; color: var(--muted); font: 700 12px var(--font-mono); letter-spacing: .06em; cursor: pointer; transition: all var(--t-button) var(--ease); }
.lang button:hover { color: var(--text); background: var(--elevated); }
.lang button[aria-checked='true'] { color: var(--text); background: color-mix(in srgb, var(--accent) 35%, transparent); }
.lang button:focus-visible { outline: 2px solid var(--accent-2); outline-offset: 1px; }
</style>
