from conftest import HEADERS, OTHER


def test_direct_call_without_secret_is_403(client):
    assert client.post("/games").status_code == 403
    assert client.post("/games", headers={"x-internal-secret": "wrong", "x-player-id": "x"}).status_code == 403
    assert client.post("/games", headers={"x-internal-secret": "internal-test-secret"}).status_code == 403


def test_api_flow_and_ownership(client):
    g = client.post("/games", headers=HEADERS).json()
    gid = g["id"]
    r = client.post(f"/games/{gid}/ask", headers=HEADERS, json={"suspect": "s1", "question": "Where were you?"})
    assert r.status_code == 200 and r.json()["questions_used"] == 1
    assert client.get(f"/games/{gid}", headers=OTHER).status_code == 404
    assert client.post(f"/games/{gid}/ask", headers=HEADERS, json={"suspect": "s9", "question": "Hi there"}).status_code == 422
    assert client.post(f"/games/{gid}/ask", headers=HEADERS, json={"suspect": "s1", "question": "Hi", "status": "won"}).status_code == 422


def test_stream(client):
    gid = client.post("/games", headers=HEADERS).json()["id"]
    with client.stream("POST", f"/games/{gid}/ask/stream", headers=HEADERS,
                       json={"suspect": "s4", "question": "What did you hear?"}) as r:
        body = "".join(r.iter_text())
    assert "event: token" in body and "event: state" in body and "event: done" in body


def test_purge(client):
    gid = client.post("/games", headers=HEADERS).json()["id"]
    assert client.post("/internal/purge", headers=HEADERS).json()["deleted"] == 1
    assert client.get(f"/games/{gid}", headers=HEADERS).status_code == 404
