"""Case data. Only judge() reads solution.json."""
import json
from pathlib import Path

DATA = Path(__file__).parent / "data"
MAX_QUESTIONS = 12
MAX_QUESTION_LENGTH = 200
MAX_ACTIONS = 40  # searches + file consults + questions, per case

PUBLIC = json.loads((DATA / "case.json").read_text(encoding="utf-8"))
SUSPECTS = {s["id"]: s for s in PUBLIC["suspects"]}
ROOMS = {r["id"]: r for r in PUBLIC["rooms"]}
WEAPONS = {w["id"]: w for w in PUBLIC["weapons"]}
CLUES = {c["id"]: c["text"] for r in PUBLIC["rooms"] for c in r["clues"]}
# Physical objects the detective can examine. Which object holds which clue stays on the server.
OBJECTS = {o["id"]: {**o, "room": r["id"]} for r in PUBLIC["rooms"] for o in r.get("objects", [])}


def clue_texts(clue_ids):
    return [CLUES[c] for c in clue_ids if c in CLUES]


def judge(suspect_id, weapon_id):
    solution = json.loads((DATA / "solution.json").read_text(encoding="utf-8"))
    return suspect_id == solution["killer"] and weapon_id == solution["weapon"]


def public_suspect(s):
    return {"id": s["id"], "name": s["name"], "role": s["role"], "alibi": s["alibi"]}


def public_case():
    return {
        "title": PUBLIC["title"],
        "intro": PUBLIC.get("intro", ""),
        "suspects": [public_suspect(s) for s in PUBLIC["suspects"]],
        "rooms": [{"id": r["id"], "name": r["name"],
                   "objects": [{"id": o["id"], "name": o["name"]} for o in r.get("objects", [])]} for r in PUBLIC["rooms"]],
        "weapons": [{"id": w["id"], "name": w["name"]} for w in PUBLIC["weapons"]],
    }
