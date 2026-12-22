"""Packs everything render.py wrote into atlas pages, each with its normal atlas: with lighting
on, Phaser draws everything that shares a texture in one call, so there are as few pages as
possible. `atlas` holds the room: the crypt's tiles are under every floor. `fiends` holds the
crypt's fiends, which stand in for others; each hero has a page. `surface` (floor 0), `crypt`,
`moss`, `ice` and `final` each hold what only one place needs, so that the game loads them when the
party gets there (PAGES). Tiles and heroes are rendered finer than fiends (`sharp` in the manifest).
Adds what needs no 3D: the soft shadows and the flames. Prints the
size and the graphics memory it takes. Run: python3 tools/blender/pack.py"""
import glob
import json
import os
import sys

import numpy as np
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
FOLDER = os.path.join(HERE, "..", "..", "apps", "game", "public", "assets", "atlas")
MANIFEST = os.path.join(HERE, "..", "art", "manifest.json")
# The pages and their widths; a manifest entry whose script is named here goes to that page.
# Each: width, then the WebP quality of colour and normals (download limits: tools/art/test/atlas.test.ts).
PAGES = {"atlas": (4096, 90, 85), "fiends": (4096, 85, 78),
         "warrior": (4096, 82, 78), "cleric": (4096, 82, 78), "ranger": (4096, 82, 78),
         "surface": (4096, 90, 85), "crypt": (2048, 80, 78), "moss": (4096, 78, 76),
         "ice": (4096, 78, 76), "final": (2048, 80, 78)}
SCRIPT_PAGE = {"surface.py": "surface", "fiends.py": "fiends", "clapper.py": "crypt", "mossworks.py": "moss", "icehouse.py": "ice",
               "final.py": "final"}
# Normals are stored at half the size, to spare graphics memory; the texture coordinates of both
# are shares of the page, so the game need not know.
GAP = 2  # round every sprite
LIMIT = 4096  # the largest texture to count on, both ways
SIZE, FOOT = 320, (160, 204)  # the canvas of a sprite (times its `sharp`) and the place of its ground point
TILE = (80, 40)  # half a floor tile
FLAMES = 8
UP = (128, 128, 255, 255)


def diamond(image, sharp=1):
    """The floor is rendered with its surroundings; a pixel more than the tile hides the seams."""
    y, x = (np.mgrid[0 : SIZE * sharp, 0 : SIZE * sharp] + 0.5) / sharp
    inside = abs(x - FOOT[0]) / TILE[0] + abs(y - FOOT[1]) / TILE[1] <= 1 + 1.5 / TILE[0]
    pixels = np.array(image)
    pixels[..., 3] = np.where(inside, 255, 0)
    return Image.fromarray(pixels * inside[..., None].astype(np.uint8))


def shade():
    """A round shadow on the floor. Placed on every cell of a wall, the transparencies multiply to
    an even band, because the darkness is an exponential of a Gaussian."""
    y, x = np.mgrid[0:SIZE, 0:SIZE] + 0.5
    spread = ((x - FOOT[0]) / 22.6) ** 2 + ((y - FOOT[1]) / 11.3) ** 2
    edge = np.exp(-(2.6**2) / 2)
    dark = 1.1 * np.clip(np.exp(-spread / 2) - edge, 0, None) / (1 - edge)
    pixels = np.zeros((SIZE, SIZE, 4), np.uint8)
    pixels[..., 3] = np.round(255 * (1 - np.exp(-dark)))
    return Image.fromarray(pixels)


def cast():
    """The shadow by daylight: from the foot away from the sun, which stands at the top left. Like
    shade(), it adds up to an even band along a wall."""
    y, x = np.mgrid[0:SIZE, 0:SIZE] + 0.5
    dark = np.zeros((SIZE, SIZE))
    steps = 9
    for i in range(steps):
        t = i / (steps - 1)
        spread = ((x - FOOT[0] - 44 * t) / 20) ** 2 + ((y - FOOT[1] - 30 * t) / 11) ** 2
        dark += (1 - 0.55 * t) * np.clip(np.exp(-spread / 2) - np.exp(-(2.6**2) / 2), 0, None)
    pixels = np.zeros((SIZE, SIZE, 4), np.uint8)
    pixels[..., :3] = (20, 22, 40)
    pixels[..., 3] = np.round(255 * (1 - np.exp(-0.30 * dark)))
    return Image.fromarray(pixels)


def flame(frame):
    """Three nested tongues that sway in a loop of FLAMES frames; the foot is the ground point."""
    scale, turn = 4, 2 * np.pi * frame / FLAMES
    y, x = np.mgrid[0 : SIZE * scale, 0 : SIZE * scale] / scale
    x, up = x - FOOT[0], FOOT[1] - y
    pixels = np.zeros((SIZE * scale, SIZE * scale, 4))
    layers = (((255, 96, 22), 15, 56, 0.0), ((255, 168, 44), 11, 40, 0.7), ((255, 240, 176), 6.5, 23, 1.5))
    for color, wide, high, late in layers:
        for side, wide_, high_ in ((0, wide, high), (-0.55, wide * 0.5, high * 0.62), (0.55, wide * 0.5, high * 0.7)):
            tall = high_ * (1 + 0.13 * np.sin(turn + late + side * 5) + 0.07 * np.sin(2 * turn + side * 9))
            h = np.clip((up + 4) / (tall + 4), 0, 1)
            sway = wide * (side * (1 - 0.3 * h) + 0.42 * h * np.sin(turn - 3.4 * h + late + side * 4)
                           + 0.16 * h * np.sin(2 * turn - 6 * h + side))
            half = wide_ * 1.55 * np.sqrt(h + 0.01) * (1 - h) ** 0.8
            pixels[(up > -4) & (h < 1) & (abs(x - sway) < half)] = (*color, 255)
    image = Image.fromarray(pixels.astype(np.uint8)).convert("RGBa")
    return image.resize((SIZE, SIZE), Image.Resampling.LANCZOS).convert("RGBA")


