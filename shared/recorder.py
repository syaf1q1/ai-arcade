"""Model-call recorder. Keeps CALLS in memory and appends one JSON line per call to a
per-service file so report.py (another process) can aggregate by run ID."""
import contextvars
import json
import threading
import time
import uuid
from datetime import datetime, timezone

from arcade import data_dir, setting
from logs import log_event

CALLS = []
RUN_ID = contextvars.ContextVar("run_id", default="")
REQUEST_ID = contextvars.ContextVar("request_id", default="")
# The player's chosen language ("en" or "ms"), sent by the gateway in the x-lang header.
LANG = contextvars.ContextVar("lang", default="en")
MALAY_RULE = ("Write every sentence you produce in Bahasa Malaysia (Malay), in natural, simple language. "
              "Keep people's names, JSON field names and any fixed codes or values you are told to use exactly as given.")
_lock = threading.Lock()


def lang_from(value):
    """Only two languages exist; anything else means English."""
    return "ms" if str(value or "").strip().lower() == "ms" else "en"


def language_rule(lang=None):
    """Extra system-prompt sentence for the player's language (empty for English)."""
    return "\n" + MALAY_RULE if (lang or LANG.get()) == "ms" else ""


def _iso(ts):
    return datetime.fromtimestamp(ts, timezone.utc).isoformat()


def record(game, step, started, input_tokens, output_tokens, model, outcome="ok", retries=0, run_id=None):
    ended = time.time()
    row = {
        "event_id": uuid.uuid4().hex,
        "run_id": run_id if run_id is not None else RUN_ID.get(),
        "request_id": REQUEST_ID.get(),
        "game": game, "step": step, "started": started, "seconds": round(ended - started, 4),
        "started_at": _iso(started), "ended_at": _iso(ended),
        "input_tokens": int(input_tokens or 0), "output_tokens": int(output_tokens or 0),
        "model": model, "outcome": outcome, "retries": retries,
    }
    with _lock:
        CALLS.append(row)
        if len(CALLS) > 5000:
            del CALLS[:1000]
        if setting("RECORD_CALLS", "1") == "1":
            path = data_dir("calls") / f"{game}.jsonl"
            with path.open("a", encoding="utf-8") as f:
                f.write(json.dumps(row) + "\n")
    # the structured log line for this call (PRODUCTION.md: model, tokens, latency, cost; never the prompt or reply)
    try:
        cost = (row["input_tokens"] * float(setting("PRICE_INPUT_PER_M", "0") or 0)
                + row["output_tokens"] * float(setting("PRICE_OUTPUT_PER_M", "0") or 0)) / 1_000_000
    except ValueError:
        cost = 0.0
    log_event(game, "model_call", level="INFO" if outcome == "ok" else "WARNING", request_id=row["request_id"],
              run_id=row["run_id"], game=game, step=step, model=model, input_tokens=row["input_tokens"],
              output_tokens=row["output_tokens"], duration_ms=int(row["seconds"] * 1000), cost_usd=round(cost, 8),
              outcome=outcome, retries=retries)
    return row


def approx_tokens(text):
    """Used only for the fake model, which has no provider usage metadata."""
    return max(1, len(str(text)) // 4)
