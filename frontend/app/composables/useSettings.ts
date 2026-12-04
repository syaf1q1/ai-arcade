// Player presentation settings, kept in this browser only. Sound is OFF until the player turns it on.
export interface ArcadeSettings { sound: boolean; music: boolean; quality: 'high' | 'low' }

const KEY = 'arcade.settings'

export function useSettings() {
  const settings = useState<ArcadeSettings>('arcade-settings', () => ({ sound: false, music: false, quality: 'high' }))
  const loaded = useState('arcade-settings-loaded', () => false)
  const reducedMotion = useState('arcade-reduced-motion', () => false)

  if (import.meta.client && !loaded.value) {
    loaded.value = true
    try {
      const saved = JSON.parse(localStorage.getItem(KEY) || '{}')
      settings.value = { ...settings.value, ...saved }
    } catch { /* defaults */ }
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)')
    reducedMotion.value = mq.matches
    mq.addEventListener?.('change', (e) => (reducedMotion.value = e.matches))
    // Weak devices start in low quality (fewer particles, no parallax).
    if (!localStorage.getItem(KEY) && ((navigator as any).hardwareConcurrency || 8) <= 4) settings.value.quality = 'low'
    watch(settings, (v) => localStorage.setItem(KEY, JSON.stringify(v)), { deep: true })
  }

  /** Decorative effects run only when they cost nothing important: high quality, motion allowed. */
  const fancy = computed(() => settings.value.quality === 'high' && !reducedMotion.value)
  return { settings, reducedMotion, fancy }
}
