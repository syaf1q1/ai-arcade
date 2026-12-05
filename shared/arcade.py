"""Shared settings for every AI Arcade service.

Each service puts this folder on sys.path, so `from arcade import setting` works
in all four Python environments without installing a package.
"""
import hmac
import json
import os
import threading
from pathlib import Path

from dotenv import load_dotenv

ROOT = Path(__file__).resolve().parent.parent
# The project .env wins over variables inherited from the parent process (an IDE or launcher may carry
# another project's LLM_* or REDIS_URL). Tests set ARCADE_SKIP_DOTENV=1 to stay hermetic; containers
# get their settings from the environment and have no .env file.
if os.environ.get("ARCADE_SKIP_DOTENV") != "1":
    load_dotenv(ROOT / ".env", override=True)

DEFAULTS = {"LLM_PROVIDER": "fake", "LLM_MODEL": "fake", "LLM_API_KEY": "", "LLM_BASE_URL": ""}


def setting(name, default=None):
    """Read a setting from the environment / .env. A missing required setting stops start-up."""
    value = os.environ.get(name, "").strip()
    if value:
        return value
    if default is None:
        raise RuntimeError(f"{name} is not set. Add it to .env")
    return default


def api_docs():
    """FastAPI docs pages (/docs, /redoc, /openapi.json). Off unless API_DOCS=true: they map every route,
    so keep them off on any public server."""
    if setting("API_DOCS", "false").lower() in ("1", "true", "yes", "on"):
        return {"docs_url": "/docs", "redoc_url": "/redoc", "openapi_url": "/openapi.json"}
    return {"docs_url": None, "redoc_url": None, "openapi_url": None}


def int_setting(name, default):
    return int(setting(name, str(default)))


def float_setting(name, default):
    return float(setting(name, str(default)))


def llm_settings():
    values = {name: setting(name, default) for name, default in DEFAULTS.items()}
    if values["LLM_PROVIDER"].lower() != "fake" and not values["LLM_API_KEY"]:
        raise RuntimeError("LLM_API_KEY is not set. Add it to .env or use LLM_PROVIDER=fake")
    return values


def is_fake():
    return setting("LLM_PROVIDER", "fake").lower() == "fake"


_NO_TEMPERATURE = {"flag": False}
_LIMITS_LOCK = threading.Lock()


def _limits_file():
    return Path(setting("ARCADE_DATA_DIR", str(ROOT / "data"))) / "model_limits.json"


def _model_key():
    """Which model a remembered limit belongs to: provider, address and model name (never the key)."""
    return "|".join(setting(n, "").lower() for n in ("LLM_PROVIDER", "LLM_BASE_URL", "LLM_MODEL"))


def _read_limits():
    try:
        data = json.loads(_limits_file().read_text(encoding="utf-8"))
        return data if isinstance(data, dict) else {}
    except (OSError, ValueError):
        return {}


def send_temperature():
    """False when LLM_TEMPERATURE=default, or once the provider has rejected a custom temperature for this model.
    The rejection is saved in the data folder, so after a restart the first request does not have to fail again."""
    if setting("LLM_TEMPERATURE", "auto").lower() == "default" or _NO_TEMPERATURE["flag"]:
        return False
    if "no_temperature" in _read_limits().get(_model_key(), []):
        _NO_TEMPERATURE["flag"] = True
        return False
    return True


def note_model_error(exc):
    """Remember provider limits we can work around. Returns True when a retry without temperature makes sense."""
    text = str(exc).lower()
    if "temperature" in text and ("unsupported" in text or "not support" in text or "only the default" in text):
        already = _NO_TEMPERATURE["flag"]
        _NO_TEMPERATURE["flag"] = True
        _remember("no_temperature")
        return not already
    return False


def _remember(limit):
    """Save a model limit for later starts. Best effort: if the folder is read-only the arcade still works."""
    with _LIMITS_LOCK:
        limits = _read_limits()
        known = limits.setdefault(_model_key(), [])
        if limit in known:
            return
        known.append(limit)
        path = _limits_file()
        try:
            path.parent.mkdir(parents=True, exist_ok=True)
            tmp = path.with_name(f"{path.name}.{os.getpid()}.tmp")
            tmp.write_text(json.dumps(limits, indent=1), encoding="utf-8")
            os.replace(tmp, path)
        except OSError:
            pass


def data_dir(service):
    """Where a service keeps its durable files (SQLite, checkpoints). Created on demand."""
    path = Path(setting("ARCADE_DATA_DIR", str(ROOT / "data"))) / service
    path.mkdir(parents=True, exist_ok=True)
    return path


def check_internal(secret, player_id):
    """Plain function behind from_gateway, so it can be unit tested without FastAPI."""
    expected = setting("INTERNAL_SECRET")
    return bool(player_id) and hmac.compare_digest(secret.encode(), expected.encode())


try:  # FastAPI is installed in every service env, but keep arcade importable without it.
    from fastapi import Header, HTTPException

    def from_gateway(x_internal_secret: str = Header(default=""), x_player_id: str = Header(default="")):
        if not check_internal(x_internal_secret, x_player_id):
            raise HTTPException(403, "Only the gateway may call this.")
        return x_player_id
except ImportError:  # pragma: no cover
    pass
