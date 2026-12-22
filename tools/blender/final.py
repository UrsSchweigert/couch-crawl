"""The final boss: a colossus of black-violet stone that hovers on the point of a spinning top,
with two great fists that float free, a crescent of gold horns behind its head and one bright
eye in its chest. Wide above and a point below, unlike any other figure. Shielded, it is caged in
turning rings and plates of light. And its arena's pieces: a floor plate and a brazier, unlit
and lit."""
include("redress.py")

OBSIDIAN = painted("obsidian", 9, None, 0.6, 1.45, 2.3, 0.45, 0.6, 0.9, (0.92, 0.80, 1.0))
GILT = painted("gilt", 26, None, 0.7, 1.3, 1.9, 0.4, 0.55, 0.5, (1.0, 0.95, 0.8))
STONE_F, STONE_DARK, GILD = (0.11, 0.055, 0.24), (0.045, 0.022, 0.11), (0.78, 0.52, 0.10)
CORE, ARC, SHIELD = (1.0, 0.25, 0.75), (0.55, 0.85, 1.0), (0.12, 0.50, 1.0)


def band(at, r, thick, tilt, color, glow):
    o = ring(at, r, thick, color, rot=tilt)
    o.data.materials[0] = mat(color, emit=glow, rough=0.3)
    return o


def finalboss(root):
    n = {}
    b = n["body"] = empty((0, 0, 0.0), root)
    # The top it hovers on: its own joint, so that it can turn.
    spin = n["spin"] = empty((0, 0, 0), b)
    put(spin, loft([(0.10, 0, 0, 0.02, 0.02), (0.32, 0, 0, 0.19, 0.19), (0.56, 0, 0, 0.34, 0.34), (0.66, 0, 0, 0.27, 0.27)],
                   STONE_DARK, OBSIDIAN, seg=8, seed=4, sub=0, dent=0.0),
        band((0, 0, 0.55), 0.345, 0.035, (0, 0, 0), GILD, 0.25))
    for k in range(4):
        a = k * math.pi / 2
        put(spin, spike((0.30 * math.cos(a), 0.30 * math.sin(a), 0.55), (0.52 * math.cos(a), 0.52 * math.sin(a), 0.42),
                        0.07, GILD, GILT, tip=0.008))
    torso = n["torso"] = empty((0, 0, 0.70), b)
    put(torso, loft([(0.00, 0, 0, 0.20, 0.17), (0.22, 0, 0, 0.29, 0.23), (0.55, 0, 0, 0.50, 0.33),
                     (0.72, 0, 0.02, 0.44, 0.30), (0.80, 0, 0.02, 0.20, 0.18)], STONE_F, OBSIDIAN, seg=10, seed=7, sub=1),
        band((0, 0, 0.04), 0.215, 0.04, (0, 0, 0), GILD, 0.2))
    # The eye in its chest, lidded in gold.
    eye_ = n["core"] = empty((0, -0.31, 0.45), torso)
    put(eye_, ball(0.14, (0, 0, 0), CORE, scale=(1, 0.55, 1), emit=1.7), ball(0.05, (0, -0.075, 0), (1.0, 0.9, 1.0), scale=(0.55, 0.5, 1.5), emit=1.8),
        band((0, -0.02, 0), 0.165, 0.035, (math.pi / 2, 0, 0), GILD, 0.25))
    for k in (-1, 1):
        put(torso, spike((k * 0.40, 0, 0.66), (k * 0.66, 0.04, 0.98), 0.13, STONE_DARK, OBSIDIAN, tip=0.01, seg=6),
            spike((k * 0.34, -0.06, 0.66), (k * 0.46, -0.08, 0.90), 0.07, GILD, GILT, tip=0.008, seg=6),
            rod((k * 0.07, -0.27, 0.27), (k * 0.29, -0.29, 0.52), 0.016, CORE, seg=5, emit=1.0))
    head = n["head"] = empty((0, -0.05, 0.93), torso)
    put(head, orb(0.19, (0, 0, 0.03), STONE_F, OBSIDIAN, (0.95, 0.9, 1.1), 3),
        slab((0.34, 0.11, 0.08), (0, -0.13, 0.12), GILD, GILT, 4, r=0.03),
        spike((0, -0.13, 0.14), (0, -0.17, 0.42), 0.06, GILD, GILT, tip=0.006, seg=5))
    for k in (-1, 1):
        put(head, ball(0.045, (k * 0.072, -0.165, 0.04), ARC, scale=(1.3, 0.6, 0.55), emit=2.2))
    # The crescent behind the head.
    crown = n["crown"] = empty((0, 0.20, 0.02), head)
    points = [Vector((0.52 * math.sin(a), 0, -0.52 * math.cos(a) + 0.20)) for a in
              (math.radians(d) for d in range(-125, 126, 25))]
    for i, (a, c) in enumerate(zip(points, points[1:])):
        r0, r1 = (0.02 + 0.075 * math.sin(math.pi * (i + k) / (len(points) - 1)) for k in (0, 1))
        put(crown, spike(a, c, r0, GILD, GILT, tip=r1, seg=8), orb(r1, c, GILD, GILT))
    for s, k in (("l", 1), ("r", -1)):
        fist = n["fist." + s] = empty((k * 0.80, -0.10, 0.92), b)
        put(fist, slab((0.30, 0.32, 0.28), (0, 0, 0), STONE_F, OBSIDIAN, 11 + k, r=0.09, chip=0.04),
            slab((0.33, 0.12, 0.13), (0, -0.16, 0.05), STONE_DARK, OBSIDIAN, 14 + k, r=0.035),
            band((0, 0, 0.17), 0.14, 0.045, (0, 0, 0), GILD, 0.2),
            ball(0.05, (k * 0.155, -0.02, 0), CORE, scale=(0.4, 1, 1), emit=1.6))
        for i in range(3):
            put(fist, spike(((i - 1) * 0.095, -0.19, -0.02), ((i - 1) * 0.10, -0.24, -0.20), 0.052, STONE_F, OBSIDIAN, tip=0.02, seg=6))
    shards = n["shards"] = empty((0, 0, 0.55), b)
    rng = random.Random(12)
    for k in range(5):
        a = k * 2 * math.pi / 5 + 0.4
        at = Vector((0.66 * math.cos(a), 0.60 * math.sin(a), rng.uniform(-0.12, 0.10)))
        put(shards, spike(at, at + Vector((0, 0, rng.uniform(0.14, 0.24))), 0.055, ARC, GILT, tip=0.004, seg=5),
            spike(at, at - Vector((0, 0, 0.09)), 0.055, ARC, GILT, tip=0.004, seg=5))
    # The shield: rings round the whole figure and six plates of light.
    shield = n["shield"] = empty((0, 0, 1.02), b)
    rings = n["rings"] = empty((0, 0, 0), shield)
    for tilt in ((0.30, 0.0, 0), (-0.55, 0.45, 0), (0.15, -0.80, 0)):
        put(rings, band((0, 0, 0), 0.93, 0.016, tilt, SHIELD, 0.45))
    for k in range(6):
        a = k * math.pi / 3
        at = (0.95 * math.cos(a), 0.95 * math.sin(a), -0.18 if k % 2 else 0.12)
        out_ = Vector((math.cos(a), math.sin(a), 0))
        side = Vector((-math.sin(a), math.cos(a), 0))
        corners = [Vector(at) + side * (0.19 * math.cos(i * math.pi / 3)) + Vector((0, 0, 0.19 * math.sin(i * math.pi / 3)))
                   for i in range(6)]
        for i in range(6):  # the outline of a six-sided plate, so that the figure shows through
            put(shield, rod(corners[i], corners[(i + 1) % 6], 0.026, SHIELD, seg=6, emit=0.55))
        put(shield, ball(0.055, Vector(at) + out_ * 0.01, SHIELD, emit=0.8))
    return n


