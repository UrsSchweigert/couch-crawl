"""Packs the spike sprites into one atlas and one normal atlas: with lighting on, Phaser draws
everything that shares a texture in one call. Adds what needs no 3D: the soft shadow and the
flames. Run after spike_tiles.py: python3 pack_spike.py"""
import glob
import json
import os

import numpy as np
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
FOLDER = os.path.join(HERE, "..", "..", "apps", "game", "public", "assets", "spike")
WIDTH = 1024
SIZE, FOOT = 320, (160, 204)  # the canvas of every sprite and the place of its ground point
TILE = (80, 40)  # half a floor tile
FLAMES = 8
UP = (128, 128, 255, 255)


def diamond(image):
    """The floor is rendered with its surroundings; a pixel more than the tile hides the seams."""
    y, x = np.mgrid[0:SIZE, 0:SIZE] + 0.5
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


names = sorted(
    os.path.basename(p)[:-4] for p in glob.glob(os.path.join(HERE, "out", "spike", "*.png"))
    if not p.endswith("_n.png")
)
items = []
for name in names:
    color = Image.open(os.path.join(HERE, "out", "spike", name + ".png")).convert("RGBA")
    normal = Image.open(os.path.join(HERE, "out", "spike", name + "_n.png")).convert("RGBA")
    if name.startswith("floor"):
        color = diamond(color)
    items.append((name, color, normal, color.getchannel("A").getbbox()))
flat = Image.new("RGBA", (SIZE, SIZE), UP)
for name, color in [("shade", shade())] + [(f"flame{i}", flame(i)) for i in range(FLAMES)]:
    items.append((name, color, flat, color.getchannel("A").getbbox()))
items.sort(key=lambda i: -(i[3][3] - i[3][1]))

x = y = row = 0
places = []
for name, color, normal, box in items:
    w, h = box[2] - box[0], box[3] - box[1]
    if x + w + 2 > WIDTH:
        x, y, row = 0, y + row, 0
    places.append((x + 1, y + 1))
    x, row = x + w + 2, max(row, h + 2)

atlas = Image.new("RGBA", (WIDTH, y + row))
normals = Image.new("RGBA", (WIDTH, y + row), UP)
frames = {}
for (name, color, normal, box), (px, py) in zip(items, places):
    w, h = box[2] - box[0], box[3] - box[1]
    atlas.paste(color.crop(box), (px, py))
    normals.paste(normal.crop(box), (px, py), color.crop(box).getchannel("A").point(lambda a: 255 if a else 0))
    frames[name] = {
        "frame": {"x": px, "y": py, "w": w, "h": h},
        "trimmed": True,
        "spriteSourceSize": {"x": box[0], "y": box[1], "w": w, "h": h},
        "sourceSize": {"w": color.width, "h": color.height},
    }
os.makedirs(FOLDER, exist_ok=True)
atlas.save(os.path.join(FOLDER, "atlas.webp"), quality=90, method=6)
normals.convert("RGB").save(os.path.join(FOLDER, "atlas_n.webp"), quality=88, method=6)
with open(os.path.join(FOLDER, "atlas.json"), "w") as out:
    json.dump({"frames": frames}, out, indent=2, sort_keys=True)
    out.write("\n")
print(len(frames), "frames", atlas.size)
