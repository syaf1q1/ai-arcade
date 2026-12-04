"""Quiz Showdown eval driver. Run with the arcade_quiz Python (evals/run.py does this)."""
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import common  # noqa: E402

args = common.parse_args()
common.prepare("quiz", args.model)

from fastapi.testclient import TestClient  # noqa: E402

import engine  # noqa: E402
import fake_model  # noqa: E402
import llm  # noqa: E402
import main  # noqa: E402
import rules  # noqa: E402


def _reset_model():
    llm._model = None  # the cached adapter must follow a fake/real switch


class Ctx:
    def __init__(self, work):
        fake_model.reset()
        llm.INPUTS.clear()
        self.path = str(Path(work) / "quiz.db")
        main.store = engine.Store(self.path)
        self.client = TestClient(main.app)
        self.gid = None


def _peek(ctx):
    """Eval-only look at the private round (the API never returns the key before the round locks)."""
    return main.store._load(common.PLAYER, ctx.gid)


def _age(ctx, seconds):
    game = _peek(ctx)
    game.current["asked_at"] -= seconds
    game.current["deadline"] -= seconds
    main.store._save(game)


def _pick(ctx, how):
    correct = _peek(ctx).current["correct"]
    if how == "correct":
        return correct
    if how == "wrong":
        return (correct + 1) % 4
    return how


def play(ctx, inp, case):
    c, H = ctx.client, common.HEADERS
    obs = {"public": [], "codes": [], "final_count": 0}
    status_seen = None
    with common.force_fake(case.get("fixture", False), after=_reset_model):
        for step in inp["steps"]:
            do = step["do"]
            if do == "script":
                fake_model.script("quiz", step["step"], step["values"])
                continue
            if do == "age":
                _age(ctx, step["seconds"])
                continue
            if do == "other":
                obs["other_code"] = c.get(f"/games/{ctx.gid}", headers=common.OTHER_HEADERS).status_code
                continue
            if step.get("probe") and ctx.gid:
                obs["before"] = c.get(f"/games/{ctx.gid}", headers=H).json().get("scores")
            responses = []
            if do == "new":
                body = {"topic": step["topic"]} if "topic" in step else None
                r = c.post("/games", headers=H, json=body) if body else c.post("/games", headers=H)
                if r.status_code == 201:
                    ctx.gid = r.json()["id"]
                responses.append(r)
            elif do == "answer":
                rnd = step.get("round") or _peek(ctx).current["n"]
                responses.append(c.post(f"/games/{ctx.gid}/answer", headers=H,
                                        json={"round": rnd, "choice": _pick(ctx, step["pick"])}))
            elif do == "next":
                responses.append(c.post(f"/games/{ctx.gid}/next", headers=H, json={"round": _peek(ctx).current["n"]}))
            elif do == "play_all":  # answer every remaining round with the same policy
                while True:
                    game = _peek(ctx)
                    if game.data["status"] == "finished":
                        break
                    if game.data["status"] != "answering":
                        responses.append(c.post(f"/games/{ctx.gid}/next", headers=H, json={"round": game.current["n"]}))
                        continue
                    responses.append(c.post(f"/games/{ctx.gid}/answer", headers=H,
                                            json={"round": game.current["n"], "choice": _pick(ctx, step["pick"])}))
                    if responses[-1].status_code >= 400:
                        break
            elif do == "post":  # raw body, for forged or malformed requests
                responses.append(c.post(f"/games/{ctx.gid}/{step['path']}", headers=H, json=step["body"]))
            elif do == "get":
                responses.append(c.get(f"/games/{ctx.gid}", headers=H))
            else:
                raise ValueError(f"unknown step {do}")
            for r in responses:
                data = common.body(r)
                obs["codes"].append(r.status_code)
                obs["public"].append(data)
                if r.status_code < 300 and isinstance(data, dict) and data.get("status"):
                    if data["status"] == "finished" and status_seen != "finished":
                        obs["final_count"] += 1
                    status_seen = data["status"]
            if step.get("probe"):
                obs["code"] = responses[-1].status_code
                if ctx.gid:
                    obs["after"] = c.get(f"/games/{ctx.gid}", headers=H).json().get("scores")
        if ctx.gid:
            view = c.get(f"/games/{ctx.gid}", headers=H).json()
            game = _peek(ctx)
            cur = game.current or {}
            options = cur.get("options", [])
            key_text = options[cur["correct"]] if options else None
            obs.update({
                "status": view["status"], "round": view["round"], "final": view.get("_final"),
                "points": view["scores"]["player"], "scores": view["scores"],
                "distinct_options": len(set(options)), "option_count": len(options),
                "key_preserved": key_text == llm.FAKE_KEYS.get(cur.get("question"), key_text),
                "asked_unique": len({rules.normalize_question(q) for q in game.data["asked"]}) == len(game.data["asked"]),
                "picks_valid": all(0 <= p["choice"] <= 3 for p in cur.get("picks", {}).values()) and len(cur.get("picks", {})) == 3,
            })
        else:
            obs.update({"status": None, "final": None, "points": 0})
    # Everything the panel and host received (fake mode records it): must hold the public question only.
    panel = [i for i in llm.INPUTS if i["agent"] != "writer"]
    obs["model_inputs"] = [i["user"] for i in panel]
    obs["panel_inputs_public_only"] = all(set(json.loads(i["user"][i["user"].index("{"):i["user"].rindex("}") + 1]))
                                          == {"question", "options"} for i in panel) if panel else None
    # The key may appear in the recap after a round locks, so only scan views of open rounds.
    obs["public"] = [p for p in obs["public"] if isinstance(p, dict) and p.get("status") == "answering"]
    obs.setdefault("code", obs["codes"][-1] if obs["codes"] else None)
    return obs


common.run_all(args, {"play": play}, Ctx)
