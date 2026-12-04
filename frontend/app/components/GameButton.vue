<script setup lang="ts">
// One button for the whole arcade. States: default, hover, focus, pressed, disabled, loading, success, error.
// Loading/success/error each change the label or icon too, so colour is never the only signal.
const props = withDefaults(defineProps<{
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger' | 'success'
  size?: 'sm' | 'md' | 'lg'
  loading?: boolean
  state?: 'success' | 'error' | null
  disabled?: boolean
  to?: string
  type?: 'button' | 'submit'
  wide?: boolean
  sound?: 'click' | 'select' | null
}>(), { variant: 'secondary', size: 'md', type: 'button', sound: 'click', state: null })
const emit = defineEmits<{ click: [MouseEvent] }>()
const { play } = useSfx()
const cls = computed(() => ['gbtn', props.variant, props.size !== 'md' && props.size, props.wide && 'wide', props.state === 'error' && 'error', props.state === 'success' && 'success'])
function onClick(e: MouseEvent) {
  if (props.disabled || props.loading) return
  if (props.sound) play(props.sound)
  emit('click', e)
}
</script>

<template>
  <NuxtLink v-if="to && !disabled" :to="to" :class="cls" @click="sound && play(sound)"><slot /></NuxtLink>
  <button v-else :type="type" :class="cls" :disabled="disabled || loading" :aria-busy="loading || undefined" @click="onClick">
    <span v-if="loading" class="spin" aria-hidden="true" />
    <span v-else-if="state === 'success'" aria-hidden="true">✓</span>
    <span v-else-if="state === 'error'" aria-hidden="true">!</span>
    <slot />
  </button>
</template>
