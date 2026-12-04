# AI Arcade — 2D art asset list

Everything the games need, so the art can be built straight into them.
Make **Quiz Showdown first**, then Fridge Wars, then Midnight Mansion.

---

## 1. Rules for every picture

| Rule | Why |
|---|---|
| **One pose per file.** No sheets, no labels, no name tags, no card or frame behind the character | The game cuts nothing out; each file is shown as it is |
| **Transparent background** (PNG with alpha) | So the character stands in front of the stage / kitchen |
| **Same canvas size for every file of the same type** (see the sizes below) | So characters line up and do not jump when the pose changes |
| **Same art style, outline thickness and lighting** for everyone (light from the top-left) | So nobody looks out of place |
| **Same camera angle:** facing the viewer, slight 3/4 turn, eye level | So poses can swap without a jump |
| **Same position on the canvas in every pose** (feet / shoulders in the same place) | Only the body and face should change between poses |
| **No text, logos or numbers** in any picture | The game draws names, scores and timers itself |
| **Original designs** — not copied from existing games or real people | Copyright |

### Sizes

| Type | Canvas | Framing |
|---|---|---|
| **Full body** (Quiz, Fridge Wars) | **1024 × 1536 px** | Whole body, feet touching a line about 40 px above the bottom, top of the head about 120 px below the top for the tallest character. Shorter characters keep the same feet line |
| **Portrait** (Midnight Mansion) | **768 × 768 px** | Head and shoulders, face centred, eyes at about 40 % from the top, the same crop for everyone |
| **Background** | **1920 × 1080 px** (PNG or JPG, no transparency needed) | No characters, no text, no UI |

### Tip for keeping characters consistent in an AI image tool
Make the **idle** pose first. Then use that idle image as the reference for every other pose of the same
character, and change only the expression and arms.

Example prompt to adapt:
> Single cartoon character, full body, front 3/4 view, eye level, [description], [pose], glossy mobile-game
> cartoon style, clean dark outline, soft light from top-left, transparent background, no text, no frame,
> centred on a 1024×1536 canvas, feet near the bottom edge.

---

## 2. Quiz Showdown (do this first)

Folder: `frontend/public/art/quiz/`

### Background
| File | Status |
|---|---|
| `stage.png` | **Done** — the stage with 4 coloured podiums (blue, yellow, red, green) and a host podium in the middle. Just export it at 1920 × 1080 and save it with this name |

Optional: `stage_final.png` — the same stage with gold lighting and confetti, for the winner screen.

### Characters (full body, 1024 × 1536)

**Please confirm these designs** (taken from your latest avatar sheet):

| Character | Look |
|---|---|
| **You** (`you`) | Young man, brown hair, white cap with a small gold crown, black hoodie, blue headphones around the neck |
| **Riko** (`riko`) — the Rookie | Young, energetic, red cap backwards, red hoodie with a lightning bolt |
| **Dr. Vega** (`vega`) — the Professor | Black man, short beard, black glasses, blue suit, gold tie, small atom pin |
| **Jax** (`jax`) — the Joker | Curly brown hair, green varsity jacket with a "J", headphones, playful |
| **Lumi** (`lumi`) — the host | Blonde hair in a bun, black glasses, purple suit, holds a microphone |

### Poses

The contestants stand behind a podium, so the **legs are hidden** in the game, but please still draw the full body
(it is used on the results screen).

| Pose | Files | When it shows |
|---|---|---|
| `idle` | `you_idle.png`, `riko_idle.png`, `vega_idle.png`, `jax_idle.png`, `lumi_idle.png` | Waiting |
| `talking` | `…_talking.png` (5 files) | Introductions, host lines |
| `thinking` | `you_thinking.png`, `riko_thinking.png`, `vega_thinking.png`, `jax_thinking.png` | While the 30-second clock runs (hand on chin, looking up) |
| `happy` | `…_happy.png` (5 files) | Correct answer, winning |
| `sad` | `…_sad.png` (5 files) | Wrong answer or time up |
| `presenting` | `lumi_presenting.png` | Lumi opening her arm toward the contestants / the screen |

**Total: 25 files** (4 contestants × 5 poses + Lumi × 5 poses).

---

## 3. Fridge Wars

Folder: `frontend/public/art/fridge/`

### Background
| File | Status |
|---|---|
| `kitchen.png` | **Done** — the bright kitchen with the fridge on the left, two islands and the front counter. Export at 1920 × 1080 |

Optional: `kitchen_judge.png` — a small judging table with a white tablecloth on the right side, for the tasting scene.

### Characters (full body, 1024 × 1536)

