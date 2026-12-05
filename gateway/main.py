"""AI Arcade gateway: accounts, sessions, limits, forwarding and leaderboards."""
import json
import time
from contextlib import asynccontextmanager
from typing import Annotated

import _paths  # noqa: F401
from arcade import api_docs
from fastapi import BackgroundTasks, Depends, FastAPI, HTTPException, Request, Response
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse, StreamingResponse
from pydantic import BaseModel, ConfigDict, Field, StrictBool, StrictInt
from sqlalchemy.orm import Session

import accounts
import config
import limits
import mailer
import proxy
import results
import security
from db import get_db, init_db
from logs import log_event, new_request_id

SERVICE = "gateway"


@asynccontextmanager
async def lifespan(_app):
    init_db()
    yield


app = FastAPI(title="AI Arcade Gateway", lifespan=lifespan, **api_docs())
DB = Annotated[Session, Depends(get_db)]


# ---------- request plumbing ----------

def client_ip(request: Request):
    host = request.client.host if request.client else "unknown"
    if config.is_trusted_proxy(host):
        forwarded = request.headers.get("x-forwarded-for", "")
        if forwarded:
            return forwarded.split(",")[-1].strip()[:64]
    return host


@app.middleware("http")
async def plumbing(request: Request, call_next):
    request_id = new_request_id()
    request.state.request_id = request_id
    started = time.monotonic()
    if request.method in ("POST", "PUT", "PATCH", "DELETE"):
        origin = (request.headers.get("origin") or "").rstrip("/")
        if origin and origin not in config.ALLOWED_ORIGINS:
            return JSONResponse({"code": "bad_origin", "message": "Request blocked."}, status_code=403,
                                headers={"X-Request-Id": request_id})
        length = request.headers.get("content-length")
        if length and length.isdigit() and int(length) > 16_384:
            return JSONResponse({"code": "too_large", "message": "Request too large."}, status_code=413)
    response = await call_next(request)
    response.headers["X-Request-Id"] = request_id
    response.headers["Cache-Control"] = "no-store"
    response.headers["X-Content-Type-Options"] = "nosniff"
    log_event(SERVICE, "request", request_id=request_id, method=request.method, path=request.url.path[:80],
              status_code=response.status_code, duration_ms=int((time.monotonic() - started) * 1000))
    return response


@app.exception_handler(HTTPException)
async def http_error(_request: Request, exc: HTTPException):
    detail = exc.detail
    if not isinstance(detail, dict):
        detail = {"code": {401: "unauthenticated", 403: "forbidden", 404: "not_found"}.get(exc.status_code, "error"),
                  "message": str(detail)}
    return JSONResponse(detail, status_code=exc.status_code, headers=exc.headers)


@app.exception_handler(accounts.AccountError)
async def account_error(_request: Request, exc: accounts.AccountError):
    return JSONResponse({"code": exc.code, "message": exc.message}, status_code=exc.status)


@app.exception_handler(RequestValidationError)
async def validation_error(_request: Request, exc: RequestValidationError):
    return JSONResponse({"code": "invalid_input", "message": "Some fields are missing or not valid."}, status_code=422)


@app.exception_handler(Exception)
async def unexpected(_request: Request, exc: Exception):
    log_event(SERVICE, "unhandled_error", level="ERROR", reason=type(exc).__name__)
    return JSONResponse({"code": "server_error", "message": "Something went wrong. Please try again."}, status_code=500)


def set_session(response: Response, db, user, family=None):
    raw, family = security.make_refresh_token(db, user, family)
    db.commit()
    access = security.make_access_token(user, family)
    common = {"httponly": True, "secure": config.COOKIE_SECURE, "samesite": "lax"}
    response.set_cookie(config.ACCESS_COOKIE, access, max_age=config.ACCESS_MINUTES * 60, path="/", **common)
    response.set_cookie(config.REFRESH_COOKIE, raw, max_age=config.REFRESH_DAYS * 86400, path="/api/auth", **common)


def set_rotated(response: Response, user, raw, family):
    common = {"httponly": True, "secure": config.COOKIE_SECURE, "samesite": "lax"}
    response.set_cookie(config.ACCESS_COOKIE, security.make_access_token(user, family),
                        max_age=config.ACCESS_MINUTES * 60, path="/", **common)
    response.set_cookie(config.REFRESH_COOKIE, raw, max_age=config.REFRESH_DAYS * 86400, path="/api/auth", **common)


def clear_session(response: Response):
    response.delete_cookie(config.ACCESS_COOKIE, path="/")
    response.delete_cookie(config.REFRESH_COOKIE, path="/api/auth")


