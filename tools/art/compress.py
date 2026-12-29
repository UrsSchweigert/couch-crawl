#!/usr/bin/env python3
"""Compressed copies of the atlas pages, beside the originals, which stay. The game takes them where
all of them are there (apps/game/vite.config.ts). Not committed: scripts/solo.command and the deploy
to AWS make them. Needs `pip install etcpak pillow`.

- bc7: for computers.
- etc2: at half the size, for the phone page (docs/specs/phone.md) and the app for gamers (apps/solo).
  Phones know no BC7.

    python3 tools/art/compress.py         both
    python3 tools/art/compress.py etc2    one of them
"""

import struct
import sys
from pathlib import Path

import etcpak
from PIL import Image

ASSETS = Path(__file__).resolve().parents[2] / "apps/game/public/assets"
SOURCE = ASSETS / "atlas"
# By kind: how it is packed, and what share of the page's width and height it keeps.
KINDS = {
    "bc7": (etcpak.compress_bc7, 1),
    "etc2": (etcpak.compress_etc2_rgba, 2),
}


def up(n, step):
    return (n + step - 1) // step * step


def compress(kind, name, size):
    """Writes `name` padded to `size`: width and height, then the blocks, a byte a pixel."""
    pack, smaller = KINDS[kind]
    picture = Image.open(SOURCE / f"{name}.webp").convert("RGBA")
    page = Image.new("RGBA", (size[0] * smaller, size[1] * smaller))
    page.paste(picture, (0, 0))
    # As the game hands pictures to the graphics card: bottom row first, colour times alpha.
    page = page.transpose(Image.Transpose.FLIP_TOP_BOTTOM).convert("RGBa")
    if smaller > 1:
        page = page.reduce(smaller)
    out = ASSETS / kind / f"{name}.{kind}"
    # In one step, so that an interrupted run leaves no half a file that looks done.
    part = out.with_suffix(".part")
    part.write_bytes(struct.pack("<II", *size) + pack(page.tobytes(), *size))
    part.replace(out)
    return out.stat().st_size


def compress_all(kind):
    target, smaller = ASSETS / kind, KINDS[kind][1]
    target.mkdir(exist_ok=True)
    total = 0
    for colour in sorted(SOURCE.glob("*.webp")):
        name = colour.stem
        if name.endswith("_n"):
            continue
        sources = [colour, SOURCE / f"{name}_n.webp", Path(__file__)]
        outputs = [target / f"{name}.{kind}", target / f"{name}_n.{kind}"]
        newest = max(f.stat().st_mtime for f in sources)
        if all(o.exists() and o.stat().st_mtime >= newest for o in outputs):
            total += sum(o.stat().st_size for o in outputs)
            continue
        width, height = Image.open(colour).size
        # Blocks are 4 by 4, and the normal map is half the page: so the page goes by 8.
        size = (up(width, 8 * smaller) // smaller, up(height, 8 * smaller) // smaller)
        total += compress(kind, name, size)
        total += compress(kind, f"{name}_n", (size[0] // 2, size[1] // 2))
        print(f"compressed {name}")
    print(f"all pages compressed: {total / 2**20:.0f} MiB in {target}")


def main():
    for kind in sys.argv[1:] or KINDS:
        compress_all(kind)


if __name__ == "__main__":
    main()
