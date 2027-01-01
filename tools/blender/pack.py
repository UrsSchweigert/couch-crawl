"""Packs everything render.py wrote into atlas pages, each with its normal atlas: with lighting
on, Phaser draws everything that shares a texture in one call, so there are as few pages as
possible. `atlas` holds the room: what every floor needs; `living` its small plants
and critters, drawn in a layer of their own; `quests` the things of the
quests; `shrines` the shrines; `bell` the Supper bell; `smalls` the small things that fly, stick and lie about on every floor; `throws-...` what a boss throws; `staff1` to `staff9` the things of the King's Staff on a floor; `secrets-...` the things of a place's secrets; `village` the huts and people round the yard, `hostghost` the host's figure; `keeper` the floorkeeper by the stairs down; `named-...` a place's chest with a name on it; `fest-...` one holiday surprise each. Each hero, fiend and boss
has a page of its own, or two if it is too large (`hog`, `hog2`); so has each weapon and armour of a
hero (`warrior_w1`, the manifest's `layers`), whose frames say which armour hides the weapon; `surface` (floor 0), `crypt`,
`moss`, `ice`, `final`, `foundry` and `casting` hold the stone and props of a place, the last two with stone of their own: stone.py recolours the crypt's
floors and walls, and what stands between walls on every floor is copied (SHARED), or walls and doors
in turn would switch between pages and take a draw call each. The game loads what the floors around the party
need (apps/game/src/pages.ts).
Adds what needs no 3D: the soft shadows and the flames. Prints the
size and the graphics memory it takes. Run: python3 tools/blender/pack.py [page ...]"""
import glob
import json
import os
import random
import re
import sys

import numpy as np
from PIL import Image

import stone

HERE = os.path.dirname(os.path.abspath(__file__))
FOLDER = os.path.join(HERE, "..", "..", "apps", "game", "public", "assets", "atlas")
MANIFEST = os.path.join(HERE, "..", "art", "manifest.json")
THROWS = ("throws-clapper", "throws-morel", "throws-hog", "throws-king")  # what each boss throws
NAMED = ("named-crypt", "named-moss", "named-ice")  # the chest with a name on it
# The pages of tiles, and the figures' for each kind of entry: width, then the WebP quality of
# colour and normals (download limits: tools/art/test/atlas.test.ts). `quality` in the manifest sets
# others for one figure: much fine detail needs less.
PAGES = {"atlas": (2048, 90, 85), "surface": (4096, 90, 85),
         "living": (512, 90, 85), "crypt": (2048, 90, 85), "moss": (2048, 90, 85), "ice": (2048, 90, 85), "final": (2048, 90, 85), "foundry": (2048, 90, 85), "casting": (2048, 90, 85),
         "quests": (1024, 90, 85), "shrines": (1024, 90, 85), "bell": (512, 90, 85), "smalls": (1024, 86, 80), **{page: (1024, 90, 85) for page in THROWS}, **{f"staff{k}": (1024, 90, 85) for k in range(1, 10)},
         "secrets-crypt": (1536, 90, 85), "secrets-moss": (1536, 90, 85), "secrets-ice": (1536, 90, 85), "village": (4096, 88, 82), "hostghost": (1024, 88, 82), "keeper": (512, 90, 85),
         **{page: (512, 90, 85) for page in NAMED}}
FIGURES = {"character": (4096, 82, 78), "enemy": (4096, 80, 76)}
TILES = {"crypt": "atlas", "stairs": "atlas", "surface": "surface", "living": "living", "mossworks": "moss", "icehouse": "ice",
         "finale": "final", "foundry": "foundry", "casting": "casting", "quests": "quests", "shrines": "shrines", "bell": "bell", "smalls": "smalls", **{page: page for page in THROWS}, **{f"staff{k}": f"staff{k}" for k in range(1, 10)},
         "secrets-crypt": "secrets-crypt", "secrets-moss": "secrets-moss", "secrets-ice": "secrets-ice", "cellar": "crypt", "garden": "moss", "fair": "ice", "lamps": "final",
         "village": "village", "villagers": "village", "hostghost": "hostghost", "keeper": "keeper", **{page: page for page in NAMED}}
