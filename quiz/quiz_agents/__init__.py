import sys
from pathlib import Path

_quiz = Path(__file__).resolve().parent.parent
if str(_quiz) not in sys.path:
    sys.path.insert(0, str(_quiz))
import _paths  # noqa: E402,F401

from . import agent  # noqa: E402,F401
