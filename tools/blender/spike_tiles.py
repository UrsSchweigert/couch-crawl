"""Sprites for the lighting spike (M1-10a): albedo and normal map of a few tiles, a brazier and
placeholder figures. Throwaway: the asset pipeline (M1-16) replaces it.

Run: blender -b --factory-startup -P tools/blender/spike_tiles.py -- 160
     python3 tools/blender/pack_spike.py
"""
import os

HERE = os.path.dirname(os.path.abspath(__file__))
# Camera, materials and builders of the art study; its own render jobs are left out.
source = open(os.path.join(HERE, "study", "gen.py")).read()
exec(compile(source.split("\njobs = [")[0], "gen.py", "exec"))

OUT = os.path.join(HERE, "out", "spike")
os.makedirs(OUT, exist_ok=True)


# Walls and doors stand on half a tile, so that four make up one tile. Sim x is Blender +X,
# sim y is Blender -Y. A wall is a post with an arm to every side it goes on to.
ARMS = ((1, 0), (-1, 0), (0, -1), (0, 1))
THICK, HIGH, COURSES = 0.2, 0.9, 5


def wall_piece(mask):
    rng = random.Random(3 + mask)
    ch = HIGH / COURSES
    parts = [((0, 0), (THICK, THICK))]
    for bit, (dx, dy) in enumerate(ARMS):
        if mask & (1 << bit):
            length = 0.25 - THICK / 2
            at = THICK / 2 + length / 2
            parts.append(((dx * at, dy * at), (length if dx else THICK, length if dy else THICK)))
    for (x, y), (sx, sy) in parts:
        for i in range(COURSES):
            box((sx, sy, ch - 0.016), (x, y, ch * i + ch / 2), jit(rng, (0.30, 0.27, 0.27)), bevel=0.014)
        box((sx - 0.03, sy - 0.03, HIGH - 0.02), (x, y, HIGH / 2 - 0.01), (0.05, 0.045, 0.06))
        box((sx + 0.02, sy + 0.02, 0.04), (x, y, HIGH + 0.012), (0.24, 0.21, 0.22), bevel=0.01)


def pillar():
    rng = random.Random(9)
    ch = HIGH / COURSES
    for i in range(COURSES):
        box((0.38, 0.38, ch - 0.018), (0, 0, ch * i + ch / 2), jit(rng, (0.30, 0.27, 0.27)), bevel=0.03)
    box((0.44, 0.44, 0.06), (0, 0, HIGH + 0.02), (0.24, 0.21, 0.22), bevel=0.015)


# The leaf alone, hinged at the origin and turned by the given angle from sim +x towards +y.
def door(angle):
    rng = random.Random(5)
    wood, iron = (0.34, 0.18, 0.08), (0.10, 0.10, 0.12)
    root = empty()
    root.rotation_euler = (0, 0, -math.radians(angle))
    for k in range(5):
        box((0.19, 0.07, 0.72), (0.1 + 0.2 * k, 0, 0.36), jit(rng, wood), bevel=0.012, parent=root)
    for z in (0.15, 0.56):
        box((1.0, 0.09, 0.05), (0.5, 0, z), iron, bevel=0.006, parent=root, metal=0.8, rough=0.45)
    ball(0.04, (0.86, -0.07, 0.36), iron, parent=root, metal=0.8, rough=0.4)


def blob(color, size):
    root = empty()
    root.rotation_euler = (0, 0, math.radians(45))
    ball(0.3 * size, (0, 0, 0.22 * size), color, scale=(1, 1, 0.75), parent=root, rough=0.4)
    for x in (-0.11, 0.11):
        ball(0.06 * size, (x * size, -0.23 * size, 0.28 * size), (0.95, 0.95, 0.9), parent=root)
        ball(0.03 * size, (x * size, -0.28 * size, 0.28 * size), (0.05, 0.05, 0.08), parent=root)


jobs = [(f"floor{i}", lambda i=i: floor(10 + i)) for i in range(4)]
jobs += [(f"wall{m}", lambda m=m: wall_piece(m)) for m in range(16)]
jobs += [("pillar", pillar)]
jobs += [(f"door{a}", lambda a=a: door(a)) for a in (0, 30, 60, 90)]
jobs += [("brazier", brazier)]
jobs += [(f"hero{d}", lambda d=d: hero(d, "blue", "walk", 0)) for d in range(8)]
jobs += [("mudling", lambda: blob((0.45, 0.3, 0.16), 0.9)),
         ("puffcap", lambda: blob((0.55, 0.2, 0.7), 1.0)),
         ("boulderback", lambda: blob((0.4, 0.44, 0.55), 1.5))]

vl = bpy.context.view_layer
sun.hide_render = True
set_world((1, 1, 1), 1.0)
for name, build in jobs:
    clear()
    build()
    scene.view_settings.view_transform = "Standard"
    shot(os.path.join(OUT, name + ".png"), 96, True, True)
    vl.material_override = nm
    scene.view_settings.view_transform = "Raw"
    shot(os.path.join(OUT, name + "_n.png"), 16, True)
    vl.material_override = None
print("DONE", W, "anchor", W, W + ANCHOR_OFF)