COMMON = r"door\d+|torch[xy]|chains[xy]|barrel|crate"
WARM = COMMON + r"|flame\d|banner[xy]|cobweb|candles|urn1|stump"
SHARED = {"crypt": WARM + "|brazier", "moss": COMMON + "|cobweb", "ice": COMMON, "final": WARM}
# Pages whose stone is rendered and not recoloured, and what they have besides: lifted from the packed page
# of another place, as its renders are not kept.
LIFTED = {"foundry": ("crypt", r"door\d+|barrel|crate|flame\d"), "casting": ("final", r"finalPlate(Lit|Unlit)|flame\d")}
# Normals are stored at half the size, to spare graphics memory; the texture coordinates of both
# are shares of the page, so the game need not know.
GAP = 2  # round every sprite
# Pages of few sprites of many sizes: rows would waste a quarter of them.
NESTED = ("atlas", "quests", "bell", "smalls", "keeper", *THROWS, *(f"staff{k}" for k in range(1, 10)), "secrets-crypt", "secrets-moss", "secrets-ice", *NAMED)
FEW = 8
LIMIT = 4096  # the largest texture to count on, both ways
SIZE, FOOT = 320, (160, 204)  # the canvas of a sprite (times its `sharp` and its `canvas`) and the place of its ground point
TILE = (80, 40)  # half a floor tile
FLAMES = 8
UP = (128, 128, 255, 255)
LEAVES = ("weeds", "straw", "clover")  # they let light through: lit from behind they would be black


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


def awaited(entry):
    """Described in the manifest, but not rendered yet."""
    return entry.get("status") == "pending" and not glob.glob(os.path.join(HERE, "out", entry["id"], "*.png"))


def shining(color):
    """A light by itself, on nothing instead of on black: added to the page it looks the same, and it
    takes only the room that it shines on."""
    pixels = np.array(color).astype(float)
    light = pixels[..., :3] * pixels[..., 3:] / 255
    bright = light.max(axis=2, keepdims=True)
    pixels[..., :3] = light / np.maximum(bright, 1) * 255
    pixels[..., 3:] = bright
    return Image.fromarray(pixels.round().astype(np.uint8))


OVERLAYS = {"arrowFeathers": "arrow"}


def differing(color, other):
    """A picture without all that is the same in another one."""
    pixels, others = (np.array(p.convert("RGBA")).astype(float) for p in (color, other))
    apart = abs(pixels[..., :3] - others[..., :3]).max(axis=2)
    pixels[..., 3] *= np.clip((apart - 30) / 40, 0, 1)
    return Image.fromarray(pixels.round().astype(np.uint8))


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
        if name.startswith(LEAVES):
            normal = Image.blend(normal, Image.new("RGBA", normal.size, UP), 0.7)
        if name.startswith("secret") and name.endswith(("Glow", "Shape")):
            color = shining(color)
        if re.fullmatch(r"secret\w+Lamp(Lit|Witch)", name):
            # Only what differs from the cold one, its glass: the game lays it over that.
            color = differing(color, Image.open(os.path.join(folder, re.sub("Lit$|Witch$", "Cold", name) + ".png")))
        if name in OVERLAYS:
            # What the game colours, laid over the picture it is a part of.
            color = differing(color, Image.open(os.path.join(folder, OVERLAYS[name] + ".png")))
        if name.startswith(("floor", "grass")):
            color = diamond(color, entry.get("sharp", 1))
        yield name, color, normal
        if name in BURNING:
            yield name + "Lit", burning(color, BURNING[name]), normal
        cloth = os.path.join(folder, name + "_c.png")
        if os.path.exists(cloth):
            yield name + "_c", Image.open(cloth).convert("RGBA"), normal


