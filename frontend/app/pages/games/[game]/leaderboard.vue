<script setup lang="ts">
const route = useRoute()
const { me } = useAuth()
const game = computed(() => String(route.params.game))
const NAMES: Record<string, { name: string; points: string; effort: string; art: 'mansion' | 'kitchen' | 'stage' }> = {
  mystery: { name: 'Midnight Mansion', points: 'Cases solved', effort: 'Questions used', art: 'mansion' },
  kitchen: { name: 'Fridge Wars', points: 'Critic points', effort: 'Redos', art: 'kitchen' },
  quiz: { name: 'Quiz Showdown', points: 'Points', effort: '', art: 'stage' },
}
const info = computed(() => NAMES[game.value])
const data = ref<any>(null)
const error = ref('')
const loading = ref(true)
async function load() {
  error.value = ''
  loading.value = true
  try { data.value = await api(`/api/leaderboard/${game.value}`) } catch (e: any) { error.value = retryText(e) } finally { loading.value = false }
}
onMounted(load)
</script>

<template>
  <section class="lbp">
    <header class="banner">
      <div class="art" aria-hidden="true"><SceneArt v-if="info" :kind="info.art" /></div>
      <div class="txt">
        <p class="eyebrow">{{ $t('Hall of fame') }}</p>
        <h1 class="game-title">{{ info?.name || $t('Leaderboard') }}</h1>
        <p v-if="data" class="dim">{{ $t(data.rule) }}</p>
      </div>
    </header>
    <GameLoading v-if="loading" :label="$t('Loading the board…')" />
    <GameError v-else-if="error" :message="error" retry @retry="load" />
    <template v-else-if="data && info">
      <div class="you panel" :class="{ on: !!data.me }">
        <template v-if="data.me">
          <span class="meta">{{ $t('Your rank') }}</span>
          <ScoreDisplay :value="data.me.rank" size="lg" />
          <span class="dim">{{ data.me.points }} {{ $t(info.points).toLowerCase() }}</span>
        </template>
        <span v-else class="dim">{{ $t('You are not on this board yet. Play a game to get ranked.') }}</span>
      </div>
      <GamePanel :title="$t('Top players')">
        <LeaderboardPanel :rows="data.top" :my-id="me?.game_id" :points-label="$t(info.points)" :effort-label="info.effort ? $t(info.effort) : undefined" />
      </GamePanel>
    </template>
    <div class="row acts"><GameButton :to="`/games/${game}`" variant="primary" size="lg"><span aria-hidden="true">▶</span> {{ $t('Play') }}</GameButton>
      <GameButton to="/" variant="ghost">{{ $t('Back to lobby') }}</GameButton></div>
  </section>
</template>

<style scoped>
.banner { position: relative; border-radius: 20px; overflow: hidden; min-height: 200px; display: flex; align-items: flex-end; margin-bottom: var(--s5); border: 1px solid var(--border); box-shadow: var(--e3); }
.art { position: absolute; inset: 0; }
.art::after { content: ''; position: absolute; inset: 0; background: linear-gradient(90deg, var(--bg) 10%, transparent 80%), linear-gradient(0deg, var(--bg), transparent 70%); }
.txt { position: relative; padding: var(--s5); }
.txt p.dim { margin: var(--s2) 0 0; max-width: 60ch; }
.you { display: flex; align-items: center; gap: var(--s4); margin-bottom: var(--s5); flex-wrap: wrap; }
.you.on { border-color: var(--accent); }
.acts { margin-top: var(--s5); }
</style>
