<script setup lang="ts">
const { me, logout } = useAuth()
const route = useRoute()
const { play } = useSfx()
const signingOut = ref(false)
const worldName = computed(() => ({
  '/games/mystery': 'Midnight Mansion', '/games/kitchen': 'Fridge Wars', '/games/quiz': 'Quiz Showdown',
} as Record<string, string>)[route.path.replace(/\/leaderboard$/, '')] || '')
async function signOut() {
  signingOut.value = true
  play('click')
  try { await logout() } finally { signingOut.value = false }
}
</script>

<template>
  <header class="hdr">
    <NuxtLink to="/" class="brand" :aria-label="$t('AI Arcade After Hours — lobby')">
      <svg class="mark" viewBox="0 0 40 40" aria-hidden="true">
        <defs><linearGradient id="mk" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#6366f1" /><stop offset="1" stop-color="#22d3ee" /></linearGradient></defs>
        <path d="M20 2 L38 20 L20 38 L2 20 Z" fill="url(#mk)" /><path d="M20 10 L30 20 L20 30 L10 20 Z" fill="#080b14" /><circle cx="20" cy="20" r="3.5" fill="#f8fafc" />
      </svg>
      <span class="word">{{ $t('AI Arcade') }}<small>{{ $t('After Hours') }}</small></span>
    </NuxtLink>
    <span v-if="worldName" class="world" aria-hidden="true">/ {{ worldName }}</span>
    <nav v-if="me" class="nav" :aria-label="$t('Main')">
      <NuxtLink v-if="route.path !== '/'" to="/" class="gbtn ghost sm back">
        <span aria-hidden="true">←</span> {{ $t('Lobby') }}
      </NuxtLink>
      <LangSwitch />
      <AudioControls />
      <NuxtLink to="/account" class="who" :title="$t('Your account')">
        <span class="avatar" aria-hidden="true">{{ me.username.slice(0, 1).toUpperCase() }}</span>
        <span class="id"><b>{{ me.username }}</b><code>{{ me.game_id }}</code></span>
      </NuxtLink>
      <button class="gbtn ghost sm" type="button" :disabled="signingOut" @click="signOut">
        <span v-if="signingOut" class="spin" aria-hidden="true" />{{ $t('Sign out') }}
      </button>
    </nav>
    <div v-else class="nav"><LangSwitch /><AudioControls /></div>
  </header>
</template>

<style scoped>
.hdr { position: sticky; top: 0; z-index: 20; display: flex; align-items: center; gap: var(--s4); padding: var(--s3) clamp(var(--s4), 3vw, var(--s7));
  background: linear-gradient(180deg, color-mix(in srgb, var(--bg) 92%, transparent), color-mix(in srgb, var(--bg) 55%, transparent));
  backdrop-filter: blur(10px); border-bottom: 1px solid color-mix(in srgb, var(--border) 60%, transparent); }
.brand { display: flex; align-items: center; gap: var(--s3); color: var(--text); text-decoration: none; }
.mark { width: 34px; height: 34px; filter: drop-shadow(0 0 10px rgb(99 102 241 / .6)); transition: transform var(--t-comp) var(--ease-back); }
.brand:hover .mark { transform: rotate(45deg); }
.word { font: 700 1.15rem/1 var(--font-display); letter-spacing: -.01em; display: flex; flex-direction: column; }
.word small { font: 600 10px/1.4 var(--font-mono); letter-spacing: .3em; text-transform: uppercase; color: var(--accent-2); }
.world { font: 500 var(--fs-small) var(--font-display); color: var(--text-2); }
.nav { margin-left: auto; display: flex; align-items: center; gap: var(--s3); }
.who { display: flex; align-items: center; gap: var(--s2); padding: 4px 12px 4px 4px; min-height: 44px; border-radius: 999px; text-decoration: none; color: var(--text); border: 1px solid var(--border); background: color-mix(in srgb, var(--surface) 70%, transparent); transition: border-color var(--t-button); }
.who:hover { border-color: var(--accent); }
.avatar { width: 34px; height: 34px; border-radius: 50%; display: grid; place-items: center; font: 700 14px var(--font-display); background: linear-gradient(135deg, var(--accent), var(--accent-2)); color: #fff; }
.id { display: flex; flex-direction: column; line-height: 1.15; font-size: var(--fs-small); }
.id code { font-size: 11px; color: var(--accent-2); }
@media (max-width: 820px) {
  .world { display: none; }
  .id b { display: none; }
}
@media (max-width: 560px) {
  .hdr { gap: var(--s2); flex-wrap: wrap; }
  .word small { display: none; }
  .back { display: none; }
  .nav { gap: var(--s2); }
  .id { display: none; }
  .who { padding: 4px; }
}
</style>
