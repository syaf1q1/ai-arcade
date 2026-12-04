export function useQuiz() {
  const game = ref<any>(null)
  const busy = ref(false)
  const error = ref<ApiError | null>(null)
  const KEY = 'arcade.quiz.game'

  async function run(fn: () => Promise<any>) {
    if (busy.value) return
    busy.value = true
    error.value = null
    try {
      game.value = await fn()
      if (game.value?.id) localStorage.setItem(KEY, game.value.id)
    } catch (e: any) {
      error.value = e
      if (game.value?.id) await reload()
    } finally {
      busy.value = false
    }
  }
  async function reload() {
    if (!game.value?.id) return
    try { game.value = await api(`/api/games/quiz/games/${encodeURIComponent(game.value.id)}`) } catch { /* keep */ }
  }
  return {
    game, busy, error, reload,
    async resume() {
      const id = localStorage.getItem(KEY)
      if (!id) return
      try {
        const g = await api<any>(`/api/games/quiz/games/${encodeURIComponent(id)}`)
        if (g.status !== 'finished') game.value = g
      } catch { localStorage.removeItem(KEY) }
    },
    start: (topic: string) => run(() => api('/api/games/quiz/games', { method: 'POST', body: { topic } })),
    answer: (round: number, choice: number) =>
      run(() => api(`/api/games/quiz/games/${encodeURIComponent(game.value.id)}/answer`, { method: 'POST', body: { round, choice } })),
    next: () => run(() => api(`/api/games/quiz/games/${encodeURIComponent(game.value.id)}/next`, { method: 'POST', body: { round: game.value.round } })),
    clear() { localStorage.removeItem(KEY); game.value = null },
  }
}
