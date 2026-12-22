"""Packs the spike sprites into one atlas and one normal atlas: with lighting on, Phaser draws
everything that shares a texture in one call. Run after spike_tiles.py: python3 pack_spike.py"""
import glob
import json
import os

from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
FOLDER = os.path.join(HERE, "..", "..", "apps", "game", "public", "assets", "spike")
WIDTH = 1024

names = sorted(
    os.path.basename(p)[:-4] for p in glob.glob(os.path.join(HERE, "out", "spike", "*.png"))
    if not p.endswith("_n.png")
)
items = []
for name in names:
    color = Image.open(os.path.join(HERE, "out", "spike", name + ".png")).convert("RGBA")
    normal = Image.open(os.path.join(HERE, "out", "spike", name + "_n.png")).convert("RGBA")
    box = color.getbbox()
    items.append((name, color, normal, box))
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
normals = Image.new("RGBA", (WIDTH, y + row), (128, 128, 255, 255))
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
atlas.save(os.path.join(FOLDER, "atlas.png"), optimize=True)
normals.convert("RGB").save(os.path.join(FOLDER, "atlas_n.png"), optimize=True)
with open(os.path.join(FOLDER, "atlas.json"), "w") as out:
    json.dump({"frames": frames}, out, indent=1, sort_keys=True)
    out.write("\n")
print(len(frames), "frames", atlas.size)
