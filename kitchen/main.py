"""Fridge Wars service (private; only the gateway may call it)."""
import threading
import time
from contextlib import asynccontextmanager
from typing import Annotated

import _paths  # noqa: F401
from fastapi import Depends, FastAPI, Request
from fastapi.responses import JSONResponse
from pydantic import BaseModel, ConfigDict, Field

import jobs
from arcade import api_docs, from_gateway, is_fake, setting
from logs import log_event
from recorder import LANG, REQUEST_ID, RUN_ID, lang_from


def warm_up():
    """Load CrewAI and build one crew without calling the model. Done once at start-up, in the background, so the
    first player's order does not wait ~15-30 s for these imports (measured on the Player build)."""
    started = time.monotonic()
    try:
        from crewai import Crew, Process

        import crew
        import flow
        from models import Recipe
        worker = crew.agent("Warm-up", "Load the kitchen", "Nothing is sent to the model.")
        Crew(agents=[worker], tasks=[crew.task(worker, "Warm up.", Recipe)], process=Process.sequential, verbose=False)
        flow.CookingFlow(progress=lambda *_: None)
        log_event("kitchen", "warmed_up", duration_ms=int((time.monotonic() - started) * 1000))
    except Exception as exc:  # the first order will simply load them itself
        log_event("kitchen", "warm_up_failed", level="WARNING", reason=type(exc).__name__)


@asynccontextmanager
async def lifespan(_app):
    if not is_fake():
        threading.Thread(target=warm_up, daemon=True).start()
    yield


app = FastAPI(title="Fridge Wars", lifespan=lifespan, **api_docs())
store = None
Owner = Annotated[str, Depends(from_gateway)]


def get_store():
    global store
    if store is None:
        store = jobs.JobStore()
    return store


@app.middleware("http")
async def context(request: Request, call_next):
    RUN_ID.set(request.headers.get("x-run-id", "")[:40])
    REQUEST_ID.set(request.headers.get("x-request-id", "")[:40])
    LANG.set(lang_from(request.headers.get("x-lang")))
    started = time.monotonic()
    response = await call_next(request)
    if request.url.path != "/health":         # Docker checks health every 10 s; keep that out of the log
        log_event("kitchen", "request", request_id=REQUEST_ID.get(), method=request.method, path=request.url.path[:80],
                  status_code=response.status_code, duration_ms=int((time.monotonic() - started) * 1000))
    return response


@app.exception_handler(jobs.JobError)
async def job_error(_request, exc: jobs.JobError):
    return JSONResponse({"detail": {"code": exc.code, "message": exc.message}}, status_code=exc.status)


class OrderBody(BaseModel):
    model_config = ConfigDict(extra="forbid")
    ingredients: list = Field(default_factory=list, max_length=30)
    allergies: list = Field(default_factory=list, max_length=12)
    servings: int = 2


@app.get("/health")
def health():
    return {"status": "ok", "service": "kitchen"}


@app.post("/orders", status_code=201)
def create(owner: Owner):
    return get_store().create(owner)


@app.get("/orders/active")
def active(owner: Owner):
    return get_store().active(owner)


@app.get("/orders/{oid}")
def get_order(oid: str, owner: Owner):
    return get_store().view(owner, oid)


@app.post("/orders/{oid}/start", status_code=202)
def start(oid: str, body: OrderBody, owner: Owner):
    return get_store().start(owner, oid, body.ingredients, body.allergies, body.servings)


@app.post("/internal/purge")
def purge(owner: Owner):
    return {"deleted": get_store().purge(owner)}


if __name__ == "__main__":
    from logs import serve
    serve(app, "kitchen", setting("BIND_HOST", "127.0.0.1"), int(setting("KITCHEN_PORT", "8302")))
