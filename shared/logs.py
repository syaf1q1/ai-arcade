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
    "model", "input_tokens", "output_tokens", "retries", "cost_usd", "message",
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


class JsonFormatter(logging.Formatter):
    """Turns the web server's own lines (startup, shutdown, warnings) into the same JSON shape as log_event.
    Only the message text is kept (cut to 120 characters); exception details are reduced to the error type, so a
    stack trace never reaches the log."""

    def __init__(self, service="arcade"):
        super().__init__()
        self.service = service

    def format(self, record):
        out = {"time": datetime.fromtimestamp(record.created, timezone.utc).isoformat(), "service": self.service,
               "level": record.levelname, "event": "server", "message": record.getMessage()[:120]}
        if record.exc_info and record.exc_info[0]:
            out["reason"] = record.exc_info[0].__name__
        return json.dumps(out)


def log_config(service):
    """logging.dictConfig settings: uvicorn and every library logger write the same JSON lines to stdout."""
    handler = {"class": "logging.StreamHandler", "formatter": "json", "stream": "ext://sys.stdout"}
    return {
        "version": 1,
        "disable_existing_loggers": False,
        "formatters": {"json": {"()": "logs.JsonFormatter", "service": service}},
        "handlers": {"default": handler},
        "loggers": {"uvicorn": {"handlers": ["default"], "level": "INFO", "propagate": False},
                    "uvicorn.error": {"level": "INFO"},
                    "uvicorn.access": {"handlers": [], "level": "WARNING", "propagate": False}},
        # Libraries (Google ADK, CrewAI, httpx…) log through the root logger. Without a handler Python prints their
        # warnings as plain text with a full stack trace, which can quote model output. Send them through the same
        # JSON formatter: message cut to 120 characters, error type only.
        "root": {"handlers": ["default"], "level": "WARNING"},
    }


def serve(app, service, host, port):
    """Start uvicorn with JSON logs. Its plain-text access log is off: every service writes its own JSON
    "request" line (with the request ID) instead."""
    import uvicorn
    uvicorn.run(app, host=host, port=port, log_config=log_config(service), access_log=False)
