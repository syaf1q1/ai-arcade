"""Make the Player build icon (player/icon.png + icon.ico) from the AI Arcade cabinet logo, the same art as the
site's favicon (frontend/art-src/brand/ai-arcade-logo-512.png). Needs Pillow; run once, the files are committed."""
from pathlib import Path

from PIL import Image

HERE = Path(__file__).resolve().parent
LOGO = HERE.parent / "frontend" / "art-src" / "brand" / "ai-arcade-logo-512.png"

img = Image.open(LOGO).convert("RGBA").resize((512, 512), Image.LANCZOS)
img.save(HERE / "icon.png", optimize=True)  # launcher window, taskbar, Linux AppImage
img.save(HERE / "icon.ico", sizes=[(16, 16), (24, 24), (32, 32), (48, 48), (64, 64), (128, 128), (256, 256)])
print("wrote icon.png and icon.ico")
