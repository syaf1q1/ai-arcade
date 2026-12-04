// Room bounds in metres (+z is south; the front door faces south). No three.js here, so the 2D map can use
// it without loading the 3D engine.
export type RoomKey = 'hall' | 'r1' | 'r2' | 'r3' | 'r4'
export const BOUNDS: Record<RoomKey, { x: [number, number]; z: [number, number]; h: number }> = {
  hall: { x: [-8, 8], z: [-6, 6], h: 6.5 },
  r1: { x: [-10, 6], z: [-20, -6], h: 5.2 },     // gallery
  r2: { x: [-22, -8], z: [-6, 8], h: 5 },        // library
  r3: { x: [8, 22], z: [-6, 6], h: 6.5 },        // greenhouse
  r4: { x: [-8, 2], z: [6, 17], h: 4.2 },        // kitchen
}
