<script setup lang="ts">
// Quiz Showdown. The 3D studio is the default where WebGL works; the classic board is the fallback
// (no WebGL, or the player's choice). Both play the same server game through useQuiz.
import { webglOk } from '~/game/mansion/support'
const q = useQuiz()
const qs = useQuizSettings()
const can3d = ref(false)
const ready = ref(false)
onMounted(async () => {
  can3d.value = webglOk()
  await q.resume()
  ready.value = true
})
const use3d = computed(() => ready.value && can3d.value && qs.value.view === '3d')
</script>

<template>
  <div>
    <QuizGame v-if="use3d" :q="q" @classic="qs.view = 'classic'" />
    <QuizBoard v-else-if="ready" :q="q" :can3d="can3d" @mode3d="qs.view = '3d'" />
  </div>
</template>
