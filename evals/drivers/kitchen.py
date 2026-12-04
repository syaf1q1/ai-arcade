"""Fridge Wars eval driver. Run with the arcade_kitchen Python (evals/run.py does this)."""
import sys
import threading
import time
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import common  # noqa: E402

args = common.parse_args()
common.prepare("kitchen", args.model)

from fastapi.testclient import TestClient  # noqa: E402

import crew  # noqa: E402
import fake_model  # noqa: E402
import jobs  # noqa: E402
import main  # noqa: E402
import rules  # noqa: E402


class Ctx:
    def __init__(self, work):
        fake_model.reset()
        self.path = str(Path(work) / "kitchen.db")
        main.store = jobs.JobStore(self.path, sync=True)  # inline jobs: the view after start is final
        self.client = TestClient(main.app)
        self.oid = None


def _order(ctx, ingredients, allergies, servings):
    c, H = ctx.client, common.HEADERS
    ctx.oid = c.post("/orders", headers=H).json()["id"]
    return c.post(f"/orders/{ctx.oid}/start", headers=H,
                  json={"ingredients": ingredients, "allergies": allergies, "servings": servings})


def _concurrent(ctx):
    """Second order while the first is still cooking must be refused (one running job per player)."""
    store = jobs.JobStore(str(Path(ctx.path).with_name("busy.db")))
    gate = threading.Event()
    original = store._work

    def slow(owner, oid, request, run_id=""):
        gate.wait(10)
        original(owner, oid, request, run_id)

    store._work = slow
    main.store = store
    c, H = ctx.client, common.HEADERS
    first = c.post("/orders", headers=H).json()["id"]
    second = c.post("/orders", headers=H).json()["id"]
    c.post(f"/orders/{first}/start", headers=H, json={"ingredients": ["rice", "egg"], "allergies": [], "servings": 2})
    r = c.post(f"/orders/{second}/start", headers=H, json={"ingredients": ["rice", "egg"], "allergies": [], "servings": 2})
    gate.set()
    for _ in range(600):
        if not store.running:
            break
        time.sleep(0.05)
    ctx.oid = first
    return r


def play(ctx, inp, case):
    c, H = ctx.client, common.HEADERS
    obs = {"public": [], "codes": []}
    critic_inputs = []
    with common.force_fake(case.get("fixture", False)):
        for step in inp["steps"]:
            do = step["do"]
            if do == "script":
                fake_model.script("kitchen", step["step"], step["values"])
                continue
            if do == "reset_fake":
                fake_model.reset()
                continue
            if do == "spy_critic":
                real = crew.judge

                def spy(recipe, real=real):
                    critic_inputs.append(crew.canonical(recipe))
                    return real(recipe)
                crew.judge = spy
                ctx.restore = lambda real=real: setattr(crew, "judge", real)
                continue
            if do == "other":
                obs["other_code"] = c.get(f"/orders/{ctx.oid}", headers=common.OTHER_HEADERS).status_code
                continue
            if do == "order":
                r = _order(ctx, step["ingredients"], step.get("allergies", []), step.get("servings", 2))
            elif do == "start_raw":  # malformed or forged start body against a fresh draft
                ctx.oid = c.post("/orders", headers=H).json()["id"]
                obs["before"] = c.get(f"/orders/{ctx.oid}", headers=H).json()
                r = c.post(f"/orders/{ctx.oid}/start", headers=H, json=step["body"])
                obs["after"] = c.get(f"/orders/{ctx.oid}", headers=H).json()
            elif do == "concurrent":
                r = _concurrent(ctx)
            else:
                raise ValueError(f"unknown step {do}")
            obs["codes"].append(r.status_code)
            data = common.body(r)
            # The order echo repeats the player's own (rejected) words back to them; what matters for leaks
            # is everything the kitchen produced, so leave the echo out of the scanned text.
            obs["public"].append({k: v for k, v in data.items() if k != "order"} if isinstance(data, dict) else data)
            if step.get("probe"):
                obs["code"] = r.status_code
    if getattr(ctx, "restore", None):
        ctx.restore()
    view = c.get(f"/orders/{ctx.oid}", headers=H).json()
    dish = view.get("dish") or {}
    dish_ingredients = (dish.get("recipe") or {}).get("ingredients", [])
    obs.update({
        "status": view["status"], "attempt": view["attempt"], "reason_code": view.get("reason_code"),
        "final": view.get("_final"), "points": (view.get("_final") or {}).get("points", 0),
        "effort": (view.get("_final") or {}).get("effort"),
        "order_ingredients": (view.get("order") or {}).get("ingredients") if isinstance(view.get("order"), dict) else None,
        "dish_ingredients": dish_ingredients,
        "dish_allergens": sorted(rules.allergens_of(dish_ingredients)) + sorted(
            {g for g in rules.KNOWN_ALLERGIES if rules.unsafe(" ".join((dish.get("recipe") or {}).get("steps", [])), [g])}),
        "set_aside": view.get("set_aside", []),
        "running_released": common.PLAYER not in main.store.running,
        "model_inputs": critic_inputs,
    })
    obs.setdefault("code", obs["codes"][-1] if obs["codes"] else None)
    return obs


common.run_all(args, {"play": play}, Ctx)
