# Developing the AI Arcade

## What you need

- Python **3.11+** (one isolated environment per service — LangGraph, CrewAI and Google ADK pin incompatible versions)
- Node.js current **LTS** (for Nuxt 4)
- Docker (for the one-command stack with PostgreSQL, Redis and Mailpit)

## Option A — everything in Docker (recommended first run)

```
docker compose up --build        # page on http://localhost:3100
docker compose down              # stop (add -v to delete the database volumes)
```

With no `.env`, or `LLM_PROVIDER=fake`, all three games use the free practice model. Only port 3100 is published (on
127.0.0.1); the gateway, games, PostgreSQL, Redis and Mailpit are on a private network. To read password-reset emails,
uncomment the Mailpit `ports` line in `docker-compose.yml` and open http://localhost:8025.

## Option B — native (fast edit/reload loop)

1. Copy settings: `copy .env.example .env` (Linux: `cp`). Fill in at least:
   - `JWT_SECRET` and `INTERNAL_SECRET`: long random strings (e.g. `python -c "import secrets;print(secrets.token_urlsafe(48))"`)
   - `LLM_PROVIDER=fake` to start (free). Later `openai`, `gemini` or an OpenAI-compatible URL in `LLM_BASE_URL`.
   - Leave `DATABASE_URL` empty for SQLite in `data/gateway/`, `REDIS_URL` empty for in-memory limits.
2. Create the four environments and install the frontend:
   - Windows: `powershell -ExecutionPolicy Bypass -File scripts\setup.ps1`
   - Linux/macOS: create `gateway/.venv`, `mystery/.venv`, `kitchen/.venv`, `quiz/.venv` with Python 3.11 and
     `pip install -r <service>/requirements.txt` in each; then `npm --prefix frontend ci`.
   - Put the interpreter paths in `.env` as `GATEWAY_PYTHON`, `MYSTERY_PYTHON`, `KITCHEN_PYTHON`, `QUIZ_PYTHON`.
3. Start / stop:
   - Windows: `scripts\start.ps1` / `scripts\stop.ps1`  — Linux/macOS: `scripts/start.sh` / `scripts/stop.sh`
   - Logs: `data/logs/<service>.log` (JSON lines).
4. Open http://localhost:3100.

Optional: Redis for shared limits (`docker run -p 127.0.0.1:6379:6379 redis:8-alpine`, then `REDIS_URL=redis://127.0.0.1:6379/0`).
If Redis does not answer at start-up the gateway logs `redis_unavailable_using_memory_limits` and keeps working.

## Tests and evals (run before every pull request)

Each service's tests run in that service's own environment (tests never read `.env`; they force the practice model):

```
cd gateway  && <GATEWAY_PYTHON> -m pytest -q
cd mystery  && <MYSTERY_PYTHON> -m pytest -q
cd kitchen  && <KITCHEN_PYTHON> -m pytest -q
cd quiz     && <QUIZ_PYTHON>    -m pytest -q
python -m pytest tests -q                    # repo-level: report maths, graders, arcade.json
python evals/run.py --model fake             # 60 cases; exit code 0 only if every game passes
python evals/run.py --model real --repeats 3 # quality run on the real model (costs money; asks first)
python report.py --runs 20                   # cost/latency benchmark against running services (asks first)
cd frontend && npx nuxi build                # type/compile check of the page
```

`evals/run.py` and `report.py` need only the standard library; they run each game's driver with that game's interpreter.

**Watching the quiz agents (ADK developer page):** from the `quiz/` folder, with the quiz environment active, run
`adk web` and open the address it prints. `quiz_agents/agent.py` exposes `root_agent` (the parallel panel), so you can
watch the fact checker, host and three contestants answer one question side by side. It uses the model from `.env`.

## Folder map

