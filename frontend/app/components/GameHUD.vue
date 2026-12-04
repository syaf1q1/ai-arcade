<script setup lang="ts">
// Elevation 2 info strip. Each item has an icon, a label and a value; tone adds a coloured edge AND a text badge.
export interface HudItem { label: string; value: string | number; icon?: string; tone?: 'good' | 'warn' | 'bad' | 'accent'; note?: string }
defineProps<{ items: HudItem[] }>()
</script>

<template>
  <dl class="hud">
    <div v-for="it in items" :key="it.label" class="cell" :class="it.tone && `t-${it.tone}`">
      <dt class="meta"><span v-if="it.icon" aria-hidden="true">{{ it.icon }}</span> {{ it.label }}</dt>
      <dd><span class="val mono">{{ it.value }}</span><span v-if="it.note" class="note">{{ it.note }}</span></dd>
    </div>
  </dl>
</template>

<style scoped>
.hud { display: flex; flex-wrap: wrap; gap: var(--s3); margin: 0 0 var(--s5); }
.cell { flex: 1 1 140px; margin: 0; padding: var(--s3) var(--s4); border-radius: var(--r-md); background: color-mix(in srgb, var(--surface) 80%, transparent); border: 1px solid var(--border); border-left: 3px solid var(--accent); box-shadow: var(--e2); backdrop-filter: blur(6px); }
.cell dt { margin-bottom: 4px; }
.cell dd { margin: 0; display: flex; align-items: baseline; gap: var(--s2); }
.val { font-size: 1.35rem; font-weight: 700; }
.note { font-size: var(--fs-meta); color: var(--text-2); }
.t-good { border-left-color: var(--good); }
.t-warn { border-left-color: var(--warn); }
.t-warn .val { color: var(--warn); }
.t-bad { border-left-color: var(--bad); }
.t-bad .val { color: #fca5a5; }
.t-accent { border-left-color: var(--accent-2); }
</style>
