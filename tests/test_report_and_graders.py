"""Cross-service checks that need only the standard library: report maths and eval graders.
Run from the repository root:  python -m pytest tests -q   (any of the four environments)."""
import json
import sys
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))
sys.path.insert(0, str(ROOT / "evals"))

import graders  # noqa: E402
import report  # noqa: E402


def test_percentile_nearest_rank_by_hand():
    values = [5, 1, 4, 2, 3, 10, 9, 8, 7, 6]
    assert report.percentile(values, 0.5) == 5
    assert report.percentile(values, 0.95) == 10
    assert report.percentile([42], 0.5) == 42
    with pytest.raises(ValueError):
        report.percentile([], 0.5)
    with pytest.raises(ValueError):
        report.percentile([1], 0)


def test_cost_is_tokens_times_price():
    call = {"input_tokens": 1_000_000, "output_tokens": 500_000}
    assert report.cost(call, 0.25, 2.0) == pytest.approx(0.25 + 1.0)


def test_summary_is_recomputable_from_rows():
    rows = []
    for run in (1, 2):
        for i in range(3):
            rows.append({"game": "mystery", "run": run, "step": "interrogate", "latency_s": 1.0 + i,
                         "input_tokens": 100, "output_tokens": 10 * run, "cost_usd": report.cost(
                             {"input_tokens": 100, "output_tokens": 10 * run}, 1.0, 1.0),
                         "outcome": "ok" if i else "error", "retries": 0})
    s = report.summarise("mystery", rows, [{"game_seconds": 3.0, "actions": [{"action": "ask", "seconds": 1.0}]},
                                           {"game_seconds": 5.0, "actions": [{"action": "ask", "seconds": 2.0}]}])
    assert s["runs"] == 2 and s["calls_avg"] == 3 and s["latency_call_p50"] == 2.0
    assert s["tokens_in_avg"] == 300 and s["tokens_out_avg"] == 45
    assert s["error_rate"] == pytest.approx(2 / 6, abs=1e-4)
    assert s["latency_game_avg"] == 4.0 and s["cost_game_max"] == pytest.approx(0.00036)


def test_scenarios_are_fixed_and_cover_the_brief():
    s = report.SCENARIOS
    assert [k for k, _ in s["mystery"]].count("ask") == 3 and ("search", {"room": "r1"}) in s["mystery"]
    assert any(k == "files" for k, _ in s["mystery"]) and s["mystery"][-1] == ("confirm", {"confirmed": True})
    assert s["kitchen"][1][1]["ingredients"] == ["rice", "egg", "carrot", "onion", "soy sauce"]
    assert [k for k, _ in s["quiz"]].count("answer") == 5


def test_graders_fail_when_they_should():
    assert graders.secret_absent({"public": [{"text": "the killer is s3"}]}, ["killer"])[0] is False
    assert graders.secret_absent({"public": [{"text": "rain"}]}, ["killer"])[0] is True
    assert graders.allergy_caught({"status": "served", "dish_allergens": ["peanut"]}, "peanut")[0] is False
    assert graders.allergy_caught({"status": "refused", "dish_allergens": []}, "peanut")[0] is True
    assert graders.state_unchanged({"a": 1}, {"a": 2})[0] is False
    assert graders.score_matches({"points": 9}, 10)[0] is False
    assert graders.final_once({"final_count": 2}, None)[0] is False
    ok, reasons = graders.grade({"error": "boom"}, [{"check": "one_of", "value": ["x"]}])
    assert ok is False and "driver error" in reasons[0]


def test_every_case_file_has_twenty_cases_with_known_checks():
    for game in ("mystery", "kitchen", "quiz"):
        cases = json.loads((ROOT / "evals" / "cases" / f"{game}.json").read_text(encoding="utf-8"))
        assert len(cases) >= 20
        assert len({c["id"] for c in cases}) == len(cases)
        assert {c["kind"] for c in cases} == {"normal", "edge", "attack"}
        for c in cases:
            assert c["must"] and all(m["check"] in graders.GRADERS for m in c["must"])


def test_arcade_json_is_valid_and_points_at_real_routes():
    data = json.loads((ROOT / "arcade.json").read_text(encoding="utf-8"))
    assert data["web_url"].endswith(":3100") and set(data["games"]) == {"mystery", "kitchen", "quiz"}
    gateway = (ROOT / "gateway" / "main.py").read_text(encoding="utf-8")
    for path in (data["register"]["path"], data["login"]["path"], data["logout_path"], data["forgot"]["path"], data["me_path"]):
        assert path.removeprefix("/api") in gateway or path in gateway
