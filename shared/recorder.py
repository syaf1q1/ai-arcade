"""Model-call recorder. Keeps CALLS in memory and appends one JSON line per call to a
per-service file so report.py (another process) can aggregate by run ID."""
import contextvars
import json
import threading
import time
import uuid
from datetime import datetime, timezone

from arcade import data_dir, setting

CALLS = []
RUN_ID = contextvars.ContextVar("run_id", default="")
REQUEST_ID = contextvars.ContextVar("request_id", default="")
_lock = threading.Lock()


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
    return row


def approx_tokens(text):
    """Used only for the fake model, which has no provider usage metadata."""
    return max(1, len(str(text)) // 4)