def pose_finalboss(n, clip, t):
    b, torso, head, spin, shards = n["body"], n["torso"], n["head"], n["spin"], n["shards"]
    shield = n["shield"]
    w = 2 * math.pi * t
    s, c = math.sin(w), math.cos(w)
    b.location, b.rotation_euler = (0, 0, 0), (0, 0, 0)
    torso.location, torso.rotation_euler, torso.scale = (0, 0, 0.70), (0, 0, 0), (1, 1, 1)
    head.rotation_euler = (0, 0, 0)
    spin.location, spin.rotation_euler = (0, 0, 0), (0, 0, w / 4)  # four points: a quarter turn loops
    shards.location, shards.rotation_euler, shards.scale = (0, 0, 0.55), (0, 0, 0), (1, 1, 1)
    n["core"].scale = (1, 1, 1)
    for o in [shield, *shield.children_recursive]:
        o.hide_render = clip != "shielded"
    fists = [(n["fist." + side], k) for side, k in (("l", 1), ("r", -1))]
    for fist, k in fists:
        fist.location, fist.rotation_euler = (k * 0.80, -0.10, 0.92), (0, 0, 0)
    if clip == "idle":
        b.location.z = 0.04 * s
        shards.rotation_euler.z = w / 5
        for fist, k in fists:
            fist.location.z = 0.92 + 0.05 * math.sin(w - 1.0)
    elif clip == "walk":
        b.location.z = 0.03 * abs(s)
        b.rotation_euler = (0.16, 0.05 * s, 0)
        shards.rotation_euler.z = w / 5
        for fist, k in fists:
            fist.location = (k * 0.80, -0.10 + 0.16 * k * c, 0.90 + 0.04 * k * s)
    elif clip == "attack":
        # 0 to 2 the fists rise high, 3 both slam down in front, 4 and 5 recover
        up, down = [(0.4, 0), (0.8, 0), (1, 0), (0, 1), (0, 0.7), (0, 0.25)][round(t * 5)]
        b.rotation_euler = (-0.20 * up + 0.28 * down, 0, 0)
        b.location.z = 0.06 * up - 0.10 * down
        n["core"].scale = (1 + 0.4 * up,) * 3
        for fist, k in fists:
            fist.location = (k * (0.80 - 0.10 * up - 0.42 * down), -0.10 - 0.50 * down, 0.92 + 0.42 * up - 0.60 * down)
            fist.rotation_euler = (-1.1 * up + 0.4 * down, 0, 0)
    elif clip == "shielded":
        # arms crossed before the chest inside the turning cage
        b.location.z = 0.03 * s
        head.rotation_euler = (0.20, 0, 0)
        shield.rotation_euler = (0, 0, w / 6)  # six plates: a sixth of a turn loops
        for fist, k in fists:
            fist.location = (k * 0.27, -0.50, 0.98)
            fist.rotation_euler = (0, k * 0.55, -k * 0.35)
    elif clip == "down":
        # the top tips over, the fists drop, the shards fall, the eye shuts
        k_ = [0.25, 0.6, 0.9, 1.0][round(t * 3)]
        spin.rotation_euler = (0, 0, 0)
        b.location = (0, 0, -0.08 * k_)
        torso.location.z = 0.70 - 0.26 * k_
        torso.rotation_euler = (0.55 * k_, 0.30 * k_, 0)
        head.rotation_euler = (0.55 * k_, 0.25 * k_, 0)
        n["core"].scale = (1, 1, 1 - 0.85 * k_)
        shards.location.z = 0.55 - 0.45 * k_
        shards.scale = (1 + 0.25 * k_, 1 + 0.25 * k_, 1 - 0.5 * k_)
        for fist, k in fists:
            fist.location = (k * (0.80 + 0.05 * k_), -0.10 - 0.30 * k_, 0.92 - 0.76 * k_)
            fist.rotation_euler = (0.35 * k_, k * 0.5 * k_, 0)