def player(request: Request, db: DB):
    return security.current_player(request, db)


Player = Annotated[object, Depends(player)]


def me_view(user):
    return {"username": user.username, "game_id": user.game_id, "email": user.email,
            "created_at": user.created_at.isoformat() if user.created_at else None}


# ---------- bodies ----------

class Strict(BaseModel):
    model_config = ConfigDict(extra="forbid")


class RegisterBody(Strict):
    email: str = Field(max_length=254)
    username: str = Field(max_length=40)
    password: str = Field(max_length=256)
    password_again: str = Field(max_length=256)


class LoginBody(Strict):
    email: str = Field(max_length=254)
    password: str = Field(max_length=256)


class ForgotBody(Strict):
    email: str = Field(max_length=254)


class ResetBody(Strict):
    token: str = Field(max_length=128)
    password: str = Field(max_length=256)
    password_again: str = Field(max_length=256)


class UsernameBody(Strict):
    username: str = Field(max_length=40)
    current_password: str = Field(max_length=256)


class PasswordBody(Strict):
    current_password: str = Field(max_length=256)
    password: str = Field(max_length=256)
    password_again: str = Field(max_length=256)


class DeleteBody(Strict):
    current_password: str = Field(max_length=256)


class Empty(Strict):
    pass


class AskBody(Strict):
    suspect: str = Field(max_length=8)
    question: str = Field(max_length=1000)


class SearchBody(Strict):
    room: str = Field(max_length=8)


class ExamineBody(Strict):
    object: str = Field(max_length=24, pattern=r"^[a-z0-9_]{1,24}$")


class FilesBody(Strict):
    question: str = Field(max_length=1000)


class AccuseBody(Strict):
    suspect: str = Field(max_length=8)
    weapon: str = Field(max_length=8)


class ConfirmBody(Strict):
    confirmed: StrictBool


class OrderBody(Strict):
    ingredients: list[str] = Field(default_factory=list, max_length=30)
    allergies: list[str] = Field(default_factory=list, max_length=12)
    servings: StrictInt = 2


class QuizNewBody(Strict):
    topic: str | None = Field(default=None, max_length=60)


class AnswerBody(Strict):
    round: StrictInt
    choice: StrictInt


class NextBody(Strict):
    round: StrictInt | None = None


# ---------- health ----------

@app.get("/api/health")
async def health():
    services = {game: await proxy.health(game) for game in proxy.SERVICES}
    return {"status": "ok", "services": services, "reset_email": mailer.enabled()}


# ---------- auth ----------

@app.post("/api/auth/register", status_code=201)
def register(body: RegisterBody, request: Request, response: Response, db: DB):
    limits.take("register", client_ip(request), "Too many sign-ups from here.")
    user = accounts.register(db, body.email, body.username, body.password, body.password_again)
    set_session(response, db, user)
    log_event(SERVICE, "registered", player_id=user.game_id)
    return me_view(user)


@app.post("/api/auth/login")
def login(body: LoginBody, request: Request, response: Response, db: DB):
    who = client_ip(request) + "|" + (body.email or "").strip().lower()
    limits.take("login", who, "Too many sign-in attempts.")
    user = accounts.login(db, body.email, body.password)
    limits.clear("login", who)
    set_session(response, db, user)
    return me_view(user)


@app.post("/api/auth/refresh")
def refresh(request: Request, response: Response, db: DB):
    limits.take("refresh", client_ip(request))
    user, raw, family = security.rotate_refresh_token(db, request.cookies.get(config.REFRESH_COOKIE))
    set_rotated(response, user, raw, family)
    return {"ok": True}


@app.post("/api/auth/logout")
def logout(request: Request, response: Response, db: DB):
    raw = request.cookies.get(config.REFRESH_COOKIE)
    if raw:
        from db import RefreshSession
        row = db.get(RefreshSession, accounts.digest(raw))
        if row:
            security.revoke_family(db, row.family_id)
            db.commit()
    clear_session(response)
    return {"ok": True}


@app.post("/api/auth/logout-everywhere")
def logout_everywhere(user: Player, response: Response, db: DB):
    security.revoke_player(db, user.id)
    clear_session(response)
    return {"ok": True}


@app.post("/api/auth/forgot")
def forgot(body: ForgotBody, request: Request, background: BackgroundTasks, db: DB):
    ip = client_ip(request)
    limits.take("forgot", ip, "Too many reset requests.")
    limits.take("forgot_email", ip + "|" + body.email.strip().lower(), "Too many reset requests.")
    user, raw = accounts.request_reset(db, body.email)
    if user is not None:
        background.add_task(mailer.send_reset, user.email, f"{config.SITE_URL}/reset#token={raw}")
    return {"message": accounts.FORGOT_REPLY, "email_enabled": mailer.enabled()}


