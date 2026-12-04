"""Turn tshark (Wireshark's command-line decoder) output for the two sign-in captures into PNG evidence images."""
import subprocess
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

HERE = Path(__file__).resolve().parent
OUT = HERE.parent.parent / "docs" / "security"  # repo root/docs/security
TSHARK = r"C:\Program Files\Wireshark\tshark.exe"
FONT = ImageFont.truetype(r"C:\Windows\Fonts\consola.ttf", 15)
BOLD = ImageFont.truetype(r"C:\Windows\Fonts\consolab.ttf", 17)


def tshark(*args):
    r = subprocess.run([TSHARK, *args], capture_output=True, text=True, encoding="utf-8", errors="replace")
    return [l.rstrip() for l in r.stdout.splitlines()]


def render(name, title, sections, highlight):
    lines = [(title, "title")]
    for head, body in sections:
        lines += [("", None), (f"$ {head}", "cmd")] + [(l, "hit" if any(h in l for h in highlight) else None) for l in body]
    width = max(len(t) for t, _ in lines) * 9 + 40
    img = Image.new("RGB", (max(width, 900), len(lines) * 20 + 40), "#ffffff")
    d = ImageDraw.Draw(img)
    y = 20
    for text, kind in lines:
        if kind == "hit":
            d.rectangle([12, y - 2, img.width - 12, y + 18], fill="#fff2a8")
        d.text((20, y), text, font=BOLD if kind == "title" else FONT,
               fill={"title": "#1a3a6b", "cmd": "#555555", "hit": "#b00020"}.get(kind, "#111111"))
        y += 20
    OUT.mkdir(parents=True, exist_ok=True)
    img.save(OUT / name)
    print("wrote", OUT / name, img.size)


http = HERE / "http_signin.pcapng"
https = HERE / "https_signin.pcapng"
render(
    "capture_http_signin.png",
    "Sign-in over plain HTTP (http://127.0.0.1:3100) - Wireshark/tshark 5.0.0 on the Npcap loopback adapter",
    [
        (f"tshark -r {http.name}   (packet list)", tshark("-r", str(http))),
        (f"tshark -r {http.name} -Y http.request -O http,json   (the sign-in request, decoded)",
         [l for l in tshark("-r", str(http), "-Y", "http.request", "-O", "http,json") if l.strip()][-40:]),
    ],
    highlight=('"password"', "password", "POST /api/auth/login"),
)
render(
    "capture_https_signin.png",
    "Sign-in over HTTPS (https://arcade.localhost:8443, Caddy v2.11.9) - same capture setup",
    [
        (f"tshark -r {https.name}   (packet list)", tshark("-r", str(https))),
        (f"tshark -r {https.name} -Y http   (any readable HTTP?)", tshark("-r", str(https), "-Y", "http") or ["(no packets: nothing readable as HTTP)"]),
        (f"tshark -r {https.name} -Y tls.app_data -T fields -e tls.app_data   (first encrypted record, truncated)",
         [l[:110] + "..." for l in tshark("-r", str(https), "-Y", "tls.app_data", "-T", "fields", "-e", "tls.app_data")[:3]]),
    ],
    highlight=("Application Data", "no packets"),
)
