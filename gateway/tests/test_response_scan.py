"""Brief section 4.4: "A test scans every response" for things that must never reach the browser.

Two players sign up; player A then calls every gateway route (accounts, sessions, reset, leaderboards, all game
routes, plus error and rate-limit paths). Every response (status line, headers and body) is scanned for: any password,
any password hash, refresh/reset token hashes from the database, the internal secret, the JWT secret, the model key,
player B's email, and stack traces. (The game services' own replies are scanned the same way by the eval graders:
secret_absent, no_final, other_player_blocked.)"""
import os

import config
import mailer
from sqlalchemy import select

from conftest import PASSWORD, new_user
from db import RefreshSession, ResetToken, SessionLocal, User

GID = "abcdef123456"
GAME_CALLS = [
    ("POST", "/api/games/mystery/games", {}),
    ("GET", f"/api/games/mystery/games/{GID}", None),
    ("POST", f"/api/games/mystery/games/{GID}/ask", {"suspect": "s1", "question": "Where were you?"}),
    ("POST", f"/api/games/mystery/games/{GID}/search", {"room": "library"}),
    ("POST", f"/api/games/mystery/games/{GID}/accuse", {"suspect": "s1", "weapon": "w1"}),
    ("POST", "/api/games/kitchen/orders", {"ingredients": ["rice", "egg"], "allergies": [], "servings": 1}),
    ("GET", "/api/games/kitchen/orders/active", None),
    ("POST", f"/api/games/kitchen/orders/{GID}/start", {}),
    ("GET", "/api/games/quiz/topics", None),
    ("POST", "/api/games/quiz/games", {"topic": "science"}),
    ("POST", f"/api/games/quiz/games/{GID}/answer", {"round": 1, "choice": 0}),
    ("GET", "/api/leaderboard/mystery", None),
    ("GET", "/api/leaderboard/kitchen", None),
    ("GET", "/api/leaderboard/quiz", None),
    ("GET", "/api/leaderboard/nope", None),
    ("GET", "/api/not-a-route", None),
]


def _dump(r):
    head = "\n".join(f"{k}: {v}" for k, v in r.headers.items() if k.lower() != "set-cookie")
    return f"{r.status_code}\n{head}\n{r.text}"


def test_every_response_is_free_of_secrets(client, monkeypatch):
    a = new_user(client)
    b_client_cookies = dict(client.cookies)
    b = new_user(client)                      # player B: only their email matters
    client.cookies.clear()
    client.cookies.update(b_client_cookies)
    seen = []

    def call(method, path, body=None):
        r = client.request(method, path, json=body)
        seen.append((method, path, r))
        return r

    call("POST", "/api/auth/login", {"email": a["email"], "password": PASSWORD})
    call("POST", "/api/auth/login", {"email": a["email"], "password": "wrong password here"})
    call("POST", "/api/auth/login", {"email": "nobody@example.com", "password": PASSWORD})
    call("POST", "/api/auth/login", {"email": a["email"], "password": PASSWORD})
    call("GET", "/api/me")
    call("GET", "/api/health")
    call("POST", "/api/auth/refresh")
    call("PATCH", "/api/account/username", {"username": "renamed_a1", "current_password": PASSWORD})
    call("PATCH", "/api/account/password", {"current_password": "wrong password here", "new_password": PASSWORD + "!"})
    call("POST", "/api/auth/register", {"email": b["email"].upper(), "username": "someone_new",
                                        "password": PASSWORD, "password_again": PASSWORD})   # duplicate of B
    call("POST", "/api/auth/register", {"email": "bad", "username": "x", "password": "short", "password_again": "no"})
    sent = len(mailer.OUTBOX)
    call("POST", "/api/auth/forgot", {"email": a["email"]})
    call("POST", "/api/auth/forgot", {"email": b["email"]})
    links = [m["link"] for m in mailer.OUTBOX[sent:]]
    call("POST", "/api/auth/reset", {"token": "not-a-real-token", "password": PASSWORD + "?", "password_again": PASSWORD + "?"})
    token_b = links[-1].split("#token=")[1]       # a real reset (B's link), then the same link again
    call("POST", "/api/auth/reset", {"token": token_b, "password": PASSWORD + "?", "password_again": PASSWORD + "?"})
    call("POST", "/api/auth/reset", {"token": token_b, "password": PASSWORD + "?", "password_again": PASSWORD + "?"})
    for method, path, body in GAME_CALLS:        # game services are not running here: error paths are scanned too
        call(method, path, body)
    call("POST", "/api/auth/logout-everywhere")
    call("GET", "/api/me")                       # signed out: 401
    monkeypatch.setitem(config.LIMITS, "login", (1, 900))
    for _ in range(3):                           # rate limited: 429
        call("POST", "/api/auth/login", {"email": a["email"], "password": "wrong password here"})

    with SessionLocal() as db:
        hashes = [u.password_hash for u in db.scalars(select(User))]
        token_hashes = [t.token_hash for t in db.scalars(select(RefreshSession))]
        token_hashes += [t.token_hash for t in db.scalars(select(ResetToken))]
    forbidden = {
        "a password": [PASSWORD, PASSWORD + "!", PASSWORD + "?", "wrong password here"],
        "a password hash": hashes + ["$argon2"],
        "a token hash": token_hashes,
        "the internal secret": [os.environ["INTERNAL_SECRET"]],
        "the JWT secret": [os.environ["JWT_SECRET"]],
        "a model key": [k for k in [os.environ.get("LLM_API_KEY", "")] if len(k) > 8],
        "another player's email": [b["email"], b["email"].upper()],
        "a stack trace": ["Traceback (most recent call last)", 'File "/', "sqlalchemy.exc"],
    }
    assert len(seen) >= 35 and len(hashes) >= 2 and token_hashes
    assert {r.status_code for _, _, r in seen} >= {200, 401, 404, 409, 422, 429}
    leaks = [f"{m} {p} ({r.status_code}) returned {what}"
             for m, p, r in seen for what, values in forbidden.items()
             for v in values if v and v in _dump(r)]
    assert not leaks, "\n".join(leaks)
    # the reset links went only to the mailbox, never into a response
    assert len(links) == 2
    for link in links:
        token = link.split("#token=")[1]
        assert all(token not in _dump(r) for _, _, r in seen)
