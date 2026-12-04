"""Cost change from the report: a room's atmosphere line is asked from the model once per language, then reused."""
import graph
import llm
from recorder import LANG


def test_room_atmosphere_is_asked_once_per_language(monkeypatch):
    calls = []
    monkeypatch.setattr(llm, "chat", lambda step, system, user: calls.append(step) or ("Rain hammers the windows.", {"input_tokens": 5, "output_tokens": 5}))
    monkeypatch.setattr(graph, "_ATMOSPHERE", {})
    state = {"turn": {"room": "r1"}, "clues": [], "searched": []}

    first = graph.search_room(state)
    second = graph.search_room(state)  # a new game searching the same room
    assert calls == ["atmosphere"]
    assert first["history"][0]["text"] == second["history"][0]["text"] == "Rain hammers the windows."
    assert second["tokens_used"] == 0  # no model call, no tokens

    token = LANG.set("ms")
    try:
        graph.search_room(state)
        assert calls == ["atmosphere", "atmosphere"]  # Malay gets its own line
    finally:
        LANG.reset(token)