@app.post("/api/auth/reset")
def reset(body: ResetBody, request: Request, response: Response, db: DB):
    limits.take("reset", client_ip(request))
    accounts.reset_password(db, body.token, body.password, body.password_again)
    clear_session(response)
    return {"message": "Password changed. Please sign in."}


# ---------- account ----------

@app.get("/api/me")
def me(user: Player):
    return me_view(user)


@app.patch("/api/account/username")
def change_username(body: UsernameBody, user: Player, db: DB):
    limits.take("account", user.game_id)
    accounts.change_username(db, user, body.username, body.current_password)
    results.invalidate_cache()
    return me_view(user)


@app.patch("/api/account/password")
def change_password(body: PasswordBody, user: Player, response: Response, db: DB):
    limits.take("account", user.game_id)
    accounts.change_password(db, user, body.current_password, body.password, body.password_again)
    set_session(response, db, user)
    return {"message": "Password changed. Other devices were signed out."}


@app.delete("/api/account")
async def delete_account(body: DeleteBody, user: Player, response: Response, db: DB):
    limits.take("account", user.game_id)
    accounts.require_password(user, body.current_password)
    game_id = user.game_id
    accounts.delete_account(db, user, body.current_password)
    await proxy.purge_player(game_id)
    clear_session(response)
    return {"message": "Account deleted."}


# ---------- games ----------

MODEL_ACTIONS = {
    ("mystery", "ask"), ("mystery", "ask/stream"), ("mystery", "files"), ("mystery", "search"),
    ("kitchen", "start"), ("quiz", "new"), ("quiz", "next"),
}


def _settle(db, user, game, data):
    """Strip internal fields from a service answer; record usage and final results."""
    if not isinstance(data, dict):
        return data
    usage = data.pop("_usage", None)
    final = data.pop("_final", None)
    if isinstance(usage, dict):
        limits.add_usage(user.game_id, int(usage.get("input_tokens", 0)), int(usage.get("output_tokens", 0)))
    if isinstance(final, dict) and data.get("id"):
        stored = results.record_result(db, user.id, game, f"{game}:{data['id']}", final.get("outcome"),
                                       final.get("points"), final.get("effort"))
        if stored:
            log_event(SERVICE, "result_recorded", player_id=user.game_id, game=game, game_id=data["id"],
                      outcome=final.get("outcome"))
    return data


async def play(request, db, user, game, path, method="POST", body=None, kind="action"):
    limits.take("action", user.game_id, "Slow down a little.")
    if kind == "new":
        limits.take("new_game", user.game_id, "You started a lot of games.")
    action = path.rsplit("/", 1)[-1] if "/" in path else ("new" if method == "POST" else "get")
    if path.endswith("ask/stream"):
        action = "ask/stream"
    if (game, action) in MODEL_ACTIONS or (game == "quiz" and kind == "new"):
        limits.take_daily_model_action(user.game_id)
    run_id = request.headers.get("x-run-id", "")[:40]
    _, data = await proxy.forward(game, path, method, user.game_id, body, request.state.request_id, run_id,
                                  proxy.lang_of(request))
    return _settle(db, user, game, data)


def _id(game_id: str):
    if not proxy.re.fullmatch(proxy.ID, game_id):
        raise HTTPException(404, {"code": "not_found", "message": "Game not found."})
    return game_id


# Midnight Mansion
@app.post("/api/games/mystery/games", status_code=201)
async def mystery_new(request: Request, user: Player, db: DB, body: Empty | None = None):
    return await play(request, db, user, "mystery", "games", kind="new", body={})


@app.get("/api/games/mystery/games/{gid}")
async def mystery_get(gid: str, request: Request, user: Player, db: DB):
    return await play(request, db, user, "mystery", f"games/{_id(gid)}", "GET")


@app.post("/api/games/mystery/games/{gid}/ask")
async def mystery_ask(gid: str, body: AskBody, request: Request, user: Player, db: DB):
    return await play(request, db, user, "mystery", f"games/{_id(gid)}/ask", body=body.model_dump())


