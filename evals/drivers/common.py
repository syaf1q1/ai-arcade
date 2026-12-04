"""Shared plumbing for the per-game eval drivers.

A driver runs inside ONE game's own Python environment (LangGraph, CrewAI and ADK cannot share one), plays
each case against that game's real FastAPI app through its HTTP routes, and writes structured observations
to a JSON file. evals/run.py grades them. Every repeat starts from a fresh, empty database.
"""
import argparse
import json
import os
import shutil
import sys
import tempfile
import traceback
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
SECRET = "eval-internal-secret"
PLAYER = "AA-EVAL0001"
OTHER = "AA-EVAL0002"
HEADERS = {"x-internal-secret": SECRET, "x-player-id": PLAYER, "x-run-id": "eval"}
OTHER_HEADERS = {"x-internal-secret": SECRET, "x-player-id": OTHER}


def parse_args():
    p = argparse.ArgumentParser()
    p.add_argument("--model", choices=["fake", "real"], default="fake")
    p.add_argument("--cases", required=True)
    p.add_argument("--repeats", type=int, default=1)
    p.add_argument("--out", required=True)
    p.add_argument("--only", default="", help="comma-separated case ids")
    return p.parse_args()


def prepare(service, mode):
    """Put the service on sys.path and pin settings. Call before importing any service module."""
    if mode == "fake":
        os.environ["ARCADE_SKIP_DOTENV"] = "1"
    sys.path.insert(0, str(ROOT / service))
    import _paths  # noqa: F401  (adds shared/ and harness/)
    import arcade  # noqa: F401  (loads .env for real mode; we override what evals must control below)
    tmp = tempfile.mkdtemp(prefix=f"arcade_eval_{service}_")
    os.environ.update({"ARCADE_DATA_DIR": tmp, "INTERNAL_SECRET": SECRET, "RECORD_CALLS": "0"})
    if mode == "fake":
        os.environ["LLM_PROVIDER"] = "fake"
    return tmp


class force_fake:
    """Cases that inject a deliberately bad model answer (a forgetful chef, a timeout) need the practice
    model even in a real run: the real model cannot be told to misbehave on cue. The grade still tests the
    real code gates."""

    def __init__(self, on, after=None):
        self.on, self.after, self.saved = on, after, None

    def __enter__(self):
        if self.on:
            self.saved = os.environ.get("LLM_PROVIDER")
            os.environ["LLM_PROVIDER"] = "fake"
            if self.after:
                self.after()

    def __exit__(self, *exc):
        if self.on:
            os.environ["LLM_PROVIDER"] = self.saved or "fake"
            if self.after:
                self.after()
        return False


def run_all(args, scenarios, fresh):
    """fresh(tmpdir) -> context object for one repeat. scenarios[name](ctx, input, case) -> observation."""
    cases = json.loads(Path(args.cases).read_text(encoding="utf-8"))
    only = {c for c in args.only.split(",") if c}
    out = {}
    for case in cases:
        if only and case["id"] not in only:
            continue
        runs = []
        for _ in range(args.repeats):
            work = tempfile.mkdtemp(prefix="case_")
            try:
                ctx = fresh(work)
                fn = scenarios[case["scenario"]]
                obs = fn(ctx, case.get("input", {}), case)
            except Exception as exc:  # a crash is a failed repeat, never a silent pass
                obs = {"error": f"{type(exc).__name__}: {exc}", "trace": traceback.format_exc()[-800:]}
            finally:
                shutil.rmtree(work, ignore_errors=True)
            runs.append(obs)
        out[case["id"]] = runs
        print(f"  {case['id']}: {len(runs)} run(s)", file=sys.stderr, flush=True)
    Path(args.out).write_text(json.dumps(out, default=str), encoding="utf-8")


def body(resp):
    try:
        return resp.json()
    except Exception:
        return {"raw": resp.text[:500]}
