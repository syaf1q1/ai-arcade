# Security

## Threats and controls

| Threat | Control | Evidence |
|---|---|---|
| Readable passwords | Argon2id (`argon2-cffi` defaults); passwords never logged or returned; TLS in the HTTPS demo | `test_password_stored_as_argon2_hash` (stored value starts with `$argon2id$`, raw password absent) |
| Weak / duplicate accounts | 10–256 characters, not a common password, at least 4 different characters, not equal to the username or email; username `[A-Za-z0-9_]{3,20}`, reserved names refused; email validated; email and username unique case-insensitively | `test_register_rules`, `test_duplicate_is_case_insensitive` |
| Account enumeration | one generic login error for unknown email and wrong password, with a dummy Argon2 verify so timing matches; forgot-password gives the same answer for every address | `test_login_generic_message`, `test_forgot_same_answer_and_reset_single_use` |
| Stolen session | access JWT 15 min (HS256, `sub`, `iat`, `exp`, `jti`, `role`, `ver`, `fam`, `typ`) in an **HttpOnly, SameSite=Lax** cookie (Secure under HTTPS); refresh token 7 days, path `/api/auth`, stored only as a SHA-256 hash, **rotated on every use**; reuse of an old refresh token revokes the whole family; logout, logout-everywhere, password change and reset bump the token version | `test_tampered_and_expired_tokens`, `test_refresh_rotation_and_reuse_revokes_family`, `test_logout_cancels_token`, `test_logout_everywhere`, `test_reset_ends_sessions`, `test_cookies_are_httponly` |
| Password reset abuse | random 32-byte URL-safe token, stored hashed, single use, 30 minutes; delivered as `/reset#token=…` (URL **fragment**, never sent in a request line or logged), posted in the body; 3 requests/hour per IP and per email | `test_forgot_same_answer_and_reset_single_use`, `test_expired_reset_token_refused` |
| Request forgery | SameSite=Lax cookies; every POST/PATCH/DELETE must carry an allowed `Origin` (403 otherwise) in both Nuxt and the gateway; JSON bodies only | `test_cross_origin_mutation_blocked`; Docker smoke test: `Origin: http://evil.example` → 403 |
| Path / proxy abuse | Nuxt forwards only an allowlist of method + path; the gateway has explicit routes and its own per-game allowlist; IDs must match a strict pattern; inbound `x-internal-secret`, `x-player-id`, `x-run-id` from the browser are dropped | `test_allowlist`, `test_client_cannot_choose_player`; smoke test: `/api/games/mystery/internal/purge` → 404 |
| Another player's game | the gateway sends the **player's Game ID** from the verified JWT; every service checks ownership on every request and answers 404 for unknown and not-yours alike | eval `*-attack-18/20`, service tests `test_ownership`, `test_other_player_cannot_access`; smoke test → 404 |
| Direct access to game services | each service requires `x-internal-secret` (constant-time compare) and binds to 127.0.0.1 natively; in Docker only the page is published (`127.0.0.1:3100`), all others are on a private network with no published ports | `docker compose ps` shows only `web` published; service tests reject calls without the secret |
| Fake scores | no score route exists; services return `_final` only on a real terminal transition; the gateway strips it, validates the outcome and point range, and inserts once per unique `game_ref` | `test_no_public_score_route`, `test_forward_strips_private_fields_and_records_once`; smoke test `POST /api/leaderboard/mystery` → 404 |
| Model leakage | isolated contexts, public DTOs, `never_in` tests, pre-verdict views never contain the solution, the quiz key never leaves the service before the round locks | HARNESS.md attacks 1–3; evals `mystery-attack-17`, `quiz-attack-17/19` |
| Excess cost / abuse | sliding-window limits (Redis in Docker, in-memory natively) → **429 + `Retry-After`**: login 5/15 min, register 5/h, forgot 3/h, actions 30/min, new games 10/h; per-player daily model actions + token budget; arcade daily spending stop | `test_sixth_login_is_429_then_works_after_wait`, `test_register_limit`; Docker smoke test: 6th login → 429, `retry-after: 892` |
| Model HTML injection | all model text rendered as text (`{{ }}`, no `v-html`); tags stripped server-side; critic sees markup-free canonical text | `test_canonical_strips_markup`; `grep -r v-html frontend/app` → none |
| Error leaks | generic JSON errors (`code`, `message`), no stack traces; `X-Content-Type-Options: nosniff`, `Cache-Control: no-store` on gateway answers; Nuxt adds `X-Frame-Options: DENY`, `Referrer-Policy: no-referrer`, `Permissions-Policy` | response headers in the Docker smoke test |
| Secrets in Git | `.env` ignored, `.env.example` has names only, `.dockerignore` keeps `.env` out of images | `git check-ignore .env`; see "Before you push" below |

## Private traffic: HTTP vs HTTPS

- The browser talks only to the page origin. Nuxt → gateway and gateway → games stay on 127.0.0.1 (native) or the
  private compose network (Docker); nothing else is published.
- **HTTPS demo:** `Caddyfile` serves `https://arcade.localhost` with Caddy's local CA (`caddy trust` once), redirects HTTP
  to HTTPS, sends HSTS, and proxies only to 127.0.0.1:3100. Set `COOKIE_SECURE=1`, `SITE_URL` and `ALLOWED_ORIGINS` to
  `https://arcade.localhost` so cookies carry `Secure`.
- **Capture evidence — still to do (needs a person at the machine):** with a disposable test account, capture a sign-in on
  `http://localhost:3100` (Wireshark on loopback: the JSON password is readable) and on `https://arcade.localhost` (TLS
  records only, no readable password), and add both screenshots here. Never use a real password or key in a capture.

## Response scan

The Docker smoke test signed up two players and played one action in each game; responses were checked for the answer
key (`"correct"` absent from the open quiz round), the mystery solution (only after the verdict), internal fields
(`_final`, `_usage` stripped) and cross-player access (404). The eval drivers repeat these scans on every run
(`secret_absent`, `no_final`, `other_player_blocked` graders).

## Dependency audits (2026-12-04)

| Component | Result | Action |
|---|---|---|
| Nuxt frontend (`npm audit`) | 10 findings: 9 moderate (Nitro/`archiver`/`readdir-glob`/`minimatch` chain inside Nuxt 4.7.1) and 1 high (`tar` 7.5.24, reached only through the build-time file tracer `@vercel/nft` → `@mapbox/node-pre-gyp`) | `npm audit fix` applied (no change to these); npm's only offered fix is *downgrading* Nuxt to 4.6.3, which we decline. None of these packages run in the production page server (`.output`); they are build tools. Re-check on each Nuxt release |
| Python services (`pip-audit`) | **not run yet** — `pip-audit` is not installed in the four environments | run `python -m pip install pip-audit && python -m pip_audit -r <service>/requirements.txt` in each environment before release and record the result here |
| Caddy | use a current Caddy 2 release; check its advisories at install time | — |

## Before you push

```
git check-ignore .env                 # must print .env
git log -p | findstr /i "sk- LLM_API_KEY= JWT_SECRET="   # Windows; use grep -iE on Linux — must print nothing with a value
```

A leaked key must be **revoked** at the provider, not just deleted from Git.
