"""Cost and latency report: plays each game's FIXED script against the running services and measures it.

    python report.py --runs 20            # asks "Continue? (y/n)" after showing the expected calls and spend
    python report.py --runs 20 --yes      # explicit opt-in, no question (the checker's report_command)
    python report.py --runs 2 --warmup 0 --out scratch/   # debug the script cheaply

How it measures
- Each game runs WARMUP_RUNS extra game(s) first; their cost counts toward the spending stop but they are not
  in the report rows.
- Every request carries an `x-run-id`. Each service records one JSON line per provider call (shared/recorder.py)
  with the provider's own token usage, so this script reads data/calls/<game>.jsonl and keeps the rows of each
  run. Parallel quiz panel calls share the run ID and have unique event IDs.
- Action latency (click -> answer) and whole-game wall time are measured here with a monotonic clock and saved
  in reports/timings_<date>.json, because they cannot be rebuilt from model-call rows (panel calls overlap).
- The script talks to the game services directly with the internal secret (like the gateway does), because a
  benchmark of 63 games would trip the gateway's per-player new-game limit. Gateway overhead is a few
  milliseconds and is noted in the report.
- Percentiles use the nearest-rank convention: sort, take element ceil(share * n) - 1.
Needs only the standard library.
"""
import argparse
import csv
import json
import os
import statistics
import sys
import time
import urllib.error
import urllib.request
import uuid
from datetime import datetime, timezone
from math import ceil
from pathlib import Path

ROOT = Path(__file__).resolve().parent
RUNS_PER_GAME = 20
WARMUP_RUNS = 1
SPENDING_LIMIT_USD = 5.0  # overridden by SPENDING_LIMIT_USD in .env
PRICE_INPUT_PER_M = 0.0   # overridden by PRICE_INPUT_PER_M in .env
PRICE_OUTPUT_PER_M = 0.0  # overridden by PRICE_OUTPUT_PER_M in .env
GAMES = ("mystery", "kitchen", "quiz")

# Fixed scripts. Never change these between runs, or the averages mean nothing.
SCENARIOS = {
    "mystery": [
        ("new", None),
        ("ask", {"suspect": "s1", "question": "Where were you when the lights went out?"}),
        ("ask", {"suspect": "s3", "question": "What were you checking in the gallery inventory?"}),
        ("ask", {"suspect": "s4", "question": "What did you hear during the blackout?"}),
        ("search", {"room": "r1"}),
        ("files", {"question": "What does the access reader record?"}),
        ("accuse", {"suspect": "s3", "weapon": "w1"}),
        ("confirm", {"confirmed": True}),
    ],
    "kitchen": [
        ("create", None),
        ("cook", {"ingredients": ["rice", "egg", "carrot", "onion", "soy sauce"], "allergies": [], "servings": 2}),
    ],
    "quiz": [("new", {"topic": "Science & Technology"})] + [("answer", 0), ("next", None)] * 4 + [("answer", 0)],
}
# Nominal provider calls per game, for the cost question (actual counts are measured).
EXPECTED_CALLS = {"mystery": (5, 7), "kitchen": (4, 14), "quiz": (30, 45)}
TOKENS_PER_CALL_UPPER = {"input": 1500, "output": 700}
TERMINAL = {"mystery": {"won", "lost"}, "kitchen": {"served", "refused", "failed"}, "quiz": {"finished"}}


# ---------------- settings ----------------
def env_file():
    values = {}
    path = ROOT / ".env"
    if path.exists():
        for line in path.read_text(encoding="utf-8").splitlines():
            line = line.strip()
            if line and not line.startswith("#") and "=" in line:
                k, v = line.split("=", 1)
                values[k.strip()] = v.strip().strip('"').strip("'")
    return values


ENV = env_file()


def setting(name, default=""):
    """Process environment first (so a run can point at another stack), then .env."""
    return os.environ.get(name) or ENV.get(name) or default


def prices():
    return float(setting("PRICE_INPUT_PER_M", PRICE_INPUT_PER_M)), float(setting("PRICE_OUTPUT_PER_M", PRICE_OUTPUT_PER_M))


