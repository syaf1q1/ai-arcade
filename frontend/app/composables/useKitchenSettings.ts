// Settings for the restaurant, kept in this browser only.
export interface KitchenSettings {
  /** 2d: cartoon kitchen (default) · 3d: WebGL restaurant · classic: plain board */
  view: '2d' | '3d' | 'classic'
  quality: 'low' | 'high'
  music: number
  ambience: number
  sfx: number
  intro: boolean
  v?: number
}
const KEY = 'arcade.kitchen.settings'

export function useKitchenSettings() {
  const { settings: arcade } = useSettings()
  const s = useState<KitchenSettings>('kitchen-settings', () => ({
    view: '2d', quality: arcade.value.quality === 'low' ? 'low' : 'high', music: 0.4, ambience: 0.6, sfx: 0.8, intro: true,
  }))
  const loaded = useState('kitchen-settings-loaded', () => false)
  if (import.meta.client && !loaded.value) {
    loaded.value = true
    try {
      const saved = JSON.parse(localStorage.getItem(KEY) || '{}')
      if (saved.v !== 2 && saved.view === '3d') saved.view = '2d'   // the 2D cartoon kitchen is the new default, once
      s.value = { ...s.value, ...saved, v: 2 }
    } catch { /* defaults */ }
    watch(s, (v) => localStorage.setItem(KEY, JSON.stringify(v)), { deep: true })
  }
  return s
}
