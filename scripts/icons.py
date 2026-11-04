"""Icônes de σθένος (python3 scripts/icons.py).

Version 2 : un σ blanc en Noto Serif Display (graisse 600, police libre OFL) sur un dégradé saphir,
une lueur océan en haut à droite et un point jade néon après le σ (la touche de peps).
Carré plein, sans coins arrondis ni cadre : l'iPhone et Android arrondissent eux-mêmes.
La version « maskable » garde le σ dans la zone sûre (cercle central de 80 %).
"""
from pathlib import Path
from PIL import Image, ImageDraw, ImageFilter, ImageFont

ROOT = Path(__file__).resolve().parent.parent
FONT = ROOT / "scripts/fonts/noto-serif-display-greek-600.ttf"
SAPPHIRE, DEEP, OCEAN, JADE, WHITE = (0, 66, 172), (1, 30, 92), (0, 211, 251), (131, 253, 128), (255, 255, 255)


def background(S: int) -> Image.Image:
    # dégradé diagonal : saphir en haut à gauche → saphir profond en bas à droite
    g = Image.linear_gradient("L").resize((S * 2, S * 2)).rotate(-45, resample=Image.BICUBIC)
    g = g.crop((S // 2, S // 2, S // 2 + S, S // 2 + S))
    im = Image.composite(Image.new("RGB", (S, S), DEEP), Image.new("RGB", (S, S), SAPPHIRE), g)
    # lueur océan en haut à droite
    glow = Image.new("L", (S, S), 0)
    ImageDraw.Draw(glow).ellipse((int(S * 0.45), int(-S * 0.55), int(S * 1.55), int(S * 0.45)), fill=120)
    glow = glow.filter(ImageFilter.GaussianBlur(S * 0.12))
    return Image.composite(Image.new("RGB", (S, S), OCEAN), im, glow)


def icon(ratio: float, S: int = 1024) -> Image.Image:
    im = background(S)
    d = ImageDraw.Draw(im)
    f = ImageFont.truetype(str(FONT), 700)
    bb = d.textbbox((0, 0), "σ", font=f)
    f = ImageFont.truetype(str(FONT), int(700 * S * ratio / (bb[3] - bb[1])))
    bb = d.textbbox((0, 0), "σ", font=f)
    w, h = bb[2] - bb[0], bb[3] - bb[1]
    dot = S * ratio * 0.19
    x = (S - w - dot * 1.4) / 2 - bb[0]
    y = (S - h) / 2 - bb[1] + S * 0.01
    d.text((x, y), "σ", font=f, fill=WHITE)
    # point jade posé sur la ligne de base, juste après le σ
    cx = x + bb[2] + dot * 0.85
    cy = y + bb[3] - dot * 0.5
    d.ellipse((cx - dot / 2, cy - dot / 2, cx + dot / 2, cy + dot / 2), fill=JADE)
    return im


out = ROOT / "public/icons"
out.mkdir(parents=True, exist_ok=True)
std, safe = icon(0.44), icon(0.34)
for name, img, size in [
    ("icon-192.png", std, 192), ("icon-512.png", std, 512),
    ("apple-touch-icon.png", std, 180), ("icon-maskable-512.png", safe, 512),
]:
    img.resize((size, size), Image.LANCZOS).save(out / name, optimize=True)
std.resize((48, 48), Image.LANCZOS).save(ROOT / "public/favicon.png", optimize=True)
std.resize((96, 96), Image.LANCZOS).save(out / "mark-96.png", optimize=True)
print("Icônes σθένος générées")
