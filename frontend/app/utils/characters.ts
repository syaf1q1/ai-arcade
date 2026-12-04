// Character art direction. Each entry drives the original SVG portrait in CharacterPortrait.vue.
// Purely cosmetic: nothing here says or hints who is guilty (all suspects get equal staging).
export type Hair = 'bob' | 'cap' | 'slick' | 'bun' | 'tousled' | 'toque' | 'ponytail' | 'silver' | 'spiky' | 'professor' | 'beanie' | 'pompadour' | 'hairnet' | 'short'
export type Expr = 'neutral' | 'smile' | 'smirk' | 'stern' | 'worried' | 'grin' | 'think'
export type Extra = 'glasses' | 'round-glasses' | 'pearls' | 'beard' | 'moustache' | 'bowtie' | 'apron' | 'scarf' | 'press'
  | 'neckerchief' | 'clipboard' | 'headset' | 'star' | 'tie' | 'collar' | 'hoodie' | 'tweed' | 'sequins' | 'whistle' | 'leaf'

export interface CharacterSpec {
  name: string
  title: string
  skin: string
  hair: Hair
  hairColor: string
  outfit: string
  outfit2: string
  eyes?: string
  expr: Expr
  extras: Extra[]
  rim: string // rim-light colour
  blurb?: string
}

export const CHARACTERS: Record<string, CharacterSpec> = {
  // Midnight Mansion (keys match the case's suspect IDs)
  s1: { name: 'Clara Vale', title: "Adrian's niece", skin: '#e9c3a6', hair: 'bob', hairColor: '#7a2e1c', outfit: '#3b1f3f', outfit2: '#5c2f61', expr: 'stern', extras: ['pearls', 'collar'], rim: '#d4af67', blurb: 'Precise. Defensive. Knows the estate papers by heart.' },
  s2: { name: 'Elias Reed', title: 'Groundskeeper', skin: '#c99872', hair: 'cap', hairColor: '#3d4a2c', outfit: '#3a4a2a', outfit2: '#56683c', expr: 'neutral', extras: ['beard', 'scarf', 'leaf'], rim: '#8fbf6a', blurb: 'Few words. Muddy boots. Watches the weather.' },
  s3: { name: 'Victor Hale', title: 'Collection curator', skin: '#e3bfa0', hair: 'slick', hairColor: '#1d1b22', outfit: '#1b2333', outfit2: '#2c3a55', expr: 'smirk', extras: ['round-glasses', 'bowtie'], rim: '#568eff', blurb: 'Polished, smooth, answers a question with a question.' },
  s4: { name: 'Mira Stone', title: 'Housekeeper', skin: '#a8714f', hair: 'bun', hairColor: '#2a1a14', outfit: '#2f3b4f', outfit2: '#44546d', expr: 'smile', extras: ['apron'], rim: '#f0b56a', blurb: 'Calm and observant. Hears everything in this house.' },
  s5: { name: 'Noah Finch', title: 'Visiting journalist', skin: '#f0cfb4', hair: 'tousled', hairColor: '#b07a3c', outfit: '#4a3326', outfit2: '#6b4a36', expr: 'think', extras: ['scarf', 'press'], rim: '#36d399', blurb: 'Curious and chatty. Quotes his notebook.' },

  // Fridge Wars crew (keys match backend stages)
  inspecting: { name: 'Inspector Hana', title: 'Pantry inspector', skin: '#efcaa8', hair: 'hairnet', hairColor: '#1a1a1a', outfit: '#e8eef2', outfit2: '#b8c6d0', expr: 'stern', extras: ['glasses', 'clipboard'], rim: '#ffd166', blurb: 'Checks every label. Nothing unknown gets past her.' },
  cooking: { name: 'Chef Ray', title: 'Head chef', skin: '#b07850', hair: 'toque', hairColor: '#ffffff', outfit: '#f4f1ea', outfit2: '#d9d2c3', expr: 'grin', extras: ['neckerchief', 'moustache'], rim: '#ff9d42', blurb: 'Creative, loud, turns leftovers into dinner.' },
  reviewing: { name: 'Nutritionist Mei', title: 'Nutritionist', skin: '#f2d2b6', hair: 'ponytail', hairColor: '#24160f', outfit: '#2f7a58', outfit2: '#3f9b72', expr: 'smile', extras: ['glasses'], rim: '#65d67a', blurb: 'Honest numbers, always labelled as estimates.' },
  judging: { name: 'Judge Kai', title: 'Critic', skin: '#d9a982', hair: 'silver', hairColor: '#c9ccd3', outfit: '#1e1e24', outfit2: '#33333d', expr: 'stern', extras: ['bowtie'], rim: '#ffd166', blurb: 'Strict TV critic. Judges the plate, not the people.' },

  // Quiz Showdown (keys match the scoreboard)
  host: { name: 'Lumi Starr', title: 'Your host', skin: '#d6a07a', hair: 'pompadour', hairColor: '#2b1236', outfit: '#3b1d6e', outfit2: '#a855f7', expr: 'grin', extras: ['headset', 'sequins'], rim: '#22d3ee' },
  rookie: { name: 'Riko', title: 'The Rookie', skin: '#f3d3b5', hair: 'spiky', hairColor: '#22d3ee', outfit: '#1f6f8b', outfit2: '#2aa3c8', expr: 'grin', extras: ['hoodie'], rim: '#22d3ee', blurb: 'Fast fingers, faster guesses.' },
  professor: { name: 'Dr. Vega', title: 'The Professor', skin: '#c79574', hair: 'professor', hairColor: '#d6d6d6', outfit: '#5b4632', outfit2: '#7a5f44', expr: 'think', extras: ['round-glasses', 'tweed', 'tie'], rim: '#facc15', blurb: 'Has read everything. Twice.' },
  joker: { name: 'Jax', title: 'The Joker', skin: '#e6b48f', hair: 'beanie', hairColor: '#facc15', outfit: '#7a1f6e', outfit2: '#c02a9a', expr: 'grin', extras: ['star'], rim: '#a855f7', blurb: 'Here for the laughs. Sometimes right.' },
}

export const STAGE_ORDER = ['inspecting', 'cooking', 'reviewing', 'judging'] as const