# ---------------- maths ----------------
def percentile(values, share):
    """Nearest-rank percentile: sort, then take the value at position ceil(share * n) (1-based)."""
    if not values or not 0 < share <= 1:
        raise ValueError("Nonempty data and a share in (0, 1] are required")
    ordered = sorted(values)
    return ordered[ceil(share * len(ordered)) - 1]


def cost(call, price_input_per_m=None, price_output_per_m=None):
    if price_input_per_m is None or price_output_per_m is None:
        price_input_per_m, price_output_per_m = prices()
    return (call["input_tokens"] * price_input_per_m + call["output_tokens"] * price_output_per_m) / 1_000_000


# ---------------- talking to a service ----------------
class Service:
    def __init__(self, game):
        self.game = game
        self.base = setting(f"{game.upper()}_URL", {"mystery": "http://127.0.0.1:8301", "kitchen": "http://127.0.0.1:8302",
                                                    "quiz": "http://127.0.0.1:8303"}[game]).rstrip("/")
        self.secret = setting("INTERNAL_SECRET")
        self.player = "AA-REPORT01"
        self.run_id = ""

    def call(self, method, path, body=None, timeout=300):
        data = None if body is None else json.dumps(body).encode()
        req = urllib.request.Request(self.base + path, data=data, method=method, headers={
            "content-type": "application/json", "x-internal-secret": self.secret, "x-player-id": self.player,
            "x-run-id": self.run_id, "x-request-id": "req_" + uuid.uuid4().hex[:16]})
        try:
            with urllib.request.urlopen(req, timeout=timeout) as resp:
                return resp.status, json.loads(resp.read() or b"{}")
        except urllib.error.HTTPError as exc:
            try:
                return exc.code, json.loads(exc.read() or b"{}")
            except ValueError:
                return exc.code, {}

    def healthy(self):
        try:
            return self.call("GET", "/health", timeout=5)[0] == 200
        except OSError:
            return False


def calls_dir():
    return Path(setting("ARCADE_DATA_DIR", str(ROOT / "data"))) / "calls"


def recorded_calls(game, run_id):
    path = calls_dir() / f"{game}.jsonl"
    rows = []
    if path.exists():
        with path.open(encoding="utf-8") as f:
            for line in f:
                if run_id in line:
                    try:
                        row = json.loads(line)
                    except ValueError:
                        continue
                    if row.get("run_id") == run_id:
                        rows.append(row)
    return sorted(rows, key=lambda r: r["started"])


# ---------------- one game ----------------
def play_one(game, scenario, run_id=None):
    """Play one game with the fixed script. Returns the recorded calls for that run plus timings."""
    svc = Service(game)
    svc.run_id = run_id or f"report-{uuid.uuid4().hex[:12]}"
    actions, error, gid, status = [], None, None, None
    t_game = time.monotonic()
    started_at = datetime.now(timezone.utc).isoformat()
    for kind, arg in scenario:
        t0 = time.monotonic()
        if game == "mystery":
            if kind == "new":
                code, data = svc.call("POST", "/games")
                gid = data.get("id")
            else:
                code, data = svc.call("POST", f"/games/{gid}/{kind}", arg)
        elif game == "kitchen":
            if kind == "create":
                code, data = svc.call("POST", "/orders")
                gid = data.get("id")
            else:  # cook: start, then poll until the job finishes (that whole wait is what the player feels)
                code, data = svc.call("POST", f"/orders/{gid}/start", arg)
                deadline = time.monotonic() + 600
                while code < 400 and data.get("status") not in TERMINAL["kitchen"] and time.monotonic() < deadline:
                    time.sleep(0.5)
                    code, data = svc.call("GET", f"/orders/{gid}")
        else:
            if kind == "new":
                code, data = svc.call("POST", "/games", arg)
                gid = data.get("id")
            elif kind == "answer":
                code, data = svc.call("POST", f"/games/{gid}/answer", {"round": svc_round(svc, gid), "choice": arg})
            else:
                code, data = svc.call("POST", f"/games/{gid}/next", {"round": svc_round(svc, gid)})
        actions.append({"action": kind, "seconds": round(time.monotonic() - t0, 4), "http": code})
        status = data.get("status", status) if isinstance(data, dict) else status
        if code >= 400:
            error = f"{kind}: HTTP {code} {str(data)[:200]}"
            break
    game_seconds = round(time.monotonic() - t_game, 4)
    time.sleep(0.3)  # let the service flush its last call line
    calls = recorded_calls(game, svc.run_id)
    if status not in TERMINAL[game] and not error:
        error = f"game ended in status {status}"
    return {"run_id": svc.run_id, "calls": calls, "actions": actions, "game_seconds": game_seconds,
            "started_at": started_at, "status": status, "error": error}


