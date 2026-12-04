// The Fridge Wars cast as rigged 3D models (CC0, public/models/people), dressed to match their 2D art
// (public/art/fridge): the same clothes, colours, hair and props. The engine's mannequins stay as the fallback.
import type { Look } from '../avatars'

export const MODELS: Record<string, Look> = {
  // young waiter: white shirt, black waistcoat, red bow tie, black trousers, brown hair
  waiter: { file: 'Man_Suit', height: 1.74, colors: { Skin: '#efc3a0', Suit: '#1d1d22', White: '#f7f7f5', Tie: '#f7f7f5', Black: '#141414', Hair: '#5a3320', Eyebrows: '#4a2a18' },
    extras: [{ kind: 'bowtie', color: '#c62828' }] },
  // Inspector Hana: white chef jacket, yellow apron, dark leggings, white sneakers, curly brown hair, yellow bow headband
  hana: { file: 'Casual', height: 1.6, colors: { Skin: '#f1c9a8', White: '#f7f4ec', Orange: '#2b2b33', Grey: '#f2f2f2', Hair_Blond: '#6b3a22', Hair_Brown: '#6b3a22', Brown: '#4a2a18' },
    extras: [{ kind: 'apron', color: '#f2b51c' }, { kind: 'headband', color: '#f2b51c', bow: true }, { kind: 'curls', color: '#6b3a22' }] },
  // Chef Ray: big, white chef jacket and hat, red neckerchief, long black apron, dark trousers, brown beard
  ray: { file: 'Man_Casual_2', height: 1.82, girth: 1.22, colors: { Skin: '#e0a882', Skin_Darker: '#c98f6a', LightBrown: '#f7f4ec', LightBlue: '#2a2a30', Red_Dark: '#2a1d18', White: '#2a1d18', Hair: '#3b2416', Eyebrows: '#3b2416' },
    extras: [{ kind: 'chefHat' }, { kind: 'neckerchief', color: '#d32f2f' }, { kind: 'apron', color: '#2b2b30', long: true }, { kind: 'beard', color: '#3b2416', full: true }] },
  // Nutritionist Mei: purple chef jacket with a white front, navy trousers, navy hair in two buns
  mei: { file: 'Casual', height: 1.58, colors: { Skin: '#f3d2b8', White: '#6d2fa0', Orange: '#1f2340', Grey: '#1a1a1a', Hair_Blond: '#232a5c', Hair_Brown: '#232a5c', Brown: '#1a1a33' },
    extras: [{ kind: 'panel', color: '#f4f1f8' }, { kind: 'bun', color: '#232a5c', double: true }] },
  // Judge Kai: white suit, blue shirt and tie, grey hair and beard, black glasses
  kai: { file: 'Man_Suit', height: 1.8, colors: { Skin: '#efc3a0', Suit: '#f4f4f0', White: '#3266c4', Tie: '#1f3f99', Black: '#3a2418', Hair: '#a3a3a3', Eyebrows: '#7a7a7a' },
    extras: [{ kind: 'glasses', color: '#141414' }, { kind: 'beard', color: '#9a9a9a' }] },
  // diner 1: older lady, orange cardigan, brown trousers, white curly hair
  guest1: { file: 'Casual', height: 1.6, colors: { Skin: '#f0cfb4', White: '#d9661f', Orange: '#6b3f26', Grey: '#3a2a20', Hair_Blond: '#eeeeea', Hair_Brown: '#eeeeea', Brown: '#bdbdbd' },
    extras: [{ kind: 'curls', color: '#f2f2ee' }] },
  // diner 2: blue t-shirt, jeans, white sneakers, big curly hair with a yellow headband
  guest2: { file: 'Casual', height: 1.68, colors: { Skin: '#8d5a3c', White: '#5b8fd6', Orange: '#2e4a7a', Grey: '#f2f2f2', Hair_Blond: '#2a1a12', Hair_Brown: '#2a1a12', Brown: '#1a100a' },
    extras: [{ kind: 'afro', color: '#2a1a12' }, { kind: 'headband', color: '#f2b51c' }] },
}
