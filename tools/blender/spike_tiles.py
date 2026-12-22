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


def low_wall():
    rng = random.Random(3)
    ch = 0.2
    box((0.95, 0.95, ch * 2 - 0.02), (0, 0, ch - 0.01), (0.06, 0.05, 0.07))
    for i in range(2):
        for k in (-0.25, 0.25):
            size = (0.98, 0.48, ch - 0.02) if i % 2 == 0 else (0.48, 0.98, ch - 0.02)
            at = (0, k, ch * i + ch / 2) if i % 2 == 0 else (k, 0, ch * i + ch / 2)
            box(size, at, jit(rng, (0.45, 0.38, 0.34)), bevel=0.03)
    box((1.0, 1.0, 0.05), (0, 0, ch * 2 + 0.015), (0.36, 0.31, 0.29), bevel=0.02)


def blob(color, size):
    root = empty()
    root.rotation_euler = (0, 0, math.radians(45))
    ball(0.3 * size, (0, 0, 0.22 * size), color, scale=(1, 1, 0.75), parent=root, rough=0.4)
    for x in (-0.11, 0.11):
        ball(0.06 * size, (x * size, -0.23 * size, 0.28 * size), (0.95, 0.95, 0.9), parent=root)
        ball(0.03 * size, (x * size, -0.28 * size, 0.28 * size), (0.05, 0.05, 0.08), parent=root)


jobs = [(f"floor{i}", lambda i=i: floor(10 + i)) for i in range(4)]
jobs += [("wall", low_wall), ("brazier", brazier)]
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
