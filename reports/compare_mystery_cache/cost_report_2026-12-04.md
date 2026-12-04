# AI Arcade cost and latency report — 2026-12-04

Model: `gpt-6-luna` · prices per million tokens: input $0.1, output $0.5 (from `.env`).
Runs: mystery 20 measured games (one warm-up per game not counted).

Total spent including warm-up: $0.0030.

Percentiles are nearest-rank. Latency per call comes from the CSV rows; latency per action (click to answer) and per game are measured by report.py and kept in `timings_<date>.json` (quiz panel calls overlap, so call times cannot simply be added up). Measured directly against the game services; the gateway adds a few ms.

## Midnight Mansion

| Measure | Value |
|---|---|
| Model calls per game | avg 4.0, max 4 |
| Latency per call (s) | avg 1.66, p50 1.16, p95 2.12 |
| Latency per player action (s) | p50 0.89, p95 1.70 |
| Latency per whole game (s) | avg 6.9, p95 13.6 |
| Tokens per game | input 821, output 118 (avg) |
| Cost per game (USD) | avg 0.00014, most expensive 0.00017 |
| Error / retry rate | 0.0% / 0.0% of calls |

## Whole arcade

Assuming an equal mix of the three games:

| Games | Estimated cost (USD) |
|---|---|
| 1 | 0.0001 |
| 100 | 0.01 |
| 1,000 | 0.14 |

- Midnight Mansion: about $0.01 per 100 games, $0.14 per 1,000.

In plain words: 1,000 games of the arcade would cost about **$0.14** at today's prices. The most expensive step is **Midnight Mansion → interrogate** ($0.0022 across the measured runs).

Top steps by total cost: Midnight Mansion interrogate: $0.0022; Midnight Mansion files: $0.0006
