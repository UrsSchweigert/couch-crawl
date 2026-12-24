"""The stone of the four places: the crypt's rendered floors, walls and pillar, recoloured by script
(pack.py). The Crypt loses its moss, the Mossworks gets earth, grass and hanging moss over brick, the
Icehouse bare ice, snow and icicles, the Last Hall violet slabs with gold in the joints. No Blender.
The same input always gives the same pictures."""
import json
import os
import re
import zlib

import numpy as np
from PIL import Image

STONE = re.compile(r"(floor\d\d|(wall|jamb).*|pillar)$")
# Place by page of the atlas (pack.py).
PAGES = {"crypt": "crypt", "moss": "moss", "ice": "ice", "final": "hall"}
PATCH = 5  # the floor's picture repeats after so many tiles each way
CELLS = 800  # samples of a noise along that patch
FOOT = (320, 408)  # the ground point on the canvas of 640
TILE = (160, 80)  # half a floor tile there


def noise(cells, seed, octaves=4):
    """Soft noise from 0 to 1 that repeats with the floor's patch, so tiles join without a seam."""
    out, amount, total = np.zeros((CELLS, CELLS)), 1, 0
    rng = np.random.default_rng(seed)
    for octave in range(octaves):
        count = cells * 2**octave
        grid = rng.random((count, count))
        t = np.arange(CELLS) * count / CELLS
        i = t.astype(int)
        f = t - i
        f = f * f * (3 - 2 * f)
        j = (i + 1) % count
        top = grid[i][:, i] * (1 - f) + grid[i][:, j] * f
        bottom = grid[j][:, i] * (1 - f) + grid[j][:, j] * f
        out += amount * (top * (1 - f[:, None]) + bottom * f[:, None])
        total += amount
        amount *= 0.55
    out /= total
    return (out - out.min()) / (out.max() - out.min())


BROAD, MIDDLE, FINE, GRAIN = noise(6, 1), noise(9, 2), noise(40, 3, 2), noise(200, 4, 2)


def smooth(x, a, b):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def mix(a, b, t):
    return a * (1 - t[..., None]) + b * t[..., None]


def grey(a):
    return (a[..., :3] @ np.array([0.3, 0.59, 0.11]))[..., None]


def ungreen(color):
    """The moss that was rendered into the stone becomes stone."""
    r, g, b = color[..., 0], color[..., 1], color[..., 2]
    olive = np.clip((np.minimum(r, g) - b - 14) / 16, 0, 1)
    moss = np.where(g > r - 2, olive, np.clip((g - np.maximum(r, b)) / 10, 0, 1))
    color[..., :3] = mix(color[..., :3], grey(color) * np.array([1.09, 1.03, 0.95]), moss)


def grass(tile):
    """A tile of the yard's meadow, from its packed page: colours, and where there are any."""
    folder = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "apps", "game", "public", "assets", "atlas")
    if not grass.page:
        with open(os.path.join(folder, "surface.json")) as file:
            frames = json.load(file)["frames"]
        grass.page = np.asarray(Image.open(os.path.join(folder, "surface.webp")).convert("RGBA")).astype(float), frames
    page, frames = grass.page
    f, s = frames[tile]["frame"], frames[tile]["spriteSourceSize"]
    canvas = np.zeros((640, 640, 4))
    canvas[..., :3] = (95, 110, 50)
    part = page[f["y"] : f["y"] + f["h"], f["x"] : f["x"] + f["w"]]
    canvas[s["y"] : s["y"] + s["h"], s["x"] : s["x"] + s["w"]] = np.where(part[..., 3:] > 10, part, (95, 110, 50, 255))
    return canvas


grass.page = None


