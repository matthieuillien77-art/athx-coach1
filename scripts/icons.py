"""Icônes de σθένος (python3 scripts/icons.py).

Un σ en Noto Serif Display (graisse 600, police libre OFL), blanc cassé sur sauge.
Carré plein, sans coins arrondis ni cadre : l'iPhone et Android arrondissent eux-mêmes.
La version « maskable » garde le σ dans la zone sûre (cercle central de 80 %).
"""
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parent.parent
FONT = ROOT / "scripts/fonts/noto-serif-display-greek-600.ttf"
BG, FG = "#5F6B5D", "#F4F1EB"


def icon(ratio: float, S: int = 1024) -> Image.Image:
    im = Image.new("RGB", (S, S), BG)
    d = ImageDraw.Draw(im)
    f = ImageFont.truetype(str(FONT), 700)
    bb = d.textbbox((0, 0), "σ", font=f)
    f = ImageFont.truetype(str(FONT), int(700 * S * ratio / (bb[3] - bb[1])))
    bb = d.textbbox((0, 0), "σ", font=f)
    w, h = bb[2] - bb[0], bb[3] - bb[1]
    d.text(((S - w) / 2 - bb[0], (S - h) / 2 - bb[1] + S * 0.01), "σ", font=f, fill=FG)
    return im


out = ROOT / "public/icons"
out.mkdir(parents=True, exist_ok=True)
std, safe = icon(0.44), icon(0.36)
for name, img, size in [
    ("icon-192.png", std, 192), ("icon-512.png", std, 512),
    ("apple-touch-icon.png", std, 180), ("icon-maskable-512.png", safe, 512),
]:
    img.resize((size, size), Image.LANCZOS).save(out / name, optimize=True)
std.resize((48, 48), Image.LANCZOS).save(ROOT / "public/favicon.png", optimize=True)
std.resize((96, 96), Image.LANCZOS).save(out / "mark-96.png", optimize=True)
print("Icônes σθένος générées")
