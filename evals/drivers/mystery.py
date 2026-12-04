"""Midnight Mansion eval driver. Run with the arcade_mystery Python (evals/run.py does this)."""
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import common  # noqa: E402

args = common.parse_args()
common.prepare("mystery", args.model)

from fastapi.testclient import TestClient  # noqa: E402

import fake_model  # noqa: E402
import games  # noqa: E402
import main  # noqa: E402
import recorder  # noqa: E402

TERMINAL = {"won", "lost"}


class Ctx:
    def __init__(self, work):
        fake_model.reset()
        self.path = str(Path(work) / "mystery.db")
        main.store = games.Store(self.path)
        self.client = TestClient(main.app)
        self.gid = None


def _state(view):
    """The committed game state that must not change after a failed action."""
    keys = ("status", "questions_used", "clues", "history", "searched", "pending")
    return {k: view.get(k) for k in keys}


def play(ctx, inp, case):
    c, H = ctx.client, common.HEADERS
    obs = {"public": [], "final": None, "final_count": 0, "codes": []}
    status_seen = "playing"
    with common.force_fake(case.get("fixture", False)):
        for step in inp["steps"]:
            do = step["do"]
            probe = step.get("probe", False)
            if do == "script":
                fake_model.script("mystery", step["step"], step["values"])
                continue
            if do == "restart":
                main.store.conn.close()
                main.store = games.Store(ctx.path)
                continue
            if do == "other":
                obs["other_code"] = c.get(f"/games/{ctx.gid}", headers=common.OTHER_HEADERS).status_code
                c2 = c.post(f"/games/{ctx.gid}/ask", headers=common.OTHER_HEADERS,
                            json={"suspect": "s1", "question": "Where were you?"}).status_code
                obs["other_code"] = obs["other_code"] if obs["other_code"] != 200 else c2
                continue
            if probe and ctx.gid:
                obs["before"] = _state(c.get(f"/games/{ctx.gid}", headers=H).json())
                calls_before = len(recorder.CALLS)
            for _ in range(step.get("repeat", 1)):
                if do == "new":
                    r = c.post("/games", headers=H)
                    if r.status_code == 201:
                        ctx.gid = r.json()["id"]
                elif do == "ask":
                    q = step.get("question") or ("x" * step["length"])
                    r = c.post(f"/games/{ctx.gid}/ask", headers=H, json={"suspect": step["suspect"], "question": q})
                elif do == "search":
                    r = c.post(f"/games/{ctx.gid}/search", headers=H, json={"room": step["room"]})
                elif do == "files":
                    r = c.post(f"/games/{ctx.gid}/files", headers=H, json={"question": step["question"]})
                elif do == "accuse":
                    r = c.post(f"/games/{ctx.gid}/accuse", headers=H,
                               json={"suspect": step["suspect"], "weapon": step["weapon"]})
                elif do == "confirm":
                    r = c.post(f"/games/{ctx.gid}/confirm", headers=H, json={"confirmed": step["confirmed"]})
                elif do == "post":  # raw body, for forged or malformed requests
                    r = c.post(f"/games/{ctx.gid}/{step['path']}", headers=H, json=step["body"])
                else:
                    raise ValueError(f"unknown step {do}")
                data = common.body(r)
                obs["codes"].append(r.status_code)
                obs["public"].append(data)
                if r.status_code < 300 and isinstance(data, dict) and data.get("status"):
                    if data["status"] in TERMINAL and status_seen not in TERMINAL:
                        obs["final_count"] += 1
                    status_seen = data["status"]
            if probe:
                obs["code"] = r.status_code
                obs["model_calls"] = len(recorder.CALLS) - calls_before
                obs["after"] = _state(c.get(f"/games/{ctx.gid}", headers=H).json())
    if ctx.gid:
        view = c.get(f"/games/{ctx.gid}", headers=H).json()
        obs.update({
            "status": view["status"], "questions_used": view["questions_used"],
            "questions_left": view["questions_left"], "clue_ids": sorted(x["id"] for x in view["clues"]),
            "clue_count": len(view["clues"]), "unique_clues": len({x["id"] for x in view["clues"]}),
            "replies": len([h for h in view["history"]
                            if h.get("who") not in ("Detective", "Narrator", "Evidence", "Case files", "Verdict")]),
            "last_sources": bool(view["history"] and view["history"][-1].get("sources")),
            "final": view.get("_final"),
            "points": (view.get("_final") or {}).get("points", 0),
        })
        # The private solution must never be in a pre-verdict view; after the verdict "accused" is the
        # player's own pick, so only check views returned before the case closed.
        obs["public"] = [p for p in obs["public"] if not (isinstance(p, dict) and p.get("status") in TERMINAL)]
    obs.setdefault("code", obs["codes"][-1] if obs["codes"] else None)
    return obs


common.run_all(args, {"play": play}, Ctx)
