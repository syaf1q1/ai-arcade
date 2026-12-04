<script setup lang="ts">
// Modal with focus handling: focuses the confirm button, Esc cancels, Tab stays inside, focus returns afterwards.
const props = withDefaults(defineProps<{ open: boolean; title: string; confirmLabel?: string; cancelLabel?: string; tone?: 'primary' | 'danger'; busy?: boolean; dismissable?: boolean; confirmDisabled?: boolean; wide?: boolean }>(),
  { confirmLabel: 'Confirm', cancelLabel: 'Cancel', tone: 'primary', dismissable: true })
const emit = defineEmits<{ confirm: []; cancel: [] }>()
const box = ref<HTMLElement | null>(null)
let before: Element | null = null
watch(() => props.open, async (v) => {
  if (v) {
    before = document.activeElement
    await nextTick()
    const auto = box.value?.querySelector<HTMLButtonElement>('[data-autofocus]')
    if (auto && !auto.disabled) auto.focus()
    else box.value?.querySelector<HTMLElement>('button:not(:disabled), input, select')?.focus()
  } else (before as HTMLElement | null)?.focus?.()
})
// Esc works wherever focus is while the dialog is open.
function onDocKey(e: KeyboardEvent) { if (e.key === 'Escape' && props.open && props.dismissable && !props.busy) emit('cancel') }
watch(() => props.open, (v) => v ? document.addEventListener('keydown', onDocKey) : document.removeEventListener('keydown', onDocKey))
onBeforeUnmount(() => document.removeEventListener('keydown', onDocKey))
function onKey(e: KeyboardEvent) {
  if (e.key !== 'Tab' || !box.value) return
  const f = [...box.value.querySelectorAll<HTMLElement>('button:not(:disabled), [href], input, select, textarea')]
  if (!f.length) return
  const first = f[0]!, last = f[f.length - 1]!
  if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus() }
  else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus() }
}
const tid = useId()
const { attrs: worldAttrs } = useWorld()
</script>

<template>
  <Teleport to="body">
    <Transition name="overlay">
      <div v-if="open" class="scrim" v-bind="worldAttrs" @keydown="onKey" @click.self="dismissable && !busy && emit('cancel')">
        <div ref="box" class="dialog" :class="{ wide }" role="dialog" aria-modal="true" :aria-labelledby="tid">
          <slot name="art" />
          <h2 :id="tid">{{ title }}</h2>
          <div class="body"><slot /></div>
          <div class="row actions">
            <GameButton v-if="cancelLabel" variant="ghost" :disabled="busy" @click="emit('cancel')">{{ cancelLabel }}</GameButton>
            <GameButton :variant="tone" :loading="busy" :disabled="confirmDisabled" data-autofocus @click="emit('confirm')">{{ confirmLabel }}</GameButton>
          </div>
        </div>
      </div>
    </Transition>
  </Teleport>
</template>

<style scoped>
.scrim { position: fixed; inset: 0; z-index: var(--z-overlay); display: grid; place-items: center; padding: var(--s4); background: radial-gradient(circle at 50% 40%, rgb(0 0 0 / .55), rgb(0 0 0 / .85)); backdrop-filter: blur(4px); }
.dialog { width: min(520px, 100%); max-height: calc(100vh - 32px); overflow: auto; padding: var(--s6); border-radius: var(--r-lg); background: linear-gradient(180deg, var(--elevated), var(--surface)); border: 1px solid color-mix(in srgb, var(--accent-2) 40%, var(--border)); box-shadow: var(--e5), 0 0 60px -20px var(--accent-2); }
.dialog.wide { width: min(860px, 100%); }
.body { color: var(--text-2); margin-bottom: var(--s5); }
.actions { justify-content: flex-end; }
</style>