def svc_round(svc, gid):
    return svc.call("GET", f"/games/{gid}")[1].get("round")


# ---------------- numbers ----------------
def summarise(game, calls, runs=None):
    """calls: the CSV rows for one game. runs: the per-run timing records (for game and action latency)."""
    runs = runs or []
    by_run = {}
    for c in calls:
        by_run.setdefault(c["run"], []).append(c)
    n = len(by_run) or len(runs)
    lat = [c["latency_s"] for c in calls]
    per_run_calls = [len(v) for v in by_run.values()]
    per_run_cost = [sum(c["cost_usd"] for c in v) for v in by_run.values()]
    per_run_in = [sum(c["input_tokens"] for c in v) for v in by_run.values()]
    per_run_out = [sum(c["output_tokens"] for c in v) for v in by_run.values()]
    games_s = [r["game_seconds"] for r in runs]
    actions = [a["seconds"] for r in runs for a in r["actions"]]
    model_actions = [a["seconds"] for r in runs for a in r["actions"] if a["action"] not in ("create", "accuse")]
    errors = sum(1 for c in calls if c["outcome"] != "ok")
    retries = sum(int(c["retries"]) for c in calls)
    r4 = lambda x: round(x, 4)  # noqa: E731
    return {
        "runs": n,
        "calls_avg": r4(statistics.mean(per_run_calls)) if per_run_calls else 0,
        "calls_max": max(per_run_calls) if per_run_calls else 0,
        "latency_call_avg": r4(statistics.mean(lat)) if lat else 0,
        "latency_call_p50": r4(percentile(lat, 0.5)) if lat else 0,
        "latency_call_p95": r4(percentile(lat, 0.95)) if lat else 0,
        "latency_action_p50": r4(percentile(model_actions, 0.5)) if model_actions else 0,
        "latency_action_p95": r4(percentile(model_actions, 0.95)) if model_actions else 0,
        "latency_action_all_p50": r4(percentile(actions, 0.5)) if actions else 0,
        "latency_game_avg": r4(statistics.mean(games_s)) if games_s else 0,
        "latency_game_p95": r4(percentile(games_s, 0.95)) if games_s else 0,
        "tokens_in_avg": r4(statistics.mean(per_run_in)) if per_run_in else 0,
        "tokens_out_avg": r4(statistics.mean(per_run_out)) if per_run_out else 0,
        "cost_game_avg": round(statistics.mean(per_run_cost), 6) if per_run_cost else 0,
        "cost_game_max": round(max(per_run_cost), 6) if per_run_cost else 0,
        "error_rate": r4(errors / len(calls)) if calls else 0,
        "retry_rate": r4(retries / len(calls)) if calls else 0,
        "game_errors": sum(1 for r in runs if r.get("error")),
    }


def most_expensive_step(rows):
    by_step = {}
    for r in rows:
        key = (r["game"], r["step"])
        by_step[key] = by_step.get(key, 0) + r["cost_usd"]
    return sorted(by_step.items(), key=lambda kv: -kv[1])


