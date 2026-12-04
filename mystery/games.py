"""Saved cases: ownership, per-game locks, input guards and the public view."""
import sqlite3
import threading
import uuid
from datetime import datetime, timezone

from langgraph.checkpoint.sqlite import SqliteSaver
from langgraph.types import Command

import case
import graph
import llm
from arcade import data_dir
from guard import MAX_TOKENS_PER_GAME, BadInput, clean_input
from logs import log_event


class GameError(Exception):
    def __init__(self, status, code, message):
        super().__init__(message)
        self.status, self.code, self.message = status, code, message


NOT_FOUND = GameError(404, "not_found", "Case not found.")


class Store:
    def __init__(self, path=None):
        path = path or str(data_dir("mystery") / "mystery.db")
        self.conn = sqlite3.connect(path, check_same_thread=False)
        self.conn.execute("PRAGMA journal_mode=WAL")
        self.conn.execute("CREATE TABLE IF NOT EXISTS games (id TEXT PRIMARY KEY, owner TEXT NOT NULL, created_at TEXT NOT NULL)")
        self.conn.commit()
        self.db_lock = threading.Lock()
        self.graph = graph.build_graph(SqliteSaver(self.conn))
        self.locks: dict[str, threading.Lock] = {}

    # ----- ownership -----
    def _owner(self, gid):
        with self.db_lock:
            row = self.conn.execute("SELECT owner FROM games WHERE id = ?", (gid,)).fetchone()
        return row[0] if row else None

    def _check(self, owner, gid):
        if not gid or self._owner(gid) != owner:
            raise NOT_FOUND  # same answer for unknown and not-yours

    def _lock(self, gid):
        with self.db_lock:
            return self.locks.setdefault(gid, threading.Lock())

    @staticmethod
    def config(gid):
        return {"configurable": {"thread_id": gid}}

    # ----- state -----
    def snapshot(self, gid):
        snap = self.graph.get_state(self.config(gid))
        values = dict(snap.values or {})
        pending = None
        for task in snap.tasks or ():
            for intr in getattr(task, "interrupts", ()) or ():
                if isinstance(intr.value, dict):
                    pending = {"suspect": intr.value.get("suspect"), "weapon": intr.value.get("weapon")}
        values.setdefault("status", "playing")
        return values, pending

    def view(self, gid):
        values, pending = self.snapshot(gid)
        status = values["status"]
        used = values.get("questions_used", 0)
        out = {
            "id": gid,
            **case.public_case(),
            "status": "confirming" if pending and status == "playing" else status,
            "questions_used": used,
            "questions_left": max(0, case.MAX_QUESTIONS - used),
            "clues": [{"id": c, "text": t} for c, t in zip(values.get("clues", []), case.clue_texts(values.get("clues", [])))],
            "searched": values.get("searched", []),
            "examined": values.get("examined", []),
            "history": values.get("history", [])[-80:],
            "pending": pending,
            "limits": {"max_questions": case.MAX_QUESTIONS, "max_question_length": case.MAX_QUESTION_LENGTH},
        }
        if status in ("won", "lost"):
            out["accused"] = values.get("accused")
            out["_final"] = {"outcome": status, "points": 1 if status == "won" else 0, "effort": used}
        return out

    # ----- actions -----
    def new_game(self, owner):
        gid = uuid.uuid4().hex
        with self.db_lock:
            self.conn.execute("INSERT INTO games (id, owner, created_at) VALUES (?, ?, ?)",
                              (gid, owner, datetime.now(timezone.utc).isoformat()))
            self.conn.commit()
        log_event("mystery", "new_game", player_id=owner, game_id=gid)
        return self.view(gid)

    def get(self, owner, gid):
        self._check(owner, gid)
        return self.view(gid)

    def _run(self, owner, gid, turn, needs_model=True):
        self._check(owner, gid)
        with self._lock(gid):
            values, pending = self.snapshot(gid)
            if values["status"] != "playing":
                raise GameError(409, "finished", "This case is closed. Start a new one.")
            if pending:
                raise GameError(409, "confirm_pending", "Confirm or cancel your accusation first.")
            if values.get("actions_used", 0) >= case.MAX_ACTIONS:
                raise GameError(409, "no_actions", "You have used every action for this case. Make your accusation.")
            if needs_model and values.get("tokens_used", 0) >= MAX_TOKENS_PER_GAME:
                raise GameError(409, "budget", "This case has used its AI budget. Make your accusation.")
            before = values.get("tokens_used", 0)
            try:
                self.graph.invoke({"turn": turn}, self.config(gid))
            except llm.ModelError:
                log_event("mystery", "model_failed", level="WARNING", game_id=gid, step=turn["action"])
                raise GameError(503, "model_unavailable",
                                "The AI did not answer. Nothing was used up; please try again.")
            view = self.view(gid)
        after = self.snapshot(gid)[0].get("tokens_used", 0)
        view["_usage"] = {"input_tokens": max(0, after - before), "output_tokens": 0}
        return view

    def ask(self, owner, gid, suspect, question):
        if suspect not in case.SUSPECTS:
            raise GameError(422, "invalid_input", "Pick one of the suspects.")
        try:
            question = clean_input(question, case.MAX_QUESTION_LENGTH, minimum=2)
        except BadInput as exc:
            raise GameError(422, "invalid_input", str(exc))
        self._check(owner, gid)
        values, _ = self.snapshot(gid)
        if values.get("questions_used", 0) >= case.MAX_QUESTIONS and values["status"] == "playing":
            raise GameError(409, "no_questions", "No questions left. Search, read the files or make your accusation.")
        return self._run(owner, gid, {"action": "ask", "suspect": suspect, "question": question})

    def search(self, owner, gid, room):
        if room not in case.ROOMS:
            raise GameError(422, "invalid_input", "Pick one of the rooms.")
        return self._run(owner, gid, {"action": "search", "room": room})

    def examine(self, owner, gid, obj):
        """Examine one physical object. No model call, so it does not use an action; a repeat look changes nothing."""
        if obj not in case.OBJECTS:
            raise GameError(422, "invalid_input", "There is nothing like that to examine.")
        self._check(owner, gid)
        values, _ = self.snapshot(gid)
        if obj in values.get("examined", []) and values["status"] == "playing":
            return self.view(gid)
        return self._run(owner, gid, {"action": "examine", "object": obj}, needs_model=False)

    def files(self, owner, gid, question):
        try:
            question = clean_input(question, case.MAX_QUESTION_LENGTH, minimum=2)
        except BadInput as exc:
            raise GameError(422, "invalid_input", str(exc))
        return self._run(owner, gid, {"action": "files", "question": question})

    def accuse(self, owner, gid, suspect, weapon):
        if suspect not in case.SUSPECTS or weapon not in case.WEAPONS:
            raise GameError(422, "invalid_input", "Pick a suspect and a weapon.")
        return self._run(owner, gid, {"action": "accuse", "suspect": suspect, "weapon": weapon}, needs_model=False)

    def confirm(self, owner, gid, confirmed):
        if type(confirmed) is not bool:
            raise GameError(422, "invalid_input", "Answer yes or no.")
        self._check(owner, gid)
        with self._lock(gid):
            values, pending = self.snapshot(gid)
            if not pending or values["status"] != "playing":
                raise GameError(409, "nothing_to_confirm", "There is no accusation waiting.")
            self.graph.invoke(Command(resume=confirmed), self.config(gid))
            view = self.view(gid)
        if view["status"] in ("won", "lost"):
            log_event("mystery", "case_closed", player_id=owner, game_id=gid, outcome=view["status"])
        return view

    def purge(self, owner):
        with self.db_lock:
            ids = [r[0] for r in self.conn.execute("SELECT id FROM games WHERE owner = ?", (owner,))]
            self.conn.execute("DELETE FROM games WHERE owner = ?", (owner,))
            self.conn.commit()
        for gid in ids:
            try:
                self.graph.checkpointer.delete_thread(gid)
            except Exception:  # pragma: no cover
                pass
        return len(ids)
