"""Quiz Showdown engine: rounds, server clock, private key and scoring."""
import asyncio
import json
import sqlite3
import threading
import time
import uuid
from datetime import datetime, timezone

from google.adk.runners import InMemoryRunner
from google.genai import types

import llm
import rules
from arcade import data_dir, float_setting, is_fake
from guard import validate
from logs import log_event
from models import Answer, HostLine, Question
from quiz_agents import agent as agents
from recorder import LANG

PANEL_SHAPES = {"fact_checker": Answer, "host": HostLine, "rookie": Answer, "professor": Answer, "joker": Answer}


class GameError(Exception):
    def __init__(self, status, code, message):
        super().__init__(message)
        self.status, self.code, self.message = status, code, message


NOT_FOUND = GameError(404, "not_found", "Game not found.")


def iso(ts):
    return datetime.fromtimestamp(ts, timezone.utc).isoformat().replace("+00:00", "Z")


async def _run(node_or_agent, text, timeout):
    """Run an ADK agent/workflow in a brand-new runner and session. Returns the final session state."""
    app = "quiz_" + uuid.uuid4().hex[:8]
    runner = InMemoryRunner(node=node_or_agent, app_name=app) if not hasattr(node_or_agent, "output_key") \
        else InMemoryRunner(agent=node_or_agent, app_name=app)
    session = await runner.session_service.create_session(app_name=app, user_id="quiz")
    msg = types.Content(role="user", parts=[types.Part(text=text)])

    async def go():
        async for _ in runner.run_async(user_id="quiz", session_id=session.id, new_message=msg):
            pass

    await asyncio.wait_for(go(), timeout)
    done = await runner.session_service.get_session(app_name=app, user_id="quiz", session_id=session.id)
    return dict(done.state)


async def write_question(topic, avoid):
    """Writer runs alone in its own fresh session. Returns a validated Question or None."""
    state = await _run(agents.question_writer(),
                       f"Topic: {topic}\n<avoid>{json.dumps(avoid)}</avoid>", float_setting("MODEL_TIMEOUT_SECONDS", 30))
    return validate(state.get("writer"), Question, "quiz")


def public_dto(question):
    return {"question": question.question, "options": list(question.options)}


async def run_panel(public):
    """The five panel members get only the public DTO, in parallel, in a fresh session."""
    state = await _run(agents.panel(), json.dumps(public), 2 * float_setting("MODEL_TIMEOUT_SECONDS", 30))
    return {name: validate(state.get(name), shape, "quiz") for name, shape in PANEL_SHAPES.items()}


class Game:
    """One quiz session. `data` is the full private state; view() is what leaves the service."""

    def __init__(self, topic, players, owner="", gid=None, data=None):
        self.data = data or {
            "id": gid or uuid.uuid4().hex, "owner": owner, "topic": rules.clean_topic(topic), "round": 0,
            "status": "starting", "scores": {p: 0 for p in players}, "rounds": [], "asked": [],
            "created_at": iso(time.time()),
        }

    @property
    def current(self):
        return self.data["rounds"][-1] if self.data["rounds"] else None

    async def next_round(self):
        d = self.data
        if d["round"] >= rules.ROUNDS:
            raise GameError(409, "finished", "The game is over.")
        for attempt in range(rules.QUESTION_TRIES):
            try:
                q = await write_question(d["topic"], d["asked"])
            except Exception:
                q = None
            if q is None or rules.normalize_question(q.question) in {rules.normalize_question(a) for a in d["asked"]}:
                log_event("quiz", "question_rejected", game_id=d["id"], attempt=attempt + 1, reason="invalid_or_repeat")
                continue
            q = rules.shuffled(q)
            try:
                panel = await run_panel(public_dto(q))
            except Exception:
                log_event("quiz", "panel_failed", level="WARNING", game_id=d["id"], attempt=attempt + 1)
                continue
            checker = panel.get("fact_checker")
            if checker is None or checker.choice != q.correct:
                log_event("quiz", "question_rejected", game_id=d["id"], attempt=attempt + 1, reason="checker_disagrees")
                continue
            if any(panel.get(p) is None for p in rules.AI_PLAYERS):
                continue
            picks = {p: panel[p].model_dump() for p in rules.AI_PLAYERS}
            if not is_fake():
                picks = rules.slip(picks, q.correct, LANG.get())
            now = time.time()
            d["round"] += 1
            d["asked"].append(q.question)
            d["rounds"].append({
                "n": d["round"], "question": q.question, "options": q.options, "correct": q.correct,
                "host": panel["host"].line if panel.get("host") else "Here is your next question!",
                "picks": picks,
                "asked_at": now, "deadline": now + rules.ANSWER_SECONDS, "player_choice": None, "locked": False,
            })
            d["status"] = "answering"
            return
        raise GameError(503, "model_unavailable", "The quizmaster could not write a good question. Please try again.")

    def expire_if_late(self, now=None):
        r = self.current
        if r and not r["locked"] and not rules.in_time(r["asked_at"], now or time.time()):
            self.finish_round()

    def answer(self, player, choice, round_no, now=None):
        now = now or time.time()
        r = self.current
        if self.data["status"] != "answering" or r is None:
            raise GameError(409, "not_answering", "There is no open question right now.")
        if type(round_no) is not int or round_no != r["n"]:
            raise GameError(409, "wrong_round", "That round is not open.")
        if type(choice) is not int or not 0 <= choice <= 3:
            raise GameError(422, "invalid_input", "Pick option A, B, C or D.")
        if r["player_choice"] is not None or r["locked"]:
            raise GameError(409, "already_answered", "You already answered this round.")
        if not rules.in_time(r["asked_at"], now):
            self.finish_round()
            raise GameError(409, "too_late", "Time is up for this round. No points.")
        r["player_choice"] = choice
        r["answered_at"] = now
        self.finish_round()

    def finish_round(self):
        r = self.current
        if r is None or r["locked"]:
            return
        choices = {p: r["picks"][p]["choice"] for p in rules.AI_PLAYERS}
        if r["player_choice"] is not None:
            choices[player_key()] = r["player_choice"]
        self.data["scores"] = rules.score(self.data["scores"], r["correct"], choices)
        r["locked"] = True
        r["result"] = {p: (choices.get(p) == r["correct"]) for p in rules.PLAYERS}
        self.data["status"] = "finished" if r["n"] >= rules.ROUNDS else "round_over"
        if self.data["status"] == "finished":
            log_event("quiz", "game_finished", game_id=self.data["id"], outcome="finished")

    def view(self):
        d = self.data
        r = self.current
        out = {"id": d["id"], "topic": d["topic"], "round": d["round"], "rounds": rules.ROUNDS, "status": d["status"],
               "scores": dict(d["scores"]), "answer_seconds": rules.ANSWER_SECONDS, "server_time": iso(time.time())}
        if r:
            out.update({"question": r["question"], "options": list(r["options"]), "host": r["host"],
                        "deadline": iso(r["deadline"]), "answered": r["player_choice"] is not None})
            if r["locked"]:  # post-round recap for the CURRENT round only; future keys never exist yet
                out["recap"] = {
                    "your_choice": r["player_choice"], "correct_choice": r["correct"],
                    "you_were_right": bool(r["result"]["player"]), "timed_out": r["player_choice"] is None,
                    "opponents": {p: {"choice": r["picks"][p]["choice"], "reason": r["picks"][p]["reason"],
                                      "right": r["result"][p]} for p in rules.AI_PLAYERS},
                }
        if d["status"] == "finished":
            out["_final"] = {"outcome": "finished", "points": d["scores"]["player"], "effort": 0}
        return out


