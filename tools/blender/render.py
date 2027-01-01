"""Renders what tools/art/manifest.json and waiting.json list, into tools/blender/out/<id>/. An entry whose
description and scripts have not changed since its last full render is skipped.

Run one at a time:  blender -b --factory-startup -P tools/blender/render.py -- 160
ONLY=<regular expression> renders the matching frames of the matching entries again, ID=<id>
one entry, FORCE=1 everything. Then: python3 tools/blender/pack.py"""
import hashlib
import json
import os
import re
import sys
import time

from mathutils import Euler

STAGE_FILE = __file__
_here = os.path.dirname(os.path.abspath(__file__))
exec(compile(open(os.path.join(_here, "stage.py")).read(), "stage.py", "exec"), globals())
include("parts.py")

sys.path.insert(0, os.path.join(HERE, "..", "art"))
from entries import renderable

style = json.load(open(os.path.join(HERE, "..", "art", "style.json")))
assert W == style["tileWidth"], f"render with -- {style['tileWidth']}"
SHARED = ["stage.py", "parts.py", "stonework.py", "study/gen.py"]
# Scripts that build on others; a change there renders them again.
BUILDS_ON = {"warrior.py": ["sculpt.py"], "heroes.py": ["sculpt.py"],
             "battlemage.py": ["heroes.py", "sculpt.py", "trunk.py"], "rogue.py": ["heroes.py", "sculpt.py", "trunk.py"],
             "clapper.py": ["fiends.py", "redress.py", "regalia.py"],
             "mossworks.py": ["surface.py", "fiends.py", "redress.py", "regalia.py"],
             "icehouse.py": ["fiends.py", "redress.py", "regalia.py"],
             "shrines.py": ["redress.py", "fiends.py", "regalia.py"],
             "bell.py": ["redress.py", "fiends.py", "regalia.py"],
             "throws.py": ["bell.py", "final.py", "icehouse.py", "mossworks.py", "surface.py", "redress.py", "fiends.py", "regalia.py"],
             "smalls.py": ["bell.py", "icehouse.py", "mossworks.py", "surface.py", "redress.py", "fiends.py", "regalia.py"],
             "hideaways.py": ["shrines.py", "surface.py", "icehouse.py", "redress.py", "fiends.py", "regalia.py"],
             "staff.py": ["staff_moss.py", "staff_ice.py", "staff_king.py", "mossworks.py", "hideaways.py", "shrines.py", "surface.py", "icehouse.py", "redress.py", "fiends.py", "regalia.py"],
             "living.py": ["surface.py", "fiends.py", "redress.py"],
             "holidays.py": ["living.py", "surface.py", "fiends.py", "redress.py"],
             "film.py": ["site.py", "sculpt.py", "warrior.py", "heroes.py", "final.py", "clapper.py", "fiends.py",
                         "redress.py", "regalia.py", "surface.py", "mossworks.py", "icehouse.py"],
             "rooms.py": ["site.py", "warrior.py", "sculpt.py", "heroes.py", "crypt.py", "surface.py", "landmarks.py",
                          "mossworks.py", "icehouse.py", "final.py", "fiends.py", "redress.py", "regalia.py"],
             "landmarks.py": ["surface.py", "fiends.py", "redress.py", "regalia.py", "mossworks.py", "icehouse.py"],
             "village.py": ["villagers.py", "surface.py", "fiends.py", "redress.py", "landmarks.py", "sculpt.py", "heroes.py"],
             "keeper.py": ["villagers.py", "sculpt.py", "heroes.py"],
             "named.py": ["hideaways.py", "shrines.py", "surface.py", "icehouse.py", "redress.py", "fiends.py", "regalia.py"],
             "foundry.py": ["molten.py", "surface.py", "redress.py", "fiends.py", "regalia.py"],
             "foundryfiends.py": ["molten.py", "icehouse.py", "mossworks.py", "surface.py", "redress.py", "fiends.py", "regalia.py"],
             "final.py": ["fiends.py", "redress.py", "regalia.py"],
             "quests.py": ["cage.py", "gates.py", "villagers.py", "heroes.py", "sculpt.py", "fiends.py", "redress.py", "regalia.py"]}
only = re.compile(os.environ["ONLY"]) if os.environ.get("ONLY") else None

for entry in renderable():
    if os.environ.get("ID") and entry["id"] != os.environ["ID"]:
        continue
    out = os.path.join(HERE, "out", entry["id"])
    os.makedirs(out, exist_ok=True)
    stamp = hashlib.sha256(json.dumps([entry, style], sort_keys=True).encode())
    for name in SHARED + [entry["script"]] + BUILDS_ON.get(entry["script"], []):
        stamp.update(open(os.path.join(HERE, name), "rb").read())
    stamp_file = os.path.join(out, "stamp")
    if not (only or os.environ.get("FORCE")) and os.path.exists(stamp_file):
        if open(stamp_file).read() == stamp.hexdigest():
            print("UNCHANGED", entry["id"])
            continue
    started = time.time()
    clear()
    include(entry["script"])
    # Heroes see to it themselves (sculpt.py).
    bpy.context.scene.render.resolution_percentage = 100 if entry["kind"] == "character" else round(100 * entry.get("sharp", 1))
    render_entry(entry, out, only)
    # A part of a figure (sculpt.py) does not make it rendered.
    if not (only or os.environ.get("DIRS")):
        open(stamp_file, "w").write(stamp.hexdigest())
    print("RENDERED", entry["id"], round(time.time() - started), "s", flush=True)
