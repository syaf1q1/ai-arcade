import os
import sys
import tempfile
from pathlib import Path

TMP = tempfile.mkdtemp(prefix="arcade_kitchen_")
os.environ["ARCADE_SKIP_DOTENV"] = "1"
os.environ["ARCADE_DATA_DIR"] = TMP
os.environ["INTERNAL_SECRET"] = "internal-test-secret"
os.environ["LLM_PROVIDER"] = "fake"
os.environ["RECORD_CALLS"] = "0"
sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

import _paths  # noqa: E402,F401
import pytest  # noqa: E402

import fake_model  # noqa: E402
import jobs  # noqa: E402

P = "AA-COOK0001"
STANDARD = ["rice", "egg", "carrot", "onion", "soy sauce"]


@pytest.fixture()
def store(tmp_path):
    fake_model.reset()
    yield jobs.JobStore(str(tmp_path / "k.db"), sync=True)
    fake_model.reset()


def cook(store, ingredients=STANDARD, allergies=(), servings=2, owner=P):
    oid = store.create(owner)["id"]
    store.start(owner, oid, list(ingredients), list(allergies), servings)
    return store.view(owner, oid)
