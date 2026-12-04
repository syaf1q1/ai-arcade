<script setup lang="ts">
const { me } = useAuth()
const health = ref<Record<string, string>>({})
onMounted(async () => {
  try { health.value = (await api<any>('/api/health')).services } catch { health.value = {} }
})
const games = [
  { id: 'mystery', name: 'Midnight Mansion', genre: 'Detective', framework: 'LangChain + LangGraph', art: 'mansion' as const,
    blurb: 'A clockmaker lies dead in a dark gallery. Question five guests, search four rooms, then name the culprit and the weapon.' },
  { id: 'kitchen', name: 'Fridge Wars', genre: 'Cooking show', framework: 'CrewAI', art: 'kitchen' as const,
    blurb: 'Hand your leftovers to a four-agent kitchen crew. Inspector, chef, nutritionist — and a strict judge.' },
  { id: 'quiz', name: 'Quiz Showdown', genre: 'Game show', framework: 'Google ADK', art: 'stage' as const,
    blurb: 'Five rounds, thirty seconds each, three AI rivals. Every right answer is worth 10 points.' },
]
</script>

<template>
  <section class="lobby">
    <header class="hero">
      <p class="eyebrow">{{ $t('Tonight\'s line-up · 3 games') }}</p>
      <h1 class="title">{{ $t('The arcade is') }} <span>{{ $t('open late.') }}</span></h1>
      <p class="dim lede">{{ $t('Three AI worlds, one account. Every score is checked by the code, not the model.') }}</p>
      <div v-if="me" class="player">
        <span class="meta">{{ $t('Player') }}</span><b>{{ me.username }}</b>
        <span class="meta">{{ $t('Game ID') }}</span><code>{{ me.game_id }}</code>
      </div>
    </header>
    <div class="cards">
      <GameLobbyCard v-for="(g, i) in games" :key="g.id" v-bind="g" :index="i" :status="health[g.id]" />
    </div>
  </section>
</template>

<style scoped>
.hero { text-align: center; padding: clamp(var(--s5), 5vw, var(--s8)) 0 var(--s7); }
.title { font-size: var(--fs-display); line-height: 1.02; margin: var(--s3) 0 var(--s4); letter-spacing: -.03em; }
.title span { background: linear-gradient(90deg, #6366f1, #22d3ee); -webkit-background-clip: text; background-clip: text; color: transparent; filter: drop-shadow(0 4px 30px rgb(99 102 241 / .45)); }
.lede { max-width: 56ch; margin: 0 auto; font-size: var(--fs-card); }
.player { display: inline-flex; align-items: center; gap: var(--s3); margin-top: var(--s5); padding: var(--s2) var(--s4); border-radius: 999px; border: 1px solid var(--border); background: color-mix(in srgb, var(--surface) 75%, transparent); backdrop-filter: blur(6px); flex-wrap: wrap; justify-content: center; }
.player code { color: var(--accent-2); }
.cards { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: var(--s5); }
@media (max-width: 1100px) { .cards { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
@media (max-width: 720px) { .cards { grid-template-columns: 1fr; } }
</style>
