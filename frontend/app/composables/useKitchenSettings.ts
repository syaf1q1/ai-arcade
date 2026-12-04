// Settings for the 3D restaurant, kept in this browser only.
export interface KitchenSettings {
  view: '3d' | 'classic'
  quality: 'low' | 'high'
  music: number
  ambience: number
  sfx: number
  intro: boolean
}
const KEY = 'arcade.kitchen.settings'

export function useKitchenSettings() {
  const { settings: arcade } = useSettings()
  const s = useState<KitchenSettings>('kitchen-settings', () => ({
    view: '3d', quality: arcade.value.quality === 'low' ? 'low' : 'high', music: 0.4, ambience: 0.6, sfx: 0.8, intro: true,
  }))
  const loaded = useState('kitchen-settings-loaded', () => false)
  if (import.meta.client && !loaded.value) {
    loaded.value = true
    try { s.value = { ...s.value, ...JSON.parse(localStorage.getItem(KEY) || '{}') } } catch { /* defaults */ }
    watch(s, (v) => localStorage.setItem(KEY, JSON.stringify(v)), { deep: true })
  }
  return s
}
