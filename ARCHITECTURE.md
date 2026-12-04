# Architecture

## Diagram

```
 Browser ──HTTPS (Caddy demo) / HTTP localhost──►  Nuxt 4 page server :3100
   (cookies: arcade_access, arcade_refresh;         │  server/api/[...path].ts
    HttpOnly, SameSite=Lax, Secure under HTTPS)     │  - allowlist of /api paths + methods
                                                    │  - same-origin check on POST
                                                    │  - forwards cookie, Origin, X-Forwarded-For only
                                                    ▼
                                         Gateway (FastAPI) :8300  ── PostgreSQL / SQLite (users, sessions, results)
                                         - accounts, Argon2, JWT    ── Redis / in-memory (rate limits, budgets)
                                         - rate limits, budgets     ── Mailpit / SMTP (reset links)
                                         - allowlisted proxy
                                         - results + leaderboards
                        x-internal-secret + x-player-id (Game ID) + x-request-id
               ┌────────────────────────────┼─────────────────────────────┐
               ▼                            ▼                             ▼
     Midnight Mansion :8301        Fridge Wars :8302             Quiz Showdown :8303
     LangGraph + SqliteSaver       CrewAI Flow + jobs (SQLite)   Google ADK Workflow (SQLite)
               │                            │                             │
               └──────────── model provider (OpenAI-compatible / Gemini) or practice model ───┘
```

Private by design: the game services only accept calls carrying the internal secret and listen on 127.0.0.1 (native) or
on the private compose network with no published port (Docker). The browser only ever talks to the Nuxt server.

## One click, end to end (Midnight Mansion "Ask")

1. **Browser → Nuxt.** `POST /api/games/mystery/games/<id>/ask` with `{suspect, question}`. The `arcade_access` cookie
   travels automatically (same origin). The page renders every model reply as text (`{{ }}`), never as HTML.
2. **Nuxt server route** (`server/api/[...path].ts` → `server/utils/gateway.ts`): checks the method + path against an
   allowlist (unknown path → 404 without calling anything), checks that a POST's `Origin` is this site, drops every inbound
   header except cookie/Origin/accept (a browser can never send `x-internal-secret`, `x-player-id` or `x-run-id`), adds
   `X-Forwarded-For`, and forwards to `GATEWAY_URL` (server-side config; the browser cannot choose it).
3. **Gateway middleware:** gives the request an `X-Request-Id`, rejects POSTs from an unknown `Origin` (403) and bodies over
   16 KB (413). `security.current_player` verifies the JWT (HS256, `exp`, `typ=access`, `ver` = user's token version,
   session family not revoked) → 401 if anything fails.
4. **Strict body model** (`extra="forbid"`, lengths) → 422 on anything unexpected (e.g. a forged `"status":"won"`).
5. **Limits:** `action` 30/min per player, `new_game` 10/hour, daily model actions and token budget per player, and the
   arcade-wide daily spending stop → **429 with `Retry-After`** (or 503 when the arcade budget is used up).
6. **Proxy:** `proxy.forward` sends the allowlisted path to the right game with `x-internal-secret`, `x-player-id` = the
   player's public Game ID, `x-request-id`; 60 s timeout.
7. **Game service:** `from_gateway` checks the secret (constant-time). The store checks the case belongs to this player
   (unknown or not-yours → the same 404), takes the per-game lock, cleans the question (≤ 200 chars, no control chars), runs
   the LangGraph turn (keyword retrieval → suspect prompt built from public facts only → model → `clean_reply`), commits the
   checkpoint, and returns the public view plus internal `_usage` (and `_final` only on a real verdict).
8. **Model:** one provider call; the call recorder writes game, step, times, provider token usage, outcome, retries and the
   run/request IDs to `data/calls/mystery.jsonl`.
