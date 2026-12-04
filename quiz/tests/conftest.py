import asyncio
import os
import sys
import tempfile
from pathlib import Path

TMP = tempfile.mkdtemp(prefix="arcade_quiz_")
os.environ["ARCADE_SKIP_DOTENV"] = "1"
os.environ["ARCADE_DATA_DIR"] = TMP
os.environ["INTERNAL_SECRET"] = "internal-test-secret"
os.environ["LLM_PROVIDER"] = "fake"
os.environ["RECORD_CALLS"] = "0"
sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

import _paths  # noqa: E402,F401
import pytest  # noqa: E402

import engine  # noqa: E402
import fake_model  # noqa: E402
import llm  # noqa: E402

P = "AA-QUIZ0001"


def run(coro):
    return asyncio.run(coro)


@pytest.fixture()
def store(tmp_path):
    fake_model.reset()
    llm.INPUTS.clear()
    yield engine.Store(str(tmp_path / "q.db"))
    fake_model.reset()


def correct_of(store, gid):
    """Test-only peek at the private key (never exposed by the API)."""
    game = store._load(P, gid)
    return game.current["correct"]
