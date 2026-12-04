import os
import sys
import tempfile
from pathlib import Path

TMP = tempfile.mkdtemp(prefix="arcade_gw_")
os.environ["ARCADE_SKIP_DOTENV"] = "1"
os.environ["DATABASE_URL"] = "sqlite:///" + (Path(TMP) / "test.db").as_posix()
os.environ["JWT_SECRET"] = "test-secret-" + "x" * 40
os.environ["INTERNAL_SECRET"] = "internal-test-secret"
os.environ["REDIS_URL"] = ""
os.environ["SMTP_HOST"] = ""
os.environ["ARCADE_DATA_DIR"] = TMP
os.environ["RECORD_CALLS"] = "0"
sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

import pytest  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402

import limits  # noqa: E402
import main  # noqa: E402
import results  # noqa: E402

PASSWORD = "correct horse battery"


@pytest.fixture()
def client(monkeypatch):
    import config
    monkeypatch.setitem(config.LIMITS, "register", (1000, 3600))
    limits.reset_memory()
    results.invalidate_cache()
    with TestClient(main.app) as c:
        yield c


_counter = [0]


def new_user(client, password=PASSWORD):
    _counter[0] += 1
    n = _counter[0]
    email, username = f"player{n}@example.com", f"player_{n}"
    r = client.post("/api/auth/register", json={"email": email, "username": username,
                                                "password": password, "password_again": password})
    assert r.status_code == 201, r.text
    return {"email": email, "username": username, "password": password, "game_id": r.json()["game_id"]}
