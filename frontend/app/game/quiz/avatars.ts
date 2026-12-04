// Quiz Showdown cast → shared rigged models (see app/game/avatars.ts). Colours are per character.
import { loadAvatars as load, type Avatar, type Clip, type Look } from '../avatars'
import type { Who } from './cast'
export type { Avatar, Clip }
export type Actor = Who | 'host'
// Material names come from the model files; only the listed ones are recoloured.
// Dressed like the 2D art (public/art/quiz): the same clothes, colours, hair and props.
export const AVATARS: Record<Actor, Look> = {
  // You: navy hoodie, khaki cargo trousers, white cap, blue headphones round the neck
  player: { file: 'Man_Casual_2', height: 1.66, colors: { Skin: '#f0c8a0', Skin_Darker: '#d9ab84', LightBrown: '#232838', LightBlue: '#b59a6a', Red_Dark: '#2b2b33', White: '#f2f2f2', Hair: '#3b2416', Eyebrows: '#3b2416' },
    extras: [{ kind: 'cap', color: '#f4f4f4', brim: '#d32f2f' }, { kind: 'headphones', color: '#1e2a44' }] },
  // Riko: red hoodie, red cap worn backwards, dark cargo trousers, red sneakers
  rookie: { file: 'Man_Casual_2', height: 1.62, colors: { Skin: '#f0c8a0', Skin_Darker: '#d9ab84', LightBrown: '#d32f2f', LightBlue: '#2b2b30', Red_Dark: '#d32f2f', White: '#f2f2f2', Hair: '#2a1a12', Eyebrows: '#2a1a12' },
    extras: [{ kind: 'cap', color: '#d32f2f', brim: '#1e2a5a', back: true }] },
  // Dr. Vega: big, navy three-piece suit, gold tie, black beard, black glasses
  professor: { file: 'Man_Suit', height: 1.8, girth: 1.18, colors: { Skin: '#8d5a3b', Suit: '#24357a', White: '#f5f5f5', Tie: '#e0a526', Black: '#6b3f22', Hair: '#1a1414', Eyebrows: '#1a1414' },
    extras: [{ kind: 'glasses', color: '#141414' }, { kind: 'beard', color: '#1a1414', full: true }] },
  // Jax: green varsity jacket, khaki cargo trousers, curly brown hair, headphones round the neck
  joker: { file: 'Man_Casual_2', height: 1.68, colors: { Skin: '#f0c8a0', Skin_Darker: '#d9ab84', LightBrown: '#2e6b3a', LightBlue: '#b59a6a', Red_Dark: '#2b2b33', White: '#f2f2f2', Hair: '#6b3a1e', Eyebrows: '#6b3a1e' },
    extras: [{ kind: 'curls', color: '#6b3a1e' }, { kind: 'headphones', color: '#1e2a44' }] },
  // Lumi (host): purple trouser suit, blonde hair in a bun, black glasses
  host: { file: 'Suit', height: 1.7, colors: { Skin: '#f3d2b8', Black: '#7b2fbe', White: '#f2f2f2', Hair_Blond: '#f2c14e', Hair_Brown: '#f2c14e', Brown: '#b8862a' },
    extras: [{ kind: 'bun', color: '#f2c14e' }, { kind: 'glasses', color: '#141414' }] },
}
export const loadAvatars = () => load(AVATARS)
