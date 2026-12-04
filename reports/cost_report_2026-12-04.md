# AI Arcade cost and latency report — 2026-12-04

Model: `gpt-6-luna` · prices per million tokens: input $0.1, output $0.5 (from `.env`).
Runs: mystery 20, kitchen 20, quiz 20 measured games (one warm-up per game not counted).

Total spent including warm-up: $0.0566.

Percentiles are nearest-rank. Latency per call comes from the CSV rows; latency per action (click to answer) and per game are measured by report.py and kept in `timings_<date>.json` (quiz panel calls overlap, so call times cannot simply be added up). Measured directly against the game services; the gateway adds a few ms.

## Midnight Mansion

| Measure | Value |
|---|---|
| Model calls per game | avg 5.0, max 5 |
| Latency per call (s) | avg 1.26, p50 1.17, p95 1.92 |
| Latency per player action (s) | p50 1.05, p95 1.88 |
| Latency per whole game (s) | avg 6.4, p95 7.2 |
| Tokens per game | input 864, output 229 (avg) |
| Cost per game (USD) | avg 0.00020, most expensive 0.00025 |
| Error / retry rate | 0.0% / 0.0% of calls |

## Fridge Wars

| Measure | Value |
|---|---|
| Model calls per game | avg 4.8, max 7 |
| Latency per call (s) | avg 4.32, p50 3.14, p95 8.15 |
| Latency per player action (s) | p50 21.00, p95 34.83 |
| Latency per whole game (s) | avg 21.2, p95 34.8 |
| Tokens per game | input 4073, output 1501 (avg) |
| Cost per game (USD) | avg 0.00116, most expensive 0.00190 |
| Error / retry rate | 0.0% / 0.0% of calls |

## Quiz Showdown

| Measure | Value |
|---|---|
| Model calls per game | avg 30.5, max 35 |
| Latency per call (s) | avg 1.59, p50 1.55, p95 2.08 |
| Latency per player action (s) | p50 0.05, p95 4.56 |
| Latency per whole game (s) | avg 22.9, p95 50.8 |
| Tokens per game | input 4418, output 1796 (avg) |
| Cost per game (USD) | avg 0.00134, most expensive 0.00162 |
| Error / retry rate | 0.0% / 0.0% of calls |

## Whole arcade

Assuming an equal mix of the three games:

| Games | Estimated cost (USD) |
|---|---|
| 1 | 0.0009 |
| 100 | 0.09 |
| 1,000 | 0.90 |

- Midnight Mansion: about $0.02 per 100 games, $0.20 per 1,000.
- Fridge Wars: about $0.12 per 100 games, $1.16 per 1,000.
- Quiz Showdown: about $0.13 per 100 games, $1.34 per 1,000.

In plain words: 1,000 games of the arcade would cost about **$0.90** at today's prices. The most expensive step is **Fridge Wars → chef** ($0.0153 across the measured runs).

Top steps by total cost: Fridge Wars chef: $0.0153; Quiz Showdown contestant: $0.0109; Quiz Showdown writer: $0.0068

## One change, tested by re-running: cache the room atmosphere line

**Change.** In Midnight Mansion, searching a room asked the model for a fresh "atmosphere" sentence every game,
although the room never changes. Now each room asks once per language and the line is reused
(`mystery/graph.py`, `_ATMOSPHERE`; test `mystery/tests/test_atmosphere_cache.py`). Evidence still comes only from code.

**Re-run.** The same fixed Midnight Mansion script, 20 measured games plus one warm-up, same model and prices
(`reports/compare_mystery_cache/`).

| Midnight Mansion | Before | After (cache) |
|---|---|---|
| Model calls per game | 5.0 | **4.0** |
| Cost per game (USD) | 0.00020 | **0.00014** (-30%) |
| Output tokens per game | 229 | 118 |
| Search action, median (s) | 1.74 | **0.03** |
| Player action p50 / p95 (s) | 1.05 / 1.88 | 0.89 / 1.70 |
| Whole game, median (s) | 6.25 | **4.85** |
| Whole game, p95 (s) | 7.2 | 13.6 |

The whole-game p95 got worse because four of the 20 runs (runs 4 to 7) had slow provider replies to the suspect
questions, which the change does not touch; the median game, the search action and the cost all improved. At
1,000 Midnight Mansion games this saves about $0.06 and roughly 1.7 seconds of waiting per room searched.