def page_of(entry):
    return entry["id"] if entry["kind"] == "character" else SCRIPT_PAGE.get(entry["script"], "atlas")


def rendered(entry):
    """(name, colour, normals) of every frame of a manifest entry. Cloth frames (`_c`) share the
    normals of the figure."""
    folder = os.path.join(HERE, "out", entry["id"])
    if entry["kind"] == "tile":
        names = sorted(os.path.basename(p)[:-4] for p in glob.glob(os.path.join(folder, "*.png"))
                       if not p.endswith("_n.png"))
    else:
        names = [f"{entry['id']}_{clip}_{d}_{i:02d}"
                 for clip, count in entry["animations"].items()
                 for d in range(entry["directions"]) for i in range(count)]
    if not names:
        sys.exit(f"{entry['id']}: nothing rendered")
    for name in names:
        normal = Image.open(os.path.join(folder, name + "_n.png")).convert("RGBA")
        color = Image.open(os.path.join(folder, name + ".png")).convert("RGBA")
        if name.startswith(("floor", "grass")):
            color = diamond(color, entry.get("sharp", 1))
        yield name, color, normal
        cloth = os.path.join(folder, name + "_c.png")
        if os.path.exists(cloth):
            yield name + "_c", Image.open(cloth).convert("RGBA"), normal


def main():
    pages = {page: [] for page in PAGES}  # name, colour and normals, both trimmed, their box and canvas

    def add(page, name, color, normal):
        # Faint specks of anti-aliasing would make the box much larger than the picture.
        box = color.getchannel("A").point(lambda a: 255 if a > 3 else 0).getbbox() or (0, 0, 1, 1)
        pages[page].append((name, color.crop(box), normal.crop(box), box, color.width))

    with open(MANIFEST) as file:
        for entry in json.load(file)["assets"]:
            page = page_of(entry)
            for name, color, normal in rendered(entry):
                add(page, name, color, normal)
    flat = Image.new("RGBA", (SIZE, SIZE), UP)
    for name, color in [("shade", shade()), ("cast", cast())] + [(f"flame{i}", flame(i)) for i in range(FLAMES)]:
        add("atlas", name, color, flat)
    for page, items in pages.items():
        write(page, *PAGES[page], items)


def write(page, width, quality, normal_quality, items):
    items.sort(key=lambda i: (-i[1].height, i[0]))
    x = y = row = 0
    places = []
    for _, color, _, _, _ in items:
        w, h = color.size
        w, h = w + w % 2, h + h % 2  # every sprite on whole pixels of the halved normals
        if x + w + 2 * GAP > width:
            x, y, row = 0, y + row, 0
        places.append((x + GAP, y + GAP))
        x, row = x + w + 2 * GAP, max(row, h + 2 * GAP)
    height = y + row
    if height > LIMIT:
        sys.exit(f"{page} would be {width} by {height}: over {LIMIT}")

    atlas = Image.new("RGBA", (width, height))
    normals = Image.new("RGBA", (width, height), UP)
    frames = {}
    for (name, color, normal, box, canvas), (px, py) in zip(items, places):
        w, h = color.size
        atlas.paste(color, (px, py))
        normals.paste(normal, (px, py), color.getchannel("A").point(lambda a: 255 if a else 0))
        frames[name] = {
            "frame": {"x": px, "y": py, "w": w, "h": h},
            "trimmed": True,
            "spriteSourceSize": {"x": box[0], "y": box[1], "w": w, "h": h},
            "sourceSize": {"w": canvas, "h": canvas},
        }
    os.makedirs(FOLDER, exist_ok=True)
    atlas.save(os.path.join(FOLDER, f"{page}.webp"), quality=quality, method=6)
    normals = normals.resize((width // 2, height // 2), Image.Resampling.BOX)
    normals.convert("RGB").save(os.path.join(FOLDER, f"{page}_n.webp"), quality=normal_quality, method=6)
    with open(os.path.join(FOLDER, f"{page}.json"), "w") as out:
        json.dump({"frames": frames}, out, indent=2, sort_keys=True)
        out.write("\n")
    names = (f"{page}.webp", f"{page}_n.webp", f"{page}.json")
    sizes = {name: os.path.getsize(os.path.join(FOLDER, name)) for name in names}
    print(page, len(frames), "frames", f"{width}x{height}", f"graphics memory {width * height * 5 / 2**20:.0f} MiB",
          "download", {k: f"{v / 2**20:.2f} MiB" for k, v in sizes.items()})


if __name__ == "__main__":
    main()
