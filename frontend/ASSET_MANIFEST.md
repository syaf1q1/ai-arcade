# AI Arcade — After Hours · art and audio manifest

What the redesign ships with today, and what a prerendered 3D art pass would replace.
Nothing below is a URL to an existing file: **every "planned" asset does not exist yet.**
The game is fully playable without any of them.

## 1. Shipped now (original, drawn in code, no licences needed)

| Asset | Where it lives | Notes |
|---|---|---|
| 13 character portraits (5 suspects, 4 crew, host, 3 rivals) | `app/components/CharacterPortrait.vue` + `app/utils/characters.ts` | Parameterised SVG: key light, rim light, idle/talking/thinking/happy/sad states. All suspects get equal staging, so nothing hints at the culprit. |
| Lobby key art (mansion, kitchen studio, TV stage) | `app/components/SceneArt.vue` | 16:9 SVG, also used on the leaderboard banners and behind the login card. |
| Mystery room scenes (gallery, library, greenhouse, kitchen) | `app/components/SceneArt.vue` | Deliberately show **no weapon and no suspect**, so the art never gives the answer away. |
| 20+ ingredient illustrations | `app/components/IngredientIcon.vue` | Matched by name; custom typed ingredients get a labelled jar. |
| Plated dish, evidence cards, podiums, LED wall | inside the game pages / components | CSS + SVG. |
| World backdrops + particles (rain, embers/steam, stage glints, dust) | `app/components/CinematicBackground.vue` | Canvas 2D. Runs only on "HI" quality with motion allowed; stops while the tab is hidden. |
| Sound effects + ambience | `app/composables/useSfx.ts` | Effects synthesised with the Web Audio API. **Muted by default.** Every cue is also shown on screen. |
| Background music | `public/audio/music/{arcade_menu,midnight_mansion,fridge_wars,quiz_showdown}_bgm.ogg`, played by `app/utils/musicLoop.ts` | Supplied by the project owner (AI_Arcade_Music_Pack and Retro Audio Pack). Gapless Web Audio loops, balanced to the same loudness. Only one place plays at a time: the lobby plays `arcade_menu_bgm`; a 2D/3D game takes the music over (`useSfx().claimMusic`) and plays its own track through its engine; a classic board plays its game's track. The **Music** switch turns off all background sound (music and the game's ambience / audience bed); the **Sound** switch turns off everything. If a file fails to load (e.g. OGG on old Safari) the game just stays silent. |
| 3D cast looks | `app/game/avatars.ts` (`Extra` add-ons), `app/game/kitchen/models.ts`, `app/game/quiz/avatars.ts` | The CC0 rigged models are recoloured and given add-ons (chef hat, glasses, beards, caps, headphones, buns, aprons, bow tie…) sized from each model's own face and body, so the 3D Fridge Wars and Quiz Showdown cast match their 2D art. The suit model's pistol is hidden. |
| How to play guide | `app/components/HowToPlay.vue`, `app/composables/useHowTo.ts` | Text only. Opens on a player's first visit to each game (remembered in localStorage `aa-howto-seen`); reopened from **?** buttons, pause menus and classic boards. |
| Favicon and home-screen icon (AI Arcade cabinet logo) | `public/favicon.ico` (16–64 px), `public/icon-192.png`, `public/apple-touch-icon.png`; source `art-src/brand/ai-arcade-logo-512.png` | Supplied by the project owner. Linked in `nuxt.config.ts` (`app.head.link`). The Player build icon (`player/icon.ico`, `player/icon.png`: installer, shortcuts, taskbar, Linux AppImage) is made from the same file by `player/make_icon.py`. |
| Fonts: Space Grotesk, Inter, JetBrains Mono | npm `@fontsource-variable/*` (bundled, SIL OFL) | No external font CDN. |

## 2. Planned prerendered art (does not exist yet)

When these are made, put them in `public/art/` as AVIF with a WebP fallback, and swap them in
where the "Replaces" column says. Keep the SVG as the fallback for low quality and failed loads.

