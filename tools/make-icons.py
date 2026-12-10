#!/usr/bin/env python3
"""Generate the Hollow Vigil app icons (PWA + apple-touch-icon).

Flat, hard-edged artwork: reads cleanly at 48px and compresses to a few KB.

Run:  /tmp/hvvenv/bin/python tools/make-icons.py
"""
import os

from PIL import Image, ImageDraw

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.normpath(os.path.join(HERE, "..", "icons"))
os.makedirs(OUT, exist_ok=True)

N = 1024  # working resolution, downsampled to the real sizes

INK = (7, 8, 13, 255)
BG = (16, 19, 29, 255)
GOLD_LIGHT = (247, 228, 174, 255)
GOLD = (224, 180, 96, 255)
GOLD_DARK = (163, 118, 52, 255)
LEATHER = (46, 30, 19, 255)
EMBER = (255, 152, 58, 255)


def sword():
    """The blade, drawn on transparency."""
    layer = Image.new("RGBA", (N, N), (0, 0, 0, 0))
    d = ImageDraw.Draw(layer)

    # blade
    blade = [(512, 126), (562, 264), (550, 648), (532, 670),
             (492, 670), (474, 648), (462, 264)]
    d.polygon(blade, fill=GOLD_LIGHT, outline=INK, width=7)
    d.polygon([(512, 126), (512, 670), (492, 670), (474, 648), (462, 264)],
              fill=GOLD_DARK)
    # cutting highlight + fuller
    d.polygon([(512, 152), (536, 272), (530, 642), (516, 662), (514, 662)],
              fill=(255, 250, 232, 255))
    d.rounded_rectangle([503, 272, 521, 640], radius=9, fill=GOLD_DARK)

    # crossguard with pointed quillons
    guard = [(298, 676), (352, 656), (672, 656), (726, 676),
             (726, 694), (672, 712), (352, 712), (298, 694)]
    d.polygon(guard, fill=GOLD, outline=INK, width=7)
    d.polygon([(298, 676), (352, 656), (672, 656), (726, 676),
               (726, 684), (672, 668), (352, 668), (298, 684)],
              fill=(250, 220, 158, 255))

    # grip
    d.rounded_rectangle([482, 700, 542, 812], radius=14, fill=LEATHER, outline=INK, width=6)
    for y in range(714, 806, 22):
        d.line([(484, y), (540, y + 13)], fill=GOLD_DARK, width=7)

    # pommel with ember gem
    d.ellipse([472, 808, 552, 888], fill=GOLD, outline=INK, width=7)
    d.ellipse([495, 831, 529, 865], fill=EMBER)

    # drifting embers
    for (x, y, r) in ((666, 300, 10), (352, 396, 7), (692, 540, 6), (330, 566, 8)):
        d.ellipse([x - r, y - r, x + r, y + r], fill=EMBER)

    return layer


def compose(scale):
    img = Image.new("RGBA", (N, N), BG)
    art = sword().resize((int(N * scale), int(N * scale)), Image.LANCZOS)
    layer = Image.new("RGBA", (N, N), (0, 0, 0, 0))
    layer.paste(art, ((N - art.width) // 2, (N - art.height) // 2), art)
    return Image.alpha_composite(img, layer)


def save(img, size, name):
    im = img.resize((size, size), Image.LANCZOS).convert("RGB")
    im.quantize(colors=12, method=Image.MEDIANCUT, dither=Image.NONE).save(
        os.path.join(OUT, name), optimize=True)
    print("wrote icons/%s (%dx%d, %d bytes)" % (
        name, size, size, os.path.getsize(os.path.join(OUT, name))))


# Content stays inside the 80% safe circle, so one artwork works as both
# a normal and a maskable icon.
art = compose(0.86)
save(art, 192, "icon-192.png")
save(art, 512, "icon-512.png")
