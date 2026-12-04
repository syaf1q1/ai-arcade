"""Per-object evidence discovery: the server decides what an object reveals."""
import json

import case
from conftest import HEADERS, OTHER


def new(client):
    return client.post("/games", headers=HEADERS).json()


def test_public_view_lists_objects_but_not_their_clues(client):
    g = new(client)
    text = json.dumps(g)
    assert all(set(o) == {"id", "name"} for r in g["rooms"] for o in r["objects"])
    for clue in case.CLUES.values():
        assert clue not in text
    assert '"clue"' not in text and g["examined"] == []


def test_decoy_gives_notes_and_no_clue(client):
    gid = new(client)["id"]
    v = client.post(f"/games/{gid}/examine", headers=HEADERS, json={"object": "g_painting"}).json()
    assert v["clues"] == [] and v["examined"] == ["g_painting"]
    assert v["history"][-1]["who"] == "Detective notes" and v["history"][-1]["object"] == "g_painting"


def test_clue_object_reveals_only_its_own_clue(client):
    gid = new(client)["id"]
    v = client.post(f"/games/{gid}/examine", headers=HEADERS, json={"object": "g_curtain"}).json()
    assert [c["id"] for c in v["clues"]] == ["c2"]
    assert v["history"][-1] == {"who": "Evidence", "text": case.CLUES["c2"], "clue": "c2", "object": "g_curtain"}
    assert case.CLUES["c1"] not in json.dumps(v)  # the other gallery clue stays hidden
    assert v["questions_used"] == 0 and "r1" not in v["searched"]


def test_repeat_look_changes_nothing(client):
    gid = new(client)["id"]
    first = client.post(f"/games/{gid}/examine", headers=HEADERS, json={"object": "k_tea"}).json()
    again = client.post(f"/games/{gid}/examine", headers=HEADERS, json={"object": "k_tea"}).json()
    assert len(again["history"]) == len(first["history"])


def test_room_searched_after_every_object(client):
    gid = new(client)["id"]
    for o in case.ROOMS["r4"]["objects"]:
        v = client.post(f"/games/{gid}/examine", headers=HEADERS, json={"object": o["id"]}).json()
    assert v["searched"] == ["r4"] and {c["id"] for c in v["clues"]} == {"c5", "c6"}


def test_bad_object_owner_and_closed_case(client):
    gid = new(client)["id"]
    assert client.post(f"/games/{gid}/examine", headers=HEADERS, json={"object": "solution"}).status_code == 422
    assert client.post(f"/games/{gid}/examine", headers=HEADERS, json={"object": "g_clock", "x": 1}).status_code == 422
    assert client.post(f"/games/{gid}/examine", headers=OTHER, json={"object": "g_clock"}).status_code == 404
    client.post(f"/games/{gid}/accuse", headers=HEADERS, json={"suspect": "s1", "weapon": "w2"})
    client.post(f"/games/{gid}/confirm", headers=HEADERS, json={"confirmed": True})
    assert client.post(f"/games/{gid}/examine", headers=HEADERS, json={"object": "g_clock"}).status_code == 409


def test_every_clue_has_exactly_one_object():
    mapped = [o["clue"] for o in case.OBJECTS.values() if "clue" in o]
    assert sorted(mapped) == sorted(case.CLUES)
