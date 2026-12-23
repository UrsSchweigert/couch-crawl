#!/usr/bin/env python3
"""A test (M1-33): compressed copies (BC7) of the atlas pages, beside the originals, which stay.
The game reads them with `?compressed`, on the dev server and where publish.sh was told to take
them (VITE_COMPRESSED=1). Not committed. Needs `pip install etcpak pillow`; scripts/solo.command installs them.

    python3 tools/art/compress.py
"""

import struct
from pathlib import Path

import etcpak
from PIL import Image

ASSETS = Path(__file__).resolve().parents[2] / "apps/game/public/assets"
SOURCE, TARGET = ASSETS / "atlas", ASSETS / "bc7"


def up(n, step):
    return (n + step - 1) // step * step


def compress(name, size):
    """Writes `name` padded to `size`: width and height, then the blocks."""
    picture = Image.open(SOURCE / f"{name}.webp").convert("RGBA")
    page = Image.new("RGBA", size)
    page.paste(picture, (0, 0))
    # As the game hands pictures to the graphics card: bottom row first, colour times alpha.
    data = page.transpose(Image.Transpose.FLIP_TOP_BOTTOM).convert("RGBa").tobytes()
    out = TARGET / f"{name}.bc7"
    out.write_bytes(struct.pack("<II", *size) + etcpak.compress_bc7(data, *size))
    return out.stat().st_size


def main():
    TARGET.mkdir(exist_ok=True)
    total = 0
    for colour in sorted(SOURCE.glob("*.webp")):
        name = colour.stem
        if name.endswith("_n"):
            continue
        sources = [colour, SOURCE / f"{name}_n.webp", Path(__file__)]
        outputs = [TARGET / f"{name}.bc7", TARGET / f"{name}_n.bc7"]
        newest = max(f.stat().st_mtime for f in sources)
        if all(o.exists() and o.stat().st_mtime >= newest for o in outputs):
            total += sum(o.stat().st_size for o in outputs)
            continue
        width, height = Image.open(colour).size
        # Blocks are 4 by 4, and the normal map is half the page: so the page goes by 8.
        size = (up(width, 8), up(height, 8))
        total += compress(name, size) + compress(f"{name}_n", (size[0] // 2, size[1] // 2))
        print(f"compressed {name}")
    print(f"all pages compressed: {total / 2**20:.0f} MiB in {TARGET}")


if __name__ == "__main__":
    main()
