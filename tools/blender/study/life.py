"""Animated mock of a biome with ambient life: 16 frames, everything decorative and client-side."""
import math, random
import numpy as np
import lib
from lib import Scene, to_img, vignette, pop, caption, HERE, Image

lib.MAP[:] = """
##########
#g...#..m.#
#.f..#..bc#
#......gb.#
#..s...f..#
##...1....#
#m..3...S.#
#.t...2.##
#f...S..4g#
#..c..m...#
""".strip("\n").split("\n")
N = 16
s = Scene(192, False)
rng = np.random.default_rng(3)
def noise():
    a = (rng.random((7, 12)) * 255).astype(np.uint8)
    return np.asarray(Image.fromarray(a).resize((s.w, s.h), Image.BICUBIC)).astype(np.float32) / 255
n1, n2 = noise(), noise()
yy, xx = np.mgrid[0:s.h, 0:s.w].astype(np.float32)
motes = [(random.Random(i).uniform(200, 1700), random.Random(i + 99).uniform(200, 900), random.Random(i + 7).random()) for i in range(45)]
frames = []
for f in range(N):
    t = f / N
    lib.PROPS.update({"m": "mushroom", "g": f"fern{[1, 2, 1, 0][f // 2 % 4]}",
                      "s": f"slime{f // 4 % 2}", "S": f"slime{(f // 4 + 1) % 2}"})
    s.extra = [(1.0 + 3.3 * t, 1.25, f"rat{f % 2}", "r")]
    fr = random.Random(f)
    fl = {}
    s.flick = lambda sx: fl.setdefault(round(sx), fr.uniform(0.78, 1.15))
    s.pulse = 0.75 + 0.3 * math.sin(2 * math.pi * t)
    col, nor, gy, unlit, shade, lights = s.build("a", blob=0.5)
    floor = (col.sum(axis=2) > 0.13).astype(np.float32)
    col = np.asarray(pop(to_img(col), 1.25, 1.05)).astype(np.float32) / 255
    out = s.light(col, nor, gy, unlit, shade, lights, (0.33, 0.37, 0.55))
    # drifting ground fog
    fog = n1 * (0.5 + 0.5 * math.cos(2 * math.pi * t)) + n2 * (0.5 + 0.5 * math.sin(2 * math.pi * t))
    out += (fog * 0.07 * floor)[..., None] * np.array([0.6, 0.8, 1.0], np.float32)
    # embers rising from braziers, dust motes in the light
    def dot(x, y, r, c, a):
        x0, x1, y0, y1 = int(max(0, x - r)), int(min(s.w, x + r + 1)), int(max(0, y - r)), int(min(s.h, y + r + 1))
        if x1 <= x0 or y1 <= y0:
            return
        d = np.sqrt((xx[y0:y1, x0:x1] - x) ** 2 + (yy[y0:y1, x0:x1] - y) ** 2) / r
        out[y0:y1, x0:x1] += (np.clip(1 - d, 0, 1) * a)[..., None] * np.array(c, np.float32)
    for sx, sy, lz, c, inten, rad in lights:
        if rad > 4:
            for k in range(7):
                ph = (t + k / 7 + (sx % 7) / 7) % 1
                dot(sx + 14 * math.sin(6 * ph + k * 2.1), sy - 105 - 150 * ph, 5, (1.0, 0.6, 0.2), 1.2 * (1 - ph))
    for mx, my, ph in motes:
        a = 0.5 + 0.5 * math.sin(2 * math.pi * (t + ph))
        dot(mx + 10 * math.sin(2 * math.pi * (t + ph)), my - 8 * math.cos(2 * math.pi * (t + ph)), 4, (0.8, 0.85, 1.0), 0.22 * a)
    im = vignette(to_img(out), 0.4)
    if f == 0:
        caption(im.resize((960, 540), Image.LANCZOS), "Biome life mock (overgrown crypt): flicker, embers, dust, fog, swaying ferns, glowing fungi, a rat").save(f"{HERE}/mock_biome_life_still.png")
    frames.append(im.resize((720, 405), Image.LANCZOS).quantize(160, dither=Image.Dither.FLOYDSTEINBERG))
    print(f, flush=True)
frames[0].save(f"{HERE}/mock_biome_life.gif", save_all=True, append_images=frames[1:], duration=95, loop=0)
