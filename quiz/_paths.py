"""Put shared/ and harness/ on sys.path (each service runs in its own environment)."""
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent
for p in (HERE, ROOT / "shared", ROOT / "harness"):
    if str(p) not in sys.path:
        sys.path.insert(0, str(p))
