"""Assemble the AI Arcade Player build: one folder with everything a player needs, no installs.

    python player/build.py [--uv PATH] [--out dist] [--skip-web-build]

Result (dist/AI Arcade/):
    python/            standalone CPython 3.11 (python-build-standalone, fetched by uv) with tkinter
    packages/<game>/   each service's own packages (LangGraph, CrewAI and Google ADK pin clashing versions)
    app/<game>/        service code, plus app/shared and app/harness (no tests)
    node/              the Node.js runtime for the web page server
    web/               the built Nuxt page server (.output)
    launcher/          launcher.py (the window the player sees) and boot.py (starts one service)

Then: Windows -> Inno Setup (player/installer.iss); Linux -> AppImage (player/linux/).
"""
import argparse
import os
import shutil
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
PLAYER = ROOT / "player"
SERVICES = ("gateway", "mystery", "kitchen", "quiz")
WINDOWS = sys.platform == "win32"
SKIP = shutil.ignore_patterns("tests", "__pycache__", ".pytest_cache", "Dockerfile", "requirements.txt", "*.pyc")


def run(*args, cwd=None):
    print("+", " ".join(str(a) for a in args), flush=True)
    subprocess.run([str(a) for a in args], cwd=cwd, check=True, shell=False)


def fresh(path):
    if path.exists():
        shutil.rmtree(path)
    path.mkdir(parents=True)
    return path


def bundle_python(uv, out):
    """Standalone CPython 3.11 from uv's managed builds, copied whole into python/."""
    store = fresh(out.parent / "_python_store")
    # --no-bin / --no-registry: do not add python3.11 shortcuts or registry entries on the build machine
    run(uv, "python", "install", "3.11", "--install-dir", store, "--no-bin", "--no-registry")
    # uv also makes a "cpython-3.11-…" link to the real "cpython-3.11.N-…" folder; take the real one
    homes = [p for p in store.iterdir() if p.name.startswith("cpython-3.11.") and p.is_dir() and not p.is_symlink()]
    if len(homes) != 1:
        sys.exit(f"Expected one CPython 3.11 in {store}, found {[p.name for p in homes]}")
    target = out / "python"
    shutil.copytree(homes[0], target, symlinks=True)
    shutil.rmtree(store)
    exe = target / ("python.exe" if WINDOWS else "bin/python3")
    run(exe, "-c", "import sys, tkinter; print(sys.version); print('tk', tkinter.TkVersion)")
    return exe


def bundle_packages(uv, python, out):
    for svc in SERVICES:
        reqs = [l for l in (ROOT / svc / "requirements.txt").read_text(encoding="utf-8").splitlines()
                if l.strip() and not l.lstrip().startswith(("#", "pytest"))]
        req_file = out.parent / f"_req_{svc}.txt"
        req_file.write_text("\n".join(reqs) + "\n", encoding="utf-8")
        target = fresh(out / "packages" / svc)
        run(uv, "pip", "install", "--python", python, "--target", target, "--no-cache", "-r", req_file)
        req_file.unlink()


def bundle_app(out):
    app = out / "app"
    for name in (*SERVICES, "shared", "harness"):
        shutil.copytree(ROOT / name, app / name, ignore=SKIP)
    # runtime data (accounts, saved games, logs) never ships: it lives in the player's own data folder
    for stray in (app / "gateway" / "data",):
        shutil.rmtree(stray, ignore_errors=True)


def bundle_node(out):
    node = shutil.which("node")
    if not node:
        sys.exit("node was not found on PATH")
    real = subprocess.run([node, "-p", "process.execPath"], capture_output=True, text=True, check=True).stdout.strip()
    dest = out / "node" / ("node.exe" if WINDOWS else "bin/node")
    dest.parent.mkdir(parents=True, exist_ok=True)
    shutil.copy2(real, dest)
    lic = Path(real).parent / "LICENSE"
    if not lic.exists():
        lic = Path(real).parent.parent / "LICENSE"
    if lic.exists():
        shutil.copy2(lic, out / "node" / "LICENSE")
    run(dest, "--version")


def bundle_web(out, build):
    """Build the page in a staging copy, so a developer's running frontend (.nuxt, .output) is never touched."""
    front = ROOT / "frontend"
    if build:
        npm = shutil.which("npm")
        stage = out.parent / "_web"
        if stage.exists():
            shutil.rmtree(stage)
        shutil.copytree(front, stage, ignore=shutil.ignore_patterns("node_modules", ".nuxt", ".output", "art-src"))
        run(npm, "ci", "--no-audit", "--no-fund", cwd=stage)
        run(npm, "run", "build", cwd=stage)
        front = stage
    if not (front / ".output" / "server" / "index.mjs").exists():
        sys.exit("frontend/.output is missing; run without --skip-web-build")
    shutil.copytree(front / ".output", out / "web")
    if build:
        shutil.rmtree(front, ignore_errors=True)


def bundle_launcher(out):
    dest = out / "launcher"
    dest.mkdir()
    for f in ("launcher.py", "boot.py"):
        shutil.copy2(PLAYER / f, dest / f)
    shutil.copy2(PLAYER / "icon.ico", dest / "icon.ico")
    shutil.copy2(PLAYER / "icon.png", dest / "icon.png")
    shutil.copy2(ROOT / "player" / "PLAYER_README.txt", out / "README.txt")


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--uv", default=shutil.which("uv"), help="path to uv")
    ap.add_argument("--out", default=str(ROOT / "dist"))
    ap.add_argument("--skip-web-build", action="store_true", help="reuse frontend/.output")
    a = ap.parse_args()
    if not a.uv:
        sys.exit("uv was not found; pass --uv")
    out = fresh(Path(a.out).resolve() / "AI Arcade")
    python = bundle_python(a.uv, out)
    bundle_packages(a.uv, python, out)
    bundle_app(out)
    bundle_node(out)
    bundle_web(out, build=not a.skip_web_build)
    bundle_launcher(out)
    # pre-compile so the first start is not slowed down by compiling (the install folder may be read-only)
    # (with the bundled Python, so the .pyc files match its version)
    # (crewai_cli/templates holds "{{placeholder}}" project templates that are never imported)
    run(python, "-m", "compileall", "-q", "-j", "0", "-x", "crewai_cli.templates", out / "app", out / "packages")
    size = sum(f.stat().st_size for f in out.rglob("*") if f.is_file()) / 2**20
    print(f"\nPlayer build ready: {out} ({size:.0f} MiB)")


if __name__ == "__main__":
    os.environ.pop("PYTHONPATH", None)
    main()
