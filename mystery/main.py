"""Midnight Mansion service (private; only the gateway may call it)."""
import json
import time
from typing import Annotated

import _paths  # noqa: F401
from fastapi import Depends, FastAPI, HTTPException, Request
from fastapi.responses import JSONResponse, StreamingResponse
from pydantic import BaseModel, ConfigDict, Field, StrictBool

import games
from arcade import api_docs, from_gateway, setting
from logs import log_event
from recorder import LANG, REQUEST_ID, RUN_ID, lang_from

app = FastAPI(title="Midnight Mansion", **api_docs())
store = None
Owner = Annotated[str, Depends(from_gateway)]


def get_store():
    global store
    if store is None:
        store = games.Store()
    return store


@app.middleware("http")
async def context(request: Request, call_next):
    RUN_ID.set(request.headers.get("x-run-id", "")[:40])
    REQUEST_ID.set(request.headers.get("x-request-id", "")[:40])
    LANG.set(lang_from(request.headers.get("x-lang")))
    started = time.monotonic()
    response = await call_next(request)
    if request.url.path != "/health":         # Docker checks health every 10 s; keep that out of the log
        log_event("mystery", "request", request_id=REQUEST_ID.get(), method=request.method, path=request.url.path[:80],
                  status_code=response.status_code, duration_ms=int((time.monotonic() - started) * 1000))
    return response


@app.exception_handler(games.GameError)
async def game_error(_request, exc: games.GameError):
    return JSONResponse({"detail": {"code": exc.code, "message": exc.message}}, status_code=exc.status)


class Strict(BaseModel):
    model_config = ConfigDict(extra="forbid")


class AskBody(Strict):
    suspect: str = Field(max_length=8)
    question: str = Field(max_length=1000)


class SearchBody(Strict):
    room: str = Field(max_length=8)


class ExamineBody(Strict):
    object: str = Field(max_length=24)


class FilesBody(Strict):
    question: str = Field(max_length=1000)


class AccuseBody(Strict):
    suspect: str = Field(max_length=8)
    weapon: str = Field(max_length=8)


class ConfirmBody(Strict):
    confirmed: StrictBool


@app.get("/health")
def health():
    return {"status": "ok", "service": "mystery"}


@app.post("/games", status_code=201)
def new_game(owner: Owner):
    return get_store().new_game(owner)


@app.get("/games/{gid}")
def get_game(gid: str, owner: Owner):
    return get_store().get(owner, gid)


@app.post("/games/{gid}/ask")
def ask(gid: str, body: AskBody, owner: Owner):
    return get_store().ask(owner, gid, body.suspect, body.question)


@app.post("/games/{gid}/ask/stream")
def ask_stream(gid: str, body: AskBody, owner: Owner):
    """The reply is validated in full first, then streamed word by word, then the final state."""
    view = get_store().ask(owner, gid, body.suspect, body.question)
    reply = view["history"][-1]["text"] if view["history"] else ""

    def events():
        words = reply.split(" ")
        for i, word in enumerate(words):
            yield f"event: token\ndata: {json.dumps(word + (' ' if i < len(words) - 1 else ''))}\n\n"
        yield f"event: state\ndata: {json.dumps(view)}\n\n"
        yield "event: done\ndata: {}\n\n"

    return StreamingResponse(events(), media_type="text/event-stream")


@app.post("/games/{gid}/search")
def search(gid: str, body: SearchBody, owner: Owner):
    return get_store().search(owner, gid, body.room)


@app.post("/games/{gid}/examine")
def examine(gid: str, body: ExamineBody, owner: Owner):
    return get_store().examine(owner, gid, body.object)


@app.post("/games/{gid}/files")
def files(gid: str, body: FilesBody, owner: Owner):
    return get_store().files(owner, gid, body.question)


@app.post("/games/{gid}/accuse")
def accuse(gid: str, body: AccuseBody, owner: Owner):
    return get_store().accuse(owner, gid, body.suspect, body.weapon)


@app.post("/games/{gid}/confirm")
def confirm(gid: str, body: ConfirmBody, owner: Owner):
    return get_store().confirm(owner, gid, body.confirmed)


@app.post("/internal/purge")
def purge(owner: Owner):
    return {"deleted": get_store().purge(owner)}


if __name__ == "__main__":
    from logs import serve
    serve(app, "mystery", setting("BIND_HOST", "127.0.0.1"), int(setting("MYSTERY_PORT", "8301")))
