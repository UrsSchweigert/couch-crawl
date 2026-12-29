"""The small faces of the healers on a phone (apps/game/src/thumbView.ts): cut from the single heroes that
tools/blender/site.py renders for the website. Run from the repository: python3 tools/art/faces.py"""

from PIL import Image

SIZE = 128
# Middle and half the side of the square round the head, in pixels of the picture.
HEADS = {"warrior": (160, 285, 84), "cleric": (228, 284, 66), "ranger": (150, 272, 72)}

for name, (x, y, half) in HEADS.items():
    hero = Image.open(f"apps/site/img/hero-{name}.webp").convert("RGBA")
    head = hero.crop((x - half, y - half, x + half, y + half)).resize((SIZE, SIZE), Image.LANCZOS)
    face = Image.new("RGB", (SIZE, SIZE), "#3a2d28")
    face.paste(head, (0, 0), head)
    face.save(f"apps/game/src/theme/faces/{name}.webp", quality=84, method=6)