| File (planned) | Size | Visual direction | Replaces |
|---|---|---|---|
| `art/lobby/mansion.avif` | 1600×900 | Gothic manor at midnight, rain, one lit tower window, gold rim light, blue fog | `SceneArt kind="mansion"` |
| `art/lobby/kitchen.avif` | 1600×900 | TV cooking studio, warm pendant lamps, steel fridge, wooden counter, steam | `SceneArt kind="kitchen"` |
| `art/lobby/stage.avif` | 1600×900 | Game-show stage, purple/cyan LED wall, three lit podiums, spotlights | `SceneArt kind="stage"` |
| `art/mystery/room-{gallery,library,greenhouse,kitchen}.avif` | 1600×700 | Empty rooms, moody, **no weapons or people visible** | room scenes |
| `art/mystery/suspect-s1…s5.avif` | 512×600, transparent | Bust portraits, three-quarter view, same lighting rig for all five | `CharacterPortrait` s1–s5 |
| `art/kitchen/crew-{hana,ray,mei,kai}.avif` | 512×600, transparent | Studio crew in uniform, idle + working poses (2 frames each) | crew portraits |
| `art/quiz/{host,rookie,professor,joker}.avif` | 512×600, transparent | Stylised TV personalities, neon rim light | quiz portraits |
| `art/kitchen/ingredients/*.avif` | 256×256, transparent | Soft 3D clay style, one per pantry item | `IngredientIcon` |
| `art/kitchen/plate.avif` | 800×480, transparent | Generic plated dish (not a specific recipe) | plate SVG |
| `audio/ambient-{mystery,kitchen,quiz,lobby}.ogg` | 60–90 s loops, -18 LUFS | Licensed or original only | synthesised ambience |

## 3. Midnight Mansion 3D (Three.js)

The mystery is now a first-person 3D game (`app/game/mansion/*`, `app/components/mansion/*`). Three.js
loads lazily, only on the mystery page and only when WebGL works. Otherwise the classic board
(`MysteryBoard.vue`) is used, and players can switch between the two at any time.

**Honest status: every 3D asset is a procedural placeholder.** The rooms, furniture and people are built
from primitives (boxes, lathes, spheres) with PBR materials and textures painted on canvases at start-up.
It is atmospheric and fully playable, but it is **not** production-quality art and should not be presented
as realistic. The characters in particular are simple stylised mannequins with idle breathing, blinking,
head tracking and a mouth flap. They have no facial rig, no skinned animation and no lip-sync.

### Drawn suspect portraits (2D)

The 3D mansion stays as it is. The 2D art is used for the suspect faces.

- **Art:** supplied by the project owner (AI-generated originals, 21 files), following `ART_ASSET_LIST.md`.
  - **Originals:** in `frontend/art-src/mansion/` (PNG, 768×768).
  - **Shipped copies:** in `public/art/mansion/` (WebP, 384×384, about 0.5 MB in total).
  - **Fixed set (replaces the first 20 portraits):** every suspect is drawn at the same size with room around them, the talking hand stays inside the frame, and Clara's and Mira's sad poses now have brown eyes like their other poses. Because the new drawings sit low in the frame, the export crops **the same square for all 20** (680×680 from the bottom centre, then 384×384), so the faces read at small sizes. `victim_card` is unchanged.
  - **Files:** `clara|elias|victor|mira|noah` × `idle|talking|happy|sad`, plus `victim_card`.
- **Where they show:**
  - The notebook's suspect list, and the victim card on the notebook's victim page.
  - The interrogation bar. The talking pose is used while an answer streams in.
  - The accusation screens.
  - The ending, where the caught culprit uses the sad pose. This only happens after the server's verdict.
  - The classic board, through `CharacterPortrait.vue`.
- **Code:** `app/utils/mansionArt.ts`. Suspects are matched by the case's first names.
- **Fairness:**
  - The portraits are used all five or none. If any picture fails to load, the 3D game keeps its rendered snapshots.
  - Every suspect has the same poses, crop and lighting, and nobody holds an object.
  - A pose never comes from anything the player has not been told.

### Shipped now (original, generated in code)

