"""Server-side rate limits. Redis sliding window when REDIS_URL is set (developer build);
a one-process in-memory sliding window otherwise (player build / tests)."""
import hashlib
import threading
import time
import uuid
from collections import defaultdict, deque
from datetime import datetime, timezone

from fastapi import HTTPException

import config
from arcade import setting

REDIS_URL = setting("REDIS_URL", "")
client = None
if REDIS_URL:
    import redis
    client = redis.Redis.from_url(REDIS_URL, decode_responses=True, socket_connect_timeout=1, socket_timeout=2)
    try:
        client.ping()
    except redis.RedisError:
        from logs import log_event
        log_event("gateway", "redis_unavailable_using_memory_limits", level="WARNING")
        client = None

_lock = threading.Lock()
_windows: dict[str, deque] = defaultdict(deque)
_counters: dict[str, float] = defaultdict(float)


def too_many(wait, message="Too many requests. Please wait a moment."):
    wait = max(1, int(wait))
    return HTTPException(429, {"code": "rate_limited", "message": f"{message} Try again in {wait} seconds."},
                         headers={"Retry-After": str(wait)})


def key_for(*parts):
    return hashlib.sha256("|".join(str(p).lower() for p in parts).encode()).hexdigest()[:32]


def _take_memory(key, limit, window):
    t = time.monotonic()
    with _lock:
        q = _windows[key]
        while q and q[0] <= t - window:
            q.popleft()
        if len(q) >= limit:
            return window - (t - q[0])
        q.append(t)
        return 0


def _take_redis(key, limit, window):
    t = time.time()
    rkey = f"rl:{key}"
    pipe = client.pipeline(transaction=True)
    pipe.zremrangebyscore(rkey, 0, t - window)
    pipe.zcard(rkey)
    pipe.zrange(rkey, 0, 0, withscores=True)
    _, count, oldest = pipe.execute()
    if count >= limit:
        return window - (t - oldest[0][1]) if oldest else window
    pipe = client.pipeline(transaction=True)
    pipe.zadd(rkey, {uuid.uuid4().hex: t})
    pipe.expire(rkey, int(window) + 1)
    pipe.execute()
    return 0


def take(rule, who, message="Too many requests. Please wait a moment."):
    limit, window = config.LIMITS[rule]
    key = f"{rule}:{key_for(who)}"
    wait = _take_redis(key, limit, window) if client else _take_memory(key, limit, window)
    if wait > 0:
        raise too_many(wait, message)


def clear(rule, who):
    key = f"{rule}:{key_for(who)}"
    if client:
        client.delete(f"rl:{key}")
    else:
        with _lock:
            _windows.pop(key, None)


def _today():
    return datetime.now(timezone.utc).strftime("%Y-%m-%d")


def _seconds_to_midnight():
    t = datetime.now(timezone.utc)
    return 86400 - (t.hour * 3600 + t.minute * 60 + t.second)


def _incr(name, amount):
    if client:
        pipe = client.pipeline(transaction=True)
        pipe.incrbyfloat(name, amount)
        pipe.expire(name, 2 * 86400)
        return float(pipe.execute()[0])
    with _lock:
        _counters[name] += amount
        return _counters[name]


def _get(name):
    if client:
        return float(client.get(name) or 0)
    with _lock:
        return _counters.get(name, 0.0)


def take_daily_model_action(player_id):
    name = f"model_actions:{_today()}:{player_id}"
    if _get(name) >= config.DAILY_MODEL_ACTIONS:
        raise too_many(_seconds_to_midnight(), "You have used today's AI actions.")
    if _get(f"tokens:{_today()}:{player_id}") >= config.DAILY_TOKEN_BUDGET:
        raise too_many(_seconds_to_midnight(), "You have used today's AI token budget.")
    if spent_today() >= config.SPENDING_LIMIT_USD:
        raise HTTPException(503, {"code": "budget_reached", "message": "The arcade's daily AI budget is used up. Try tomorrow."})
    _incr(name, 1)


def add_usage(player_id, input_tokens, output_tokens):
    day = _today()
    _incr(f"tokens:{day}:{player_id}", input_tokens + output_tokens)
    usd = (input_tokens * config.PRICE_INPUT_PER_M + output_tokens * config.PRICE_OUTPUT_PER_M) / 1_000_000
    if usd:
        _incr(f"spend:{day}", usd)


def spent_today():
    return _get(f"spend:{_today()}")


def reset_memory():
    with _lock:
        _windows.clear()
        _counters.clear()
