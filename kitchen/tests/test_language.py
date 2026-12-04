"""Malay is only for what the crew says (tip, comment); the recipe the safety check reads stays English."""
import crew
from recorder import LANG


def test_talk_rule_only_in_malay():
    token = LANG.set("en")
    try:
        assert crew._talk_rule("tip") == ""
        LANG.set("ms")
        rule = crew._talk_rule("comment")
        assert "Bahasa Malaysia" in rule and "'comment'" in rule and "exact English values" in rule
    finally:
        LANG.reset(token)