| Asset | Where | Notes |
|---|---|---|
| Manor exterior, hall, gallery, library, greenhouse, kitchen | `game/mansion/layout.ts` | Procedural geometry, collision boxes, doors, windows with an animated storm texture |
| Furniture and props (≈45 builders) | `game/mansion/props.ts` | Bookshelves use instancing. The poker, candlestick and letter-opener area are ordinary decor, identical in treatment |
| Materials: wood, marble, damask, brick, terracotta, stone, brass… | `game/mansion/materials.ts` | Canvas-painted colour + roughness maps, no downloaded textures |
| 5 suspects + victim (fallback) | `game/mansion/humans.ts` | Procedural mannequins, used only if the rigged models below fail to load |
| Close-up evidence models (pendulum, pocket watch, recorder, card, key, monitor) | `game/mansion/evidence.ts` | Chosen from words in text the server has **already returned**, never from a hidden object→clue table |
| Soundscape: rain, thunder, footsteps, doors, clock, fire, music | `game/mansion/audio.ts` | Web Audio synthesis; separate music / ambience / effects volumes; silent until sound is turned on |

### Rigged people (downloaded, CC0)

Quaternius "Ultimate Modular Women" (April 2022) and "Ultimate Modular Men" (Feb 2022), CC0 1.0
(`public/models/people/License_Women.txt`, `License_Men.txt`). Loaded by `app/game/avatars.ts`, recoloured to each
suspect's existing palette (`PEOPLE` in `app/game/mansion/engine.ts`):

| Character | File | Size |
|---|---|---|
| Clara Vale | `Formal.gltf` (women) | 3.1 MB |
| Elias Reed | `Man_Farmer.gltf` | 3.0 MB |
| Victor Hale | `Man_Suit.gltf` | 3.3 MB |
| Mira Stone | `Casual.gltf` (women) | 3.1 MB |
| Noah Finch | `Man_Casual_2.gltf` | 3.1 MB |
| Victim (face down, still, non-graphic) | `Man_Suit.gltf` | shared |

Fairness: all five suspects switch to models together or not at all, all play the same idle clip under the same
light, and the suspect portraits are rendered from these models. Faces are simple and there is no lip-sync (only a
small head movement while a suspect is speaking, the same for everyone). The page waits up to 15 s for the models
before showing the house; after that they swap in when ready.

### Planned production assets (do not exist yet)

Drop GLB files into `public/mansion/models/` and map them in `public/mansion/models.json`
(`{"<object or suspect id>": "/mansion/models/<file>.glb"}`, shipped as `{}`). The engine scales each model
into the footprint of the placeholder it replaces and keeps the placeholder if loading fails.
**Name files after what they show (`grandfather-clock.glb`), never after their role in the solution.**

| Planned file | Replaces | Notes |
|---|---|---|
| `exterior.glb`, `hall.glb`, `gallery.glb`, `library.glb`, `greenhouse.glb`, `kitchen.glb` | room shells | Needs a loader path for whole rooms (today only objects/people are swappable) and baked lightmaps |
| Custom suspect models | Quaternius stock models | Unique faces, blink/viseme blend shapes, the same animation set for all |
| `grandfather-clock.glb`, `display-cabinet.glb`, `velvet-curtain.glb`, `reading-desk.glb`, `fireplace.glb`, `camera-monitor.glb`, `access-printer.glb`, `tea-tray.glb`, `key-board.glb`, `potting-bench.glb`, `orchid-shelf.glb`, `marble-bust.glb`, `family-portrait.glb`, … | interactive props | Keyed by object id in `models.json` |
| `audio/mansion-score.ogg`, `audio/rain-loop.ogg`, `audio/fire-loop.ogg` | synthesised audio | Licensed or original only |

**Not built:** TTS voices and lip-sync. A TTS service would need a server-side proxy so no key reaches the browser.

### Performance & accessibility

Low / medium / high graphics (pixel ratio, shadow-map size and update rate, rain density, dust). The render
loop pauses while the tab is hidden, and everything (geometry, materials, textures, context) is disposed when
the page is left. Reduced motion removes the camera flights, head-bob, flicker and lightning flashes.
A Nearby list, the map (fast travel), keyboard shortcuts, touch controls and subtitles mean the mouse and
sound are never required.

## 4. Fridge Wars 3D restaurant (Three.js)

Fridge Wars is now a fixed-camera 3D restaurant (`app/game/kitchen/*`, `app/components/kitchen/*`). Three.js loads lazily,
only on the kitchen page and only when WebGL works. Otherwise the classic board (`KitchenBoard.vue`) is used, and players
can switch from the pause menu or back from the board at any time.