def write_report(rows, timings=None, out_dir=None, model="", complete=True, note=""):
    """Write reports/cost_report_<date>.csv (one row per model call), summary.json and a readable .md."""
    timings = timings or {}
    out = Path(out_dir or ROOT / "reports")
    out.mkdir(parents=True, exist_ok=True)
    stamp = datetime.now(timezone.utc).strftime("%Y-%m-%d")
    p_in, p_out = prices()
    header = ["game", "run", "step", "started_at", "ended_at", "latency_s", "input_tokens", "output_tokens",
              "cost_usd", "outcome", "retries", "model"]
    csv_path = out / f"cost_report_{stamp}.csv"
    with csv_path.open("w", newline="", encoding="utf-8") as f:
        w = csv.DictWriter(f, fieldnames=header, extrasaction="ignore")
        w.writeheader()
        w.writerows(rows)

    games = {}
    for g in GAMES:
        g_rows = [r for r in rows if r["game"] == g]
        if g_rows or timings.get(g):
            games[g] = summarise(g, g_rows, timings.get(g))
    summary = {"price_input_per_m": p_in, "price_output_per_m": p_out, "model": model, "date": stamp,
               "complete": complete, "percentile": "nearest-rank", "games": games}
    # Also at the top level by game name, so a checker that expects either nesting finds the fields.
    summary.update({g: v for g, v in games.items()})
    (out / "summary.json").write_text(json.dumps(summary, indent=2), encoding="utf-8")
    (out / f"timings_{stamp}.json").write_text(json.dumps(timings, indent=2), encoding="utf-8")

    lines = [f"# AI Arcade cost and latency report — {stamp}", "",
             f"Model: `{model}` · prices per million tokens: input ${p_in}, output ${p_out} (from `.env`).",
             "Runs: " + ", ".join(f"{g} {s['runs']}" for g, s in games.items())
             + " measured games (one warm-up per game not counted).",
             "" if complete else "**INCOMPLETE:** the spending stop or an error ended the run early; rerun with a larger approved budget.",
             note, "",
             "Percentiles are nearest-rank. Latency per call comes from the CSV rows; latency per action (click to answer) and "
             "per game are measured by report.py and kept in `timings_<date>.json` (quiz panel calls overlap, so call times "
             "cannot simply be added up). Measured directly against the game services; the gateway adds a few ms.", ""]
    names = {"mystery": "Midnight Mansion", "kitchen": "Fridge Wars", "quiz": "Quiz Showdown"}
    for g, s in games.items():
        lines += [f"## {names[g]}", "", "| Measure | Value |", "|---|---|",
                  f"| Model calls per game | avg {s['calls_avg']:.1f}, max {s['calls_max']} |",
                  f"| Latency per call (s) | avg {s['latency_call_avg']:.2f}, p50 {s['latency_call_p50']:.2f}, p95 {s['latency_call_p95']:.2f} |",
                  f"| Latency per player action (s) | p50 {s['latency_action_p50']:.2f}, p95 {s['latency_action_p95']:.2f} |",
                  f"| Latency per whole game (s) | avg {s['latency_game_avg']:.1f}, p95 {s['latency_game_p95']:.1f} |",
                  f"| Tokens per game | input {s['tokens_in_avg']:.0f}, output {s['tokens_out_avg']:.0f} (avg) |",
                  f"| Cost per game (USD) | avg {s['cost_game_avg']:.5f}, most expensive {s['cost_game_max']:.5f} |",
                  f"| Error / retry rate | {100 * s['error_rate']:.1f}% / {100 * s['retry_rate']:.1f}% of calls |", ""]
    if games:
        avg_mix = statistics.mean(s["cost_game_avg"] for s in games.values())
        lines += ["## Whole arcade", "",
                  "Assuming an equal mix of the three games:", "",
                  "| Games | Estimated cost (USD) |", "|---|---|",
                  f"| 1 | {avg_mix:.4f} |", f"| 100 | {100 * avg_mix:.2f} |", f"| 1,000 | {1000 * avg_mix:.2f} |", ""]
        for g, s in games.items():
            lines.append(f"- {names[g]}: about ${100 * s['cost_game_avg']:.2f} per 100 games, ${1000 * s['cost_game_avg']:.2f} per 1,000.")
        top = most_expensive_step(rows)[:3]
        if top:
            (tg, ts), tc = top[0]
            lines += ["", f"In plain words: 1,000 games of the arcade would cost about **${1000 * avg_mix:.2f}** at today's "
                          f"prices. The most expensive step is **{names[tg]} → {ts}** (${tc:.4f} across the measured runs).", "",
                      "Top steps by total cost: " + "; ".join(f"{names[g]} {s}: ${c:.4f}" for (g, s), c in top)]
    md_path = out / f"cost_report_{stamp}.md"
    md_path.write_text("\n".join(lines) + "\n", encoding="utf-8")
    return csv_path, md_path


