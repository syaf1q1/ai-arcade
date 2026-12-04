"""Forward allowlisted game calls to the private game services."""
import asyncio
import json
import re

import httpx
from fastapi import HTTPException

from arcade import setting

SERVICES = {
    "mystery": setting("MYSTERY_URL", "http://127.0.0.1:8301"),
    "kitchen": setting("KITCHEN_URL", "http://127.0.0.1:8302"),
    "quiz": setting("QUIZ_URL", "http://127.0.0.1:8303"),
}
INTERNAL_SECRET = setting("INTERNAL_SECRET")
TIMEOUT_SECONDS = 60
ID = r"[A-Za-z0-9_-]{6,64}"
ALLOWED_PATHS = {
    "mystery": [("POST", "games"), ("GET", "games/{id}"), ("POST", "games/{id}/ask"),
                ("POST", "games/{id}/ask/stream"), ("POST", "games/{id}/search"), ("POST", "games/{id}/examine"),
                ("POST", "games/{id}/files"), ("POST", "games/{id}/accuse"), ("POST", "games/{id}/confirm")],
    "kitchen": [("POST", "orders"), ("GET", "orders/{id}"), ("POST", "orders/{id}/start"), ("GET", "orders/active")],
    "quiz": [("POST", "games"), ("GET", "games/{id}"), ("POST", "games/{id}/answer"), ("POST", "games/{id}/next"),
             ("GET", "topics")],
}
_PATTERNS = {
    game: [(m, re.compile("^" + re.escape(p).replace(re.escape("{id}"), ID) + "$")) for m, p in items]
    for game, items in ALLOWED_PATHS.items()
}
_client = None
_client_loop = None


def client():
    """One pooled client per event loop (uvicorn has one; tests create several)."""
    global _client, _client_loop
    loop = asyncio.get_running_loop()
    if _client is None or _client_loop is not loop:
        _client = httpx.AsyncClient(timeout=TIMEOUT_SECONDS)
        _client_loop = loop
    return _client


def allowed(game, path, method="GET"):
    return any(m == method and pattern.match(path) for m, pattern in _PATTERNS.get(game, []))


def lang_of(request):
    """The player's language from the arcade's x-arcade-lang header: \"ms\" or \"en\"."""
    return "ms" if request.headers.get("x-arcade-lang", "").strip().lower() == "ms" else "en"


def _headers(player, request_id="", run_id="", lang="en"):
    headers = {"x-internal-secret": INTERNAL_SECRET, "x-player-id": player, "x-request-id": request_id,
               "x-lang": lang}
    if run_id:
        headers["x-run-id"] = run_id
    return headers


def _error(status, code, message):
    return HTTPException(status, {"code": code, "message": message})


def _upstream_error(response):
    """Only pass through our own {code, message} error shape; never raw bodies or tracebacks."""
    status = response.status_code if response.status_code in (400, 404, 409, 422, 429, 503, 504) else 502
    code, message = "game_error", "The game could not do that. Please try again."
    try:
        detail = response.json().get("detail")
        if isinstance(detail, dict) and isinstance(detail.get("message"), str):
            code = str(detail.get("code", code))[:40]
            message = detail["message"][:300]
        elif response.status_code == 422:
            code, message = "invalid_input", "That input is not valid."
    except (ValueError, AttributeError):
        pass
    if status == 404:
        code, message = "not_found", message if code != "game_error" else "Game not found."
    headers = {"Retry-After": response.headers["retry-after"]} if "retry-after" in response.headers else None
    return HTTPException(status, {"code": code, "message": message}, headers=headers)


async def forward(game, path, method, player, body, request_id="", run_id="", lang="en"):
    if game not in SERVICES or not allowed(game, path, method):
        raise _error(404, "not_found", "Not found.")
    url = f"{SERVICES[game]}/{path}"
    try:
        response = await client().request(method, url, json=body if method != "GET" else None,
                                          headers=_headers(player, request_id, run_id, lang))
    except httpx.TimeoutException:
        raise _error(504, "timeout", "The game took too long to answer. Your saved progress is safe; try again.")
    except httpx.HTTPError:
        raise _error(503, "service_unavailable", "This game is not running right now.")
    if response.status_code >= 400:
        raise _upstream_error(response)
    try:
        return response.status_code, response.json()
    except ValueError:
        raise _error(502, "bad_gateway", "The game sent an unreadable answer.")


async def open_stream(game, path, player, body, request_id="", run_id="", lang="en"):
    """Open a streaming POST to a game. Returns the httpx response (caller closes it)."""
    if not allowed(game, path, "POST"):
        raise _error(404, "not_found", "Not found.")
    req = client().build_request("POST", f"{SERVICES[game]}/{path}", json=body, headers=_headers(player, request_id, run_id, lang))
    try:
        response = await client().send(req, stream=True)
    except httpx.TimeoutException:
        raise _error(504, "timeout", "The game took too long to answer.")
    except httpx.HTTPError:
        raise _error(503, "service_unavailable", "This game is not running right now.")
    if response.status_code >= 400:
        await response.aread()
        await response.aclose()
        raise _upstream_error(response)
    return response


async def health(game):
    try:
        r = await client().get(f"{SERVICES[game]}/health", timeout=3)
        return "up" if r.status_code == 200 else "down"
    except httpx.HTTPError:
        return "down"


async def purge_player(player):
    """Account deletion: ask each game to drop the player's saved games. Best effort."""
    for game, base in SERVICES.items():
        try:
            await client().post(f"{base}/internal/purge", headers=_headers(player), timeout=5)
        except httpx.HTTPError:
            pass


def parse_sse_final(line):
    try:
        return json.loads(line)
    except ValueError:
        return None