| Character | Look |
|---|---|
| **Waiter** (`waiter`) | Brown hair, white shirt, black vest, red bow tie, dark trousers |
| **Hana** (`hana`) — order taker / chef contestant | Curly brown hair, yellow headband with bow, white chef jacket with yellow trim, **yellow apron** |
| **Ray** (`ray`) — head chef | Big friendly beard, **tall white chef hat**, white chef jacket, red neckerchief, **dark apron** |
| **Mei** (`mei`) — safety checker / chef contestant | Navy hair in two buns with purple ribbons, purple chef jacket |
| **Kai** (`kai`) — food judge | Grey hair and beard, black glasses, white suit, blue tie, **holds a clipboard** |
| **Diner 1** (`diner1`) | **Older woman, short curly white hair, orange cardigan, no glasses** |
| **Diner 2** (`diner2`) | Young woman, big curly dark hair, yellow headband, blue top, gold hoop earrings |

### Poses

| Pose | Who | Files |
|---|---|---|
| `idle` | everyone | `waiter_idle.png`, `hana_idle.png`, `ray_idle.png`, `mei_idle.png`, `kai_idle.png`, `diner1_idle.png`, `diner2_idle.png` |
| `talking` | everyone | `…_talking.png` (7 files) |
| `happy` | everyone | `…_happy.png` (7 files) |
| `sad` | everyone | `…_sad.png` (7 files) |
| `walk1`, `walk2` | waiter | `waiter_walk1.png`, `waiter_walk2.png` — two steps of a walk, side view, **both hands holding a covered silver plate (cloche)** in front |
| `carry` | waiter | `waiter_carry.png` — standing, holding an **empty white bowl** forward with both hands (the game draws the food in it) |
| `writing` | Hana | `hana_writing.png` — writing on a small notepad |
| `cooking` | Ray | `ray_cooking.png` — stirring a pan |
| `checking` | Mei | `mei_checking.png` — looking at a tablet, focused |
| `tasting` | Kai | `kai_tasting.png` — fork raised to the mouth, eyes closed |

**Total: 34 files.**

### Optional (later)
Ingredient icons, 256 × 256 each, transparent, one per ingredient in the game. I can send the list of ingredient
names when you get there.

---

## 4. Midnight Mansion (portraits only)

The mansion **stays 3D**. The 2D art is used for the **portraits**: the suspect cards, the interrogation panel and the
accusation screen.

Folder: `frontend/public/art/mansion/`

### Fairness rules (important)

- **All five suspects must get exactly the same poses, the same size, crop and lighting.**
- No pose may look guiltier than another suspect's same pose (no smirking, shifty eyes or hidden objects for just one
  person).
- Nobody holds anything that could look like evidence or a weapon (no magnifying glass, key, letter, glove, knife,
  candlestick, poker, etc.).
- These are the story roles the game's case uses, so the clothes should fit them:

| Character | Role in the case | Look |
|---|---|---|
| **Clara Vale** (`clara`) | Adrian's niece | Elegant guest: brown hair in an updo, burgundy jacket, cream blouse with a small bow. **No detective equipment** |
| **Elias Reed** (`elias`) | Groundskeeper | Green flat cap, grey beard, olive-green work shirt, brown vest or dungarees |
| **Victor Hale** (`victor`) | Collection curator | Distinguished older man, grey hair, grey goatee, dark three-piece suit |
| **Mira Stone** (`mira`) | Housekeeper | Brown hair, navy housekeeper uniform, white apron, small white cap |
| **Noah Finch** (`noah`) | Visiting journalist | Young man, curly brown hair, round glasses, sweater vest, headphones around the neck |

### Poses (portrait, 768 × 768)

| Pose | Files |
|---|---|
| `idle` | `clara_idle.png`, `elias_idle.png`, `victor_idle.png`, `mira_idle.png`, `noah_idle.png` |
| `talking` | `…_talking.png` (5 files) |
| `happy` | `…_happy.png` (5 files) |
| `sad` | `…_sad.png` (5 files) |

### The victim

| File | What |
|---|---|
| `victim_card.png` | 768 × 768 — the dark "?" silhouette card from your latest sheet is good (no text on it) |

**Total: 21 files.**

### Backgrounds
**Not needed while the mansion stays 3D.** If you make them later (for a loading screen or a future 2D version),
they must have **no clue-like details**: no letters, gloves, keys, handprints, spills, broken cups, open drawers,
documents or detective tools. Real clues come from the server's case and are added by the game.

---

## 5. Checklist

- [x] Quiz: `stage.png` + 25 character files — received and built in (originals in `frontend/art-src/quiz/`, game copies as WebP in `frontend/public/art/quiz/`)
- [x] Fridge Wars: `kitchen.png` + 35 character files — received and built in (see ASSET_MANIFEST §4 for the draft poses that were re-framed or not used)
- [x] Mansion: 20 suspect portraits + `victim_card.png` — received and built in (originals in `frontend/art-src/mansion/`, WebP in `frontend/public/art/mansion/`)
- [ ] Every character file is a transparent PNG, one pose, no text, same canvas size as the others
- [x] Quiz designs confirmed (You, Riko, Dr. Vega, Jax, Lumi)

When a folder is ready, tell me and I will build it in. Missing files are fine: the game keeps the current 3D
character for anyone whose pictures are not there yet.
