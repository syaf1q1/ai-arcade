export function useMystery() {
  const game = ref<any>(null)
  const busy = ref(false)
  const error = ref<ApiError | null>(null)
  const streaming = ref('')
  const KEY = 'arcade.mystery.case'

  async function run(fn: () => Promise<any>) {
    if (busy.value) return
    busy.value = true
    error.value = null
    try {
      game.value = await fn()
      if (game.value?.id) localStorage.setItem(KEY, game.value.id)
    } catch (e: any) {
      error.value = e
      if (game.value?.id && e.code !== 'not_found') await reload()  // never assume an action failed
    } finally {
      busy.value = false
      streaming.value = ''
    }
  }
  async function reload() {
    try { game.value = await api(`/api/games/mystery/games/${game.value.id}`) } catch { /* keep last */ }
  }
  const base = () => `/api/games/mystery/games/${encodeURIComponent(game.value.id)}`
  return {
    game, busy, error, streaming,
    async resume() {
      const id = localStorage.getItem(KEY)
      if (!id) return
      try { game.value = await api(`/api/games/mystery/games/${encodeURIComponent(id)}`) } catch { localStorage.removeItem(KEY) }
    },
    newCase: () => run(() => api('/api/games/mystery/games', { method: 'POST', body: {} })),
    ask: (suspect: string, question: string) => run(() => apiStream(`${base()}/ask/stream`, { suspect, question },
      (t) => (streaming.value += t))),
    search: (room: string) => run(() => api(`${base()}/search`, { method: 'POST', body: { room } })),
    examine: (object: string) => run(() => api(`${base()}/examine`, { method: 'POST', body: { object } })),
    files: (question: string) => run(() => api(`${base()}/files`, { method: 'POST', body: { question } })),
    accuse: (suspect: string, weapon: string) => run(() => api(`${base()}/accuse`, { method: 'POST', body: { suspect, weapon } })),
    confirm: (confirmed: boolean) => run(() => api(`${base()}/confirm`, { method: 'POST', body: { confirmed } })),
  }
}
