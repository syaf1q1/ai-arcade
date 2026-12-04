<script setup lang="ts">
// A line of dialogue with the speaker's portrait. `streaming` shows a typing caret while tokens arrive.
import { CHARACTERS } from '~/utils/characters'
const props = defineProps<{ who: string; text: string; portrait?: string; side?: 'left' | 'right'; streaming?: boolean; kind?: 'speech' | 'narration' | 'player' | 'system'; to?: string }>()
const rim = computed(() => (props.portrait && CHARACTERS[props.portrait]?.rim) || 'var(--accent)')
</script>

<template>
  <div class="line" :class="[kind || 'speech', side || 'left']" :style="{ '--rim': rim }">
    <span v-if="portrait" class="face" aria-hidden="true"><CharacterPortrait :id="portrait" :state="streaming ? 'talking' : 'idle'" :framed="false" /></span>
    <div class="bubble">
      <span class="who">{{ who }}<template v-if="to"> <span class="to">→ {{ to }}</span></template></span>
      <p class="txt">{{ text }}<span v-if="streaming" class="caret" aria-hidden="true">▍</span></p>
      <slot />
    </div>
  </div>
</template>

<style scoped>
.line { display: flex; gap: var(--s3); align-items: flex-end; animation: rise var(--t-comp) var(--ease) both; }
.line.right { flex-direction: row-reverse; }
.face { flex: none; width: 46px; height: 52px; border-radius: 50%; overflow: hidden; background: radial-gradient(circle at 50% 35%, color-mix(in srgb, var(--rim) 35%, #0b1020), #05070d); border: 2px solid var(--rim); }
.face :deep(svg) { transform: translateY(4px) scale(1.25); }
.bubble { max-width: min(640px, 88%); padding: var(--s3) var(--s4); border-radius: 14px 14px 14px 4px; background: color-mix(in srgb, var(--elevated) 85%, transparent); border: 1px solid color-mix(in srgb, var(--rim) 35%, var(--border)); box-shadow: var(--e2); }
.right .bubble { border-radius: 14px 14px 4px 14px; background: color-mix(in srgb, var(--accent) 22%, var(--surface)); border-color: color-mix(in srgb, var(--accent) 50%, transparent); }
.who { display: block; font: 600 var(--fs-meta)/1.4 var(--font-mono); letter-spacing: .1em; text-transform: uppercase; color: var(--rim); margin-bottom: 4px; }
.right .who { color: var(--accent-2); text-align: right; }
.to { color: var(--text-2); margin-left: .4em; }
.txt { margin: 0; white-space: pre-wrap; }
.caret { color: var(--accent-2); animation: caret .8s steps(1) infinite; }
.narration .bubble, .system .bubble { max-width: 100%; width: 100%; border-radius: var(--r-md); background: color-mix(in srgb, var(--bg) 60%, transparent); border-style: dashed; font-style: italic; color: var(--text-2); }
.narration .who, .system .who { color: var(--accent-2); }
</style>
