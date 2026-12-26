#!/usr/bin/env python3
"""The burning brazier of the loading screens (apps/admin/src/theme/brazier.webp): the brazier of the
crypt with the eight pictures of its flame, side by side, cut from the rendered atlas. One small file
that is there before the art is. Needs `pip install pillow`.

    python3 tools/art/loading.py
"""

import json
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parents[2]
ATLAS = ROOT / "apps/game/public/assets/atlas/atlas"
OUT = ROOT / "apps/admin/src/theme/brazier.webp"
FRAMES = 8
# One picture of the strip; loading.css has the same numbers.
WIDTH, HEIGHT = 120, 200
FLAME = 1.45
# Where the flame stands: on the coals, from the top of the picture.
COALS = 94

page = Image.open(f"{ATLAS}.webp").convert("RGBA")
frames = json.loads(Path(f"{ATLAS}.json").read_text())["frames"]
if isinstance(frames, list):
    frames = {frame["filename"]: frame for frame in frames}


def cut(name):
    at = frames[name]["frame"]
    return page.crop((at["x"], at["y"], at["x"] + at["w"], at["y"] + at["h"]))


strip = Image.new("RGBA", (WIDTH * FRAMES, HEIGHT))
brazier = cut("brazier")
for index in range(FRAMES):
    left = WIDTH * index
    strip.alpha_composite(brazier, (left + (WIDTH - brazier.width) // 2, HEIGHT - brazier.height))
    small = cut(f"flame{index}")
    size = (round(small.width * FLAME), round(small.height * FLAME))
    flame = small.resize(size, Image.Resampling.LANCZOS)
    strip.alpha_composite(flame, (left + (WIDTH - flame.width) // 2, COALS - flame.height))
strip.save(OUT, quality=82, method=6)
print(f"{OUT.relative_to(ROOT)}: {OUT.stat().st_size} bytes")
