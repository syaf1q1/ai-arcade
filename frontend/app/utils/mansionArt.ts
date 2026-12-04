// Drawn portraits for Midnight Mansion (public/art/mansion/, 384×384 WebP; originals in art-src/mansion/).
// Matched by the suspect's first name from the case, so another case's cast simply has no art.
// Fairness: every suspect has exactly the same four poses, crop and lighting. The game only uses them all
// together (all five or none), and never picks a pose from anything the player has not seen.
export type MansionPose = 'idle' | 'talking' | 'happy' | 'sad'
const DIR = '/art/mansion/'
const CAST = ['clara', 'elias', 'victor', 'mira', 'noah']

export function mansionArtKey(name?: string) {
  const k = (name || '').trim().split(/\s+/)[0]?.toLowerCase() || ''
  return CAST.includes(k) ? k : null
}
export function mansionArt(name: string | undefined, pose: MansionPose = 'idle') {
  const k = mansionArtKey(name)
  return k ? `${DIR}${k}_${pose}.webp` : undefined
}
export const VICTIM_CARD = `${DIR}victim_card.webp`

/** Portrait URLs for every suspect, or null unless all of them have art and all of it loads. */
export async function loadMansionPortraits(suspects: { id: string; name: string }[], pose: MansionPose = 'idle') {
  if (!suspects?.length || !suspects.every((s) => mansionArtKey(s.name))) return null
  const urls = Object.fromEntries(suspects.map((s) => [s.id, mansionArt(s.name, pose)!]))
  const ok = await Promise.all(Object.values(urls).map((u) => new Promise<boolean>((res) => {
    const i = new Image(); i.onload = () => res(true); i.onerror = () => res(false); i.src = u
  })))
  return ok.every(Boolean) ? urls : null
}