# What burns among the King's Staff's things, and where on a canvas of 320: laid over them unshaded.
LANTERN = (144, 50, 176, 101)
BURNING = {"staffLampDone": LANTERN, "staffGardenLampDone": LANTERN, "staffSnowLampDone": LANTERN, "staffPot": (110, 176, 210, 240)}


def burning(color, box):
    """Only the glowing yellow and orange of a picture, within the box."""
    out = np.asarray(color).astype(float).copy()
    left, top, right, bottom = (round(v * color.width / 320) for v in box)
    glow = np.clip((out[..., 0] - 190) / 40, 0, 1) * np.clip((out[..., 0] - out[..., 2] - 45) / 40, 0, 1)
    within = np.zeros(glow.shape)
    within[top:bottom, left:right] = 1
    out[..., 3] *= glow * within
    return Image.fromarray(out.round().astype("uint8"), "RGBA")


def layered(entry, layer):
    """(name, colour, normals, armour in front of it) of every frame of one piece of a hero's gear."""
    folder = os.path.join(HERE, "out", entry["id"])
    for clip, count in entry["animations"].items():
        for d in range(entry["directions"]):
            for i in range(count):
                pose = f"{clip}_{d}_{i:02d}"
                name = f"{entry['id']}_{layer}_{pose}"
                color, normal = (Image.open(os.path.join(folder, name + end)).convert("RGBA") for end in (".png", "_n.png"))
                with open(os.path.join(folder, f"{entry['id']}_{pose}.json")) as file:
                    order = json.load(file).get(layer, {})
                # Drawn whole, one over the other: the larger part decides.
                yield name, color, normal, sorted(a for a, (front, behind) in order.items() if front > behind)


def trimmed(name, color, normal):
    """Name, colour and normals, both trimmed, their box and canvas."""
    # Faint specks of anti-aliasing would make the box much larger than the picture.
    box = color.getchannel("A").point(lambda a: 255 if a > 3 else 0).getbbox() or (0, 0, 1, 1)
    return name, color.crop(box), normal.crop(box), box, color.width