```
gateway/      accounts, JWT sessions, rate limits, allowlisted proxy to the games, results + leaderboards (FastAPI)
mystery/      Midnight Mansion: LangGraph graph, case data, checkpoints (FastAPI, private)
kitchen/      Fridge Wars: CrewAI agents + Flow, food rules, durable jobs (FastAPI, private)
quiz/         Quiz Showdown: Google ADK writer + parallel panel, timer and scoring (FastAPI, private)
shared/       settings (arcade.py), practice model, call recorder, JSON logs — on every service's path
harness/      guard.py: clean_input, validate, within_budget, never_in
frontend/     Nuxt 4 app; server/api/[...path].ts forwards an allowlist to the gateway
evals/        cases/*.json (20 per game), graders.py, run.py, drivers/ (one per game env), results/
tests/        repo-level tests
scripts/      setup/start/stop for Windows and Linux; capture/ = the HTTP vs HTTPS sign-in capture (SECURITY.md)
player/       Player build: build.py (assembles the bundle), launcher.py, boot.py, installer.iss, linux/ (AppImage)
.github/      workflows/player-build.yml: version tag -> Windows installer + Linux AppImage on a Release
report.py     cost and latency benchmark -> reports/
Caddyfile     local HTTPS (https://arcade.localhost) for the security demo
```

Imports are flat on purpose (as in the handout): each service's `_paths.py` puts its own folder, `shared/` and `harness/`
on `sys.path`, so `from arcade import setting` works in every environment without installing a package.

## Frontend design system

- **Tokens** live in `frontend/app/assets/main.css`: colours, type scale, spacing, elevation and motion. Components use only
  the semantic variables (`--accent`, `--surface`…); each world re-maps them with `[data-theme='mystery'|'kitchen'|'quiz']`.
- **Shared components** are in `frontend/app/components/`: `GameButton`, `GamePanel`, `GameHUD`, `CountdownTimer`,
  `ProgressTracker`, `CharacterCard`/`CharacterPortrait`, `CharacterDialogue`, `EvidenceCard`, `IngredientCard`,
  `LeaderboardPanel`, `GameResult`, `ConfirmationDialog`, `GameLoading`, `GameError`, `CinematicBackground` and `AudioControls`.
  Reuse them before adding new ones.
- **Art** is original SVG drawn in code; `frontend/ASSET_MANIFEST.md` lists what a prerendered art pass would replace.
- **Effects**: the HI/LO toggle and `prefers-reduced-motion` turn off particles, parallax and tilt. Sound (`useSfx`) is off
  until the player turns it on.
- **Rule:** pages only show what the services return. Never animate a result the server has not confirmed.

## Adding a game

1. Make `<game>/` with its own `requirements.txt`, `_paths.py`, `main.py` (FastAPI) and tests. Every route depends on
   `from_gateway` (checks `x-internal-secret`, reads `x-player-id`). Bind to `127.0.0.1` (Docker sets `BIND_HOST`).
2. Put the rules in plain Python; the model only writes text. Return `_final = {outcome, points, effort}` only on a genuine
   terminal transition; the gateway strips it and records the result once per `game_ref`.
3. Add the service URL to `.env.example`, `gateway/proxy.py` (`SERVICES` and an `ALLOWED_PATHS` allowlist), strict body
   models and routes in `gateway/main.py`, ranking rules in `gateway/results.py`, and the paths to
   `frontend/server/utils/gateway.ts`.
4. Add a page under `frontend/app/pages/games/<game>/` (wrap it in `GameEnvironment`), a `[data-theme='<game>']` block in
   `app/assets/main.css`, the route in `app/composables/useWorld.ts`, a leaderboard entry and a `GameLobbyCard`.
5. Add `evals/cases/<game>.json` (≥ 20 cases: normal, edge, attack) and `evals/drivers/<game>.py`, a Dockerfile and a
   compose service on the private network.

## Working together

- Join by **forking and opening a pull request**, or ask to be added as a collaborator.
- Work on a branch (`feature/…`, `fix/…`). Never push straight to `main`.
- Before each pull request: all service tests, `python -m pytest tests -q`, and `python evals/run.py --model fake` pass.
- **Never commit `.env`**, keys, databases, logs, `data/`, raw call logs or trace dumps. Before pushing, search history for a
  key (`git log -p | findstr sk-` on Windows, `git log -p | grep sk-` elsewhere). A leaked key must be revoked, not just deleted.
- Only the final sanitized report files (`reports/cost_report_<date>.*`, `reports/summary.json`, `reports/timings_<date>.json`)
  and eval results (`evals/results/*.json`) are committed; `.gitignore` allowlists exactly those.
