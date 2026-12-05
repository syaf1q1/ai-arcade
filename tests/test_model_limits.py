"""A model's "no custom temperature" limit is remembered on disk, per model, so after a restart the first request
does not fail again.  python -m pytest tests -q"""
import json
import os
import sys
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "shared"))
os.environ["ARCADE_SKIP_DOTENV"] = "1"

import arcade  # noqa: E402

REJECTED = "Error code: 400 - Unsupported value: 'temperature' does not support 0.6 with this model."


@pytest.fixture
def fresh(tmp_path, monkeypatch):
    monkeypatch.setenv("ARCADE_DATA_DIR", str(tmp_path))
    monkeypatch.setenv("LLM_PROVIDER", "openai")
    monkeypatch.setenv("LLM_MODEL", "gpt-6-luna")
    monkeypatch.setenv("LLM_BASE_URL", "https://api.openai.com/v1")
    monkeypatch.setenv("LLM_API_KEY", "sk-test-not-real-0123456789")
    monkeypatch.delenv("LLM_TEMPERATURE", raising=False)
    monkeypatch.setitem(arcade._NO_TEMPERATURE, "flag", False)
    return tmp_path


def restart(monkeypatch):
    monkeypatch.setitem(arcade._NO_TEMPERATURE, "flag", False)   # a new process forgets what it learned in memory


def test_rejection_is_remembered_after_a_restart(fresh, monkeypatch):
    assert arcade.send_temperature() is True
    assert arcade.note_model_error(Exception(REJECTED)) is True      # first time: retry without temperature
    assert arcade.send_temperature() is False
    restart(monkeypatch)
    assert arcade.send_temperature() is False                         # read back from the data folder
    saved = (fresh / "model_limits.json").read_text(encoding="utf-8")
    assert "gpt-6-luna" in saved and "sk-test" not in saved           # the model, never the key
    assert json.loads(saved) == {"openai|https://api.openai.com/v1|gpt-6-luna": ["no_temperature"]}


def test_limit_belongs_to_one_model(fresh, monkeypatch):
    arcade.note_model_error(Exception(REJECTED))
    restart(monkeypatch)
    monkeypatch.setenv("LLM_MODEL", "gpt-4.1-mini")
    assert arcade.send_temperature() is True                          # another model still gets its temperature


def test_other_errors_are_not_remembered(fresh):
    assert arcade.note_model_error(Exception("Error code: 429 - rate limit")) is False
    assert not (fresh / "model_limits.json").exists()
    assert arcade.send_temperature() is True


def test_setting_and_broken_file(fresh, monkeypatch):
    (fresh / "model_limits.json").write_text("{not json", encoding="utf-8")
    assert arcade.send_temperature() is True                          # a damaged file is ignored
    monkeypatch.setenv("LLM_TEMPERATURE", "default")
    assert arcade.send_temperature() is False
