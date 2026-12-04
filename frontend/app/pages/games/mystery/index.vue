<script setup lang="ts">
// Midnight Mansion. The 3D detective mode is the default where WebGL works; the classic board is the
// fallback (no WebGL, or the player's choice). Both talk to the same server game through useMystery.
import { webglOk } from '~/game/mansion/support'
const m = useMystery()
const ms = useMansionSettings()
const can3d = ref(false)
const ready = ref(false)
const help = useHowTo()
onMounted(async () => {
  help.firstVisit('mystery')
  can3d.value = webglOk()
  if (!can3d.value || ms.value.view === 'classic') await m.resume()
  ready.value = true
})
const use3d = computed(() => ready.value && can3d.value && ms.value.view === '3d')
</script>

<template>
  <div>
    <MansionGame v-if="use3d" :m="m" @classic="ms.view = 'classic'" />
    <MysteryBoard v-else-if="ready" :m="m" :can3d="can3d" @mode3d="ms.view = '3d'" />
    <HowToPlay game="mystery" :view="use3d ? '3d' : 'classic'" />
  </div>
</template>