def floor(place, name, color, normal, box):
    column, row = int(name[5]), int(name[6])
    y, x = np.mgrid[box[1] : box[3], box[0] : box[2]] + 0.5
    px, py = (x - FOOT[0]) / TILE[0], (y - FOOT[1]) / TILE[1]
    u, v = column + (px + py) / 2 + 0.5, row + (py - px) / 2 + 0.5
    at = lambda n: n[((v % PATCH) / PATCH * CELLS).astype(int) % CELLS, ((u % PATCH) / PATCH * CELLS).astype(int) % CELLS]
    rough = at(BROAD) * 0.75 + at(FINE) * 0.25
    light = grey(color)
    joint = smooth(105 - light[..., 0], 0, 30)
    if place == "crypt":
        # Worn and sandy, with paler paths where people walked.
        color[..., :3] = light * np.array([1.06, 0.93, 0.76]) * (0.82 + 0.25 * rough[..., None])
    elif place == "moss":
        blades = grass(f"grass{column % 3}{row % 3}")[box[1] : box[3], box[0] : box[2], :3]
        cover = np.clip(smooth(rough, 0.42, 0.52) + joint * 0.85 * smooth(rough, 0.2, 0.35), 0, 1)
        earth = light * np.array([0.72, 0.60, 0.44])
        color[..., :3] = mix(earth, blades * np.array([0.62, 0.76, 0.66]), cover)
        normal[:] = mix(normal, np.array([128.0, 124, 250]), cover * 0.5)
    elif place == "ice":
        cover = smooth(rough, 0.29, 0.44)
        ice = light * np.array([0.60, 0.84, 1.02]) + np.array([0, 8, 16])
        ice = mix(ice, np.array([225.0, 240, 250]), joint * 0.7)
        # Mid grey, not white: Frostlings and Snowrollers are pale.
        drifts = (at(FINE)[..., None] - 0.5) * 20 + (at(MIDDLE)[..., None] - 0.5) * 30 + (at(GRAIN)[..., None] - 0.5) * 16
        snow = np.array([192.0, 209, 230]) + drifts
        color[..., :3] = mix(ice, snow, cover)
        edge = smooth(rough, 0.26, 0.31) * (1 - smooth(rough, 0.31, 0.38))
        color[..., :3] *= 1 - 0.22 * edge[..., None]
        normal[:] = mix(normal, np.array([128.0, 122, 247]), cover)
    else:
        color[..., :3] = light * np.array([0.66, 0.55, 0.80]) + 16 * smooth(rough, 0.6, 0.9)[..., None]
        # Dull, and only here and there: nothing may distract from the puzzles.
        gold = smooth(108 - light[..., 0], 0, 24) * smooth(at(MIDDLE), 0.36, 0.52)
        color[..., :3] = mix(color[..., :3], np.array([214.0, 160, 78]) * (0.75 + 0.5 * at(GRAIN)[..., None]), gold * 0.8)
        # Polished flat, or the depth of the joint would hide it.
        normal[:] = mix(normal, np.array([128.0, 124, 250]), gold)


def cap(color, normal, paint, least, most, seed):
    """Paints whatever faces up, and lets it run down the faces in uneven drips. `paint` gives the
    colours of a column by the pixels below the edge."""
    height, width, _ = color.shape
    rng = np.random.default_rng(seed)
    up = (normal[..., 2] > 222) & (color[..., 3] > 128) & (np.arange(height)[:, None] < height * 0.42)
    thin = np.repeat(rng.random(width // 5 + 2), 5)[:width]
    broad = np.repeat(rng.random(width // 17 + 2), 17)[:width]
    run = thin * 0.55 + broad * 0.45
    for x in range(width):
        ys = np.flatnonzero(up[:, x])
        if not len(ys):
            continue
        edge, length = ys.max(), int(least + (most - least) * run[x] ** 2.2)
        cover = np.zeros(height)
        cover[ys.min() : edge + 1] = 0.95
        below = cover[edge : edge + length]
        below[:] = 0.95 * (1 - 0.45 * np.linspace(0, 1, len(below)) ** 2)
        cover *= color[:, x, 3] > 128
        c = cover[:, None]
        color[:, x, :3] = color[:, x, :3] * (1 - c) + paint(x, np.arange(height) - edge, rng) * c
        normal[:, x] = normal[:, x] * (1 - 0.65 * c) + np.array([128.0, 120, 248]) * 0.65 * c


def wall(place, name, color, normal):
    light, seed = grey(color), zlib.crc32(name.encode())
    if place == "crypt":
        color[..., :3] = light * np.array([1.10, 0.92, 0.72])
    elif place == "hall":
        color[..., :3] = light * np.array([0.56, 0.44, 0.70])
    elif place == "moss":
        color[..., :3] = light * np.array([1.0, 0.66, 0.5])
        clumps = np.random.default_rng(seed + 1).random((color.shape[1] // 7 + 2, color.shape[0] // 9 + 2))

        def moss(x, below, rng):
            clump = 0.72 + 0.55 * clumps[x // 7, np.arange(len(below)) // 9][:, None]
            leaf = np.stack([54 + rng.random(len(below)) * 34, 78 + rng.random(len(below)) * 42, 40 + rng.random(len(below)) * 18], 1)
            # Darker the further it hangs into the shade of the wall.
            return leaf * clump * (1.08 - 0.3 * np.clip(below / 110, 0, 1))[:, None]

        cap(color, normal, moss, 10, 120, seed)
    else:
        color[..., :3] = light * np.array([0.72, 0.88, 1.04]) + np.array([4, 10, 18])

        def snow(x, below, rng):
            # Snow above, clear ice at the tips.
            return np.array([224.0, 236, 248]) - np.clip(below, 0, 60)[:, None] * np.array([0.9, 0.35, 0]) + rng.random(len(below))[:, None] * 6

        cap(color, normal, snow, 8, 62, seed)


def dress(place, item):
    """One trimmed picture of pack.py, (name, colour, normals, box, canvas), as the place has it."""
    name, color, normal, box, canvas = item
    c, n = np.asarray(color).astype(float), np.asarray(normal).astype(float)
    if place in ("crypt", "hall"):
        ungreen(c)
    if name.startswith("floor"):
        floor(place, name, c, n[..., :3], box)
    else:
        wall(place, name, c, n[..., :3])
    image = lambda a: Image.fromarray(np.clip(a, 0, 255).astype(np.uint8))
    return name, image(c), image(n), box, canvas