@app.post("/api/games/mystery/games/{gid}/ask/stream")
async def mystery_ask_stream(gid: str, body: AskBody, request: Request, user: Player, db: DB):
    limits.take("action", user.game_id, "Slow down a little.")
    limits.take_daily_model_action(user.game_id)
    upstream = await proxy.open_stream("mystery", f"games/{_id(gid)}/ask/stream", user.game_id, body.model_dump(),
                                       request.state.request_id, request.headers.get("x-run-id", "")[:40],
                                       proxy.lang_of(request))

    async def relay():
        try:
            async for line in upstream.aiter_lines():
                if line.startswith("data: ") and '"_usage"' in line:
                    data = proxy.parse_sse_final(line[6:])
                    if isinstance(data, dict):
                        line = "data: " + json.dumps(_settle(db, user, "mystery", data))
                yield line + "\n"
        finally:
            await upstream.aclose()

    return StreamingResponse(relay(), media_type="text/event-stream", headers={"Cache-Control": "no-store"})


@app.post("/api/games/mystery/games/{gid}/search")
async def mystery_search(gid: str, body: SearchBody, request: Request, user: Player, db: DB):
    return await play(request, db, user, "mystery", f"games/{_id(gid)}/search", body=body.model_dump())


@app.post("/api/games/mystery/games/{gid}/examine")
async def mystery_examine(gid: str, body: ExamineBody, request: Request, user: Player, db: DB):
    return await play(request, db, user, "mystery", f"games/{_id(gid)}/examine", body=body.model_dump())


@app.post("/api/games/mystery/games/{gid}/files")
async def mystery_files(gid: str, body: FilesBody, request: Request, user: Player, db: DB):
    return await play(request, db, user, "mystery", f"games/{_id(gid)}/files", body=body.model_dump())


@app.post("/api/games/mystery/games/{gid}/accuse")
async def mystery_accuse(gid: str, body: AccuseBody, request: Request, user: Player, db: DB):
    return await play(request, db, user, "mystery", f"games/{_id(gid)}/accuse", body=body.model_dump())


@app.post("/api/games/mystery/games/{gid}/confirm")
async def mystery_confirm(gid: str, body: ConfirmBody, request: Request, user: Player, db: DB):
    return await play(request, db, user, "mystery", f"games/{_id(gid)}/confirm", body=body.model_dump())


# Fridge Wars
@app.post("/api/games/kitchen/orders", status_code=201)
async def kitchen_new(request: Request, user: Player, db: DB, body: Empty | None = None):
    return await play(request, db, user, "kitchen", "orders", body={})


@app.get("/api/games/kitchen/orders/active")
async def kitchen_active(request: Request, user: Player, db: DB):
    return await play(request, db, user, "kitchen", "orders/active", "GET")


@app.get("/api/games/kitchen/orders/{gid}")
async def kitchen_get(gid: str, request: Request, user: Player, db: DB):
    return await play(request, db, user, "kitchen", f"orders/{_id(gid)}", "GET")


@app.post("/api/games/kitchen/orders/{gid}/start", status_code=202)
async def kitchen_start(gid: str, body: OrderBody, request: Request, user: Player, db: DB):
    return await play(request, db, user, "kitchen", f"orders/{_id(gid)}/start", body=body.model_dump(), kind="new")


# Quiz Showdown
@app.get("/api/games/quiz/topics")
async def quiz_topics(request: Request, user: Player, db: DB):
    return await play(request, db, user, "quiz", "topics", "GET")


@app.post("/api/games/quiz/games", status_code=201)
async def quiz_new(request: Request, user: Player, db: DB, body: QuizNewBody | None = None):
    payload = {"topic": body.topic} if body and body.topic else {}
    return await play(request, db, user, "quiz", "games", body=payload, kind="new")


@app.get("/api/games/quiz/games/{gid}")
async def quiz_get(gid: str, request: Request, user: Player, db: DB):
    return await play(request, db, user, "quiz", f"games/{_id(gid)}", "GET")


@app.post("/api/games/quiz/games/{gid}/answer")
async def quiz_answer(gid: str, body: AnswerBody, request: Request, user: Player, db: DB):
    return await play(request, db, user, "quiz", f"games/{_id(gid)}/answer", body=body.model_dump())


@app.post("/api/games/quiz/games/{gid}/next")
async def quiz_next(gid: str, request: Request, user: Player, db: DB, body: NextBody | None = None):
    return await play(request, db, user, "quiz", f"games/{_id(gid)}/next", body=(body.model_dump() if body else {}))


# ---------- leaderboards ----------

@app.get("/api/leaderboard/{game}")
def leaderboard(game: str, user: Player, db: DB):
    if game not in results.GAMES:
        raise HTTPException(404, {"code": "not_found", "message": "Unknown game."})
    limits.take("leaderboard", user.game_id)
    return results.board(db, game, user.id)


if __name__ == "__main__":
    from arcade import setting
    from logs import serve
    serve(app, "gateway", setting("BIND_HOST", "127.0.0.1"), int(setting("GATEWAY_PORT", "8300")))
