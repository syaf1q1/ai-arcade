<script setup lang="ts">
defineProps<{ label?: string }>()
</script>

<template>
  <div class="loading" role="status" aria-live="polite">
    <span class="orb" aria-hidden="true"><i /><i /><i /></span>
    <span>{{ label || $t('Loading…') }}</span>
  </div>
</template>

<style scoped>
.loading { display: flex; flex-direction: column; align-items: center; justify-content: center; gap: var(--s4); min-height: 220px; color: var(--text-2); font: 500 var(--fs-small) var(--font-mono); letter-spacing: .1em; text-transform: uppercase; }
.orb { position: relative; width: 56px; height: 56px; }
.orb i { position: absolute; inset: 0; border-radius: 50%; border: 2px solid transparent; border-top-color: var(--accent); animation: spin 1.1s linear infinite; }
.orb i:nth-child(2) { inset: 8px; border-top-color: var(--accent-2); animation-duration: .8s; animation-direction: reverse; }
.orb i:nth-child(3) { inset: 18px; background: var(--accent); filter: blur(6px); opacity: .6; animation: pulse 1.2s infinite; border: 0; }
</style>
