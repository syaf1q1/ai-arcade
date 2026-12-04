<script setup lang="ts">
const { settings } = useSettings()
const { music } = useSfx()
const { world, attrs } = useWorld()
// The game pages fill the screen with a fixed stage inside <main>, which stacks below this footer, so the
// footer would sit over (and catch clicks on) the buttons along the bottom of the game. It is left out there.
const route = useRoute()
const inGame = computed(() => /^\/games\/[^/]+\/?$/.test(route.path))
// Ambient follows the world; it only plays when the player has turned sound and ambience on.
watch([world, () => settings.value.sound, () => settings.value.music], () => music(world.value), { immediate: true })
onMounted(() => document.addEventListener('visibilitychange', () => music(document.hidden ? null : world.value)))
</script>

<template>
  <div class="shell" v-bind="attrs">
    <a href="#main" class="skip">{{ $t('Skip to content') }}</a>
    <CinematicBackground :world="world" />
    <ArcadeHeader />
    <main id="main" class="page"><slot /></main>
    <footer v-if="!inGame" class="foot">{{ $t('The AI writes the words. The code keeps the score.') }}</footer>
  </div>
</template>

<style scoped>
.skip { position: absolute; left: -999px; top: 8px; z-index: 100; }
.skip:focus { left: 8px; background: var(--surface); padding: 8px 14px; border-radius: 8px; }
.foot { position: relative; z-index: var(--z-ui); text-align: center; padding: var(--s5) var(--s4) var(--s6); font: 500 var(--fs-meta) var(--font-mono); letter-spacing: .14em; text-transform: uppercase; color: var(--muted); }
</style>