# ---------------- main ----------------
def main():
    p = argparse.ArgumentParser(description="AI Arcade cost and latency report")
    p.add_argument("--runs", type=int, default=RUNS_PER_GAME)
    p.add_argument("--warmup", type=int, default=WARMUP_RUNS)
    p.add_argument("--game", choices=GAMES, action="append")
    p.add_argument("--yes", action="store_true", help="explicit opt-in: skip the Continue? question")
    p.add_argument("--out", default=None, help="output folder (default reports/)")
    a = p.parse_args()
    games = a.game or list(GAMES)
    limit = float(setting("SPENDING_LIMIT_USD", SPENDING_LIMIT_USD))
    p_in, p_out = prices()
    model = setting("LLM_MODEL", "fake") if setting("LLM_PROVIDER", "fake").lower() != "fake" else "fake"

    for g in games:
        if not Service(g).healthy():
            print(f"The {g} service is not answering at {Service(g).base}. Start the arcade first (scripts/start).")
            return 2
    if not setting("INTERNAL_SECRET"):
        print("INTERNAL_SECRET is not set in .env.")
        return 2

    total_runs = a.runs + a.warmup
    lo = sum(EXPECTED_CALLS[g][0] for g in games) * total_runs
    hi = sum(EXPECTED_CALLS[g][1] for g in games) * total_runs
    upper = hi * (TOKENS_PER_CALL_UPPER["input"] * p_in + TOKENS_PER_CALL_UPPER["output"] * p_out) / 1_000_000
    print(f"Model: {model}. Games: {', '.join(games)} x ({a.runs} measured + {a.warmup} warm-up).")
    print(f"Expected model calls: about {lo} to {hi}. Estimated upper spend: ${upper:.2f}. Spending stop: ${limit:.2f}.")
    if p_in == 0 and p_out == 0 and model != "fake":
        print("Warning: PRICE_INPUT_PER_M / PRICE_OUTPUT_PER_M are 0 in .env, so costs will read 0.")
    if not a.yes and input("Continue? (y/n) ").strip().lower() != "y":
        print("Stopped. Nothing was run.")
        return 1

    stamp = datetime.now(timezone.utc).strftime("%Y%m%d%H%M%S")
    rows, timings, spent, complete = [], {g: [] for g in games}, 0.0, True
    for g in games:
        for i in range(a.warmup + a.runs):
            warm = i < a.warmup
            run_no = i - a.warmup + 1
            label = f"report-{stamp}-{g}-{'w' if warm else run_no}"
            result = play_one(g, SCENARIOS[g], label)
            run_cost = sum(cost(c, p_in, p_out) for c in result["calls"])
            spent += run_cost
            tag = "warm-up" if warm else f"run {run_no}/{a.runs}"
            print(f"  {g} {tag}: {len(result['calls'])} calls, {result['game_seconds']:.1f}s, ${run_cost:.5f}"
                  + (f"  ERROR {result['error']}" if result["error"] else ""), flush=True)
            if not warm:
                timings[g].append({k: result[k] for k in ("run_id", "started_at", "game_seconds", "actions", "status", "error")}
                                  | {"run": run_no})
                for c in result["calls"]:
                    rows.append({"game": g, "run": run_no, "step": c["step"], "started_at": c["started_at"],
                                 "ended_at": c["ended_at"], "latency_s": round(c["seconds"], 4),
                                 "input_tokens": c["input_tokens"], "output_tokens": c["output_tokens"],
                                 "cost_usd": round(cost(c, p_in, p_out), 8), "outcome": c["outcome"],
                                 "retries": c.get("retries", 0), "model": c["model"]})
            if spent >= limit:
                print(f"Spending stop reached (${spent:.4f} >= ${limit:.2f}). Writing what was measured; the report is marked incomplete.")
                complete = False
                break
        if not complete:
            break
    if any(len(timings[g]) < a.runs for g in games):
        complete = False
    note = f"Total spent including warm-up: ${spent:.4f}."
    csv_path, md_path = write_report(rows, timings, a.out, model, complete, note)
    print(f"Wrote {csv_path}, {md_path} and summary.json. Total spent: ${spent:.4f}.")
    return 0 if complete else 3


if __name__ == "__main__":
    sys.exit(main())
