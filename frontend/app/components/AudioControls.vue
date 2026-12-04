<script setup lang="ts">
// Sound is off until the player turns it on. Music needs sound. Quality "low" removes particles and parallax.
const { settings } = useSettings()
const { play } = useSfx()
function toggle(k: 'sound' | 'music') {
  settings.value[k] = !settings.value[k]
  if (k === 'music' && settings.value.music) settings.value.sound = true
  play('click')
}
function quality() {
  settings.value.quality = settings.value.quality === 'high' ? 'low' : 'high'
  play('click')
}
</script>

<template>
  <div class="audio" role="group" :aria-label="$t('Sound and effects')">
    <button class="ic" type="button" :aria-pressed="settings.sound" :title="settings.sound ? $t('Sound on') : $t('Sound off')" @click="toggle('sound')">
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9h4l5-4v14l-5-4H4z" fill="currentColor" />
        <path v-if="settings.sound" d="M16 8.5a5 5 0 0 1 0 7M18.5 6a8.5 8.5 0 0 1 0 12" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" />
        <path v-else d="M16 9l5 6M21 9l-5 6" stroke="currentColor" stroke-width="2" stroke-linecap="round" /></svg>
      <span class="sr-only">{{ $t('Sound effects {0}', [$t(settings.sound ? 'on' : 'off')]) }}</span>
    </button>
    <button class="ic" type="button" :aria-pressed="settings.music" :title="settings.music ? $t('Music on (background music and sounds)') : $t('Music off')" @click="toggle('music')">
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 18V6l11-2v12" fill="none" stroke="currentColor" stroke-width="2" /><circle cx="7" cy="18" r="3" fill="currentColor" /><circle cx="18" cy="16" r="3" fill="currentColor" />
        <path v-if="!settings.music" d="M3 3l18 18" stroke="currentColor" stroke-width="2" /></svg>
      <span class="sr-only">{{ $t('Background music {0}', [$t(settings.music ? 'on' : 'off')]) }}</span>
    </button>
    <button class="ic q" type="button" :aria-pressed="settings.quality === 'high'" :title="$t('Effects: {0}', [$t(settings.quality)])" @click="quality">
      <span aria-hidden="true">{{ settings.quality === 'high' ? $t('HI') : $t('LO') }}</span>
      <span class="sr-only">{{ $t('Visual effects quality {0}', [$t(settings.quality)]) }}</span>
    </button>
  </div>
</template>

<style scoped>
.audio { display: inline-flex; gap: 4px; padding: 3px; border-radius: var(--r-md); border: 1px solid var(--border); background: color-mix(in srgb, var(--bg) 70%, transparent); }
.ic { width: 40px; height: 40px; display: grid; place-items: center; border: 0; border-radius: 7px; background: transparent; color: var(--muted); cursor: pointer; transition: all var(--t-button) var(--ease); }
.ic svg { width: 20px; height: 20px; }
.ic:hover { color: var(--text); background: var(--elevated); }
.ic[aria-pressed='true'] { color: var(--accent-2); background: color-mix(in srgb, var(--accent-2) 14%, transparent); }
.q { font: 700 11px/1 var(--font-mono); letter-spacing: .08em; }
</style>
