// Settings for the 3D quiz studio, kept in this browser only.
export interface QuizSettings {
  view: '3d' | 'classic'
  quality: 'low' | 'medium' | 'high'
  music: number
  audience: number
  sfx: number
  intro: boolean
}
const KEY = 'arcade.quiz.settings'

export function useQuizSettings() {
  const { settings: arcade } = useSettings()
  const s = useState<QuizSettings>('quiz-settings', () => ({
    view: '3d', quality: arcade.value.quality === 'low' ? 'low' : 'medium', music: 0.4, audience: 0.6, sfx: 0.8, intro: true,
  }))
  const loaded = useState('quiz-settings-loaded', () => false)
  if (import.meta.client && !loaded.value) {
    loaded.value = true
    try { s.value = { ...s.value, ...JSON.parse(localStorage.getItem(KEY) || '{}') } } catch { /* defaults */ }
    watch(s, (v) => localStorage.setItem(KEY, JSON.stringify(v)), { deep: true })
  }
  return s
}
