<script setup lang="ts">
// Fridge Wars. The 2D cartoon kitchen is the default; the 3D restaurant (needs WebGL) and the classic board are the
// other choices. If the kitchen pictures cannot load, the 3D restaurant is used instead (or the board without WebGL).
// All three talk to the same kitchen service through useKitchen.
import { webglOk } from '~/game/mansion/support'
const k = useKitchen()
const ks = useKitchenSettings()
const can3d = ref(false)
const ready = ref(false)
const artOk = ref(true)
const help = useHowTo()
onMounted(async () => {
  help.firstVisit('kitchen')
  can3d.value = webglOk()
  if (ks.value.view === 'classic' || (ks.value.view === '3d' && !can3d.value)) await k.resume()
  ready.value = true
})
const mode = computed<'2d' | '3d' | 'classic' | null>(() => {
  if (!ready.value) return null
  const want = ks.value.view === '2d' && !artOk.value ? '3d' : ks.value.view
  if (want === '3d' && !can3d.value) return artOk.value ? '2d' : 'classic'
  return want
})
</script>

<template>
  <div>
    <KitchenGame v-if="mode === '2d'" key="2d" :k="k" flat :can3d="can3d" @classic="ks.view = 'classic'" @view="(v) => (ks.view = v)" @noart="artOk = false" />
    <KitchenGame v-else-if="mode === '3d'" key="3d" :k="k" :can3d="can3d" @classic="ks.view = 'classic'" @view="(v) => (ks.view = v)" />
    <KitchenBoard v-else-if="mode === 'classic'" :k="k" :can3d="can3d" @mode3d="ks.view = '2d'" />
    <HowToPlay game="kitchen" :view="mode" />
  </div>
</template>
