"""SECURITY.md evidence. Needs Wireshark (with Npcap loopback support), tools/caddy/caddy.exe v2.11.9+ and the arcade
running on port 3100. Run: python capture.py, then python render.py, then python cleanup.py.

Record one sign-in over HTTP and one over HTTPS with a throwaway test account (local arcade only).

Writes http_signin.pcapng and https_signin.pcapng next to this file and prints only yes/no checks, never the password.
"""
import json
import secrets
import subprocess
import sys
import time
from pathlib import Path

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent.parent
TSHARK = r"C:\Program Files\Wireshark\tshark.exe"
CADDY = str(ROOT / "tools" / "caddy" / "caddy.exe")
LOOPBACK = r"\Device\NPF_Loopback"
EMAIL = "capture.test.user@example.com"
USERNAME = "capture_test"
ACCOUNT = HERE / "test_account.json"


def curl(method, url, body=None, jar=None, extra=()):
    cmd = ["curl", "-s", "-o", "NUL", "-w", "%{http_code}", "-X", method, url, "-H", "content-type: application/json",
           "--resolve", "arcade.localhost:8443:127.0.0.1", "-k", *extra]
    if body is not None:
        cmd += ["--data-binary", "@-"]
    if jar:
        cmd += ["-c", str(jar), "-b", str(jar)]
    r = subprocess.run(cmd, input=json.dumps(body) if body is not None else None, capture_output=True, text=True)
    return r.stdout.strip()


def capture(port, name, action):
    out = HERE / name
    out.unlink(missing_ok=True)
    ts = subprocess.Popen([TSHARK, "-i", LOOPBACK, "-f", f"tcp port {port}", "-a", "duration:12", "-q", "-w", str(out)],
                          stdout=subprocess.DEVNULL, stderr=subprocess.PIPE, text=True)
    time.sleep(4)
    code = action()
    ts.wait(timeout=60)
    return out, code


def main():
    if ACCOUNT.exists():
        acct = json.loads(ACCOUNT.read_text())
    else:
        acct = {"email": EMAIL, "username": USERNAME, "password": "Capture-" + secrets.token_urlsafe(18)}
        ACCOUNT.write_text(json.dumps(acct))
    pw = acct["password"]

    code = curl("POST", "http://127.0.0.1:3100/api/auth/register",
                {"email": acct["email"], "username": acct["username"], "password": pw, "password_again": pw})
    print("register:", code, "(409 = already exists from an earlier try)")

    login = {"email": acct["email"], "password": pw}
    http_file, http_code = capture(3100, "http_signin.pcapng",
                                   lambda: curl("POST", "http://127.0.0.1:3100/api/auth/login", login))
    print("HTTP sign-in:", http_code)

    caddy = subprocess.Popen([CADDY, "run", "--config", str(HERE / "Caddyfile.capture"), "--adapter", "caddyfile"],
                             stdout=open(HERE / "caddy.log", "w"), stderr=subprocess.STDOUT, cwd=str(HERE))
    try:
        for _ in range(30):
            if curl("GET", "https://arcade.localhost:8443/api/health") == "200":
                break
            time.sleep(1)
        https_file, https_code = capture(8443, "https_signin.pcapng",
                                         lambda: curl("POST", "https://arcade.localhost:8443/api/auth/login", login))
        print("HTTPS sign-in:", https_code)
    finally:
        caddy.terminate()
        caddy.wait(timeout=20)

    for f in (http_file, https_file):
        raw = f.read_bytes() if f.exists() else b""
        print(f"{f.name}: {len(raw)} bytes, password readable in capture: {pw.encode() in raw}")


if __name__ == "__main__":
    sys.exit(main())
