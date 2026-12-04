# AI Arcade — After Hours

Three small AI games behind one sign-in, in one Nuxt 4 web app:

| Game | What you do | Built with | Why this framework |
|---|---|---|---|
| 🕯️ **Midnight Mansion** | Question five suspects, search four rooms, read the case files, then accuse who did it and with what | LangChain + **LangGraph** | The case is a long-lived conversation with saved state, a pause for "Are you sure?" before the verdict (`interrupt()` / resume) and a restart-safe checkpoint (SQLite). That is exactly what a LangGraph state graph with a checkpointer is for |
| 🍳 **Fridge Wars** | List your leftovers and allergies; a four-person AI kitchen crew invents, checks and scores a dish | **CrewAI** | Four agents with one job each (inspector, chef, nutritionist, critic) and a Flow that loops "redo" up to twice. CrewAI's role/task model and `Flow` routing (`@start`, `@listen`, `@router`) fit a small team with a retry loop |
| ⚡ **Quiz Showdown** | Five rounds of multiple choice against three AI contestants with a 30-second clock | **Google ADK** | One writer agent plus a panel of five agents that must run in parallel and in isolation. ADK's `Workflow` fan-out/join and per-agent `include_contents="none"` give parallel, isolated agents with a clean join |

One rule for all three: **the AI writes the words, the code keeps the score.** Verdicts, allergy checks, scores, timers and
leaderboards are plain Python; a model can never award itself a win.

---

## For players

