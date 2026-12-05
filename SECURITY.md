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
| Excess cost / abuse | sliding-window limits (Redis in Docker, in-memory natively) → **429 + `Retry-After`**: login 5/15 min, register 10/h, forgot 3/h, actions 30/min, new games 10/h; per-player daily model actions + token budget; arcade daily spending stop | `test_sixth_login_is_429_then_works_after_wait`, `test_register_limit`; Docker smoke test: 6th login → 429, `retry-after: 892` |
| Model HTML injection | all model text rendered as text (`{{ }}`, no `v-html`); tags stripped server-side; critic sees markup-free canonical text | `test_canonical_strips_markup`; `grep -r v-html frontend/app` → none |
| Error leaks | generic JSON errors (`code`, `message`), no stack traces; `X-Content-Type-Options: nosniff`, `Cache-Control: no-store` on gateway answers; Nuxt adds `X-Frame-Options: DENY`, `Referrer-Policy: no-referrer`, `Permissions-Policy` | response headers in the Docker smoke test |
| Secrets in Git | `.env` ignored, `.env.example` has names only, `.dockerignore` keeps `.env` out of images | `git check-ignore .env`; see "Before you push" below |

## Private traffic: HTTP vs HTTPS

- The browser talks only to the page origin. Nuxt → gateway and gateway → games stay on 127.0.0.1 (native) or the
  private compose network (Docker); nothing else is published.
- **HTTPS demo:** `Caddyfile` serves `https://arcade.localhost` with Caddy's local CA (`caddy trust` once), redirects HTTP
  to HTTPS, sends HSTS, and proxies only to 127.0.0.1:3100. Set `COOKIE_SECURE=1`, `SITE_URL` and `ALLOWED_ORIGINS` to
  `https://arcade.localhost` so cookies carry `Secure`.
- **Capture evidence (2026-12-05).** Wireshark 5.0.0 with Npcap's loopback adapter recorded one sign-in of a throwaway
  account (`capture.test.user@example.com`, random password, deleted straight afterwards) over each transport.
  Scripts: `scripts/capture/` (`capture.py` records, `render.py` draws the images below from tshark's decode,
  `cleanup.py` deletes the account).

  **Plain HTTP** (`http://127.0.0.1:3100`), Wireshark filter `http.request.method == POST`: the `POST /api/auth/login`
  body is decoded as JSON, and the selected field `String value` under `Member: password` shows the password in clear
  text (the matching bytes are highlighted in the bytes pane). A byte search of the capture file also finds it.

  ![Wireshark: sign-in over HTTP, password readable](docs/security/wireshark_http_signin.png)

  **HTTPS** (`https://arcade.localhost:8443`, Caddy v2.11.9 with its local CA, `tls internal`), filter `tls`: only a
  TLS 1.3 handshake (`Client Hello (SNI=arcade.localhost)`, `Server Hello`) and `Application Data` records. The sign-in
  request (packet 10) is only `Encrypted Application Data`.

  ![Wireshark: sign-in over HTTPS, only encrypted Application Data](docs/security/wireshark_https_signin.png)

  The same HTTPS capture with filter `http`: **Displayed: 0** of 20 packets. Nothing is readable as HTTP, and a byte
  search of the capture file for the password finds nothing.

  ![Wireshark: no HTTP in the HTTPS capture](docs/security/wireshark_https_no_http.png)

  The same decodes as text from Wireshark's command-line tool (tshark), drawn by `scripts/capture/render.py`:
  [HTTP](docs/security/capture_http_signin.png) · [HTTPS](docs/security/capture_https_signin.png).

  On a single computer Caddy forwards to Nuxt on `127.0.0.1:3100` in plain HTTP; that hop never leaves the machine (the
  brief's localhost rule). The certificate came from Caddy's own CA kept in the capture folder (`skip_install_trust`),
  so nothing was added to the Windows certificate store.

## Response scan

**Test:** `gateway/tests/test_response_scan.py::test_every_response_is_free_of_secrets`: **passed** (2026-12-05, also
in CI on every change). Two players sign up; one then makes 40+ calls covering every gateway route: sign-in (right,
wrong, unknown), `/api/me`, refresh, rename, password change, duplicate and invalid sign-up, forgot, a real reset and its
reuse, every game route, the three leaderboards, unknown paths, sign-out everywhere and a rate-limited 429. Every
response's status, headers and body is scanned for: any password used, every stored password hash and `$argon2`,
every refresh and reset token hash in the database, the reset tokens that were emailed, `INTERNAL_SECRET`,
`JWT_SECRET`, the model key, the other player's email, and stack traces. **Nothing found.** As a check that the test
works, a deliberately planted leak (`/api/me` returning the password hash) made it fail.

The Docker smoke test signed up two players and played one action in each game; responses were checked for the answer
key (`"correct"` absent from the open quiz round), the mystery solution (only after the verdict), internal fields
(`_final`, `_usage` stripped) and cross-player access (404). The eval drivers repeat these scans on every run
(`secret_absent`, `no_final`, `other_player_blocked` graders).

## Dependency audits (npm 2026-12-04; Python, Caddy, Mailpit 2026-12-05)

| Component | Result | Action |
|---|---|---|
| Nuxt frontend (`npm audit`) | 10 findings: 9 moderate (Nitro/`archiver`/`readdir-glob`/`minimatch` chain inside Nuxt 4.7.1) and 1 high (`tar` 7.5.24, reached only through the build-time file tracer `@vercel/nft` → `@mapbox/node-pre-gyp`) | `npm audit fix` applied (no change to these); npm's only offered fix is *downgrading* Nuxt to 4.6.3, which we decline. None of these packages run in the production page server (`.output`); they are build tools. Re-check on each Nuxt release |
| Python services (`pip-audit` 2.x) | **No known vulnerabilities** in any of the four environments: gateway (34 packages), mystery (59), kitchen (126), quiz (56). Every installed package was checked, none skipped | pip-audit ran from its own throwaway environment so the service environments were not changed: `pip freeze > frozen.txt`, then `pip-audit -r frozen.txt --no-deps --disable-pip`. Re-run before each release and after any dependency change |
| Caddy | **Pinned: v2.11.9 or newer.** Advisories read on 2026-12-05: 2026-06-08 high (Windows `file_server` encoded backslash, fixed 2.11.4); 2026-07-10 medium (`forward_auth` + `reverse_proxy` wrong upstream, fixed 2.11.5); 2026-10-13 low (hop-by-hop headers leaked, fixed 2.11.5); 2026-11-04 one high and four medium (`file_server`, `rewrite`, `file` matcher, `php_fastcgi`, private keys under `./caddy`, fixed 2.11.8). None published after 2.11.8 | We use only `reverse_proxy`, so most of these never applied, but 2.11.9 (the newest release, 2026-11-05) is the first after all fixes. The `Caddyfile` states the minimum; check with `caddy version` |
| Mailpit (development mailbox) | **Pinned: `axllent/mailpit:v1.34.1`** (was `:latest`). Advisories up to 2026-11-17 are all fixed by 1.34.0 or earlier (SMTP parser crash, thumbnail CPU/memory, WebSocket origin bypass, SSRF in Link Check) | Its web page is not published (port commented out in `docker-compose.yml`); it receives mail only from the gateway on the private network. Bump the pin after reading new advisories |

## Before you push

```
git check-ignore .env                 # must print .env
git log -p | findstr /i "sk- LLM_API_KEY= JWT_SECRET="   # Windows; use grep -iE on Linux — must print nothing with a value
```

A leaked key must be **revoked** at the provider, not just deleted from Git.
