<script setup lang="ts">
// Table of the server's rows. Top three get medals; the signed-in player's row is marked with text too.
export interface Row { rank: number; username: string; game_id: string; points: number; effort?: number; games?: number }
defineProps<{ rows: Row[]; me?: Row | null; myId?: string; effortLabel?: string; pointsLabel?: string }>()
</script>

<template>
  <div class="lb">
    <table>
      <caption class="sr-only">{{ $t('Leaderboard') }}</caption>
      <thead><tr><th scope="col">#</th><th scope="col">{{ $t('Player') }}</th><th scope="col" class="n">{{ pointsLabel || $t('Points') }}</th><th v-if="effortLabel" scope="col" class="n">{{ effortLabel }}</th><th scope="col" class="n">{{ $t('Games') }}</th></tr></thead>
      <TransitionGroup tag="tbody" name="fade">
        <tr v-for="r in rows" :key="r.game_id" :class="[`r${r.rank}`, { mine: r.game_id === myId }]">
          <td class="rank"><span class="medal" :aria-label="$t('Rank {0}', [(r.rank)])">{{ r.rank }}</span></td>
          <td><b>{{ r.username }}</b> <code class="gid">{{ r.game_id }}</code><span v-if="r.game_id === myId" class="you">{{ $t('You') }}</span></td>
          <td class="n mono pts">{{ r.points }}</td>
          <td v-if="effortLabel" class="n mono">{{ r.effort ?? '—' }}</td>
          <td class="n mono">{{ r.games ?? '—' }}</td>
        </tr>
      </TransitionGroup>
    </table>
    <p v-if="!rows.length" class="dim empty">{{ $t('No scores yet. Be the first on the board.') }}</p>
  </div>
</template>

<style scoped>
.lb { overflow-x: auto; }
table { width: 100%; border-collapse: separate; border-spacing: 0 6px; }
th { text-align: left; font: 600 var(--fs-meta) var(--font-mono); letter-spacing: .12em; text-transform: uppercase; color: var(--muted); padding: 0 var(--s3); }
td { padding: var(--s3); background: color-mix(in srgb, var(--surface) 85%, transparent); border-block: 1px solid var(--border); }
td:first-child { border-left: 1px solid var(--border); border-radius: var(--r-md) 0 0 var(--r-md); width: 56px; }
td:last-child { border-right: 1px solid var(--border); border-radius: 0 var(--r-md) var(--r-md) 0; }
.n { text-align: right; }
.medal { display: inline-grid; place-items: center; width: 32px; height: 32px; border-radius: 50%; font: 700 13px var(--font-mono); background: var(--elevated); border: 1px solid var(--border); }
.r1 .medal { background: linear-gradient(135deg, #fde68a, #d4a017); color: #3a2a00; border-color: #fde68a; box-shadow: 0 0 16px #facc1588; }
.r2 .medal { background: linear-gradient(135deg, #f1f5f9, #94a3b8); color: #1e293b; }
.r3 .medal { background: linear-gradient(135deg, #fdba74, #b45309); color: #2a1300; }
.r1 td { background: color-mix(in srgb, #facc15 8%, var(--surface)); }
.gid { color: var(--muted); font-size: 11px; margin-left: 6px; }
.pts { font-weight: 800; color: var(--accent-2); }
.mine td { border-color: var(--accent); background: color-mix(in srgb, var(--accent) 14%, var(--surface)); }
.you { margin-left: 8px; font: 700 10px var(--font-mono); letter-spacing: .1em; padding: 2px 6px; border-radius: 4px; background: var(--accent); color: var(--on-accent); }
.empty { text-align: center; padding: var(--s6); }
@media (max-width: 560px) { .gid { display: none; } td { padding: var(--s2); } }
</style>
