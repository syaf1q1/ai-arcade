// What the quiz page needs from a studio renderer. Both the 3D studio (engine.ts) and the
// 2D cartoon stage (stage2d.ts) implement it, so Game.vue runs the same show on either.
// A renderer holds no rules and never sees an answer key: it only shows what the server already said.
import type { Who } from './cast'

export type PodiumState = 'idle' | 'spotlight' | 'thinking' | 'locked' | 'correct' | 'wrong' | 'timeout' | 'winner'
export type Result = 'correct' | 'wrong' | 'timeout'
export type StageHandlers = {
  intro: (phase: string, who?: Who | 'host') => void
  sound: (cue: any) => void
}

export interface ShowStage {
  on<K extends keyof StageHandlers>(k: K, fn: StageHandlers[K]): void
  init(names: Record<Who, string>): Promise<void>
  playOpening(): Promise<void>
  introduceContestants(): Promise<void>
  skip(): void
  setTalking(who: Who | 'host' | null): void
  setScreen(top: string, mid: string, bottom: string): void
  setPodium(who: Who, o: { score?: number; state?: PodiumState; name?: string }): void
  thinking(on: boolean): void
  press(who: Who): Promise<void>
  reveal(results: Record<Who, Result>, scores: Record<Who, number>, beforeReveal?: () => void): Promise<void>
  resetRound(): void
  final(winners: Who[], scores: Record<Who, number>): Promise<void>
  newShow(names?: Partial<Record<Who, string>>): void
  pause(): void
  resume(): void
  setOptions(o: { quality?: 'low' | 'medium' | 'high'; reducedMotion?: boolean }): void
  dispose(): void
}
