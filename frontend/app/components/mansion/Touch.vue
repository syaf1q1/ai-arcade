<script setup lang="ts">
// Touch controls: a virtual stick to walk (drag anywhere else on the view to look) and action buttons.
import type { Target } from '~/game/mansion/engine'
defineProps<{ prompt: Target | null }>()
const emit = defineEmits<{ move: [number, number]; look: [number, number]; interact: []; open: ['notebook' | 'map' | 'pause'] }>()
const knob = reactive({ x: 0, y: 0, on: false })
let id = -1, cx = 0, cy = 0
const R = 46
function down(e: PointerEvent) {
  const r = (e.currentTarget as HTMLElement).getBoundingClientRect()
  id = e.pointerId; cx = r.left + r.width / 2; cy = r.top + r.height / 2
  ;(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId)
  knob.on = true; moveTo(e)
}
function moveTo(e: PointerEvent) {
  if (e.pointerId !== id) return
  let dx = e.clientX - cx, dy = e.clientY - cy
  const l = Math.hypot(dx, dy)
  if (l > R) { dx *= R / l; dy *= R / l }
  knob.x = dx; knob.y = dy
  emit('move', dx / R, dy / R)
}
function up(e: PointerEvent) { if (e.pointerId !== id) return; id = -1; knob.on = false; knob.x = knob.y = 0; emit('move', 0, 0) }
</script>

<template>
  <div class="touch">
    <div class="stick" aria-hidden="true" @pointerdown.prevent="down" @pointermove="moveTo" @pointerup="up" @pointercancel="up">
      <span class="knob" :style="{ transform: `translate(${knob.x}px, ${knob.y}px)` }" />
    </div>
    <div class="btns">
      <button type="button" class="act" :disabled="!prompt" @click="emit('interact')">{{ prompt ? (prompt.kind === 'suspect' ? $t('Talk') : prompt.kind === 'door' ? $t('Door') : $t('Examine')) : $t('Use') }}</button>
      <button type="button" class="sm" @click="emit('open', 'notebook')">{{ $t('Notebook') }}</button>
      <button type="button" class="sm" @click="emit('open', 'map')">{{ $t('Map') }}</button>
    </div>
  </div>
</template>

<style scoped>
.touch { position: absolute; left: 0; right: 0; bottom: 0; height: 160px; pointer-events: none; }
.stick { pointer-events: auto; position: absolute; left: 22px; bottom: 22px; width: 120px; height: 120px; border-radius: 50%; background: rgb(237 230 214 / .08); border: 2px solid rgb(237 230 214 / .25); display: grid; place-items: center; touch-action: none; }
.knob { width: 52px; height: 52px; border-radius: 50%; background: rgb(245 199 128 / .55); border: 2px solid var(--m-candle); }
.btns { position: absolute; right: 20px; bottom: 22px; display: flex; flex-direction: column; gap: 8px; align-items: flex-end; pointer-events: auto; }
.act { width: 84px; height: 84px; border-radius: 50%; font: 700 14px var(--font-ui); background: rgb(245 199 128 / .85); color: #1a0f05; border: 0; }
.act:disabled { opacity: .35; }
.sm { font: 600 12px var(--font-ui); color: var(--m-paper); background: rgb(8 13 25 / .7); border: 1px solid rgb(198 161 91 / .4); border-radius: 8px; padding: 8px 12px; min-height: 40px; }
</style>