**Honest status: every 3D asset is a procedural placeholder.** The restaurant, food and people are built from primitives
with PBR materials and canvas-painted textures. The crew reuse the stylised mannequin rig from the mansion
(`game/mansion/humans.ts`): breathing, blinking, head tracking, a mouth flap and simple arm/nod poses. They have **no
facial rig, no skinned animation, no hand/finger animation and no lip-sync**. Chopping, stirring and tasting are arm
swings, not mocap. It is bright and playable, but it is not production-quality character art.

### 2D cartoon kitchen (default view)

The default view is now a flat cartoon kitchen. It is plain DOM and CSS with no WebGL. The 3D restaurant is
still in the pause menu ("Restaurant → 3D restaurant"), and so is the classic board.

- **Art:** supplied by the project owner (AI-generated, 36 files), following `ART_ASSET_LIST.md`.
  - **Originals:** in `frontend/art-src/fridge/` (PNG), together with the pack's own README and manifest.
  - **Shipped copies:** in `public/art/fridge/` (WebP), about 2.2 MB in total. Characters are 512×768 and the kitchen is 1920×1080.
  - **Kitchen V3 pack (Dec 2026):** a new kitchen with open floor (`kitchen.png`), the two counters as their own transparent pictures (`stove-island.png` 560×300 with the wok and pot, `sink-counter.png` 300×200), a new `ray_cooking.png` without a wok, and 33 ingredient icons (`art-src/fridge/ingredients/`, 256×256; shipped at 128×128). The pack's placement file is kept as `placement_v3.json`. Its `preview.png`, raw generations and `.ora` layers were not taken.
- **Where everyone is:**
  - Inspector Hana stands behind the sink counter (the pass).
  - Chef Ray and Nutritionist Mei stand behind the stove island; Ray's cooking hand rests on the island's wok.
  - **Three layers:** the kitchen picture, then the people, then the sink counter and the stove island (`COUNTERS` in `stage2d.ts`) drawn on top, so they hide the lower bodies. `ray_cooking` has a gap where its old wok was cut out; the island's wok always covers it.
  - **Anchoring:** every person has one box anchored at the feet (bottom centre, `SLOT` in `stage2d.ts`). All poses are stacked in that box at their natural aspect ratio and cross-fade, so a pose change never moves or resizes anyone.
  - The waiter walks on the floor.
  - Judge Kai sits at a separate "Judge's table" panel.
  - The diners appear beside the verdict card: happy when the dish is served, sad when it is refused.
- **Bowl and plate:** drawn in CSS and filled with one ingredient icon per item in the real ingredient list (`iconOf` in `catalog.ts`); a typed special order shows the plain jar (`unknown`). The bowl waits on the island's free left end, goes to Hana at the sink, and the dish is served on the front of the island. The ingredient buttons use the same icons.
- **Served dish:** six finished-dish pictures supplied by the project owner (`art-src/fridge/dishes/`, 1254×1254; shipped as 512×512 WebP). `dishOf` in `catalog.ts` picks one from the recipe's carb: noodles → `fish-rice-noodles`, pasta → `mushroom-pasta`, rice → `beef-rice-bowl` (with beef) or `fried-rice`, potato or bread → `chicken-potato-plate`. With no carb it follows the main protein (chicken, beef, fish, shrimp), else `tofu-stir-fry`. The picture is an illustration, not the exact recipe.
- **Code:** `app/game/kitchen/stage2d.ts` and `stage2d.css`. It implements the `KitchenView` interface (`app/game/kitchen/stage.ts`) shared with the 3D engine, so `Game.vue` runs the same server-driven order on both. The measured positions are in `SLOT` and the spots at the top of `stage2d.ts`.
- **Honest limits of this art pack.** The pack's README says some poses are drafts; I checked each one:
  - **Fixed set (11 replacement files):** `hana_writing`, `mei_checking`, `ray_cooking`, all five `kai_*`, `waiter_carry` and both walk frames were redrawn as full-body pictures on the feet line.
    - `hana_writing` and `mei_checking` match their idle poses and are shipped as they are.
    - `ray_cooking` was replaced again by the V3 pack's version (wok removed; the island holds the wok).
  - **Kai:** now full body, with grey hair and beard, a white suit, a blue tie and a clipboard, as the spec asks. He still works at the judge's table panel (the optional `kitchen_judge.png` was not made), where the table covers his legs.
  - **`waiter_carry`:** now used. When the waiter takes the bowl he switches to this pose; the CSS bowl hides and its food pile is drawn into the bowl he holds (`CARRY_BOWL` in `stage2d.ts`).
  - **`waiter_walk1` / `walk2`:** used only when he brings out the covered plate. The two frames are close but not a perfectly matched cycle.
  - **Edges:** the redrawn work poses and walk frames were upscaled from lower-resolution art, so their edges are a little soft (less than before).
