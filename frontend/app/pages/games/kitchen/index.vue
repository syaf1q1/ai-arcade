<script setup lang="ts">
// Fridge Wars. The 3D restaurant is the default where WebGL works; the classic board is the fallback
// (no WebGL, or the player's choice). Both talk to the same kitchen service through useKitchen.
import { webglOk } from '~/game/mansion/support'
const k = useKitchen()
const ks = useKitchenSettings()
const can3d = ref(false)
const ready = ref(false)
onMounted(async () => {
  can3d.value = webglOk()
  if (!can3d.value || ks.value.view === 'classic') await k.resume()
  ready.value = true
})
const use3d = computed(() => ready.value && can3d.value && ks.value.view === '3d')
</script>

<template>
  <div>
    <KitchenGame v-if="use3d" :k="k" @classic="ks.view = 'classic'" />
    <KitchenBoard v-else-if="ready" :k="k" :can3d="can3d" @mode3d="ks.view = '3d'" />
  </div>
</template>