def lifted(page, pattern):
    """The pictures of a packed page whose names match, trimmed as before."""
    with open(os.path.join(FOLDER, f"{page}.json")) as file:
        frames = json.load(file)["frames"]
    colors, normals = (Image.open(os.path.join(FOLDER, page + end)) for end in (".webp", "_n.webp"))
    colors, normals = colors.convert("RGBA"), normals.convert("RGBA")
    for name, frame in frames.items():
        if not re.fullmatch(pattern, name):
            continue
        x, y, w, h = (frame["frame"][k] for k in "xywh")
        left, top = (frame["spriteSourceSize"][k] for k in "xy")
        half = normals.crop((x // 2, y // 2, (x + w + 1) // 2, (y + h + 1) // 2))
        normal = half.resize((half.width * 2, half.height * 2), Image.Resampling.NEAREST).crop((0, 0, w, h))
        yield name, colors.crop((x, y, x + w, y + h)), normal, (left, top, left + w, top + h), frame["sourceSize"]["w"]


def main():
    """Packs everything, or only the pages named on the command line."""
    wanted = sys.argv[1:]
    with open(MANIFEST) as file:
        # Scenes are pictures for the website (site.py), not sprites.
        entries = [entry for entry in json.load(file)["assets"] if entry["kind"] != "scene" and not awaited(entry)]
    for entry in entries:
        if entry["id"].startswith("fest-"):  # a page for each holiday surprise
            TILES[entry["id"]], PAGES[entry["id"]] = entry["id"], (512, 90, 85)
    tiles = {page: [] for page in PAGES if not wanted or page in wanted}
    places = [page for page in stone.PAGES if page in tiles]

    def share(item):
        for place in places:
            if re.fullmatch(SHARED[place], item[0]):
                tiles[place].append(item)

    for entry in entries:
        page = TILES[entry["id"]] if entry["kind"] == "tile" else entry["id"]
        if entry["kind"] != "tile" and (not wanted or page in wanted):
            width, *quality = FIGURES[entry["kind"]]
            write(page, width, *entry.get("quality", quality), [trimmed(*frame) for frame in rendered(entry)])
            for layer in entry.get("layers", []):
                gear(entry, layer)
        elif page in tiles or entry["id"] == "crypt" and places:
            for frame in rendered(entry):
                item = trimmed(*frame)
                if entry["id"] == "crypt" and stone.STONE.match(item[0]):
                    for place in places:
                        tiles[place].append(stone.dress(stone.PAGES[place], item))
                    # Four pillars still stand in the yard.
                    if item[0] != "pillar":
                        continue
                elif entry["id"] == "crypt":
                    share(item)
                if page in tiles:
                    tiles[page].append(item)
    if "atlas" in tiles or places:
        flat = Image.new("RGBA", (SIZE, SIZE), UP)
        for name, color in [("shade", shade()), ("cast", cast())] + [(f"flame{i}", flame(i)) for i in range(FLAMES)]:
            item = trimmed(name, color, flat)
            share(item)
            if "atlas" in tiles:
                tiles["atlas"].append(item)
    for page, (other, pattern) in LIFTED.items():
        if page in tiles:
            tiles[page] += lifted(other, pattern)
    for page, items in tiles.items():
        write(page, *PAGES[page], items)


def gear(entry, layer):
    """The page of a weapon or armour, always one."""
    page, items, under = f"{entry['id']}_{layer}", [], {}
    for name, color, normal, front in layered(entry, layer):
        items.append(trimmed(name, color, normal))
        if front:
            under[name] = {"under": front}
    _, quality, normal_quality = FIGURES[entry["kind"]]
    area = sum((i[1].width + 2 * GAP + 1) * (i[1].height + 2 * GAP + 1) for i in items)
    PAGES[page] = (2048 if area < 0.85 * 2048 * LIMIT else 4096, quality, normal_quality)
    write(page, *PAGES[page], items, under)


def tightest(most, items):
    """The width up to `most` at which rows of these sprites waste the least, and are not too high."""

    def area(width):
        x = y = row = 0
        for _, color, *_ in items:
            w, h = (v + v % 2 + 2 * GAP for v in color.size)
            if x + w > width:
                x, y, row = 0, y + row, 0
            x, row = x + w, max(row, h)
        return width * (y + row) if y + row <= LIMIT else float("inf")

    return min(range(most, most // 2, -8), key=area)


def nested(width, items):
    """Places for the sprites on a page of this width, each as far up as it goes (a skyline), and the
    height that takes: closer than rows where the sizes differ much."""
    sky, places = [(0, 0, width)], []  # (x, y, wide): how far down each stretch is taken
    for item in items:
        w, h = (v + v % 2 + 2 * GAP for v in item[1].size)
        best = None
        for i, (x, _, _) in enumerate(sky):
            if x + w > width:
                break
            y, k, left = 0, i, w
            while left > 0:
                y, left, k = max(y, sky[k][1]), left - sky[k][2], k + 1
            if best is None or (y + h, x) < best:
                best = (y + h, x)
        if best is None:
            return None, LIMIT + 1
        bottom, x = best
        places.append((item, x + GAP, bottom - h + GAP))
        line = []
        for a, y, wide in sky:
            if a < x:
                line.append((a, y, min(wide, x - a)))
            if a + wide > x + w:
                start = max(a, x + w)
                line.append((start, y, a + wide - start))
        line.append((x, bottom, w))
        sky = sorted(line)
    return places, max(y for _, y, _ in sky)


def nest(most, items):
    """The width up to `most`, and the places on it, that waste the least. A few sprites are tried in
    many orders, always the same ones."""
    widest = max(i[1].width for i in items) + 2 * GAP + 1
    dice = random.Random(1)
    orders = [items] + ([dice.sample(items, len(items)) for _ in range(2500)] if len(items) <= FEW else [])
    tries = ((width, *nested(width, order)) for order in orders for width in range(most - most % 8, max(widest, most // 4), -8))
    return min((t for t in tries if t[2] <= LIMIT), key=lambda t: t[0] * t[2])


def write(page, width, quality, normal_quality, items, more=None):
    """Lays the sprites out in rows, or nested (NESTED). Figures that do not fit go on to a second
    page. `more` is what else to say of a frame, by its name."""
    items.sort(key=lambda i: (-i[1].height, i[0]))
    if page in NESTED:
        width, places, height = nest(width, items)
        write_part(page, width, height, quality, normal_quality, places, more or {})
        return
    if page in stone.PAGES or page in LIFTED or page in ("village", "hostghost", "shrines"):
        width = tightest(width, items)
    x = y = row = 0
    parts, places = [], []
    for n, (_, color, _, _, _) in enumerate(items):
        w, h = color.size
        w, h = w + w % 2, h + h % 2  # every sprite on whole pixels of the halved normals
        if x + w + 2 * GAP > width:
            x, y, row = 0, y + row, 0
        if y + h + 2 * GAP > LIMIT:
            if page in PAGES:  # the game counts on one page for these
                sys.exit(f"{page} would be over {LIMIT} pixels high")
            parts.append((places, y))
            x, y, row, places = 0, 0, 0, []
        places.append((items[n], x + GAP, y + GAP))
        x, row = x + w + 2 * GAP, max(row, h + 2 * GAP)
    parts.append((places, y + row))
    for n, (places, height) in enumerate(parts):
        if n:  # what is left over seldom fills the width
            wide, places, height = nest(width, [item for item, *_ in places])
            write_part(page + str(n + 1), wide, height, quality, normal_quality, places, more or {})
            continue
        write_part(page, width, height, quality, normal_quality, places, more or {})


def write_part(page, width, height, quality, normal_quality, places, more):
    atlas = Image.new("RGBA", (width, height))
    normals = Image.new("RGBA", (width, height), UP)
    frames = {}
    for (name, color, normal, box, canvas), px, py in places:
        w, h = color.size
        atlas.paste(color, (px, py))
        normals.paste(normal, (px, py), color.getchannel("A").point(lambda a: 255 if a else 0))
        frames[name] = {
            "frame": {"x": px, "y": py, "w": w, "h": h},
            "trimmed": True,
            "spriteSourceSize": {"x": box[0], "y": box[1], "w": w, "h": h},
            "sourceSize": {"w": canvas, "h": canvas},
            **more.get(name, {}),
        }
    os.makedirs(FOLDER, exist_ok=True)
    atlas.save(os.path.join(FOLDER, f"{page}.webp"), quality=quality, method=6)
    normals = normals.resize((width // 2, height // 2), Image.Resampling.BOX)
    normals.convert("RGB").save(os.path.join(FOLDER, f"{page}_n.webp"), quality=normal_quality, method=6)
    with open(os.path.join(FOLDER, f"{page}.json"), "w") as out:
        text = json.dumps({"frames": frames}, indent=2, sort_keys=True)
        # Short lists on one line, as the format check wants them.
        out.write(re.sub(r"\[\s+([^\[\]{}]*?)\s+\]", lambda m: "[" + re.sub(r"\s*\n\s*", " ", m[1]) + "]", text))
        out.write("\n")
    names = (f"{page}.webp", f"{page}_n.webp", f"{page}.json")
    sizes = {name: os.path.getsize(os.path.join(FOLDER, name)) for name in names}
    print(page, len(frames), "frames", f"{width}x{height}", f"graphics memory {width * height * 5 / 2**20:.0f} MiB",
          "download", {k: f"{v / 2**20:.2f} MiB" for k, v in sizes.items()})


if __name__ == "__main__":
    main()
