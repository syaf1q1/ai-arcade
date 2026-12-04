import threading
import time

from sqlalchemy import DateTime, ForeignKey, Index, String, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Mapped, mapped_column

from db import Base, User, now

GAMES = ["mystery", "kitchen", "quiz"]
BOARD_SIZE = 10
CACHE_SECONDS = 30
RANKING = {
    "mystery": "Most cases solved, then fewest questions used across wins, then Game ID.",
    "kitchen": "Highest total critic score of served dishes, then fewest redos, then Game ID.",
    "quiz": "Most total points over finished games, then most games finished, then Game ID.",
}
ELIGIBLE = {"mystery": {"won"}, "kitchen": {"served"}, "quiz": {"finished"}}
OUTCOMES = {"mystery": {"won", "lost"}, "kitchen": {"served", "refused", "failed"}, "quiz": {"finished"}}
POINT_RANGE = {"mystery": (0, 1), "kitchen": (0, 10), "quiz": (0, 50)}


class Result(Base):
    __tablename__ = "results"
    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"))
    game: Mapped[str] = mapped_column(String(10))
    game_ref: Mapped[str] = mapped_column(String(80), unique=True)
    outcome: Mapped[str] = mapped_column(String(10))
    points: Mapped[int]
    effort: Mapped[int]
    finished_at: Mapped["object"] = mapped_column(DateTime(timezone=True), default=now)


Index("results_game_user", Result.game, Result.user_id)

_cache: dict[str, tuple[float, list]] = {}
_cache_lock = threading.Lock()


def invalidate_cache(game=None):
    with _cache_lock:
        if game:
            _cache.pop(game, None)
        else:
            _cache.clear()


def record_result(db, user_id, game, game_ref, outcome, points, effort):
    """Idempotent: the same game_ref is only ever counted once. Returns True when newly stored."""
    if game not in GAMES or outcome not in OUTCOMES[game]:
        return False
    lo, hi = POINT_RANGE[game]
    if type(points) is not int or not lo <= points <= hi or type(effort) is not int or not 0 <= effort <= 1000:
        return False
    if outcome not in ELIGIBLE[game]:
        points = 0
    db.add(Result(user_id=user_id, game=game, game_ref=str(game_ref)[:80], outcome=outcome, points=points, effort=effort))
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        return False
    invalidate_cache(game)
    return True


def _ranked(db, game):
    with _cache_lock:
        hit = _cache.get(game)
        if hit and time.monotonic() - hit[0] < CACHE_SECONDS:
            return hit[1]
    rows = db.execute(select(Result.user_id, Result.points, Result.effort, User.username, User.game_id)
                      .join(User, User.id == Result.user_id)
                      .where(Result.game == game, Result.outcome.in_(ELIGIBLE[game]))).all()
    agg = {}
    for user_id, points, effort, username, game_id in rows:
        a = agg.setdefault(user_id, {"user_id": user_id, "username": username, "game_id": game_id,
                                     "points": 0, "effort": 0, "games": 0})
        a["points"] += points
        a["effort"] += effort
        a["games"] += 1
    if game == "quiz":
        key = lambda a: (-a["points"], -a["games"], a["game_id"])  # noqa: E731
    else:
        key = lambda a: (-a["points"], a["effort"], a["game_id"])  # noqa: E731
    ranked = sorted(agg.values(), key=key)
    for i, a in enumerate(ranked, start=1):
        a["rank"] = i
    with _cache_lock:
        _cache[game] = (time.monotonic(), ranked)
    return ranked


def _public(a):
    return {"rank": a["rank"], "username": a["username"], "game_id": a["game_id"],
            "points": a["points"], "effort": a["effort"], "games": a["games"]}


def board(db, game, player_id):
    ranked = _ranked(db, game)
    mine = next((a for a in ranked if a["user_id"] == player_id), None)
    return {"game": game, "rule": RANKING[game], "top": [_public(a) for a in ranked[:BOARD_SIZE]],
            "me": _public(mine) if mine else None}
