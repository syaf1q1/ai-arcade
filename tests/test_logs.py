"""Library log lines (Google ADK, CrewAI, httpx) go through the same JSON formatter as the services' own lines:
one JSON object, no stack trace, no model text. Standard library only:  python -m pytest tests -q"""
import json
import logging
import logging.config
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "shared"))

import logs  # noqa: E402

MODEL_TEXT = "The Straits of Malacca lie between Sumatra and the west coast of Peninsular Malaysia. " * 3


def test_library_exception_is_one_json_line_without_trace(capsys):
    root = logging.getLogger()
    saved = (root.handlers[:], root.level)
    try:
        logging.config.dictConfig(logs.log_config("quiz"))
        try:
            raise ValueError(f"1 validation error for Answer\nreason\n  input_value='{MODEL_TEXT}'")
        except ValueError:
            logging.getLogger("google_adk.google.adk.workflow._node_runner").exception(
                "Node execution failed with exception")
        out = [line for line in capsys.readouterr().out.splitlines() if line.strip()]
    finally:
        root.handlers[:] = saved[0]
        root.setLevel(saved[1])
    assert len(out) == 1
    line = json.loads(out[0])
    assert line["service"] == "quiz" and line["level"] == "ERROR" and line["reason"] == "ValueError"
    assert "Traceback" not in out[0] and "Malacca" not in out[0]
