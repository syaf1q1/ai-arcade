"""Start one AI Arcade service inside the Player build.

The Player build ships ONE Python interpreter and one package folder per service (packages/<service>), because
LangGraph, CrewAI and Google ADK pin versions that cannot live together. This script puts only that service's
folder on sys.path, then runs the service's main.py exactly as `python main.py` would.

    python -s boot.py <gateway|mystery|kitchen|quiz>
"""
import os
import runpy
import site
import sys
from pathlib import Path

SERVICES = ("gateway", "mystery", "kitchen", "quiz")


def main():
    if len(sys.argv) != 2 or sys.argv[1] not in SERVICES:
        sys.exit(f"usage: boot.py <{'|'.join(SERVICES)}>")
    service = sys.argv[1]
    bundle = Path(__file__).resolve().parent.parent  # <install dir>/launcher/boot.py -> <install dir>
    packages = bundle / "packages" / service
    app = bundle / "app" / service
    if not packages.is_dir() or not app.is_dir():
        sys.exit(f"The {service} files are missing from {bundle}. Reinstall AI Arcade.")
    site.addsitedir(str(packages))  # also reads .pth files (some packages need them)
    sys.path.insert(0, str(app))
    os.chdir(bundle / "app")
    sys.argv = [str(app / "main.py")]
    runpy.run_path(str(app / "main.py"), run_name="__main__")


if __name__ == "__main__":
    main()
