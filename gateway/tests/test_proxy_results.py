import proxy
import results
from conftest import new_user
from db import SessionLocal, User


def test_allowlist():
    assert proxy.allowed("mystery", "games/abc12345/ask", "POST")
    assert proxy.allowed("mystery", "games/abc12345/examine", "POST")
    assert not proxy.allowed("mystery", "games/abc12345/ask", "GET")
    assert not proxy.allowed("mystery", "games/../../etc", "POST")
    assert not proxy.allowed("mystery", "internal/purge", "POST")
    assert not proxy.allowed("unknown", "games", "POST")
    assert not proxy.allowed("quiz", "games/abc12345/score", "POST")


def test_forward_strips_private_fields_and_records_once(client, monkeypatch):
    calls = []

    async def fake_forward(game, path, method, player, body, request_id="", run_id="", lang="en"):
        calls.append((game, path, player))
        return 200, {"id": "case123456", "status": "won", "_final": {"outcome": "won", "points": 1, "effort": 4},
                     "_usage": {"input_tokens": 10, "output_tokens": 5}}

    monkeypatch.setattr(proxy, "forward", fake_forward)
    u = new_user(client)
    for _ in range(2):  # replayed final result counts once
        r = client.post("/api/games/mystery/games/case123456/confirm", json={"confirmed": True})
        assert r.status_code == 200
        assert "_final" not in r.json() and "_usage" not in r.json()
    assert calls[0][2] == u["game_id"]  # trusted player id from the session, never from the client
    board = client.get("/api/leaderboard/mystery").json()
    assert board["me"]["points"] == 1 and board["me"]["games"] == 1
    assert "email" not in str(board)


def test_no_public_score_route(client):
    new_user(client)
    assert client.post("/api/results", json={"game": "quiz", "points": 50}).status_code in (404, 405)
    assert client.post("/api/leaderboard/quiz", json={"points": 50}).status_code in (404, 405)


def test_client_cannot_choose_player(client, monkeypatch):
    seen = {}

    async def fake_forward(game, path, method, player, body, request_id="", run_id="", lang="en"):
        seen["player"] = player
        return 200, {"id": "x"}

    monkeypatch.setattr(proxy, "forward", fake_forward)
    u = new_user(client)
    client.get("/api/games/quiz/games/abcdefgh", headers={"x-player-id": "someone-else", "x-internal-secret": "guess"})
    assert seen["player"] == u["game_id"]


def test_extra_fields_rejected(client):
    new_user(client)
    r = client.post("/api/games/quiz/games/abcdefgh/answer", json={"round": 1, "choice": 0, "score": 50})
    assert r.status_code == 422


def test_ranking_rules_and_delete_removes_from_boards(client):
    a = new_user(client)
    with SessionLocal() as db:
        ua = db.query(User).filter_by(game_id=a["game_id"]).one()
        results.record_result(db, ua.id, "mystery", "mystery:g1", "won", 1, 8)
        results.record_result(db, ua.id, "mystery", "mystery:g2", "lost", 0, 12)
        results.record_result(db, ua.id, "kitchen", "kitchen:k1", "served", 8, 1)
        assert not results.record_result(db, ua.id, "quiz", "quiz:q1", "finished", 70, 0)  # out of range
    client.cookies.clear()
    b = new_user(client)
    with SessionLocal() as db:
        ub = db.query(User).filter_by(game_id=b["game_id"]).one()
        results.record_result(db, ub.id, "mystery", "mystery:g3", "won", 1, 3)
    results.invalidate_cache()
    top = client.get("/api/leaderboard/mystery").json()["top"]
    order = [t["game_id"] for t in top]
    assert order.index(b["game_id"]) < order.index(a["game_id"])  # equal wins -> fewer questions first
    kitchen = client.get("/api/leaderboard/kitchen").json()
    assert all(t["game_id"] != b["game_id"] for t in kitchen["top"])  # each board only its own game
    r = client.request("DELETE", "/api/account", json={"current_password": b["password"]})
    assert r.status_code == 200
    client.cookies.clear()
    from conftest import PASSWORD
    client.post("/api/auth/login", json={"email": a["email"], "password": PASSWORD})
    top = client.get("/api/leaderboard/mystery").json()["top"]
    assert all(t["game_id"] != b["game_id"] for t in top)


def test_language_is_forwarded(client, monkeypatch):
    seen = []

    async def fake_forward(game, path, method, player, body, request_id="", run_id="", lang="en"):
        seen.append(lang)
        return 200, {"id": "case123456", "status": "playing"}

    monkeypatch.setattr(proxy, "forward", fake_forward)
    new_user(client)
    client.get("/api/games/mystery/games/case123456", headers={"x-arcade-lang": "ms"})
    client.get("/api/games/mystery/games/case123456", headers={"x-arcade-lang": "fr; drop"})
    client.get("/api/games/mystery/games/case123456")
    assert seen == ["ms", "en", "en"]  # only en/ms ever reach a game
    assert proxy._headers("AA-1", lang="ms")["x-lang"] == "ms"
