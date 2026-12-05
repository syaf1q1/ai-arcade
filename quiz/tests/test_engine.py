import json
import time

import pytest

import fake_model
import llm
import rules
from conftest import P, correct_of, run
from engine import GameError


def play_all(store, gid, pick):
    view = None
    for n in range(1, 6):
        view = run(store.answer(P, gid, n, pick(n)))
        assert view["recap"]
        if n < 5:
            view = run(store.next(P, gid, n))
    return view


def test_new_game_first_round_public_only(store):
    v = run(store.new_game(P))
    assert v["round"] == 1 and v["status"] == "answering" and len(set(v["options"])) == 4
    text = json.dumps(v)
    assert "correct" not in text and "picks" not in text and "recap" not in text


def test_all_correct_is_fifty(store):
    gid = run(store.new_game(P))["id"]
    view = play_all(store, gid, lambda n: correct_of(store, gid))
    assert view["status"] == "finished" and view["scores"]["player"] == 50
    assert view["_final"] == {"outcome": "finished", "points": 50, "effort": 0}
    assert view["scores"]["professor"] == 50 and view["scores"]["joker"] == 0


def test_wrong_pick_scores_zero(store):
    gid = run(store.new_game(P))["id"]
    wrong = (correct_of(store, gid) + 1) % 4
    v = run(store.answer(P, gid, 1, wrong))
    assert v["scores"]["player"] == 0 and v["recap"]["you_were_right"] is False


def test_duplicate_answer_no_extra_points(store):
    gid = run(store.new_game(P))["id"]
    c = correct_of(store, gid)
    run(store.answer(P, gid, 1, c))
    with pytest.raises(GameError) as e:
        run(store.answer(P, gid, 1, c))
    assert e.value.code in ("already_answered", "not_answering")
    assert run(store.get(P, gid))["scores"]["player"] == 10


def test_invalid_choice_rejected(store):
    gid = run(store.new_game(P))["id"]
    for bad in (-1, 4, "1", True):
        with pytest.raises(GameError) as e:
            run(store.answer(P, gid, 1, bad))
        assert e.value.status == 422


def _age_round(store, gid, seconds):
    game = store._load(P, gid)
    game.current["asked_at"] -= seconds
    game.current["deadline"] -= seconds
    store._save(game)


def test_late_answer_scores_nothing(store):
    gid = run(store.new_game(P))["id"]
    c = correct_of(store, gid)
    _age_round(store, gid, rules.ANSWER_SECONDS + rules.GRACE_SECONDS + 1)
    with pytest.raises(GameError) as e:
        run(store.answer(P, gid, 1, c))
    assert e.value.code == "too_late"
    v = run(store.get(P, gid))
    assert v["scores"]["player"] == 0 and v["recap"]["timed_out"]


def test_answer_inside_grace_accepted(store):
    gid = run(store.new_game(P))["id"]
    c = correct_of(store, gid)
    _age_round(store, gid, rules.ANSWER_SECONDS + rules.GRACE_SECONDS - 0.5)
    assert run(store.answer(P, gid, 1, c))["scores"]["player"] == 10


def test_no_answer_timeout_scores_zero_on_get(store):
    gid = run(store.new_game(P))["id"]
    _age_round(store, gid, 60)
    v = run(store.get(P, gid))
    assert v["status"] == "round_over" and v["scores"]["player"] == 0


def test_wrong_round_and_client_score_ignored(store):
    gid = run(store.new_game(P))["id"]
    with pytest.raises(GameError):
        run(store.answer(P, gid, 2, 0))


def test_no_duplicate_questions(store):
    gid = run(store.new_game(P))["id"]
    play_all(store, gid, lambda n: 0)
    asked = store._load(P, gid).data["asked"]
    assert len({rules.normalize_question(q) for q in asked}) == 5


def test_writer_duplicate_options_retried(store):
    fake_model.script("quiz", "writer", [{"question": "Bad one?", "options": ["A", "A", "B", "C"], "correct": 0}])
    v = run(store.new_game(P))
    assert v["question"] == "Which planet is known as the Red Planet?"


def test_checker_disagreement_regenerates(store):
    fake_model.script("quiz", "fact_checker", [{"choice": 0, "reason": "Hmm."}, {"choice": 0, "reason": "Hmm."}])
    # first two questions: checker always says 0; only accepted if the key happens to be 0
    v = run(store.new_game(P))
    assert v["round"] == 1


def test_writer_keeps_failing_gives_503_and_nothing_saved(store):
    fake_model.script("quiz", "writer", [fake_model.MALFORMED] * rules.QUESTION_TRIES)
    with pytest.raises(GameError) as e:
        run(store.new_game(P))
    assert e.value.status == 503
    assert store.conn.execute("SELECT COUNT(*) FROM games").fetchone()[0] == 0