- **Fallback:** if any picture fails to load, the page uses the 3D restaurant instead, or the classic board when there is no WebGL.
- **Tested:**
  - The stage alone, on a test page:
    - The order flow: intro, collect, each crew stage, the safety scan, judging, redo, served with the close-up and tasting, and refused.
    - Phone portrait.
    - About 144 fps on this machine.
  - `nuxi build` passes.
- **Not yet tested:** a full logged-in order in the real app.

### Shipped now (original, generated in code)

| Asset | Where | Notes |
|---|---|---|
| Street front with neon sign, dining room, counter, service window, kitchen, judging table | `game/kitchen/engine.ts` | Primitives + canvas textures (tiles, wood grain, menu boards, sign) |
| 32 ingredient models | `game/kitchen/food.ts` | One builder per catalog id in `catalog.ts`; every id is accepted by `kitchen/rules.py` as-is. Special orders show a labelled jar |
| Dish models: fried rice, noodles, pasta, soup, salad, grill, sandwich, stir-fry, eggs, plus a generic plate | `game/kitchen/food.ts` (`dishModel`) | Chosen from words in the **served** recipe's title and ingredient list; toppings are drawn from that list. Labelled in the UI as an illustration, not a photo |
| Waiter, Inspector Hana, Chef Ray, Nutritionist Mei, Judge Kai, two diners | `engine.ts` (`LOOKS`) on `humans.ts` | Props: chef hat, clipboard, tablet, fork, cloche |
| Steam, sizzle, safety-scan bar | `engine.ts` | Point sprites; frozen under reduced motion |
| Soundscape: dining murmur, kitchen hum, sizzle, chop, boil, drop, footsteps, plate, bell, suspense, reveal, victory | `game/kitchen/audio.ts` | Web Audio synthesis; separate music / ambience / effects volumes; silent until sound is turned on |

### Planned production assets (do not exist yet)

The kitchen now loads the rigged people below; rooms, food and dishes are still procedural. Wish list, not files:

| Planned file | Replaces | Notes |
|---|---|---|
| `kitchen/models/restaurant.glb`, `kitchen.glb`, `storefront.glb` | procedural room shells | Baked lightmaps, same scale (1 unit = 1 m) |
| Custom crew models | Quaternius stock models | Unique faces, carry, chop, stir, write and taste clips + viseme blend shapes |
| `kitchen/models/ingredients/<catalog id>.glb` | `food.ts` builders | One per id in `catalog.ts`, named exactly after the id |
| `kitchen/models/dishes/<kind>.glb` | `dishModel` bases | One per `DishKind`; toppings still come from the recipe |
| `audio/kitchen-music.ogg`, `audio/restaurant-ambience.ogg` | synthesised loops | Licensed or original only |

### Rigged crew models (downloaded, CC0)

The crew and guests reuse the five Quaternius "Ultimate Modular Women" files in `public/models/people/`
(see section 5; no extra download). `app/game/avatars.ts` loads each file once, clones it per character and
recolours it; `MODELS` in `app/game/kitchen/engine.ts` maps the cast:

