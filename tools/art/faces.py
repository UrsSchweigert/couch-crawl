"""The small faces of the heroes and of the four bosses on a phone (apps/game/src/thumbView.ts and
bossView.ts): cut from the single heroes that tools/blender/site.py renders for the website, and from the
bosses' own pages of the atlas. Those of the two newer heroes are only in tools/blender/out/
(render.py with ID=site-battlemage and ID=site-rogue first). Run from the repository: python3 tools/art/faces.py"""

import json
import os

from PIL import Image

SIZE = 128
ATLAS = "apps/game/public/assets/atlas"
# Middle and half the side of the square round the head, in pixels of the picture.
HEADS = {"warrior": (160, 285, 84), "cleric": (228, 284, 66), "ranger": (150, 272, 72)}
# The same for those who are not on the website.
RENDERED = {"battlemage": (482, 384, 112), "rogue": (500, 436, 108)}
# The same in pixels of the frame, in which the boss looks at the viewer.
BOSSES = {
    "clapper": ("clapper", "clapper_walk_0_00", (165, 196, 72)),
    "morel": ("morel", "morel_walk_0_00", (144, 140, 92)),
    "hog": ("hog", "hog_walk_0_00", (148, 300, 112)),
    "king": ("finalboss2", "finalboss_idle_0_00", (170, 110, 92)),
}


def save(name: str, picture: Image.Image, x: int, y: int, half: int) -> None:
    head = picture.crop((x - half, y - half, x + half, y + half)).resize((SIZE, SIZE), Image.LANCZOS)
    face = Image.new("RGB", (SIZE, SIZE), "#3a2d28")
    face.paste(head, (0, 0), head)
    face.save(f"apps/game/src/theme/faces/{name}.webp", quality=84, method=6)


for name, square in HEADS.items():
    save(name, Image.open(f"apps/site/img/hero-{name}.webp").convert("RGBA"), *square)
for name, square in RENDERED.items():
    picture = f"tools/blender/out/site-{name}/site-{name}.png"
    if os.path.exists(picture):
        save(name, Image.open(picture).convert("RGBA"), *square)
for name, (page, frame, square) in BOSSES.items():
    with open(f"{ATLAS}/{page}.json", encoding="utf-8") as file:
        box = json.load(file)["frames"][frame]["frame"]
    x, y, w, h = (box[key] for key in "xywh")
    sheet = Image.open(f"{ATLAS}/{page}.webp").convert("RGBA")
    save(name, sheet.crop((x, y, x + w, y + h)), *square)
