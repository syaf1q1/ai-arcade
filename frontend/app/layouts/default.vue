<script setup lang="ts">
const { settings } = useSettings()
const { music } = useSfx()
const { world, attrs } = useWorld()
// Ambient follows the world; it only plays when the player has turned sound and ambience on.
watch([world, () => settings.value.sound, () => settings.value.music], () => music(world.value), { immediate: true })
onMounted(() => document.addEventListener('visibilitychange', () => music(document.hidden ? null : world.value)))
</script>

<template>
  <div class="shell" v-bind="attrs">
    <a href="#main" class="skip">Skip to content</a>
    <CinematicBackground :world="world" />
    <ArcadeHeader />
    <main id="main" class="page"><slot /></main>
    <footer class="foot">The AI writes the words. The code keeps the score.</footer>
  </div>
</template>

<style scoped>
.skip { position: absolute; left: -999px; top: 8px; z-index: 100; }
.skip:focus { left: 8px; background: var(--surface); padding: 8px 14px; border-radius: 8px; }
.foot { position: relative; z-index: var(--z-ui); text-align: center; padding: var(--s5) var(--s4) var(--s6); font: 500 var(--fs-meta) var(--font-mono); letter-spacing: .14em; text-transform: uppercase; color: var(--muted); }
</style>
