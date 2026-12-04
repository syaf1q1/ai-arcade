<script setup lang="ts">
// Stage path. Each step shows its state as icon + text (done / now / waiting / failed), not colour alone.
export interface Step { key: string; label: string; state: 'done' | 'active' | 'todo' | 'failed'; who?: string }
defineProps<{ steps: Step[]; label?: string }>()
const word = { done: 'done', active: 'in progress', todo: 'waiting', failed: 'stopped' }
</script>

<template>
  <ol class="track" :aria-label="label || $t('Progress')">
    <li v-for="(s, i) in steps" :key="s.key" :class="s.state" :aria-current="s.state === 'active' ? 'step' : undefined">
      <span class="dot" aria-hidden="true">
        <template v-if="s.state === 'done'">✓</template>
        <template v-else-if="s.state === 'failed'">✕</template>
        <template v-else>{{ i + 1 }}</template>
      </span>
      <span class="txt"><b>{{ $t(s.label) }}</b><small>{{ s.who ? `${s.who} · ` : '' }}{{ $t(word[s.state]) }}</small></span>
    </li>
  </ol>
</template>

<style scoped>
.track { list-style: none; margin: 0; padding: 0; display: flex; gap: var(--s2); counter-reset: s; }
li { position: relative; flex: 1; display: flex; align-items: center; gap: var(--s2); min-width: 0; padding: var(--s2) var(--s3); border-radius: var(--r-md); background: color-mix(in srgb, var(--surface) 70%, transparent); border: 1px solid var(--border); transition: all var(--t-comp) var(--ease); }
.dot { flex: none; width: 28px; height: 28px; border-radius: 50%; display: grid; place-items: center; font: 700 12px var(--font-mono); background: var(--bg); border: 2px solid var(--border); color: var(--muted); }
.txt { display: flex; flex-direction: column; min-width: 0; line-height: 1.2; }
.txt b { font-size: var(--fs-small); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.txt small { font-size: 11px; color: var(--text-2); }
.done .dot { background: var(--good); border-color: var(--good); color: #062010; }
.active { border-color: var(--accent); box-shadow: 0 0 0 1px var(--accent) inset, 0 0 24px -6px var(--glow); }
.active .dot { border-color: var(--accent); color: var(--accent); animation: glowpulse 1.6s ease-in-out infinite; }
.failed { border-color: var(--bad); }
.failed .dot { background: var(--bad); border-color: var(--bad); color: #fff; }
@media (max-width: 720px) { .track { flex-direction: column; } }
</style>
