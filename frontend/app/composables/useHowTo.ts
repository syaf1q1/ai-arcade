// The "How to play" guide (components/HowToPlay.vue): one shared open/closed state per page, shown
// automatically the first time a player opens each game (remembered in this browser), and reopened from the
// "?" buttons and the pause menus. Games pause while it is open and wait for it before their opening cinematic.
export type HowToGame = 'mystery' | 'kitchen' | 'quiz'
const KEY = 'aa-howto-seen'

export function useHowTo() {
  const open = useState<boolean>('howto-open', () => false)
  const show = () => { open.value = true }
  const hide = () => { open.value = false }
  /** Opens the guide if this browser has not seen it for this game yet. */
  function firstVisit(game: HowToGame) {
    if (!import.meta.client) return
    try {
      const seen: string[] = JSON.parse(localStorage.getItem(KEY) || '[]')
      if (seen.includes(game)) return
      localStorage.setItem(KEY, JSON.stringify([...seen, game]))
      open.value = true
    } catch { /* storage blocked: just skip the automatic guide */ }
  }
  /** Resolves once the guide is closed (at once if it is not open). */
  function whenClosed() {
    if (!open.value) return Promise.resolve()
    return new Promise<void>((res) => { const stop = watch(open, (v) => { if (!v) { stop(); res() } }) })
  }
  return { open, show, hide, firstVisit, whenClosed }
}
