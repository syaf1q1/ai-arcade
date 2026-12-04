// Settings for the 3D mansion, kept in this browser only.
export interface MansionSettings {
  view: '3d' | 'classic'
  quality: 'low' | 'medium' | 'high'
  sensitivity: number
  invertY: boolean
  music: number
  ambience: number
  sfx: number
  subtitles: boolean
  intro: boolean
}
const KEY = 'arcade.mansion.settings'

export function useMansionSettings() {
  const { settings: arcade } = useSettings()
  const s = useState<MansionSettings>('mansion-settings', () => ({
    view: '3d', quality: arcade.value.quality === 'low' ? 'low' : 'medium', sensitivity: 1, invertY: false,
    music: 0.45, ambience: 0.7, sfx: 0.8, subtitles: true, intro: true,
  }))
  const loaded = useState('mansion-settings-loaded', () => false)
  if (import.meta.client && !loaded.value) {
    loaded.value = true
    try { s.value = { ...s.value, ...JSON.parse(localStorage.getItem(KEY) || '{}') } } catch { /* defaults */ }
    watch(s, (v) => localStorage.setItem(KEY, JSON.stringify(v)), { deep: true })
  }
  return s
}
