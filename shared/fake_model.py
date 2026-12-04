"""The practice model. Deterministic answers per game and per step.

Tests and evals can queue scripted answers with `script(game, step, [values])`
to simulate low scores, forgetful chefs, malformed JSON or timeouts. The fake
path goes through the same validation and rules as the real model: it never
returns an automatic victory.
"""
import copy
import threading

FAKE_ANSWERS = {
    "mystery": "I heard the clock ring, then the gallery went dark.",
    "kitchen": {
        "title": "Golden Egg Rice",
        "ingredients": ["rice", "egg", "carrot", "onion", "soy sauce"],
        "steps": ["Cook the vegetables and egg.", "Add rice and soy sauce."],
    },
    "quiz": {"choice": 1, "reason": "That option fits the question."},
}

# Step-specific fixtures. Keys are (game, step).
STEP_ANSWERS = {
    ("mystery", "interrogate"): "I heard the clock ring, then the gallery went dark.",
    ("mystery", "atmosphere"): "Rain drums on the tall windows while you look around.",
    ("mystery", "files"): "According to the case files, the passage above is the relevant record.",
    ("kitchen", "inspector"): {"usable": [], "rejected": []},  # filled from the prompt by the fake LLM
    ("kitchen", "chef"): FAKE_ANSWERS["kitchen"],
    ("kitchen", "nutritionist"): {"calories_per_serving": 450, "tip": "Add a side of greens for fibre.", "allergens": []},
    ("kitchen", "critic"): {"score": 8, "comment": "Comforting, balanced and easy to cook.", "improvement": "seasoning"},
    ("quiz", "host"): {"line": "Lights up, contestants! Here comes the next question!"},
    ("quiz", "contestant"): FAKE_ANSWERS["quiz"],
}

# Special markers a script can use.
TIMEOUT = "__timeout__"
MALFORMED = "__malformed__"

_lock = threading.Lock()
_scripts: dict[tuple[str, str], list] = {}


class FakeTimeout(TimeoutError):
    pass


def script(game, step, values):
    """Queue answers for the next calls of (game, step). Used by tests and evals."""
    with _lock:
        _scripts.setdefault((game, step), []).extend(copy.deepcopy(list(values)))


def has_script(game, step):
    with _lock:
        return bool(_scripts.get((game, step)))


def reset():
    with _lock:
        _scripts.clear()


def fake_reply(game, step=None):
    """Return the next answer for a game step (deep copied so callers cannot mutate fixtures)."""
    with _lock:
        queue = _scripts.get((game, step))
        if queue:
            value = queue.pop(0)
        elif step is not None and (game, step) in STEP_ANSWERS:
            value = STEP_ANSWERS[(game, step)]
        else:
            value = FAKE_ANSWERS[game]
    if value == TIMEOUT:
        raise FakeTimeout(f"fake model timeout at {game}/{step}")
    return copy.deepcopy(value)
