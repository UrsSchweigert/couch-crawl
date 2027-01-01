#!/usr/bin/env python3
"""The pictures of the team lead's screens (apps/admin/src/session/art), from what is rendered already.

    python3 tools/art/lead_app.py      needs Pillow

`room_*.webp`: the four rooms of tools/art/rooms, small enough for a phone's connection.
`<class>_<pose>.webp`: a hero as in the game, with the first weapon, cut out of the game's atlas so
that the app does not carry it; `..._c.webp` is the cloth alone, which the page tints in the
player's colour.
"""
import json
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parents[2]
ATLAS = ROOT / "apps/game/public/assets/atlas"
OUT = ROOT / "apps/admin/src/session/art"
ROOM_WIDTH = 1080
# Direction 0 looks at the camera; the last frame of "down" is lying still.
POSES = {"idle": "idle_0_00", "down": "down_0_03"}


def page(name):
    frames = json.loads((ATLAS / f"{name}.json").read_text())["frames"]
    return frames, Image.open(ATLAS / f"{name}.webp").convert("RGBA")


def frame(atlas, key):
    frames, sheet = atlas
    f = frames[key]
    r, s, size = f["frame"], f["spriteSourceSize"], f["sourceSize"]
    out = Image.new("RGBA", (size["w"], size["h"]))
    cut = sheet.crop((r["x"], r["y"], r["x"] + r["w"], r["y"] + r["h"]))
    out.paste(cut, (s["x"], s["y"]))
    return out


def rooms():
    for path in sorted((ROOT / "tools/art/rooms").glob("room_*.webp")):
        room = Image.open(path).convert("RGB")
        height = round(room.height * ROOM_WIDTH / room.width)
        room = room.resize((ROOM_WIDTH, height), Image.LANCZOS)
        room.save(OUT / path.name, quality=72, method=6)


def heroes():
    for hero in ("warrior", "cleric", "ranger", "battlemage", "rogue"):
        figure, weapon = page(hero), page(f"{hero}_w0")
        for pose, key in POSES.items():
            cloth = frame(figure, f"{hero}_{key}_c")
            arms = frame(weapon, f"{hero}_w0_{key}")
            body = frame(figure, f"{hero}_{key}")
            box = Image.alpha_composite(body, arms).getbbox()
            # The weapon is in front of the cloth, so it is cut out of it and not tinted.
            kept = Image.eval(arms.getchannel("A"), lambda a: 255 - a)
            alpha = cloth.getchannel("A")
            cloth.putalpha(Image.composite(alpha, Image.new("L", alpha.size), kept))
            body.alpha_composite(arms)
            body.crop(box).save(OUT / f"{hero}_{pose}.webp", quality=82, method=6)
            cloth.crop(box).save(OUT / f"{hero}_{pose}_c.webp", quality=82, method=6)


if __name__ == "__main__":
    OUT.mkdir(parents=True, exist_ok=True)
    rooms()
    heroes()
    for path in sorted(OUT.glob("*.webp")):
        print(f"{path.name:24} {path.stat().st_size / 1024:6.1f} KB {Image.open(path).size}")
