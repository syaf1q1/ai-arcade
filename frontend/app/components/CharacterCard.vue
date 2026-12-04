<script setup lang="ts">
// Portrait card. As a button it is a selectable target (aria-pressed); otherwise it is a display card.
import { CHARACTERS } from '~/utils/characters'
const props = withDefaults(defineProps<{
  id: string; name?: string; title?: string; state?: 'idle' | 'talking' | 'thinking' | 'happy' | 'sad'
  selected?: boolean; as?: 'button' | 'div'; status?: string; compact?: boolean; disabled?: boolean
}>(), { state: 'idle', as: 'div' })
defineEmits<{ select: [] }>()
const spec = computed(() => CHARACTERS[props.id])
</script>

<template>
  <component :is="as" class="ccard" :class="[{ selected, compact, active: state !== 'idle' }, `st-${state}`]"
             :type="as === 'button' ? 'button' : undefined" :aria-pressed="as === 'button' ? !!selected : undefined"
             :disabled="as === 'button' ? disabled : undefined"
             :style="{ '--rim': spec?.rim || 'var(--accent)' }" @click="as === 'button' && $emit('select')">
    <span class="frame"><CharacterPortrait :id="id" :state="state" /></span>
    <span class="info">
      <b class="nm">{{ name || spec?.name }}</b>
      <small class="tt">{{ $t(title || spec?.title || '') }}</small>
      <small v-if="status" class="status"><span class="pip" aria-hidden="true" />{{ status }}</small>
    </span>
    <span v-if="selected" class="sel meta" aria-hidden="true">{{ $t('Selected') }}</span>
  </component>
</template>

<style scoped>
.ccard { position: relative; display: flex; align-items: center; gap: var(--s3); width: 100%; padding: var(--s2); text-align: left; color: var(--text); font: inherit;
  border-radius: var(--r-md); border: 1px solid var(--border); background: linear-gradient(90deg, color-mix(in srgb, var(--rim) 10%, var(--surface)), var(--surface));
  box-shadow: var(--e2); transition: transform var(--t-comp) var(--ease), border-color var(--t-button), box-shadow var(--t-comp); }
button.ccard { cursor: pointer; min-height: 72px; }
button.ccard:hover:not(:disabled) { transform: translateX(4px); border-color: color-mix(in srgb, var(--rim) 70%, transparent); box-shadow: var(--e3), -4px 0 0 var(--rim); }
button.ccard:disabled { opacity: .55; cursor: not-allowed; }
.frame { flex: none; width: 64px; height: 72px; border-radius: 8px; overflow: hidden; background: radial-gradient(circle at 50% 30%, color-mix(in srgb, var(--rim) 30%, #0b1020), #05070d); border: 1px solid color-mix(in srgb, var(--rim) 40%, transparent); }
.frame :deep(svg) { transform: translateY(6px) scale(1.12); }
.info { display: flex; flex-direction: column; min-width: 0; line-height: 1.25; }
.nm { font: 600 var(--fs-body) var(--font-display); }
.tt { color: var(--text-2); font-size: var(--fs-meta); }
.status { display: inline-flex; align-items: center; gap: 6px; margin-top: 4px; font-size: 11px; color: var(--accent-2); }
.pip { width: 7px; height: 7px; border-radius: 50%; background: currentColor; opacity: .6; }
.active .pip { opacity: 1; animation: pulse 1s infinite; }
.selected { border-color: var(--rim); box-shadow: var(--e3), 0 0 0 1px var(--rim) inset, 0 0 26px -8px var(--rim); }
.sel { position: absolute; top: 6px; right: 8px; font-size: 9px; color: var(--rim); }
.compact .frame { width: 48px; height: 54px; }
.compact { gap: var(--s2); }
.st-talking .frame, .st-thinking .frame { box-shadow: 0 0 0 2px var(--rim), 0 0 18px var(--rim); }
</style>
