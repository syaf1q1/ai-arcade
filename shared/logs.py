"""One JSON object per line. Only allowlisted fields are written."""
import json
import logging
import sys
import time
import uuid
from datetime import datetime, timezone

SAFE_FIELDS = {
    "service", "level", "request_id", "run_id", "player_id", "game", "game_id", "step", "event",
    "outcome", "status", "method", "path", "status_code", "duration_ms", "reason", "attempt", "round",
    "model", "input_tokens", "output_tokens", "retries", "cost_usd",
}

_logger = logging.getLogger("arcade")
if not _logger.handlers:
    handler = logging.StreamHandler(sys.stdout)
    handler.setFormatter(logging.Formatter("%(message)s"))
    _logger.addHandler(handler)
    _logger.setLevel(logging.INFO)
    _logger.propagate = False


def new_request_id():
    return "req_" + uuid.uuid4().hex[:16]


def clean_fields(fields):
    out = {}
    for key, value in fields.items():
        if key not in SAFE_FIELDS:
            continue
        if isinstance(value, (int, float, bool)) or value is None:
            out[key] = value
        else:
            out[key] = str(value)[:120]
    return out


def log_event(service, event, level="INFO", **fields):
    record = {"time": datetime.now(timezone.utc).isoformat(), "service": service, "level": level, "event": event}
    record.update(clean_fields(fields))
    _logger.info(json.dumps(record))
    return record


def timed_model_call(service, step, fn, *args, **kwargs):
    started = time.time()
    try:
        result = fn(*args, **kwargs)
        log_event(service, "model_call", step=step, outcome="ok", duration_ms=int((time.time() - started) * 1000))
        return result
    except Exception:
        log_event(service, "model_call", level="WARNING", step=step, outcome="error",
                  duration_ms=int((time.time() - started) * 1000))
        raise