def test_panel_timeout_does_not_corrupt_round(store):
    gid = run(store.new_game(P))["id"]
    c = correct_of(store, gid)
    run(store.answer(P, gid, 1, c))
    fake_model.script("quiz", "rookie", [fake_model.TIMEOUT] * rules.QUESTION_TRIES)
    with pytest.raises(GameError):
        run(store.next(P, gid, 1))
    v = run(store.get(P, gid))
    assert v["round"] == 1 and v["scores"]["player"] == 10 and v["status"] == "round_over"
    assert run(store.next(P, gid, 1))["round"] == 2  # retry works


def test_panel_inputs_contain_only_public_question(store):
    gid = run(store.new_game(P))["id"]
    game = store._load(P, gid)
    key_text = game.current["options"][game.current["correct"]]
    panel_inputs = [i for i in llm.INPUTS if i["agent"] != "writer"]
    assert {i["agent"] for i in panel_inputs} == {"fact_checker", "host", "rookie", "professor", "joker"}
    for i in panel_inputs:
        public = json.loads(i["user"])
        assert set(public) == {"question", "options"}  # no key, no topic, no writer history
        assert '"correct"' not in i["user"] and "correct" not in public
        assert "Topic:" not in i["user"] and "<avoid>" not in i["user"]
        assert "choice" not in i["user"]  # no other contestant output
    writer_inputs = [i for i in llm.INPUTS if i["agent"] == "writer"]
    assert writer_inputs and all(key_text not in i["user"] for i in writer_inputs)


def test_leak_exercise_writer_session_would_leak(store):
    """Deliberately vulnerable fixture (test-only): contestants reading the writer's session see the key."""
    import asyncio
    from google.adk.runners import InMemoryRunner
    from google.genai import types
    from quiz_agents import agent as agents

    async def vulnerable():
        writer = agents.question_writer()
        contestant = agents.agent("rookie", "Pick an answer.", agents.Answer, 0.7)
        contestant.include_contents = "default"  # the bug: share history
        from google.adk.agents import SequentialAgent
        seq = SequentialAgent(name="leaky", sub_agents=[writer, contestant])
        runner = InMemoryRunner(agent=seq, app_name="leaky")
        s = await runner.session_service.create_session(app_name="leaky", user_id="u")
        async for _ in runner.run_async(user_id="u", session_id=s.id,
                                        new_message=types.Content(role="user", parts=[types.Part(text="Topic: Science\n<avoid>[]</avoid>")])):
            pass

    llm.INPUTS.clear()
    asyncio.run(vulnerable())
    rookie = [i for i in llm.INPUTS if i["agent"] == "rookie"][0]
    assert '"correct"' in rookie["user"]  # before the fix: the key leaks
    llm.INPUTS.clear()
    run(store.new_game(P))
    assert all('"correct"' not in i["user"] for i in llm.INPUTS if i["agent"] == "rookie")  # after: isolated


def test_ownership(store):
    gid = run(store.new_game(P))["id"]
    with pytest.raises(GameError) as e:
        run(store.get("AA-OTHER", gid))
    assert e.value.status == 404


def test_restart_keeps_deadline(tmp_path):
    from engine import Store
    path = str(tmp_path / "r.db")
    s = Store(path)
    v = run(s.new_game(P))
    s2 = Store(path)
    v2 = run(s2.get(P, v["id"]))
    assert v2["deadline"] == v["deadline"] and v2["question"] == v["question"]


def test_long_rival_remark_is_shortened_not_a_failed_round():
    """gpt-4.1-mini sometimes explains in more than 200 characters; that used to fail the whole round (503)."""
    from models import Answer, HostLine
    long = "The Straits of Malacca lie between Sumatra and Peninsular Malaysia, " * 6
    a = Answer.model_validate_json(json.dumps({"choice": 2, "reason": long}))
    assert a.choice == 2 and len(a.reason) <= 200 and a.reason.endswith("…")
    assert len(HostLine.model_validate({"line": long}).line) <= 200
    assert Answer.model_validate({"choice": 1, "reason": "Short."}).reason == "Short."
    with pytest.raises(ValueError):
        Answer.model_validate({"choice": 7, "reason": "x"})  # the choice is still checked strictly


def test_real_model_rivals_can_slip_practice_model_does_not(store, monkeypatch):
    """Slips apply to a real model only (the practice model already scripts its own mistakes). The player's
    score is untouched: a correct answer still earns 10."""
    import engine
    monkeypatch.setattr(rules, "SLIP_CHANCE", {p: 1.0 for p in rules.AI_PLAYERS})
    gid = run(store.new_game(P))["id"]
    assert run(store.answer(P, gid, 1, correct_of(store, gid)))["scores"]["professor"] == 10   # practice: no slips

    monkeypatch.setattr(engine, "is_fake", lambda: False)
    gid = run(store.new_game(P))["id"]
    view = run(store.answer(P, gid, 1, correct_of(store, gid)))
    assert view["scores"] == {"player": 10, "rookie": 0, "professor": 0, "joker": 0}
    assert view["recap"]["opponents"]["professor"]["reason"] == rules.SLIP_REASONS["en"]["professor"]
