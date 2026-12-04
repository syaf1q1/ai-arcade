"""Background cooking jobs: durable status in SQLite, one running job per player."""
import json
import sqlite3
import threading
import uuid
from datetime import datetime, timezone

import rules
from arcade import data_dir
from logs import log_event
from recorder import LANG, RUN_ID

STAGES = ["inspecting", "cooking", "reviewing", "checking", "judging"]
ACTIVE = {"queued", "inspecting", "cooking", "reviewing", "checking", "judging", "retrying"}
TERMINAL = {"served", "refused", "failed"}


class JobError(Exception):
    def __init__(self, status, code, message):
        super().__init__(message)
        self.status, self.code, self.message = status, code, message


NOT_FOUND = JobError(404, "not_found", "Order not found.")


def now():
    return datetime.now(timezone.utc).isoformat()


class JobStore:
    def __init__(self, path=None, sync=False):
        self.conn = sqlite3.connect(path or str(data_dir("kitchen") / "kitchen.db"), check_same_thread=False)
        self.conn.execute("PRAGMA journal_mode=WAL")
        self.conn.execute("""CREATE TABLE IF NOT EXISTS orders (
            id TEXT PRIMARY KEY, owner TEXT NOT NULL, status TEXT NOT NULL, stage TEXT, attempt INTEGER DEFAULT 0,
            request TEXT, result TEXT, reason TEXT, created_at TEXT, updated_at TEXT)""")
        self.conn.commit()
        self.lock = threading.Lock()
        self.sync = sync
        self.running: set[str] = set()
        self._recover()

    def _recover(self):
        """Jobs that were running when the service stopped are marked failed (nothing served)."""
        with self.lock:
            marks = ",".join("?" * len(ACTIVE))
            self.conn.execute(f"UPDATE orders SET status='failed', reason='interrupted', updated_at=? WHERE status IN ({marks})",
                              (now(), *ACTIVE))
            self.conn.commit()

    def _row(self, oid):
        cur = self.conn.execute("SELECT id, owner, status, stage, attempt, request, result, reason FROM orders WHERE id=?", (oid,))
        row = cur.fetchone()
        if not row:
            return None
        keys = ["id", "owner", "status", "stage", "attempt", "request", "result", "reason"]
        data = dict(zip(keys, row))
        data["request"] = json.loads(data["request"] or "null")
        data["result"] = json.loads(data["result"] or "null")
        return data

    def _update(self, oid, **fields):
        fields["updated_at"] = now()
        for k in ("request", "result"):
            if k in fields:
                fields[k] = json.dumps(fields[k])
        cols = ", ".join(f"{k}=?" for k in fields)
        with self.lock:
            self.conn.execute(f"UPDATE orders SET {cols} WHERE id=?", (*fields.values(), oid))
            self.conn.commit()

    def _owned(self, owner, oid):
        with self.lock:
            row = self._row(oid)
        if row is None or row["owner"] != owner:
            raise NOT_FOUND
        return row

    # ----- public -----
    def create(self, owner):
        oid = uuid.uuid4().hex
        with self.lock:
            self.conn.execute("INSERT INTO orders (id, owner, status, created_at, updated_at) VALUES (?,?,?,?,?)",
                              (oid, owner, "draft", now(), now()))
            self.conn.commit()
        return self.view(owner, oid)

    def active(self, owner):
        with self.lock:
            marks = ",".join("?" * len(ACTIVE))
            row = self.conn.execute(f"SELECT id FROM orders WHERE owner=? AND status IN ({marks}) ORDER BY created_at DESC LIMIT 1",
                                    (owner, *ACTIVE)).fetchone()
        return {"id": row[0] if row else None}

    def start(self, owner, oid, ingredients, allergies, servings):
        row = self._owned(owner, oid)
        if row["status"] != "draft":
            raise JobError(409, "already_started", "This order was already sent to the kitchen.")
        try:
            usable, rejected = rules.split_ingredients(ingredients)
            allergies = rules.clean_allergies(allergies)
            servings = rules.clean_servings(servings)
        except rules.BadOrder as exc:
            raise JobError(422, "invalid_input", str(exc))
        request = {"ingredients": usable, "rejected": rejected, "allergies": allergies, "servings": servings,
                   "lang": LANG.get()}
        with self.lock:  # atomic: one running job per player
            if owner in self.running:
                raise JobError(409, "job_running", "Your kitchen is busy. Wait for the current dish.")
            self.running.add(owner)
            self.conn.execute("UPDATE orders SET status='queued', stage='queued', request=?, updated_at=? WHERE id=?",
                              (json.dumps(request), now(), oid))
            self.conn.commit()
        log_event("kitchen", "job_started", player_id=owner, game_id=oid)
        run_id = RUN_ID.get()
        if self.sync:
            self._work(owner, oid, request, run_id)
        else:
            threading.Thread(target=self._work, args=(owner, oid, request, run_id), daemon=True).start()
        return self.view(owner, oid)

    def _work(self, owner, oid, request, run_id=""):
        from flow import CookingFlow
        RUN_ID.set(run_id)
        LANG.set(request.get("lang", "en"))  # kept with the order, so a restarted job keeps it

        def progress(stage, attempt):
            self._update(oid, status=stage, stage=stage, attempt=attempt)

        try:
            if not request["ingredients"]:
                self._finish(oid, "refused", None, "no_usable", 0, [])
                return
            flow = CookingFlow(progress=progress)
            flow.state.rejected = list(request["rejected"])
            flow.kickoff(inputs={"ingredients": request["ingredients"], "allergies": request["allergies"],
                                 "servings": request["servings"]})
            st = flow.state
            outcome = st.outcome if st.outcome in ("served", "refused") else "failed"
            result = {"rounds": st.rounds, "usable": st.usable, "set_aside": st.set_aside, "rejected": st.rejected}
            if outcome == "served":
                result["dish"] = st.served
            self._finish(oid, outcome, result, st.reason if outcome != "served" else "", st.attempt, st.rounds)
        except Exception as exc:  # model failure or timeout: fail safely, nothing served
            log_event("kitchen", "job_failed", level="WARNING", game_id=oid, reason=type(exc).__name__)
            self._finish(oid, "failed", None, "model_error", None, [])
        finally:
            with self.lock:
                self.running.discard(owner)

    def _finish(self, oid, outcome, result, reason, attempt, rounds):
        fields = {"status": outcome, "stage": outcome, "result": result or {"rounds": rounds}, "reason": reason}
        if attempt is not None:
            fields["attempt"] = attempt
        self._update(oid, **fields)
        log_event("kitchen", "job_finished", game_id=oid, outcome=outcome, reason=reason)

    def view(self, owner, oid):
        row = self._owned(owner, oid)
        status = row["status"]
        stage = row["stage"] or status
        result = row["result"] or {}
        reached = STAGES.index(stage) if stage in STAGES else (len(STAGES) if status in TERMINAL else -1)
        out = {
            "id": oid, "status": status, "attempt": row["attempt"] or 0, "max_attempts": rules.MAX_ATTEMPTS,
            "pass_score": rules.PASS_SCORE,
            "progress": [{"stage": s, "done": i < reached, "active": s == stage} for i, s in enumerate(STAGES)],
            "order": row["request"],
            "attempts": [{k: r[k] for k in ("attempt", "score", "safe", "reason", "improvement") if k in r}
                         for r in result.get("rounds", [])],
        }
        if status == "served":
            out["dish"] = result.get("dish")
            out["set_aside"] = result.get("set_aside", [])
        if status in ("refused", "failed"):
            reason = row["reason"] or "invalid"
            out["reason"] = rules.REFUSAL_TEXT.get(reason, "The kitchen could not finish this dish.") \
                if status == "refused" else "The kitchen ran into a problem (the AI did not answer). Nothing was served."
            out["reason_code"] = reason
        if status in TERMINAL:
            score = (result.get("dish") or {}).get("verdict", {}).get("score", 0) if status == "served" else 0
            out["_final"] = {"outcome": status, "points": score if status == "served" else 0,
                             "effort": max(0, (row["attempt"] or 1) - 1)}
        return out

    def purge(self, owner):
        with self.lock:
            n = self.conn.execute("DELETE FROM orders WHERE owner=?", (owner,)).rowcount
            self.conn.commit()
        return n
