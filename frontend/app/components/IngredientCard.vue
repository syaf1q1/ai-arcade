<script setup lang="ts">
// Pantry card / tray slot. Toggle button with aria-pressed; "in tray" also shows a check mark.
defineProps<{ name: string; selected?: boolean; disabled?: boolean; removable?: boolean; flag?: string }>()
defineEmits<{ toggle: [] }>()
</script>

<template>
  <button type="button" class="ingc" :class="{ selected, removable, flagged: !!flag }" :aria-pressed="removable ? undefined : !!selected"
          :disabled="disabled" :aria-label="removable ? $t('Remove {0}', [$t(name)]) : undefined" @click="$emit('toggle')">
    <span class="art"><IngredientIcon :name="name" /></span>
    <span class="nm">{{ $t(name) }}</span>
    <span v-if="selected && !removable" class="chk" aria-hidden="true">✓</span>
    <span v-if="removable" class="x" aria-hidden="true">✕</span>
    <span v-if="flag" class="flag">{{ flag }}</span>
  </button>
</template>

<style scoped>
.ingc { position: relative; display: flex; flex-direction: column; align-items: center; gap: 4px; width: 100%; min-height: 96px; padding: var(--s2) var(--s1) var(--s2); color: var(--text); cursor: pointer;
  border-radius: var(--r-md); border: 1px solid var(--border); background: linear-gradient(180deg, color-mix(in srgb, var(--elevated) 90%, #fff 4%), var(--surface));
  box-shadow: var(--e3); transition: transform var(--t-button) var(--ease), box-shadow var(--t-button), border-color var(--t-button); }
.ingc:hover:not(:disabled) { transform: translateY(-3px) rotate(-1deg); border-color: var(--accent); }
.ingc:active:not(:disabled) { transform: translateY(1px) scale(.97); }
.ingc:disabled { opacity: .4; cursor: not-allowed; }
.art { width: 48px; height: 48px; transition: transform var(--t-comp) var(--ease-back); }
.ingc:hover .art { transform: scale(1.1); }
.nm { font-size: var(--fs-meta); font-weight: 600; text-transform: capitalize; text-align: center; line-height: 1.2; overflow-wrap: anywhere; }
.selected { border-color: var(--accent); background: linear-gradient(180deg, color-mix(in srgb, var(--accent) 30%, var(--elevated)), var(--surface)); box-shadow: var(--e3), 0 0 0 1px var(--accent) inset; }
.chk, .x { position: absolute; top: 4px; right: 6px; width: 20px; height: 20px; border-radius: 50%; display: grid; place-items: center; font-size: 11px; font-weight: 800; background: var(--accent); color: var(--on-accent); }
.x { background: color-mix(in srgb, var(--bad) 80%, #000); color: #fff; opacity: .8; }
.removable:hover .x { opacity: 1; }
.flag { position: absolute; left: 4px; top: 4px; font-size: 9px; font-weight: 700; padding: 2px 5px; border-radius: 4px; background: var(--warn); color: #241400; }
</style>
