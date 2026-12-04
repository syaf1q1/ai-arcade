<script setup lang="ts">
// Quiz Showdown. The 2D cartoon stage is the default; the 3D studio (needs WebGL) and the classic board are the
// other choices. If the stage pictures cannot load, the 3D studio is used instead (or the board without WebGL).
// All three play the same server game through useQuiz.
import { webglOk } from '~/game/mansion/support'
const q = useQuiz()
const qs = useQuizSettings()
const can3d = ref(false)
const ready = ref(false)
const artOk = ref(true)
const help = useHowTo()
onMounted(async () => {
  help.firstVisit('quiz')
  can3d.value = webglOk()
  await q.resume()
  ready.value = true
})
const mode = computed<'2d' | '3d' | 'classic' | null>(() => {
  if (!ready.value) return null
  const want = qs.value.view === '2d' && !artOk.value ? '3d' : qs.value.view
  if (want === '3d' && !can3d.value) return artOk.value ? '2d' : 'classic'
  return want
})
</script>

<template>
  <div>
    <QuizGame v-if="mode === '2d'" key="2d" :q="q" flat :can3d="can3d" @classic="qs.view = 'classic'" @view="(v) => (qs.view = v)" @noart="artOk = false" />
    <QuizGame v-else-if="mode === '3d'" key="3d" :q="q" :can3d="can3d" @classic="qs.view = 'classic'" @view="(v) => (qs.view = v)" />
    <QuizBoard v-else-if="mode === 'classic'" :q="q" :can3d="can3d" @mode3d="qs.view = '2d'" />
    <HowToPlay game="quiz" :view="mode" />
  </div>
</template>
