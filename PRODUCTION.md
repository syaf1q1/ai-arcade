# Before real players: production plan

Targets below are **proposed starting points**, not measurements. Replace them with numbers from
`reports/cost_report_<date>.md` once the 20-run real benchmark has been done.

## 1. Evaluation in production

| Item | Plan |
|---|---|
| On every change (CI) | all service tests + `python -m pytest tests -q` + `python evals/run.py --model fake` (60 cases, free, ~1 min). The PR cannot merge unless the command exits 0 |
| Before a release, or any model / prompt / framework upgrade | `python evals/run.py --model real --repeats 3` within an approved budget; attacks and safety cases must be 100%, normal/edge ≥ 90% |
| Quality | model-graded rubric (1–5) for "suspect in character", "recipe clear and practical", "quiz question clear and unambiguous", checked against a hand-graded sample of 10 per game each release |
| Live sampling | a small, consent-aware, redacted sample each week (no emails, no free text from players beyond the game input); every real failure becomes a new eval case |
| History | results kept in `evals/results/<date>.json` so this week can be compared with last week |

## 2. Latency and cost

| Monitor | Proposed alert / response |
|---|---|
| p50 / p95 latency per game, model and action (from `x-request-id` → service → call rows) | p95 above the measured baseline × 1.5 for 10 minutes → check the provider status and the kitchen job queue; consider the smaller model for simple steps |
| Error and retry rate per game and step | errors > 5 % of calls over 10 minutes (with at least 50 calls) → inspect sanitized traces; if a provider outage, show "AI is resting" and stop starting new games |
| Cost per game, per player per day, total per month | alert at 80 % of the monthly budget; the gateway hard-stops model actions at 100 % of `SPENDING_LIMIT_USD` per day (503 with a plain message) |
| Per-player abuse | spikes of 429s from one Game ID or IP → review; limits already cap the damage |
| Redis / database / job health | gateway health check failing, Redis down (falls back to per-process limits — alert, because limits are no longer shared), kitchen jobs stuck > 5 min → restart worker; durable jobs are marked failed and the player can retry |
| Safety | any confirmed secret leak, allergy bypass or forged score is a **release blocker**: disable the affected game (lobby shows it closed), roll back to the previous image, add the case to the evals |
| Model / prompt version | record the model name in every call row; rerun the real eval and the benchmark after any change |

Rollback: every release is a tagged image set; `docker compose` with the previous tag restores it. Database migrations
must be backward compatible for one release.

## 3. Logs

Format: one JSON object per line (`shared/logs.py`), fields from an **allowlist** — any other field name is dropped and every value
is cut to a string of at most 120 characters. Callers pass only IDs, numbers and reason codes, never objects. The web
server's own lines (start, stop, warnings) go through the same JSON formatter (`event: "server"`, error type only, no
stack trace), and its plain-text access log is off: every service writes its own `request` line with the request ID
instead (the game services skip Docker's 10-second `/health` checks). Every line of `docker compose logs` for the four
Python services is JSON. Example:

```json
{"time": "2026-12-04T02:44:48Z", "service": "kitchen", "level": "INFO", "request_id": "req_…", "player_id": "AA-…", "game_id": "864f…", "event": "job_started"}
```

| Log | Never log |
|---|---|
| request ID (made by the gateway, passed to the game and into every model-call row), service, route, status code, duration | passwords or password hashes |
| player's public Game ID, game ID, step / agent / attempt / round | cookies, JWTs, refresh or reset tokens, reset links |
| outcome and reason **codes** (`allergen`, `low_score`, `rate_limited`, `model_unavailable`) | the model API key, `INTERNAL_SECRET`, `JWT_SECRET` |
| model name, tokens in/out, latency, retries | full prompts or model replies in ordinary logs |
| rate-limit hits and safety refusals (code only) | the mystery solution, quiz answer keys |
| each model call: `model_call` line with model, input/output tokens, `duration_ms`, `cost_usd`, outcome, retries (`shared/recorder.py`) | email addresses, raw player text (questions, ingredient lists) |

- One request ID per click: Nuxt → gateway (`X-Request-Id` on the response) → game service → model-call row, so a single
  click can be followed end to end. Background kitchen jobs keep the run/request ID.
- Traces with prompts, when needed for debugging, go to a protected trace tool (self-hosted Langfuse or Phoenix),
  developer-only access, short retention (7 days), with keys, answer keys and personal data scrubbed before export.
- Rotation and retention: in the developer build, `docker-compose.yml` caps each container's log at 5 files of 10 MB
  and deletes the oldest (`x-logging`); the Player build starts fresh log files on every launch. In production: daily
  rotation, 14 days for application logs, 90 days for aggregated metrics. Logs are never
  committed to Git (`*.log`, `data/` are ignored).
