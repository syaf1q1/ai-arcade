"""The player's language reaches every quiz agent's instructions; English adds nothing."""
from fastapi.testclient import TestClient

import engine
import llm
import main

H = {"x-internal-secret": "internal-test-secret", "x-player-id": "AA-LANG0001"}


def _systems():
    return [i["system"] for i in llm.INPUTS]


def test_malay_rule_reaches_every_agent(tmp_path):
    main.store = engine.Store(str(tmp_path / "lang.db"))
    with TestClient(main.app) as c:
        llm.INPUTS.clear()
        assert c.post("/games", headers={**H, "x-lang": "ms"}, json={}).status_code == 201
        systems = _systems()
        assert systems and all("Bahasa Malaysia" in s for s in systems)
        agents = {i["agent"] for i in llm.INPUTS}
        assert "writer" in agents

        llm.INPUTS.clear()
        assert c.post("/games", headers={**H, "x-player-id": "AA-LANG0002"}, json={}).status_code == 201
        assert _systems() and not any("Bahasa Malaysia" in s for s in _systems())
