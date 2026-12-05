from datetime import timedelta

from sqlalchemy import select

import accounts
import mailer
from conftest import PASSWORD, new_user
from db import ResetToken, SessionLocal, User

import config as _config

REGISTER_LIMIT = _config.LIMITS["register"]  # read before any test fixture changes it


def test_register_rules(client):
    bad = [
        {"email": "nope", "username": "good_name", "password": PASSWORD, "password_again": PASSWORD},
        {"email": "a@example.com", "username": "x", "password": PASSWORD, "password_again": PASSWORD},
        {"email": "a@example.com", "username": "admin", "password": PASSWORD, "password_again": PASSWORD},
        {"email": "a@example.com", "username": "good_name", "password": "short", "password_again": "short"},
        {"email": "a@example.com", "username": "good_name", "password": "password123", "password_again": "password123"},
        {"email": "a@example.com", "username": "good_name", "password": PASSWORD, "password_again": PASSWORD + "x"},
        {"email": "good_name_1@example.com", "username": "good_name_1", "password": "good_name_1", "password_again": "good_name_1"},
    ]
    for body in bad:
        assert client.post("/api/auth/register", json=body).status_code == 422, body


def test_duplicate_is_case_insensitive(client):
    u = new_user(client)
    r = client.post("/api/auth/register", json={"email": u["email"].upper(), "username": "Other_Name1",
                                                "password": PASSWORD, "password_again": PASSWORD})
    assert r.status_code == 409
    r = client.post("/api/auth/register", json={"email": "fresh@example.com", "username": u["username"].upper(),
                                                "password": PASSWORD, "password_again": PASSWORD})
    assert r.status_code == 409


def test_password_stored_as_argon2_hash(client):
    u = new_user(client)
    with SessionLocal() as db:
        row = db.scalar(select(User).where(User.email == u["email"]))
        assert row.password_hash.startswith("$argon2")
        assert PASSWORD not in row.password_hash


def test_login_generic_message(client):
    u = new_user(client)
    client.cookies.clear()
    wrong = client.post("/api/auth/login", json={"email": u["email"], "password": "wrong password!!"})
    unknown = client.post("/api/auth/login", json={"email": "ghost@example.com", "password": "wrong password!!"})
    assert wrong.status_code == unknown.status_code == 401
    assert wrong.json() == unknown.json() == {"code": "wrong_login", "message": "Email or password is wrong."}
    ok = client.post("/api/auth/login", json={"email": u["email"].upper(), "password": PASSWORD})
    assert ok.status_code == 200
    body = ok.text
    assert "password_hash" not in body and "$argon2" not in body


def test_forgot_same_answer_and_reset_single_use(client):
    u = new_user(client)
    a = client.post("/api/auth/forgot", json={"email": u["email"]})
    b = client.post("/api/auth/forgot", json={"email": "nobody@example.com"})
    assert a.status_code == b.status_code == 200
    assert a.json()["message"] == b.json()["message"]
    link = mailer.OUTBOX[-1]["link"]
    assert "#token=" in link and "?" not in link
    token = link.split("#token=")[1]
    new_pw = "a brand new passphrase"
    r = client.post("/api/auth/reset", json={"token": token, "password": new_pw, "password_again": new_pw})
    assert r.status_code == 200
    again = client.post("/api/auth/reset", json={"token": token, "password": new_pw + "2", "password_again": new_pw + "2"})
    assert again.status_code == 400
    assert client.post("/api/auth/login", json={"email": u["email"], "password": new_pw}).status_code == 200


def test_expired_reset_token_refused(client):
    u = new_user(client)
    with SessionLocal() as db:
        user, raw = accounts.request_reset(db, u["email"])
        row = db.get(ResetToken, accounts.digest(raw))
        row.expires_at = row.expires_at - timedelta(hours=1)
        db.commit()
    r = client.post("/api/auth/reset", json={"token": raw, "password": "another passphrase", "password_again": "another passphrase"})
    assert r.status_code == 400


def test_reset_ends_sessions(client):
    u = new_user(client)
    assert client.get("/api/me").status_code == 200
    with SessionLocal() as db:
        _, raw = accounts.request_reset(db, u["email"])
    old_cookie = client.cookies.get("arcade_access")
    client.post("/api/auth/reset", json={"token": raw, "password": "another passphrase", "password_again": "another passphrase"})
    client.cookies.clear()
    r = client.get("/api/me", headers={"Authorization": f"Bearer {old_cookie}"})
    assert r.status_code == 401


def test_change_username_password_and_delete(client):
    u = new_user(client)
    assert client.patch("/api/account/username", json={"username": "renamed_x1", "current_password": "nope nope nope"}).status_code == 403
    r = client.patch("/api/account/username", json={"username": "renamed_x1", "current_password": PASSWORD})
    assert r.status_code == 200 and r.json()["username"] == "renamed_x1"
    np = "fresh passphrase here"
    r = client.patch("/api/account/password", json={"current_password": PASSWORD, "password": np, "password_again": np})
    assert r.status_code == 200
    assert client.get("/api/me").status_code == 200  # new session cookie issued
    r = client.request("DELETE", "/api/account", json={"current_password": np})
    assert r.status_code == 200
    assert client.post("/api/auth/login", json={"email": u["email"], "password": np}).status_code == 401


def test_register_limit(client, monkeypatch):
    import config
    assert REGISTER_LIMIT == (10, 3600)              # the real setting (brief 4.2: 10 per hour per IP)
    monkeypatch.setitem(config.LIMITS, "register", REGISTER_LIMIT)
    codes = [client.post("/api/auth/register", json={"email": f"lim{i}@example.com", "username": f"lim_user{i}",
                                                     "password": PASSWORD, "password_again": PASSWORD}).status_code
             for i in range(REGISTER_LIMIT[0] + 1)]
    assert codes[:-1] == [201] * REGISTER_LIMIT[0]
    assert codes[-1] == 429
