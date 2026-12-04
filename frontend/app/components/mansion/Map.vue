<script setup lang="ts">
// Floor plan of Vale Manor with fast travel. Shows only progress the server reports (objects examined).
import { BOUNDS } from '~/game/mansion/plan'
const props = defineProps<{ game: any; room: string; player: { x: number; z: number; yaw: number } }>()
const emit = defineEmits<{ travel: [string]; close: [] }>()
const keys = ['hall', 'r1', 'r2', 'r3', 'r4'] as const
const S = 14, OX = 24, OZ = 22 // metres → svg units
const X = (x: number) => (x + OX) * S, Z = (z: number) => (z + OZ) * S
const nameOf = (k: string) => tr(k === 'hall' ? 'Entrance hall' : props.game.rooms.find((r: any) => r.id === k)?.name || k)
const progress = (k: string) => {
  const r = props.game.rooms.find((x: any) => x.id === k)
  if (!r?.objects?.length) return ''
  const n = r.objects.filter((o: any) => props.game.examined?.includes(o.id)).length
  return tr('{0}/{1} examined', [n, r.objects.length])
}
const list = ref<HTMLElement | null>(null)
onMounted(() => list.value?.querySelector<HTMLButtonElement>('button')?.focus())
</script>

<template>
  <section class="map-wrap" role="dialog" aria-modal="true" aria-labelledby="map-h" @click.self="emit('close')">
    <div class="sheet">
      <header><h2 id="map-h">{{ $t('Vale Manor — ground floor') }}</h2><button type="button" class="x" @click="emit('close')">{{ $t('Close') }} <kbd>M</kbd></button></header>
      <svg :viewBox="`0 0 ${48 * S} ${41 * S}`" class="plan" aria-hidden="true">
        <defs><pattern id="hatch" width="8" height="8" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><line x1="0" y1="0" x2="0" y2="8" stroke="#c6a15b" stroke-opacity=".18" stroke-width="3" /></pattern></defs>
        <g v-for="k in keys" :key="k">
          <rect :x="X(BOUNDS[k].x[0])" :y="Z(BOUNDS[k].z[0])" :width="(BOUNDS[k].x[1] - BOUNDS[k].x[0]) * S" :height="(BOUNDS[k].z[1] - BOUNDS[k].z[0]) * S"
                :class="['rm', { here: room === k, done: game.searched.includes(k) }]" />
          <text :x="X((BOUNDS[k].x[0] + BOUNDS[k].x[1]) / 2)" :y="Z((BOUNDS[k].z[0] + BOUNDS[k].z[1]) / 2)" class="lbl">{{ nameOf(k) }}</text>
          <text :x="X((BOUNDS[k].x[0] + BOUNDS[k].x[1]) / 2)" :y="Z((BOUNDS[k].z[0] + BOUNDS[k].z[1]) / 2) + 22" class="sub">{{ progress(k) }}</text>
        </g>
        <rect :x="X(2.8)" :y="Z(5.8)" :width="2.4 * S" height="8" class="door" />
        <text :x="X(4)" :y="Z(7.6)" class="sub">front door</text>
        <g :transform="`translate(${X(player.x)} ${Z(player.z)}) rotate(${-player.yaw * 180 / Math.PI})`">
          <circle r="9" class="me" /><path d="M0 -20 L7 -6 L-7 -6 Z" class="me" />
        </g>
      </svg>
      <div ref="list" class="list" role="group" :aria-label="$t('Travel to a room')">
        <button v-for="k in keys" :key="k" type="button" class="go" :aria-current="room === k ? 'location' : undefined" @click="emit('travel', k)">
          {{ room === k ? '● ' : '' }}{{ nameOf(k) }}<span v-if="progress(k)" class="p">{{ progress(k) }}</span>
        </button>
      </div>
    </div>
  </section>
</template>

<style scoped>
.map-wrap { position: absolute; inset: 0; z-index: 14; display: grid; place-items: center; background: rgb(4 6 11 / .7); padding: 14px; }
.sheet { width: min(900px, 100%); max-height: 92vh; overflow-y: auto; background: #1b140f; border: 1px solid rgb(198 161 91 / .5); border-radius: 12px; padding: 18px; color: var(--m-paper); }
header { display: flex; justify-content: space-between; align-items: center; margin-bottom: 8px; }
h2 { margin: 0; font: 600 1.3rem var(--m-serif); color: var(--m-candle); }
.x { font: 600 12px var(--font-ui); color: var(--m-paper); background: transparent; border: 1px solid rgb(237 230 214 / .3); border-radius: 8px; padding: 6px 10px; cursor: pointer; min-height: 36px; }
kbd { font: 500 10px var(--font-mono); opacity: .7; }
.plan { width: 100%; height: auto; max-height: 56vh; }
.rm { fill: #2a1f17; stroke: #c6a15b; stroke-width: 3; }
.rm.done { fill: url(#hatch); }
.rm.here { fill: #3a2a1c; stroke: #f5c780; stroke-width: 5; }
.lbl { fill: #ede6d6; font: 600 22px Georgia, serif; text-anchor: middle; }
.sub { fill: #b9ab90; font: 500 14px monospace; text-anchor: middle; }
.door { fill: #f5c780; }
.me { fill: #f5c780; stroke: #080d19; stroke-width: 2; }
.list { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 12px; }
.go { font: 600 13px var(--font-ui); color: var(--m-paper); background: rgb(53 34 25 / .8); border: 1px solid rgb(198 161 91 / .4); border-radius: 8px; padding: 8px 12px; cursor: pointer; min-height: 40px; display: flex; gap: 8px; align-items: center; }
.go:hover, .go:focus-visible { border-color: var(--m-candle); }
.go[aria-current] { border-color: var(--m-candle); }
.p { font: 500 11px var(--font-mono); color: #b9ab90; }
</style>
