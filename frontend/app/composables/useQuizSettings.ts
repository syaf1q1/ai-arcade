// Settings for the quiz studio, kept in this browser only.
export interface QuizSettings {
  /** 2d: cartoon stage (default) · 3d: WebGL studio · classic: plain board */
  view: '2d' | '3d' | 'classic'
  quality: 'low' | 'medium' | 'high'
  music: number
  audience: number
  sfx: number
  intro: boolean
  v?: number
}
const KEY = 'arcade.quiz.settings'

export function useQuizSettings() {
  const { settings: arcade } = useSettings()
  const s = useState<QuizSettings>('quiz-settings', () => ({
    view: '2d', quality: arcade.value.quality === 'low' ? 'low' : 'medium', music: 0.4, audience: 0.6, sfx: 0.8, intro: true,
  }))
  const loaded = useState('quiz-settings-loaded', () => false)
  if (import.meta.client && !loaded.value) {
    loaded.value = true
    try {
      const saved = JSON.parse(localStorage.getItem(KEY) || '{}')
      if (saved.v !== 2 && saved.view === '3d') saved.view = '2d'   // the 2D cartoon stage is the new default, once
      s.value = { ...s.value, ...saved, v: 2 }
    } catch { /* defaults */ }
    watch(s, (v) => localStorage.setItem(KEY, JSON.stringify(v)), { deep: true })
  }
  return s
}
