import time

import jwt

import config
import security
from conftest import PASSWORD, new_user


def test_signed_out_game_paths_are_401(client):
    client.cookies.clear()
    for method, path in [("POST", "/api/games/mystery/games"), ("GET", "/api/games/quiz/games/abcdefgh"),
                         ("POST", "/api/games/kitchen/orders"), ("GET", "/api/leaderboard/quiz"), ("GET", "/api/me")]:
        assert client.request(method, path, json={}).status_code == 401, path


def test_tampered_and_expired_tokens(client):
    new_user(client)
    token = client.cookies.get("arcade_access")
    client.cookies.clear()
    tampered = token[:-3] + ("aaa" if not token.endswith("aaa") else "bbb")
    assert client.get("/api/me", headers={"Authorization": f"Bearer {tampered}"}).status_code == 401
    claims = jwt.decode(token, options={"verify_signature": False})
    claims["exp"] = int(time.time()) - 300
    expired = jwt.encode(claims, security.SECRET, algorithm="HS256")
    r = client.get("/api/me", headers={"Authorization": f"Bearer {expired}"})
    assert r.status_code == 401 and r.json()["code"] == "token_expired"
    none_alg = jwt.encode({**claims, "exp": int(time.time()) + 300}, key=None, algorithm="none")
    assert client.get("/api/me", headers={"Authorization": f"Bearer {none_alg}"}).status_code == 401


def test_refresh_rotation_and_reuse_revokes_family(client):
    new_user(client)
    old_refresh = client.cookies.get("arcade_refresh")
    r = client.post("/api/auth/refresh")
    assert r.status_code == 200
    new_access = client.cookies.get("arcade_access")
    # replay the old refresh token: the whole family is revoked
    client.cookies.clear()
    client.cookies.set("arcade_refresh", old_refresh, path="/api/auth")
    assert client.post("/api/auth/refresh").status_code == 401
    client.cookies.clear()
    assert client.get("/api/me", headers={"Authorization": f"Bearer {new_access}"}).status_code == 401


def test_logout_cancels_token(client):
    new_user(client)
    access = client.cookies.get("arcade_access")
    assert client.post("/api/auth/logout").status_code == 200
    client.cookies.clear()
    assert client.get("/api/me", headers={"Authorization": f"Bearer {access}"}).status_code == 401


def test_logout_everywhere(client):
    new_user(client)
    access = client.cookies.get("arcade_access")
    assert client.post("/api/auth/logout-everywhere").status_code == 200
    client.cookies.clear()
    assert client.get("/api/me", headers={"Authorization": f"Bearer {access}"}).status_code == 401


def test_sixth_login_is_429_then_works_after_wait(client, monkeypatch):
    u = new_user(client)
    client.cookies.clear()
    for _ in range(5):
        assert client.post("/api/auth/login", json={"email": u["email"], "password": "wrong password!!"}).status_code == 401
    r = client.post("/api/auth/login", json={"email": u["email"], "password": PASSWORD})
    assert r.status_code == 429 and int(r.headers["Retry-After"]) >= 1
    assert r.json()["code"] == "rate_limited"
    # simulate the window passing
    monkeypatch.setitem(config.LIMITS, "login", (5, 0.01))
    time.sleep(0.05)
    assert client.post("/api/auth/login", json={"email": u["email"], "password": PASSWORD}).status_code == 200


def test_cross_origin_mutation_blocked(client):
    r = client.post("/api/auth/login", json={"email": "a@example.com", "password": "x" * 12},
                    headers={"Origin": "https://evil.example"})
    assert r.status_code == 403


def test_cookies_are_httponly(client):
    u = new_user(client)
    client.cookies.clear()
    r = client.post("/api/auth/login", json={"email": u["email"], "password": PASSWORD})
    cookies = r.headers.get_list("set-cookie")
    assert len(cookies) == 2
    assert all("HttpOnly" in c and "SameSite=lax" in c for c in cookies)
