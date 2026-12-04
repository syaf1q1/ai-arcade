"""Suspects, the narrator and the archivist answer in Malay only when the player chose it."""
import llm
from recorder import LANG


def test_chat_adds_malay_rule(monkeypatch):
    seen = []
    real = llm.approx_tokens
    monkeypatch.setattr(llm, "approx_tokens", lambda text: seen.append(text) or real(text))
    token = LANG.set("ms")
    try:
        llm.chat("interrogate", "You are a suspect.", "Where were you?")
        assert "Bahasa Malaysia" in seen[0]
        seen.clear()
        LANG.set("en")
        llm.chat("interrogate", "You are a suspect.", "Where were you?")
        assert "Bahasa Malaysia" not in seen[0]
    finally:
        LANG.reset(token)
