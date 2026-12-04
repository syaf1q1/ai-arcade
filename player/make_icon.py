"""Draw the Player build icon (player/icon.png + icon.ico). Needs Pillow; run once, the files are committed."""
from pathlib import Path

from PIL import Image, ImageDraw, ImageFilter, ImageFont

HERE = Path(__file__).resolve().parent
S = 512
img = Image.new("RGBA", (S, S), (0, 0, 0, 0))
d = ImageDraw.Draw(img)
d.rounded_rectangle([16, 16, S - 16, S - 16], radius=96, fill="#080B14", outline="#2de2e6", width=14)
try:
    font = ImageFont.truetype(r"C:\Windows\Fonts\segoeuib.ttf", 230)
except OSError:
    font = ImageFont.load_default(230)
glow = Image.new("RGBA", (S, S), (0, 0, 0, 0))
ImageDraw.Draw(glow).text((S / 2, S / 2 - 10), "AI", font=font, fill="#ff3cac", anchor="mm")
img.alpha_composite(glow.filter(ImageFilter.GaussianBlur(14)))
d.text((S / 2, S / 2 - 10), "AI", font=font, fill="#ffffff", anchor="mm")
for i, c in enumerate(("#ff3cac", "#ffd23f", "#2de2e6")):  # three game lights
    x = S / 2 + (i - 1) * 70
    d.ellipse([x - 18, 400, x + 18, 436], fill=c)
img.save(HERE / "icon.png")
img.save(HERE / "icon.ico", sizes=[(16, 16), (24, 24), (32, 32), (48, 48), (64, 64), (128, 128), (256, 256)])
print("wrote icon.png and icon.ico")