| Character | File | Look (recoloured in code) | Animation |
|---|---|---|---|
| Waiter | `Suit.gltf` | black suit, dark hair | Idle, Walk, Wave (welcome), arms held forward while carrying (legs keep walking) |
| Hana (order taker) | `Casual.gltf` | teal top, clipboard in hand | Idle, Interact loop while writing |
| Ray (chef) | `Adventurer.gltf` | chef whites, chef hat added in code | Interact loop while cooking, flinch on a refused order |
| Mei (safety) | `Formal.gltf` | green dress | Idle, Idle_Neutral + head tilt while checking |
| Kai (judge) | `Suit.gltf` | brown suit, fork in hand | reach while tasting, head nod / shake |
| Two diners | `Punk.gltf`, `Casual.gltf` | red / indigo | Idle |

If a file fails to load, that person stays a procedural mannequin. Limits: every model is from a women-only pack,
faces are simple and there is no lip-sync; carrying uses a held reach pose, not a dedicated carry clip.

### What the 3D scene will never do

- Show an ingredient in the bowl that is not in the list being submitted, or a plate for a dish the server did not serve.
- Start the waiter's pickup before the server has accepted the order (on failure the bowl stays on the counter, editable).
- Invent progress: each crew shot follows the job's real `status`; a redo is shown only when the server's `attempt` goes up.
- Compute or alter a score: the number revealed is `dish.verdict.score` from the server.

### Performance & accessibility

Low / high graphics (pixel ratio, shadows). The render loop pauses while the tab is hidden and while the pause menu is
open, and everything is disposed when the page is left. Reduced motion skips the opening flight, shortens every camera
move and stops particles. All 3D actions have on-screen buttons (category tabs, ingredient buttons, bowl list with
remove buttons, special order field, give button), so mouse, drag and sound are never required. Touch works with tap
and drag.

## 5. Quiz Showdown 3D studio (Three.js)

Code: `app/game/quiz/engine.ts` (scene, cameras, podiums, cinematics), `app/game/quiz/audio.ts` (synth sound),
`app/game/quiz/cast.ts` (names, colours, topic art, predetermined host lines), `app/components/quiz/*.vue` (HUD,
lobby, countdown, results, pause). The classic board (`app/components/QuizBoard.vue`) is the fallback without WebGL
and can be chosen in the pause menu.

### 2D cartoon stage (default view)

The default view is now a flat cartoon stage. It is plain DOM and CSS with no WebGL, so it is light and smooth. The
3D studio below is still available from the pause menu ("Studio → 3D studio"). The classic board is still there too.

- **Art:** supplied by the project owner (AI-generated originals, 26 files), following `ART_ASSET_LIST.md`.
  - **Originals:** in `frontend/art-src/quiz/` (PNG). Characters are 1024×1536, transparent, with the feet on the same line. The stage is 1920×1080.
  - **Shipped copies:** in `public/art/quiz/` (WebP), about 1.5 MB in total instead of about 17 MB. Characters are 512×768 and the stage is 1920×1080.
  - **Re-export:** if the art changes, export the PNGs to WebP again at the same sizes.
- **Cast and poses:**
  - You = `you_*`, Riko = `riko_*`, Dr. Vega = `vega_*`, Jax = `jax_*`, each with idle / talking / thinking / happy / sad.
  - Lumi = `lumi_*`, with idle / talking / presenting / happy / sad.
  - Each contestant stands at the podium that matches their outfit: You blue, Dr. Vega yellow, Riko red, Jax green.
- **Code:** `app/game/quiz/stage2d.ts` and `stage2d.css`. It implements the same `ShowStage` interface (`app/game/quiz/stage.ts`) as the 3D engine, so `Game.vue` runs the same server-driven show on both.
  - **Podiums:** they are painted into the background. Each character layer is clipped at its podium's top edge, with a rounded notch so the red button stays in front. The measured positions are in `SLOT` in `stage2d.ts`.
  - **Pose changes:**
    - Everyone thinks while the clock runs.
    - After the server's recap, each contestant shows happy or sad, with green, red or amber lights.
    - Lumi uses talking or presenting during her lines and the intros.
    - On the final screen, everyone who shares the top score gets the gold winner light. Confetti only appears when the player is a winner.
  - **Motion:** only transform and opacity are animated. Animations stop while paused and are turned off by reduced motion.
- **Fallback:** if any picture fails to load, the page uses the 3D studio instead, or the classic board when there is no WebGL.
- **Fairness is unchanged:**
  - The stage only shows what the server has sent.
  - Rivals keep the same thinking pose until the recap, so a pose never hints at an answer.
