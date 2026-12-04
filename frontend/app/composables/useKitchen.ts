const TERMINAL = ['served', 'refused', 'failed']

export function useKitchen() {
  const order = ref<any>(null)
  const busy = ref(false)
  const error = ref<ApiError | null>(null)
  let timer: ReturnType<typeof setTimeout> | null = null

  function stop() { if (timer) clearTimeout(timer); timer = null }
  async function poll(id: string) {
    stop()
    try {
      order.value = await api(`/api/games/kitchen/orders/${encodeURIComponent(id)}`)
      error.value = null
    } catch (e: any) {
      error.value = e
      if (e.status === 404) return
    }
    if (!order.value || !TERMINAL.includes(order.value.status)) {
      timer = setTimeout(() => poll(id), error.value?.retryAfter ? error.value.retryAfter * 1000 : 2500)
    }
  }
  async function cook(ingredients: string[], allergies: string[], servings: number) {
    if (busy.value) return
    busy.value = true
    error.value = null
    try {
      const draft = await api<any>('/api/games/kitchen/orders', { method: 'POST', body: {} })
      order.value = await api(`/api/games/kitchen/orders/${draft.id}/start`, { method: 'POST', body: { ingredients, allergies, servings } })
      poll(draft.id)
    } catch (e: any) {
      error.value = e
    } finally {
      busy.value = false
    }
  }
  async function resume() {
    try {
      const active = await api<any>('/api/games/kitchen/orders/active')
      if (active.id) poll(active.id)
    } catch { /* nothing running */ }
  }
  onBeforeUnmount(stop)
  return { order, busy, error, cook, resume, reset: () => { stop(); order.value = null } }
}
