<script setup lang="ts">
withDefaults(defineProps<{ title?: string; raised?: boolean; tag?: string }>(), { tag: 'section' })
</script>

<template>
  <component :is="tag" class="panel" :class="{ raised }" :aria-label="title || undefined">
    <div v-if="title || $slots.actions" class="spread head">
      <h2 v-if="title" class="panel-title">{{ title }}</h2>
      <slot name="actions" />
    </div>
    <slot />
  </component>
</template>

<style scoped>
.head { margin-bottom: var(--s4); }
.head .panel-title { margin: 0; }
</style>
