// Names, colours, topic art and predetermined lines for the 3D quiz. No three.js here.
// Nothing in this file knows any answer: lines that depend on a result are only picked after the server's recap.
import { tr } from '~/utils/i18n'
export type Who = 'player' | 'rookie' | 'professor' | 'joker'
export const WHO: Who[] = ['player', 'rookie', 'professor', 'joker']
export const RIVALS: Who[] = ['rookie', 'professor', 'joker']
export const LETTERS = ['A', 'B', 'C', 'D']
/** What this device saw of a finished round (display only; the scores are always the server's). */
export interface RoundRecord { round: number; question: string; answer: string; your_choice: number | null; correct_choice: number; right: boolean; timed_out: boolean; gained?: number }
export const HOST = 'Lumi'
export const NAMES: Record<Exclude<Who, 'player'>, string> = { rookie: 'Riko', professor: 'Dr. Vega', joker: 'Jax' }
export const TITLES: Record<Exclude<Who, 'player'>, string> = { rookie: 'The Rookie', professor: 'The Professor', joker: 'The Joker' }
export const TAGLINES: Record<Who, string> = {
  player: 'Tonight’s challenger — fresh off the street and ready to rumble!',
  rookie: 'Fast fingers, faster guesses — please welcome the Rookie, Riko!',
  professor: 'Has read everything. Twice. The Professor, Dr. Vega!',
  joker: 'Here for the laughs, sometimes even right — the Joker, Jax!',
}
export const COLORS: Record<Who, string> = { player: '#2563eb', rookie: '#22c55e', professor: '#facc15', joker: '#a855f7' }

export const LINES = {
  hostHello: 'Good evening, and welcome to the brightest studio in town!',
  welcome: 'Welcome to Brain Battle LIVE! Tonight, four contestants will compete in five exciting rounds. Only the sharpest mind will take the championship!',
  writing: 'Our quizmaster is writing the question… stand by!',
  round: (n: number, total: number) => n === 1 ? 'Contestants, welcome to round one! You have thirty seconds. Good luck!'
    : n === total ? 'This is it — the final round! Everything is still to play for.' : tr('Here comes round {0}. Thirty seconds on the clock!', [n]),
  tenLeft: 'Ten seconds left!',
  locked: 'All answers are locked. Let’s reveal the correct answer!',
  timeUp: 'Time is up! Let’s see what the judges say.',
  after: (right: number, you: boolean) => right === 4 ? 'A clean sweep — everyone got it!' : right === 0 ? 'Ouch! Nobody got that one.'
    : you ? 'Well played! What an incredible competition!' : 'Tough one! The scoreboard is heating up.',
}
export const QUIPS: Record<Exclude<Who, 'player'>, { right: string; wrong: string; think: string }> = {
  rookie: { right: 'Yes! I knew it! …Mostly.', wrong: 'Aw, man. The next one’s mine!', think: 'Ooh, I know this… I think?' },
  professor: { right: 'Elementary.', wrong: 'Hm. I shall have to revise my notes.', think: 'Let us reason this through.' },
  joker: { right: 'Told you I was a genius!', wrong: 'I was going for style points.', think: 'Eeny, meeny, miny… hmm.' },
}

export interface TopicArt { accent: string; accent2: string; blurb: string; icon: string }
// Inline SVG path data (24×24). Original, simple glyphs.
const ICON = {
  atom: 'M12 10.5a1.5 1.5 0 1 1 0 3 1.5 1.5 0 0 1 0-3ZM12 2c2.2 0 3.6 4.5 3.6 10S14.2 22 12 22s-3.6-4.5-3.6-10S9.8 2 12 2Zm-8.7 5c1.1-1.9 5.7-.9 10.4 1.8s7.8 6.3 6.7 8.2-5.7.9-10.4-1.8S2.2 8.9 3.3 7Zm0 10c-1.1-1.9 2-5.5 6.7-8.2s9.3-3.7 10.4-1.8-2 5.5-6.7 8.2-9.3 3.7-10.4 1.8Z',
  map: 'M3 6l6-3 6 3 6-3v15l-6 3-6-3-6 3V6Zm6-3v15m6-12v15',
  bulb: 'M9 18h6m-5 3h4M12 2a7 7 0 0 0-4 12.7V16h8v-1.3A7 7 0 0 0 12 2Z',
  ball: 'M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20Zm0 5 4 3-1.5 5h-5L8 10l4-3Zm0 0V2m4 8 5-1M8 10 3 9m6.5 6L7 20m7.5-5 2.5 5',
  chip: 'M7 7h10v10H7V7Zm3 3h4v4h-4v-4ZM9 2v5m6-5v5M9 17v5m6-5v5M2 9h5m-5 6h5m10-6h5m-5 6h5',
  star: 'M12 2l3 7 7 .6-5.3 4.6 1.6 7.3L12 17.8 5.7 21.5l1.6-7.3L2 9.6 9 9l3-7Z',
}
export const TOPIC_ART: Record<string, TopicArt> = {
  'Science & Technology': { accent: '#22d3ee', accent2: '#2563eb', icon: ICON.atom, blurb: 'Planets, particles, inventions and the gadgets in your pocket.' },
  'Malaysian Geography': { accent: '#22c55e', accent2: '#facc15', icon: ICON.map, blurb: 'States, rivers, islands and mountains from Perlis to Sabah.' },
  'General Knowledge': { accent: '#facc15', accent2: '#ec4899', icon: ICON.bulb, blurb: 'A bit of everything. Expect the unexpected.' },
  'Sports Basics': { accent: '#ef4444', accent2: '#facc15', icon: ICON.ball, blurb: 'Rules, records and the basics of the games people love.' },
  'Computer Science': { accent: '#a855f7', accent2: '#22d3ee', icon: ICON.chip, blurb: 'Algorithms, bits, bytes and how computers think.' },
}
export const topicArt = (t: string): TopicArt => TOPIC_ART[t] || { accent: '#a855f7', accent2: '#22d3ee', icon: ICON.star, blurb: 'A category from tonight’s quizmaster.' }
