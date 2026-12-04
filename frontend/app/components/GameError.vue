<script setup lang="ts">
// Shows the server's own error message. Never pretends the action worked.
defineProps<{ message: string; title?: string; retry?: boolean }>()
defineEmits<{ retry: [] }>()
</script>

<template>
  <div class="msg error gerr" role="alert">
    <span class="ic" aria-hidden="true">⚠</span>
    <div class="txt">
      <b v-if="title">{{ title }}</b>
      <span>{{ message }}</span>
    </div>
    <GameButton v-if="retry" size="sm" variant="ghost" @click="$emit('retry')">{{ $t('Try again') }}</GameButton>
  </div>
</template>

<style scoped>
.gerr { align-items: center; animation: shake var(--t-comp) var(--ease); }
.ic { font-size: 1.1rem; }
.txt { display: flex; flex-direction: column; flex: 1; }
</style>
