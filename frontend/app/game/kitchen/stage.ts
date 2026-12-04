// What the Fridge Wars page needs from a restaurant renderer. Both the 3D restaurant (engine.ts) and the
// 2D cartoon kitchen (stage2d.ts) implement it, so Game.vue runs the same server-driven order on either.
// A renderer holds no rules: it shows what the server said and reports clicks.
import type { Category } from './catalog'

export type KitchenActor = 'hana' | 'ray' | 'mei' | 'safety'
export type KitchenHandlers = {
  pick: (id: string, from?: any) => void
  unpick: (id: string) => void
  give: () => void
  hover: (label: string | null) => void
  intro: (phase: 'outside' | 'inside' | 'welcome' | 'bowl' | 'done') => void
  sound: (cue: any) => void
  done: (what: 'collect' | 'tasting' | 'reveal') => void
}

export interface KitchenView {
  on<K extends keyof KitchenHandlers>(k: K, fn: KitchenHandlers[K]): void
  init(): Promise<void>
  playIntro(): Promise<void>
  skipIntro(): void
  setInteractive(on: boolean): void
  setCategory(cat: Category): void
  setBowl(list: string[], from?: any, instant?: boolean): void
  setTalking(who: string | null): void
  collect(): Promise<void>
  atPass(): void
  focus(actor: KitchenActor): void
  judging(): void
  redo(): Promise<void>
  reveal(title: string, ingredients: string[]): Promise<void>
  tasting(passed: boolean): Promise<void>
  refused(): Promise<void>
  newOrder(): void
  pause(): void
  resume(): void
  setOptions(o: { quality?: 'low' | 'high'; reducedMotion?: boolean }): void
  dispose(): void
}
