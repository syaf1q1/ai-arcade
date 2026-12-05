"""Quiz Showdown service (private; only the gateway may call it)."""
import time
from typing import Annotated

import _paths  # noqa: F401
from fastapi import Depends, FastAPI, Request
from fastapi.responses import JSONResponse
from pydantic import BaseModel, ConfigDict, Field

import engine
import rules
from arcade import api_docs, from_gateway, setting
from logs import log_event
from recorder import LANG, REQUEST_ID, RUN_ID, lang_from

app = FastAPI(title="Quiz Showdown", **api_docs())
store = None
Owner = Annotated[str, Depends(from_gateway)]


def get_store():
    global store
    if store is None:
        store = engine.Store()
    return store


@app.middleware("http")
async def context(request: Request, call_next):
    RUN_ID.set(request.headers.get("x-run-id", "")[:40])
    REQUEST_ID.set(request.headers.get("x-request-id", "")[:40])
    LANG.set(lang_from(request.headers.get("x-lang")))
    started = time.monotonic()
    response = await call_next(request)
    if request.url.path != "/health":         # Docker checks health every 10 s; keep that out of the log
        log_event("quiz", "request", request_id=REQUEST_ID.get(), method=request.method, path=request.url.path[:80],
                  status_code=response.status_code, duration_ms=int((time.monotonic() - started) * 1000))
    return response


@app.exception_handler(engine.GameError)
async def game_error(_request, exc: engine.GameError):
    return JSONResponse({"detail": {"code": exc.code, "message": exc.message}}, status_code=exc.status)


class Strict(BaseModel):
    model_config = ConfigDict(extra="forbid")


class NewBody(Strict):
    topic: str | None = Field(default=None, max_length=60)


class AnswerBody(Strict):
    round: int
    choice: int


class NextBody(Strict):
    round: int | None = None


@app.get("/health")
def health():
    return {"status": "ok", "service": "quiz"}


@app.get("/topics")
def topics(owner: Owner):
    return {"topics": rules.TOPICS, "default": rules.DEFAULT_TOPIC}


@app.post("/games", status_code=201)
async def new_game(owner: Owner, body: NewBody | None = None):
    return await get_store().new_game(owner, body.topic if body else None)


@app.get("/games/{gid}")
async def get_game(gid: str, owner: Owner):
    return await get_store().get(owner, gid)


@app.post("/games/{gid}/answer")
async def answer(gid: str, body: AnswerBody, owner: Owner):
    return await get_store().answer(owner, gid, body.round, body.choice)


@app.post("/games/{gid}/next")
async def next_round(gid: str, owner: Owner, body: NextBody | None = None):
    return await get_store().next(owner, gid, body.round if body else None)


@app.post("/internal/purge")
def purge(owner: Owner):
    return {"deleted": get_store().purge(owner)}


if __name__ == "__main__":
    from logs import serve
    serve(app, "quiz", setting("BIND_HOST", "127.0.0.1"), int(setting("QUIZ_PORT", "8303")))
