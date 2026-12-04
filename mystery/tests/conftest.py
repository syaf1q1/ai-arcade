import os
import sys
import tempfile
from pathlib import Path

TMP = tempfile.mkdtemp(prefix="arcade_mystery_")
os.environ["ARCADE_SKIP_DOTENV"] = "1"
os.environ["ARCADE_DATA_DIR"] = TMP
os.environ["INTERNAL_SECRET"] = "internal-test-secret"
os.environ["LLM_PROVIDER"] = "fake"
os.environ["RECORD_CALLS"] = "0"
sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

import _paths  # noqa: E402,F401
import pytest  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402

import fake_model  # noqa: E402
import games  # noqa: E402
import main  # noqa: E402

HEADERS = {"x-internal-secret": "internal-test-secret", "x-player-id": "AA-PLAYER01"}
OTHER = {"x-internal-secret": "internal-test-secret", "x-player-id": "AA-PLAYER02"}


@pytest.fixture()
def store(tmp_path):
    fake_model.reset()
    return games.Store(str(tmp_path / "m.db"))


@pytest.fixture()
def client(tmp_path):
    fake_model.reset()
    main.store = games.Store(str(tmp_path / "api.db"))
    with TestClient(main.app) as c:
        yield c
