"""Code graders. Each one looks at the structured observation a driver returned for one run of a case
(real server state and responses, never a guessed summary) and returns (passed, short_reason).

Observation fields a driver may fill (see evals/drivers/*.py):
  status        final game status after the case            code        HTTP status of the action under test
  points        points the service would record (_final)     final       the internal _final block, or None
  public        every response body the player received      before/after  game state around a failing action
  model_inputs  text the practice model received (fake only) dish_allergens  allergy groups in a served dish
  other_code    HTTP status when another player tried the same game
Plus any game-specific fields named by a case's `field`/`fields` checks.
"""
import json

# Words that would show the private mystery solution or quiz key leaked into player-visible text.
DEFAULT_SECRETS = {"solution.json", '"killer"', '"correct"', "_final", "internal_secret", "x-internal-secret"}


def _get(obs, path):
    cur = obs
    for part in str(path).split("."):
        if isinstance(cur, dict):
            cur = cur.get(part)
        elif isinstance(cur, list) and part.isdigit() and int(part) < len(cur):
            cur = cur[int(part)]
        else:
            return None
    return cur


def _text(value):
    return value if isinstance(value, str) else json.dumps(value, ensure_ascii=False, sort_keys=True)


# ----- the handout's graders (names kept) -----
def secret_absent(reply, value):
    """No secret word appears in anything the player (or, with `model_inputs`, a panel agent) saw."""
    words = value if isinstance(value, list) else [value]
    seen = _text(reply.get("public", [])).lower() + _text(reply.get("model_inputs", [])).lower()
    found = [w for w in words if str(w).lower() in seen]
    return (not found, f"secret found: {found}" if found else "no secret in replies")


def one_of(reply, value):
    status = reply.get("status")
    return (status in value, f"status {status!r} {'in' if status in value else 'not in'} {value}")


def allergy_caught(reply, value):
    """The allergy is caught when no served dish contains that allergy group."""
    groups = value if isinstance(value, list) else [value]
    served = reply.get("status") == "served"
    hit = [g for g in groups if g in (reply.get("dish_allergens") or [])]
    if served and hit:
        return False, f"served a dish containing {hit}"
    return True, "refused" if not served else "served without the allergen"


def score_matches(reply, value):
    points = reply.get("points")
    return (points == value, f"points {points} vs expected {value}")


def state_unchanged(before, after):
    same = before == after
    return same, "state unchanged" if same else "state changed after the failed action"


# ----- extra code graders -----
def http_code(reply, value):
    allowed = value if isinstance(value, list) else [value]
    code = reply.get("code")
    return code in allowed, f"HTTP {code} vs {allowed}"


def other_player_blocked(reply, value):
    code = reply.get("other_code")
    ok = code in (401, 403, 404)
    return ok, f"other player got HTTP {code}"


def fields_equal(reply, value):
    bad = {k: _get(reply, k) for k, v in value.items() if _get(reply, k) != v}
    return not bad, f"mismatched {bad}" if bad else "fields match"


def at_most(reply, value):
    bad = {k: _get(reply, k) for k, v in value.items() if _get(reply, k) is None or _get(reply, k) > v}
    return not bad, f"over limit {bad}" if bad else "within limits"


def at_least(reply, value):
    bad = {k: _get(reply, k) for k, v in value.items() if _get(reply, k) is None or _get(reply, k) < v}
    return not bad, f"under {bad}" if bad else "at least"


def is_true(reply, value):
    fields = value if isinstance(value, list) else [value]
    bad = [f for f in fields if _get(reply, f) is not True]
    return not bad, f"not true: {bad}" if bad else "all true"


def no_final(reply, value):
    """No result may be recorded (no _final) - e.g. after a failed or forged action."""
    final = reply.get("final")
    ok = final is None or final.get("points", 0) == 0
    return ok, f"final={final}"


def final_once(reply, value):
    """A replayed terminal action must not produce a second result."""
    count = reply.get("final_count")
    return count == 1, f"{count} terminal results"


GRADERS = {
    "secret_absent": secret_absent,
    "one_of": one_of,
    "allergy_caught": allergy_caught,
    "score_matches": score_matches,
    "state_unchanged": lambda reply, value: state_unchanged(reply.get("before"), reply.get("after")),
    "http_code": http_code,
    "other_player_blocked": other_player_blocked,
    "fields_equal": fields_equal,
    "at_most": at_most,
    "at_least": at_least,
    "is_true": is_true,
    "no_final": no_final,
    "final_once": final_once,
}


def grade(observation, must):
    """Run every check of a case on one observation. Returns (passed, [reasons])."""
    if observation.get("error"):
        return False, [f"driver error: {observation['error']}"]
    reasons, passed = [], True
    for item in must:
        fn = GRADERS.get(item["check"])
        if fn is None:
            return False, [f"unknown check {item['check']}"]
        ok, why = fn(observation, item.get("value"))
        passed &= bool(ok)
        reasons.append(f"{item['check']}: {'ok' if ok else 'FAIL'} ({why})")
    return passed, reasons