- **Tested:**
  - The stage alone, on a test page: intro, thinking, reveal, a tie at the final, phone portrait, and about 120 fps on this machine.
  - `nuxi build` passes.
- **Not yet tested:** a full logged-in game in the real app.

### Shipped now (original, generated in code)

- Studio: clearcoat stage disc with neon rings, animated LED back wall (slow bands, no strobe), 3D question screen,
  lighting truss with four moving spotlights and beam cones, instanced audience on side benches, trophy on a pedestal,
  exterior with a QUIZ SHOWDOWN sign for the opening.
- Contestants and host: **rigged, animated models (downloaded, CC0)** from Quaternius "Ultimate Modular Women"
  (April 2022), files in `public/models/people/` with the pack's licence (`License_Women.txt`, CC0 1.0), shared with Fridge Wars and the mansion. Loaded by
  `app/game/avatars.ts` (cast colours in `app/game/quiz/avatars.ts`), recoloured per character in code:

  | File | Size | Character | Clips used |
  |---|---|---|---|
  | `Casual.gltf` | 3.1 MB | You (blue) | Idle, Idle_Neutral (thinking), Interact (press), Wave (cheer), HitRecieve (wrong) |
  | `Adventurer.gltf` | 3.2 MB | Riko, the Rookie (green) | same |
  | `Formal.gltf` | 3.1 MB | Dr. Vega, the Professor (blue dress, grey hair, gold glasses added in code) | same |
  | `Punk.gltf` | 3.1 MB | Jax, the Joker (purple/pink) | same, HitRecieve_2 for shrug |
  | `Suit.gltf` | 3.1 MB | Lumi, the host (navy suit; the microphone is added in code) | Idle, Walk, Interact (present) |

  If a model fails to load, that character keeps the procedural mannequin (`game/mansion/humans.ts`).
  The pack has only women; there are no matching male models yet. Faces are simple, there is no lip-sync.
- Podiums: extruded shapes with a canvas label (name, score, state bar) for waiting / spotlight / thinking / locked /
  correct / wrong / time-up / champion.
- Sound: synthesised theme, audience swells and effects on separate music / audience / effects volumes.

### Planned production assets (do not exist yet)

The quiz engine loads the character models above; everything else is still procedural. Wish list (not files):

| Planned file | Replaces | Notes |
|---|---|---|
| `quiz/models/studio.glb`, `exterior.glb` | procedural stage, truss, walls | Baked lightmaps, 1 unit = 1 m |
| Custom contestant models | Quaternius stock models | Unique faces, thinking / celebrating clips, viseme blend shapes |
| `quiz/models/podium.glb`, `trophy.glb` | extruded podium, lathe trophy | Keep the label texture slot |
| `audio/quiz-theme.ogg`, `audio/audience-*.ogg` | synth theme and crowd | Licensed or original only |
| Host voice lines | subtitles only | Needs recorded or licensed TTS; none ship today |

### Honest limits of the current API

- **No explanation field.** The server returns the correct choice but no explanation; the "Why" panel shows the AI
  contestants' own reasons, labelled as such, not a checked explanation.
- **No live lock events.** Rival picks are made by the ADK panel before the question is shown and are only revealed in
  the round recap, so rivals share one labelled "thinking" state until the reveal.
- **Round history is per device.** The round-by-round list on the results card is what this browser saw; after a
  reload mid-show the card says how many rounds it is missing. Totals are always the server's scores.

### What the 3D scene will never do

- Mark an answer right or wrong, or show a rival's pick, before the server's recap arrives.
- Compute points: podium scores count up to the server's `scores`.
- Pick a winner among tied top scores: a shared top score is shown as a tie.
- Hold the clock for an animation: the question is requested only after the intros, and the countdown follows the
  server's `deadline` and `server_time`.

### Performance & accessibility

Low / medium / high graphics (low: no shadows or beams, still LED wall, pixel ratio 1; high adds bloom). The render
loop pauses while the tab is hidden; everything is disposed on leave. Reduced motion shortens camera moves and skips
confetti. Cinematics can be skipped or turned off. Answers work by mouse, touch, keys A–D / 1–4; Enter goes to the
next round and Esc opens the pause menu. Host lines are subtitled.