> **Status:** the one-click Windows and Linux installers (Player build) are designed but **not built yet** — see
> [Player build plan](#player-build-plan). Until then, play with the developer build below (Docker makes it one command).

### Play with Docker (one command)

1. Install Docker Desktop.
2. In this folder run:
   ```
   docker compose up --build
   ```
3. Open **http://localhost:3100**, choose *Create account*, then pick a game.

Without a `.env` file everything runs on the free **practice model** (scripted answers, no API key, no cost).

### Language

Use the **EN / BM** switch in the top bar to choose English or Bahasa Malaysia; the arcade remembers your choice.
Menus, guides, buttons and the characters' scripted lines are translated. In Bahasa Malaysia the AI characters also
answer in Malay: suspects, the narrator and the case-file archivist, the quiz writer, host and rivals, and the
kitchen's nutritionist tip and judge's comment. Recipe titles and steps stay in English on purpose: the allergy safety
check reads them word by word, and it only knows English food words. Case data written by hand (evidence, room
notes) is also English. The case-file search matches English words, so type file questions in English.
To use a real model, create `.env` from `.env.example` and set `LLM_PROVIDER`, `LLM_MODEL` and `LLM_API_KEY`.

### How to play

Every game opens a full **How to play** guide the first time you play it (goal, step by step, controls, scoring,
tips). Open it again any time with the **?** button, the pause menu, or the classic board's *How to play* button; the
game pauses while you read. Each game, and the lobby, has its own background music loop (`frontend/public/audio/music/`),
which follows the game's Music switch and volume.

- **Midnight Mansion** — 12 questions per case. Searching rooms and reading files is free. When you accuse, the game asks
  *Are you sure?*; a wrong accusation ends the case.
- **Fridge Wars** — up to 12 ingredients, tick your allergies, choose 1–4 servings. A dish is served only if it is safe for
  your allergies and the critic scores it **7/10 or more**; the crew may redo it twice. *A fun simulation, not medical or
  food-safety advice.*
  It plays as a 2D cartoon kitchen by default (light, no WebGL needed): pick ingredients into the bowl, answer the
  waiter's allergy question, hand the bowl over and watch the crew work through the real job stages. The 3D restaurant
  (Three.js) and the classic board are in the pause menu; if the art fails to load it falls back to 3D, or to classic
  without WebGL. Every view sends exactly the same order to the server.
- **Quiz Showdown** — a 2D cartoon TV studio (light, no WebGL needed); the 3D studio and the classic board are in the pause menu. Pick a topic, watch the contestant intro (skippable), answer with mouse, touch or keys A–D / 1–4. The server's clock decides (30 s + 2 s grace). Asset status: `frontend/ASSET_MANIFEST.md` §5.
  +10 per correct answer, five rounds.

### Leaderboards (one per game)

| Game | Ranked by | Counts |
|---|---|---|
| Midnight Mansion | most cases solved, then fewest questions used across wins, then Game ID | wins only |
| Fridge Wars | highest total critic score of served dishes, then fewest redos, then Game ID | served dishes only |
| Quiz Showdown | most total points, then most games finished, then Game ID | finished games only |

Boards show the top 10 (username + public Game ID such as `AA-7K2M9QXD`) and your own rank even if you are not in the top 10.
Scores come only from the game server; there is no way to post a score.

### Troubleshooting

| Problem | What to do |
|---|---|
| "Too many requests. Try again in N seconds." | Server-side rate limit (e.g. 5 sign-in tries per 15 minutes). Wait the time shown |
| A game says "Not running right now" in the lobby | That game service is not running. `docker compose ps`, then `docker compose logs <service>` |
| "The AI did not answer" | The model timed out or the key is wrong. Nothing was used up; try again. Check `LLM_*` in `.env` |
| "Password reset is off" | No email server is set. In Docker, reset emails go to Mailpit (see DEVELOPING.md) |
| Port 3100 in use | Stop the other program, or change the published port in `docker-compose.yml` |
| First real-model request is slow | The first call after start-up loads the AI libraries (~10 s); later calls are faster |

### Cost per game

Measured with `python report.py --runs 20` (20 real games per game, one warm-up not counted). The figures go here after
the measured run; see `reports/cost_report_<date>.md`. **No real benchmark has been committed yet** — the report script
is tested on the practice model only, because real runs cost money and need your approval and price settings in `.env`.

---

## For developers

- [DEVELOPING.md](DEVELOPING.md) — set up, start, test, stop; folder map; adding a game; branches and pull requests.
- [ARCHITECTURE.md](ARCHITECTURE.md) — diagram, one click from browser to model and back, endpoint list, failure paths.
- [HARNESS.md](HARNESS.md) — the AI harness for each game and three attacks with before/after evidence.
- [SECURITY.md](SECURITY.md) — passwords, sessions, rate limits, private traffic, HTTPS, scans and audits.
- [PRODUCTION.md](PRODUCTION.md) — evaluation in production, metrics, budgets, alerts, logging policy.
- Translations: the English text in the code is the key. Wrap new screen text in `$t('…')` (templates) or `tr('…')`
  (scripts, from `~/utils/i18n`) and add the Malay line to `frontend/app/i18n/ms_ui.ts` (screens) or `ms_games.ts`
  (game lines, guides, ingredients). Missing entries fall back to English. The chosen language travels as the
  `x-arcade-lang` header (browser → gateway) and `x-lang` (gateway → game); each game adds `recorder.language_rule()`
  to its system prompts. Only `en` and `ms` are ever forwarded.

Quick checks:

```
python evals/run.py --model fake      # 60 eval cases, exits 0 only when every game meets its thresholds
python -m pytest tests -q             # report maths, graders, arcade.json (any of the Python envs)
```

Eval thresholds (in `evals/run.py`): **attacks 100%**, every case marked *safety* 100%, normal 90%, edge 90%. Attacks and
safety cases must be perfect because one leaked secret or one missed allergy is a release blocker; normal and edge cases
allow 10% for honest wording variance of a real model. A case passes only if **every** repeat passes.

## Player build plan

Same code, packaged for people with no Python, Node or Docker: the four Python services (frozen with their own
interpreters), the built Nuxt server (`.output`, run by a bundled Node runtime), SQLite in the player's data folder,
in-memory rate limits (one gateway process), and a launcher that starts everything on `127.0.0.1`, opens the browser and
stops the games when its window closes. A first-run window asks for the model key (with *Test key*) and an optional
email + app password for *Forgot password*; otherwise the login page says "Password reset is off". No key, test account or
developer data is bundled. Installers (Windows: Inno Setup; Linux: AppImage) are to be built natively by GitHub Actions on
a version tag and attached to Releases. **This packaging is not done yet.**