def player_key():
    return "player"


class Store:
    def __init__(self, path=None):
        self.conn = sqlite3.connect(path or str(data_dir("quiz") / "quiz.db"), check_same_thread=False)
        self.conn.execute("PRAGMA journal_mode=WAL")
        self.conn.execute("CREATE TABLE IF NOT EXISTS games (id TEXT PRIMARY KEY, owner TEXT NOT NULL, data TEXT NOT NULL, updated_at TEXT)")
        self.conn.commit()
        self.db_lock = threading.Lock()
        self.locks: dict[str, asyncio.Lock] = {}

    def _lock(self, gid):
        return self.locks.setdefault(gid, asyncio.Lock())

    def _load(self, owner, gid):
        with self.db_lock:
            row = self.conn.execute("SELECT owner, data FROM games WHERE id=?", (gid,)).fetchone()
        if not row or row[0] != owner:
            raise NOT_FOUND
        return Game(None, rules.PLAYERS, data=json.loads(row[1]))

    def _save(self, game):
        with self.db_lock:
            self.conn.execute("INSERT OR REPLACE INTO games (id, owner, data, updated_at) VALUES (?,?,?,?)",
                              (game.data["id"], game.data["owner"], json.dumps(game.data), iso(time.time())))
            self.conn.commit()

    @staticmethod
    def _tracked():
        usage = {"input_tokens": 0, "output_tokens": 0, "calls": 0}
        llm.USAGE.set(usage)
        return usage

    async def new_game(self, owner, topic=None):
        try:
            game = Game(topic, rules.PLAYERS, owner=owner)
        except rules.BadMove as exc:
            raise GameError(422, "invalid_input", str(exc))
        usage = self._tracked()
        await game.next_round()  # on failure nothing is saved
        self._save(game)
        view = game.view()
        view["_usage"] = usage
        return view

    async def get(self, owner, gid):
        async with self._lock(gid):
            game = self._load(owner, gid)
            before = game.data["status"]
            game.expire_if_late()
            if game.data["status"] != before:
                self._save(game)
            return game.view()

    async def answer(self, owner, gid, round_no, choice):
        async with self._lock(gid):
            game = self._load(owner, gid)
            try:
                game.answer("player", choice, round_no)
            except GameError:
                self._save(game)  # a too-late answer still locks the round
                raise
            self._save(game)
            return game.view()

    async def next(self, owner, gid, round_no=None):
        async with self._lock(gid):
            game = self._load(owner, gid)
            game.expire_if_late()
            r = game.current
            if round_no is not None and r and round_no != r["n"]:
                raise GameError(409, "wrong_round", "That round is not the current one.")
            if game.data["status"] == "answering":
                self._save(game)
                raise GameError(409, "still_answering", "The current question is still open.")
            if game.data["status"] == "finished":
                self._save(game)
                return game.view()
            usage = self._tracked()
            await game.next_round()  # a failure leaves the saved game (and scores) untouched
            self._save(game)
            view = game.view()
            view["_usage"] = usage
            return view

    def purge(self, owner):
        with self.db_lock:
            n = self.conn.execute("DELETE FROM games WHERE owner=?", (owner,)).rowcount
            self.conn.commit()
        return n
