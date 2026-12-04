// Quiz Showdown cast → shared rigged models (see app/game/avatars.ts). Colours are per character.
import { loadAvatars as load, type Avatar, type Clip, type Look } from '../avatars'
import type { Who } from './cast'
export type { Avatar, Clip }
export type Actor = Who | 'host'
// Material names come from the model files; only the listed ones are recoloured.
export const AVATARS: Record<Actor, Look> = {
  player: { file: 'Casual', height: 1.72, colors: { White: '#2563eb', Orange: '#f8fafc', Grey: '#1e293b' } },
  rookie: { file: 'Adventurer', height: 1.66, colors: { Skin: '#e8b894', Green: '#16a34a', LightGreen: '#22c55e', Brown2: '#334155' } },
  professor: { file: 'Formal', height: 1.72, colors: { Skin: '#8d5a3b', Red: '#d1d5db', LimeGreen: '#1d4ed8' } },
  joker: { file: 'Punk', height: 1.74, colors: { Skin: '#d9a27e', Pink: '#a855f7', Grey: '#ec4899' } },
  host: { file: 'Suit', height: 1.8, colors: { Skin: '#c98d6a', Black: '#1e2a5a' } },
}
export const loadAvatars = () => load(AVATARS)
