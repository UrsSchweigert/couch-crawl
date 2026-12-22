"""Sprites for the lighting spike (M1-10a): albedo and normal map of the crypt's tiles and
props (stonework.py) and of placeholder figures. Throwaway: the asset pipeline (M1-16) replaces it.

Run: blender -b --factory-startup -P tools/blender/spike_tiles.py -- 160
     python3 tools/blender/pack_spike.py
"""
import os
import re

HERE = os.path.dirname(os.path.abspath(__file__))
# Camera, materials and builders of the art study; its own render jobs are left out.
source = open(os.path.join(HERE, "study", "gen.py")).read()
exec(compile(source.split("\njobs = [")[0], "gen.py", "exec"))

OUT = os.path.join(HERE, "out", "spike")
os.makedirs(OUT, exist_ok=True)
exec(compile(open(os.path.join(HERE, "stonework.py")).read(), "stonework.py", "exec"))


def blob(color, size):
    root = empty()
    root.rotation_euler = (0, 0, math.radians(45))
    ball(0.3 * size, (0, 0, 0.22 * size), color, scale=(1, 1, 0.75), parent=root, rough=0.4)
    for x in (-0.11, 0.11):
        ball(0.06 * size, (x * size, -0.23 * size, 0.28 * size), (0.95, 0.95, 0.9), parent=root)
        ball(0.03 * size, (x * size, -0.28 * size, 0.28 * size), (0.05, 0.05, 0.08), parent=root)


jobs = [(f"floor{u}{v}", lambda u=u, v=v: floor_tile(u, v)) for u in range(PATCH) for v in range(PATCH)]
jobs += [(f"wall{a}{p}{look}", lambda a=a, p=p, k=k: wall_run(a, p, k))
         for a in "xy" for p in range(PHASES) for k, look in enumerate("ab")]
jobs += [(f"wall{m}", lambda m=m: wall_joint(m)) for m in range(1, 16) if m not in (3, 12)]
# The door is on the side of growing s (0) or shrinking s (1).
jobs += [(f"jamb{a}{k}", lambda a=a, side=side: jamb(a, side)) for a in "xy" for k, side in enumerate((1, -1))]
jobs += [("pillar", pillar)]
jobs += [(f"door{a}", lambda a=a: door(a)) for a in range(0, 91, 15)]
jobs += [(f"{b.__name__}{a}", lambda a=a, b=b: b(a)) for b in (torch, banner, chains) for a in "xy"]
jobs += [("brazier", fire_bowl), ("cobweb", cobweb), ("urn1", broken_urn), ("stump", stump),
         ("candles", candles), ("bones0", bones), ("bones1", ribs), ("grate", grate),
         ("rubble0", lambda: rubble(1, 26, 0.26)), ("rubble1", lambda: rubble(2, 15, 0.30)),
         ("rubble2", lambda: rubble(3, 9, 0.34)),
         ("moss0", lambda: moss_patch(1)), ("moss1", lambda: moss_patch(5)),
         ("dirt0", lambda: stain((0.115, 0.08, 0.05), 0.72, 0.8, 1)),
         ("dirt1", lambda: stain((0.10, 0.075, 0.055), 0.66, 0.8, 8)),
         ("damp0", lambda: stain((0.035, 0.04, 0.045), 0.55, 0.75, 3)),
         ("damp1", lambda: stain((0.035, 0.04, 0.045), 0.42, 0.75, 9))]
# What the simulation places; the client draws these by name.
jobs += [("barrel", barrel), ("barrelBroken", lambda: splinters("barrel")),
         ("crate", crate), ("crateBroken", lambda: splinters("crate")),
         ("dropPotion", drop_potion), ("dropGold", drop_gold), ("dropItem", drop_item),
         ("trapSpikesArmed", lambda: spike_trap(False)), ("trapSpikesUp", lambda: spike_trap(True))]
jobs += [(f"hero{d}", lambda d=d: hero(d, "blue", "walk", 0)) for d in range(8)]
jobs += [("mudling", lambda: blob((0.45, 0.3, 0.16), 0.9)),
         ("puffcap", lambda: blob((0.55, 0.2, 0.7), 1.0)),
         ("boulderback", lambda: blob((0.4, 0.44, 0.55), 1.5))]

vl = bpy.context.view_layer
sun.hide_render = True
set_world((1, 1, 1), 1.0)
only = os.environ.get("ONLY")  # a regular expression, to render some of the sprites again
for name, build in jobs:
    if only and not re.fullmatch(only, name):
        continue
    clear()
    build()
    scene.view_settings.view_transform = "Standard"
    shot(os.path.join(OUT, name + ".png"), 96, True, True)
    vl.material_override = nm
    scene.view_settings.view_transform = "Raw"
    shot(os.path.join(OUT, name + "_n.png"), 16, True)
    vl.material_override = None
print("DONE", W, "anchor", W, W + ANCHOR_OFF)