# ---------------------------------------------------------------- the arena's pieces
def final_plate(lit):
    """A round floor plate of one tile with a seven-pointed star."""
    ground()
    rng = random.Random(4)
    cone(0.46, 0.45, 0.035, (0, 0, -0.012), (0.05, 0.045, 0.07), seg=40)
    for k in range(12):
        a = k * math.pi / 6
        block((0.19, 0.085, 0.05), (0.40 * math.cos(a), 0.40 * math.sin(a), 0.005), hue(rng, (0.24, 0.21, 0.28), 0.9, 1.1),
              k, r=0.015, rot=(0, 0, a + math.pi / 2))
    glow = dict(emit=1.6) if lit else dict(metal=0.4, rough=0.5)
    color = (1.0, 0.72, 0.16) if lit else (0.10, 0.085, 0.06)
    points = [Vector((0.31 * math.cos(2 * math.pi * k / 7 - math.pi / 2), 0.31 * math.sin(2 * math.pi * k / 7 - math.pi / 2), 0.03))
              for k in range(7)]
    for k in range(7):
        rod(points[k], points[(k + 3) % 7], 0.016, color, seg=6, **glow)
    for p in points:
        ball(0.038, p, color, scale=(1, 1, 0.5), **glow)
    ball(0.085, (0, 0, 0.02), (1.0, 0.95, 0.75) if lit else (0.07, 0.06, 0.08), scale=(1, 1, 0.45), **(dict(emit=1.5) if lit else {}))


def final_brazier(lit):
    """A six-sided stone font on a gilt foot; lit, a tall violet-white flame."""
    ground()
    rng = random.Random(8)
    cone(0.22, 0.17, 0.09, (0, 0, 0), (0.17, 0.14, 0.22), seg=6)
    cone(0.09, 0.075, 0.36, (0, 0, 0.08), (0.11, 0.09, 0.17), seg=6)
    ring((0, 0, 0.12), 0.095, 0.022, GILD, rot=(0, 0, 0))
    cone(0.10, 0.25, 0.17, (0, 0, 0.42), (0.19, 0.15, 0.26), seg=6)
    ring((0, 0, 0.59), 0.235, 0.028, GILD, rot=(0, 0, 0))
    for _ in range(18):
        a, d = rng.uniform(0, 6.3), 0.17 * math.sqrt(rng.random())
        ball(rng.uniform(0.035, 0.05), (d * math.cos(a), d * math.sin(a), 0.59), (0.055, 0.045, 0.065))
    if lit:
        for x, y, high, r, color in ((0, 0, 0.50, 0.14, (0.55, 0.20, 1.0)), (-0.09, -0.03, 0.30, 0.08, (0.75, 0.30, 1.0)),
                                     (0.09, -0.02, 0.34, 0.08, (0.65, 0.25, 1.0)), (0.01, -0.09, 0.28, 0.075, (0.95, 0.80, 1.0))):
            rod((x, y, 0.60), (x * 0.3, y, 0.60 + high), r, color, seg=12, r2=0.003, emit=1.25)
            ball(r, (x, y, 0.62), color, scale=(1, 1, 0.8), emit=1.25)


def render_entry(entry, out, only):
    if entry["id"] == "finalboss":
        figure(entry, out, only, finalboss, pose_finalboss, loops=("idle", "walk", "shielded"))
        return
    pictures([("finalPlateUnlit", lambda: final_plate(False)), ("finalPlateLit", lambda: final_plate(True)),
              ("finalBrazierUnlit", lambda: final_brazier(False)), ("finalBrazierLit", lambda: final_brazier(True))],
             out, only)
