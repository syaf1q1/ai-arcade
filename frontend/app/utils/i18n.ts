// Two languages: English (the text as written in the code) and Bahasa Malaysia (i18n/ms.ts).
// The English sentence is its own key, so untranslated text simply shows in English.
// `tr()` works anywhere (Vue files, game engines); templates use `$t()` (plugins/i18n.ts).
// Text written by the AI on the game servers (dialogue, questions, recipes) is not translated here.
import { ref } from 'vue'
import { MS } from '~/i18n/ms'

export type Lang = 'en' | 'ms'
const KEY = 'aa-lang'
const saved = typeof localStorage !== 'undefined' ? localStorage.getItem(KEY) : null
/** The current language (reactive: anything that reads it re-renders when it changes). */
export const lang = ref<Lang>(saved === 'ms' ? 'ms' : 'en')
if (typeof document !== 'undefined') document.documentElement.lang = lang.value

export function setLang(l: Lang) {
  lang.value = l
  try { localStorage.setItem(KEY, l) } catch { /* storage blocked: the choice lasts for this visit */ }
  if (typeof document !== 'undefined') document.documentElement.lang = l
}

/**
 * Translate a sentence. Placeholders: `{0}`, `{1}` (array) or `{name}` (object).
 * tr('Round {0} of {1}', [2, 5]) → "Pusingan 2 daripada 5"
 */
export function tr(text: string, params?: (string | number)[] | Record<string, string | number>): string {
  let s = lang.value === 'ms' ? (MS[text] ?? text) : text
  if (params) s = s.replace(/\{(\w+)\}/g, (m, k) => { const v = (params as any)[k]; return v === undefined || v === null ? m : String(v) })
  return s
}
