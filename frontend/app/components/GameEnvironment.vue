<script setup lang="ts">
// Frame shared by the three game worlds: title block, actions, HUD row, then the scene.
defineProps<{ eyebrow: string; title: string; subtitle?: string }>()
</script>

<template>
  <div class="env">
    <div class="game-top">
      <div>
        <p class="eyebrow">{{ eyebrow }}</p>
        <h1 class="game-title">{{ title }}</h1>
        <p v-if="subtitle" class="dim sub">{{ subtitle }}</p>
      </div>
      <div class="row"><slot name="actions" /></div>
    </div>
    <slot name="hud" />
    <slot />
  </div>
</template>

<style scoped>
.env { animation: rise var(--t-scene) var(--ease) both; }
.sub { margin: var(--s2) 0 0; max-width: 60ch; }
</style>