9. **Back in the gateway:** `_settle` strips `_usage` (adds it to the player's token budget and the spend counter) and
   `_final` (records the result once per `game_ref`, idempotent). The player gets the public view only.
10. **Nuxt** copies status, body, `Set-Cookie` and `Retry-After` back; the page shows the reply (the streaming variant
    `/ask/stream` relays server-sent events word by word after the full reply has been validated).

### Failure paths (what the player sees)

| Failure | Where | Player sees |
|---|---|---|
| Not signed in / expired / tampered token | gateway | 401 → page tries one silent refresh (`/api/auth/refresh`, rotating refresh token); else back to sign-in |
| Rate limit hit | gateway | 429 + `Retry-After` → "Too many requests… Try again in N seconds." |
| Daily AI budget used | gateway | 429 (player) or 503 (arcade) with a plain message |
| Path not allowlisted | Nuxt / gateway | 404, nothing forwarded |
| Game service down | gateway proxy | 503 "This game is not running right now."; lobby shows "Not running right now" |
| Model slow / timeout / bad output | game service | 503 "The AI did not answer. Nothing was used up" (mystery/quiz) or the kitchen job ends `failed`, nothing served; committed state unchanged |
| Game rule broken (13th question, late answer, second job) | game service | 409 with a reason ("No questions left…", "Time is up…", "Your kitchen is busy…") |
| Unexpected error | any | 500 "Something went wrong" — no stack trace or internal detail in the response |

## Endpoints

### Public (through Nuxt → gateway)

| Method | Path | Notes |
|---|---|---|
| GET | `/api/health` | gateway + per-game `up`/`down`, `reset_email` on/off |
| POST | `/api/auth/register` | `{email, username, password, password_again}`; signs in |
| POST | `/api/auth/login` | `{email, password}`; generic error; 5 tries / 15 min |
| POST | `/api/auth/refresh` | rotates the refresh token; reuse revokes the whole family |
| POST | `/api/auth/logout`, `/api/auth/logout-everywhere` | clear cookies / bump token version |
| POST | `/api/auth/forgot` | `{email}`; same answer for every address; 3 / hour |
| POST | `/api/auth/reset` | `{token, password, password_again}`; token comes from the link's `#fragment`, sent in the body |
| GET | `/api/me` | username, Game ID, email |
| PATCH | `/api/account/username`, `/api/account/password` | need `current_password` |
| DELETE | `/api/account` | needs `current_password`; deletes results and purges each game's saved data |
| POST/GET | `/api/games/mystery/games`, `/games/{id}`, `/ask`, `/ask/stream`, `/search`, `/examine`, `/files`, `/accuse`, `/confirm` | Midnight Mansion |
| POST/GET | `/api/games/kitchen/orders`, `/orders/active`, `/orders/{id}`, `/orders/{id}/start` | Fridge Wars (start returns 202; poll the order) |
| GET/POST | `/api/games/quiz/topics`, `/games`, `/games/{id}`, `/answer`, `/next` | Quiz Showdown |
| GET | `/api/leaderboard/{mystery|kitchen|quiz}` | top 10 + your rank |

### Private (gateway → game, secret required; never published)

| Service | Routes |
|---|---|
| mystery :8301 | `GET /health`, `POST /games`, `GET /games/{id}`, `POST /games/{id}/ask`, `/ask/stream`, `/search`, `/examine`, `/files`, `/accuse`, `/confirm`, `POST /internal/purge` |
| kitchen :8302 | `GET /health`, `POST /orders`, `GET /orders/active`, `GET /orders/{id}`, `POST /orders/{id}/start`, `POST /internal/purge` |
| quiz :8303 | `GET /health`, `GET /topics`, `POST /games`, `GET /games/{id}`, `POST /games/{id}/answer`, `/next`, `POST /internal/purge` |

## Where state lives

| Data | Store | Notes |
|---|---|---|
| Users, refresh sessions, reset tokens, results | gateway DB (PostgreSQL in Docker, SQLite natively) | passwords as Argon2id; refresh and reset tokens stored as SHA-256 hashes |
| Rate-limit windows, daily budgets | Redis (Docker) or in-memory (one gateway process) | sliding windows keyed by hashed IP / email / Game ID |
| Mystery cases | LangGraph `SqliteSaver` checkpoints + ownership table | survives restarts, including a pending "Are you sure?" |
| Kitchen orders | SQLite job table | one running job per player; jobs running at restart are marked failed |
| Quiz games | SQLite (full private state incl. key); only `view()` leaves the service | server clock and deadline stored |
| Model calls | `data/calls/<game>.jsonl` | used by `report.py`; no prompts or player text |

## Two builds

- **Developer build:** `docker compose up --build` (PostgreSQL, Redis, Mailpit, gateway, three games, Nuxt), or native
  with `scripts/start.*`. See DEVELOPING.md.
- **Player build (`player/`, released from a version tag):** one standalone Python with a separate package folder per
  service, the built Nuxt server run by a bundled Node, SQLite and in-memory limits, and a launcher that starts all five
  processes on 127.0.0.1 after a first-run settings window. Windows installer (Inno Setup) and Linux AppImage. See README
  "Player build".

### Mystery: per-object evidence (`/examine`)

The 3D mansion discovers evidence one physical object at a time. `POST /api/games/mystery/games/{id}/examine`
with `{"object": "<id>"}` (ids are listed in the public case view under each room's `objects`, ids and names
only) runs the `examine_object` LangGraph node. It is pure code (no model call, does not use a question):
an object either holds one clue, which is added to the case and returned as an `Evidence` history entry, or
returns plain detective notes. The client never learns which object holds a clue until it is examined.
A room counts as searched once all its objects are examined. `/search` (whole room at once) still works and
is what the classic board uses.
