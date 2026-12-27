"""The crypt's first three fiends, original designs, moved by formulas. The crypt is warm brown
stone and the heroes are steel: the fiends are the cold, wet colours of neither, with a pale rim
and eyes that glow. They are meant to look mean, never cute (owner, 2026-12-27): narrow eyes that slant
under a scowl, uneven fangs, claws, deep shade in every hollow. icehouse.py and mossworks.py build theirs on
them; site.py puts them into the website's scenes.

- Mudling: a round clod of teal bog clay with slates on its back, heavy fists, amber eyes. Small
  and wide; it waddles and slams.
- Puffcap: a tall pale stalk under a crooked violet bell with a ragged rim and lime spore pods.
  It swells and spits.
- Boulderback: a broad four-legged brute under a shell of indigo rock with cyan crystals, a bone
  brow with two horns. It lowers its head and charges."""

RIM = (0.75, 0.95, 1.0)
CLAY = painted("clay", 16, None, 0.6, 1.3, 1.7, 0.4, 0.14, 0.75, RIM)
ROCK = painted("rock", 11, None, 0.65, 1.3, 2.0, 0.35, 0.0, 0.8, RIM)
FLESH = painted("flesh", 20, (1, 1, 0.3), 0.8, 1.15, 1.4, 0.55, 0.1, 0.6, RIM)
CAP = painted("cap", 24, None, 0.8, 1.2, 1.5, 0.45, 0.35, 0.7, (1.0, 0.82, 1.0))
HORN = painted("horn", 30, (1, 1, 0.2), 0.8, 1.2, 1.6, 0.45, 0.2, 0.3)
DULL = painted("dull", 22, None, 0.65, 1.25, 1.5, 0.45)
# The hides of the fiends themselves: harsher than CLAY and FLESH, which props of other scripts use too.
GRIM = painted("grim", 13, None, 0.42, 1.25, 1.9, 0.26, 0.0, 0.75, RIM)
GNARLED = painted("gnarled", 18, (1, 1, 0.22), 0.45, 1.2, 1.7, 0.28, 0.0, 0.6, RIM)

TEAL, TEAL_DARK, SLATE = (0.015, 0.27, 0.22), (0.010, 0.14, 0.125), (0.09, 0.17, 0.20)
VIOLET, STALK = (0.42, 0.035, 0.46), (0.60, 0.48, 0.42)
INDIGO, INDIGO_DARK, CYAN = (0.075, 0.085, 0.36), (0.035, 0.035, 0.15), (0.06, 0.75, 0.80)
AMBER, BLACK, PALE = (1.0, 0.50, 0.03), (0.02, 0.015, 0.02), (0.80, 0.72, 0.52)


def put(parent, *made):
    for o in made:
        o.parent = parent
    return made[0]


def eye(parent, at, r, color=AMBER, glow=1.8, slant=0.42):
    """A narrow eye in a deep socket, its inner corner low."""
    x, y, z = at
    socket = orb(r * 1.5, (x, y + r * 0.55, z), BLACK, DULL, (1.08, 0.6, 0.80))
    slit = ball(r, (x, y - r * 0.05, z - r * 0.08), color, scale=(1.12, 0.65, 0.56), emit=glow)
    for o in (socket, slit):
        o.rotation_euler = (0, -math.copysign(slant, x), 0)
    put(parent, socket, slit)


def scowl(parent, at, wide, lift, color, material, thick=0.09, deep=0.11, seed=3, bow=0.22):
    """Two heavy brows that meet low at `at` and rise by `lift` to the sides; `bow` turns
    their ends back round the head."""
    x, y, z = at
    for k in (-1, 1):
        put(parent, slab((math.hypot(wide, lift) * 1.12, deep, thick), (x + k * wide * 0.5, y - 0.02 + wide * 0.9 * bow, z + lift * 0.5),
                         color, material, seed + k, (0.35, -k * math.atan2(lift, wide), k * bow), r=thick * 0.4, chip=0.035))


def fangs(parent, y, teeth, color=PALE):
    """Uneven teeth along a round jaw: (x, z of the root, how far up or down, thickness, lean to the side)."""
    for i, (x, z, long, thick, lean) in enumerate(teeth):
        put(parent, spike((x, y + 1.2 * x * x, z), (x + lean, y + 1.2 * x * x - 0.02, z + long), thick, color, HORN, i, seg=7))


def claws(parent, at, out, spread, long, thick, color=PALE, count=3):
    """Hooked claws side by side at the end of a fist or foot, pointing along `out`."""
    out = Vector(out).normalized() * long
    for i in range(count):
        x = (i - (count - 1) / 2) * spread
        root_ = Vector(at) + Vector((x, 0, 0))
        mid = root_ + out * 0.6
        put(parent, spike(root_, mid, thick, color, HORN, i, tip=thick * 0.7, seg=7),
            spike(mid, mid + out * 0.5 + Vector((0, 0, -long * 0.3)), thick * 0.72, color, HORN, i, tip=0.003, seg=7))


# ---------------------------------------------------------------- Mudling
def mudling(root):
    n = {}
    b = n["body"] = empty((0, 0, 0.20), root)
    put(b, orb(0.34, (0, 0.02, 0.22), TEAL, GRIM, (1.05, 0.92, 0.86), 2, 0.07))
    r = random.Random(4)
    for i in range(15):  # slates on the back and crown, overlapping like roof tiles
        row, col = divmod(i, 5)
        a = math.radians(90 + (col - 2) * 34 + (row % 2) * 15)
        e = math.radians(8 + row * 27)
        way_ = Vector((math.cos(a) * math.cos(e), math.sin(a) * math.cos(e), math.sin(e)))
        o = slab((0.23, 0.22, 0.06), way_ * 0.335 + Vector((0, 0.03, 0.20)), jit(r, SLATE, 0.7, 1.4), ROCK, i, r=0.02, chip=0.03)
        o.rotation_euler = (way_ + Vector((0, 0, -0.35))).to_track_quat("Z", "Y").to_euler()
        put(b, o)
    scowl(b, (0, -0.31, 0.335), 0.215, 0.105, TEAL_DARK, GRIM)
    for x in (-0.115, 0.115):
        eye(b, (x, -0.325, 0.30), 0.056)
    put(b, slab((0.36, 0.14, 0.10), (0, -0.28, 0.085), TEAL_DARK, GRIM, 6, (-0.1, 0, 0), r=0.045, chip=0.03),
        slab((0.31, 0.06, 0.085), (0, -0.312, 0.175), BLACK, DULL, 6, r=0.03))
    fangs(b, -0.345, ((-0.135, 0.12, 0.125, 0.030, -0.012), (-0.075, 0.125, 0.055, 0.022, 0.010), (-0.025, 0.12, 0.085, 0.026, -0.008),
                      (0.075, 0.125, 0.050, 0.024, -0.006), (0.128, 0.12, 0.105, 0.029, 0.016),
                      (-0.100, 0.222, -0.050, 0.020, 0.0), (0.020, 0.222, -0.075, 0.024, 0.006), (0.098, 0.222, -0.045, 0.019, 0.0)))
    for x, length in ((-0.17, 0.19), (0.19, 0.14)):  # broken reeds, sharp as horns
        mid = (x * 1.35, -0.04, 0.46 + length * 0.55)
        put(b, spike((x, -0.05, 0.44), mid, 0.040, (0.30, 0.40, 0.04), DULL, tip=0.028),
            spike(mid, (x * 2.0, -0.02, 0.45 + length * 1.25), 0.028, (0.55, 0.62, 0.08), DULL, tip=0.003))
    for s, k in (("l", 1), ("r", -1)):
        arm = n["arm." + s] = empty((k * 0.31, -0.04, 0.28), b)
        fore = n["fore." + s] = empty((k * 0.10, 0, -0.17), arm)
        put(arm, spike((0, 0, 0), (k * 0.10, 0, -0.18), 0.075, TEAL, GRIM, tip=0.07, seg=12), orb(0.085, (0, 0, 0), TEAL, GRIM))
        put(fore, spike((0, 0, 0.02), (0, -0.05, -0.15), 0.075, TEAL, GRIM, tip=0.10, seg=12),
            slab((0.21, 0.22, 0.17), (0, -0.06, -0.20), TEAL_DARK, GRIM, 5 + k, r=0.06, chip=0.045))
        claws(fore, (0, -0.15, -0.225), (0, -1, -0.45), 0.066, 0.075, 0.024)
        put(arm, slab((0.19, 0.18, 0.05), (k * 0.03, 0, 0.06), SLATE, ROCK, 20 + k, (0, k * 0.5, 0), r=0.02, chip=0.03))
        leg = n["leg." + s] = empty((k * 0.15, 0, 0.17), root)
        put(leg, spike((0, 0, 0.04), (0, 0, -0.12), 0.09, TEAL, GRIM, tip=0.10, seg=12),
            slab((0.19, 0.25, 0.09), (0, -0.04, -0.125), TEAL_DARK, GRIM, 9 + k, r=0.04))
    return n


def pose_mudling(n, clip, t):
    b = n["body"]
    w = 2 * math.pi * t
    s, c = math.sin(w), math.cos(w)
    for side, k in (("l", 1), ("r", -1)):
        n["arm." + side].rotation_euler = (0, 0, 0)
        n["fore." + side].rotation_euler = (0, 0, 0)
        n["leg." + side].rotation_euler = (0, 0, 0)
        n["leg." + side].location = (k * 0.15, 0, 0.17)
    b.location = (0, 0, 0.20)
    b.scale = (1, 1, 1)
    b.rotation_euler = (0, 0, 0)
    if clip == "walk":
        b.location.z = 0.20 + 0.035 * abs(s)
        b.rotation_euler = (0.10, 0.13 * s, 0.12 * c)
        b.scale = (1 + 0.03 * abs(c), 1 + 0.03 * abs(c), 1 - 0.05 * abs(c))
        for k, side in ((1, "l"), (-1, "r")):
            n["leg." + side].rotation_euler.x = k * 0.6 * c
            n["leg." + side].location.z = 0.17 + max(0, k * s) * 0.07
            n["arm." + side].rotation_euler.x = -k * 0.55 * c
            n["fore." + side].rotation_euler.x = -0.25
    elif clip == "attack":
        # 0 to 3 gather and hold, 4 and 5 the slam, 6 and 7 settle
        a, h = [(0.4, 0), (0.8, 0), (1, 0), (1.08, 0), (0, 1), (0, 0.9), (0, 0.55), (0, 0.2)][round(t * 7)]
        b.rotation_euler = (-0.38 * a + 0.55 * h, 0, 0)
        b.scale = (1 - 0.06 * a + 0.12 * h, 1 - 0.06 * a + 0.12 * h, 1 + 0.14 * a - 0.18 * h)
        b.location.z = 0.20 + 0.07 * a - 0.04 * h
        for side in "lr":
            n["arm." + side].rotation_euler.x = -2.7 * a - 1.0 * h
            n["fore." + side].rotation_euler.x = -0.5 * a - 0.2 * h
    elif clip == "die":
        # slumps into a puddle of clay
        k = [0.15, 0.45, 0.75, 1.0][round(t * 3)]
        b.scale = (1 + 0.45 * k, 1 + 0.45 * k, 1 - 0.72 * k)
        b.location.z = 0.20 - 0.17 * k
        b.rotation_euler = (-0.15 * k, 0.2 * k, 0)
        for side, sign in (("l", 1), ("r", -1)):
            n["arm." + side].rotation_euler.y = -sign * 1.3 * k
            n["leg." + side].location.z = 0.17 - 0.07 * k


# ---------------------------------------------------------------- Puffcap
def puffcap(root):
    n = {}
    b = n["body"] = empty((0, 0, 0.10), root)
    put(b, loft([(0.02, 0, 0, 0.17, 0.16), (0.14, 0, 0, 0.21, 0.20), (0.34, 0, 0, 0.15, 0.145),
                 (0.50, 0, 0.01, 0.125, 0.12), (0.64, 0, 0.01, 0.14, 0.135)], STALK, GNARLED, seed=4, dent=0.03))
    for i in range(9):  # sinews up the stalk, none over the face
        a = math.radians(-35 + i * 31)
        put(b, spike((0.205 * math.cos(a), 0.195 * math.sin(a), 0.05), (0.120 * math.cos(a), 0.115 * math.sin(a), 0.52), 0.032,
                     (0.36, 0.27, 0.25), GNARLED, i, tip=0.018))
    scowl(b, (0, -0.175, 0.425), 0.125, 0.065, (0.36, 0.27, 0.25), GNARLED, 0.060, 0.09)
    for x in (-0.07, 0.07):
        eye(b, (x, -0.180, 0.395), 0.042, (0.75, 1.0, 0.1))
    mouth = n["mouth"] = empty((0, -0.165, 0.27), b)
    # A round maw, teeth all round it.
    put(mouth, orb(0.092, (0, 0.01, -0.01), BLACK, DULL, (1.1, 0.6, 0.90)),
        dress(ring((0, -0.02, -0.01), 0.092, 0.018, STALK, stretch=0.85), GNARLED, (0.26, 0.10, 0.15)))
    for i in range(10):
        a = math.radians(18 + i * 36)
        long = (0.055, 0.032, 0.046, 0.062, 0.030)[i * 3 % 5]
        rim_ = Vector((0.094 * math.cos(a), -0.035, -0.01 + 0.080 * math.sin(a)))
        put(mouth, spike(rim_, rim_ - Vector((math.cos(a), 0.25, math.sin(a))) * long, 0.019, PALE, HORN, i, seg=6))
    head = n["head"] = empty((0, 0.01, 0.60), b)
    cap = n["cap"] = empty((0, 0, 0), head)
    # A crooked bell, its tip flopped to one side, with a ragged rim and pods full of spores.
    put(cap, loft([(0.00, 0, 0, 0.20, 0.20), (0.01, 0, 0, 0.37, 0.36), (0.10, 0.0, 0.0, 0.35, 0.34),
                   (0.24, 0.02, 0.02, 0.23, 0.23), (0.37, 0.06, 0.04, 0.13, 0.13), (0.46, 0.12, 0.06, 0.07, 0.07),
                   (0.49, 0.20, 0.07, 0.035, 0.035)], VIOLET, CAP, seed=2, dent=0.02))
    put(cap, loft([(-0.035, 0, 0, 0.17, 0.17), (0.012, 0, 0, 0.35, 0.34)], (0.14, 0.015, 0.17), CAP, caps=False))
    r = random.Random(21)
    for i in range(11):
        a = i * 2 * math.pi / 11 + r.uniform(-0.1, 0.1)
        at = Vector((0.345 * math.cos(a), 0.335 * math.sin(a), 0.035))
        tip = at + Vector((0.07 * math.cos(a), 0.07 * math.sin(a), -r.uniform(0.08, 0.17)))
        put(cap, spike(at, tip, 0.06, jit(r, VIOLET, 0.45, 0.9), CAP, i, tip=0.003))
    put(cap, orb(0.045, (0.215, 0.07, 0.49), (0.45, 0.85, 0.06), FLESH))
    for at, size in (((0.0, -0.29, 0.14), 0.072), ((0.27, -0.16, 0.12), 0.055), ((-0.25, -0.15, 0.17), 0.062),
                     ((-0.10, 0.02, 0.33), 0.06), ((-0.20, 0.23, 0.14), 0.07), ((0.16, 0.24, 0.17), 0.055)):
        put(cap, ball(size, at, (0.40, 0.80, 0.05), scale=(1, 1, 0.85), emit=0.25),
            dress(ring((at[0], at[1], at[2] - size * 0.15), size, size * 0.28, VIOLET, rot=(0, 0, 0)), CAP, (0.20, 0.02, 0.24)))
    for s, k in (("l", 1), ("r", -1)):
        leg = n["leg." + s] = empty((k * 0.11, 0, 0.10), root)
        put(leg, orb(0.10, (0, -0.03, -0.035), (0.33, 0.25, 0.23), GNARLED, (0.95, 1.25, 0.65)))
        claws(leg, (0, -0.125, -0.06), (0, -1, -0.3), 0.05, 0.06, 0.020, (0.30, 0.20, 0.17))
        arm = n["arm." + s] = empty((k * 0.16, -0.01, 0.30), b)
        put(arm, spike((0, 0, 0), (k * 0.14, -0.05, -0.10), 0.04, STALK, GNARLED, tip=0.03),
            orb(0.042, (k * 0.15, -0.055, -0.11), STALK, GNARLED))
        claws(arm, (k * 0.155, -0.075, -0.125), (k * 0.35, -0.7, -0.75), 0.034, 0.085, 0.017, (0.30, 0.20, 0.17))
    puff = n["puff"] = empty((0, -0.3, 0.42), root)
    r = random.Random(8)
    for _ in range(11):
        at = (r.uniform(-0.13, 0.13), r.uniform(-0.12, 0.06), r.uniform(-0.09, 0.14))
        put(puff, ball(r.uniform(0.028, 0.062), at, (0.62, 0.90, 0.16), emit=0.5))
    return n


def pose_puffcap(n, clip, t):
    b, cap, head, mouth, puff = n["body"], n["cap"], n["head"], n["mouth"], n["puff"]
    w = 2 * math.pi * t
    s, c = math.sin(w), math.cos(w)
    b.location = (0, 0, 0.10)
    b.scale = (1, 1, 1)
    b.rotation_euler = (0, 0, 0)
    head.location = (0, 0.01, 0.60)
    head.rotation_euler = (0, 0, 0)
    cap.scale = (1, 1, 1)
    mouth.scale = (1, 1, 1)
    for side, k in (("l", 1), ("r", -1)):
        n["leg." + side].location = (k * 0.11, 0, 0.10)
        n["arm." + side].rotation_euler = (0, 0, 0)
    spread = 0.0
    if clip == "walk":
        b.location.z = 0.10 + 0.04 * abs(s)
        b.rotation_euler = (0.06, 0.12 * s, 0)
        head.rotation_euler = (0.04 * c, -0.10 * math.sin(w - 0.9), 0)
        for k, side in ((1, "l"), (-1, "r")):
            n["leg." + side].location = (k * 0.11, -k * 0.09 * c, 0.10 + max(0, k * s) * 0.08)
            n["arm." + side].rotation_euler = (-k * 0.5 * c, 0, 0)
    elif clip == "attack":
        # 0 to 3 swells and leans back, 4 and 5 spits, 6 and 7 settles
        a, h = [(0.35, 0), (0.7, 0), (1, 0), (1.1, 0), (0, 1), (0, 0.8), (0, 0.4), (0, 0.12)][round(t * 7)]
        cap.scale = (1 + 0.30 * a - 0.10 * h, 1 + 0.30 * a - 0.10 * h, 1 + 0.45 * a - 0.30 * h)
        b.rotation_euler = (-0.25 * a + 0.35 * h, 0, 0)
        b.scale = (1 + 0.12 * a - 0.05 * h, 1 + 0.12 * a - 0.05 * h, 1 - 0.06 * a + 0.05 * h)
        head.rotation_euler = (-0.2 * a + 0.25 * h, 0, 0)
        mouth.scale = (1 + 0.8 * h - 0.3 * a,) * 3
        for k, side in ((1, "l"), (-1, "r")):
            n["arm." + side].rotation_euler = (0, -k * (1.2 * a + 0.4 * h), 0)
        spread = h
    elif clip == "die":
        # deflates, and the cap comes down over the rest
        k = [0.15, 0.45, 0.75, 1.0][round(t * 3)]
        b.scale = (1 + 0.3 * k, 1 + 0.3 * k, 1 - 0.75 * k)
        b.location.z = 0.10 - 0.07 * k
        head.rotation_euler = (0.5 * k, 0.25 * k, 0)
        cap.scale = (1 + 0.12 * k, 1 + 0.12 * k, 1 - 0.45 * k)
    for o in puff.children:
        o.hide_render = spread == 0
    puff.location = (0, -0.34 - 0.20 * (1 - spread), 0.44)
    puff.scale = (0.5 + 0.8 * spread,) * 3


# ---------------------------------------------------------------- Boulderback
LEGS = [("front", "l", 1, -0.26, 0), ("front", "r", -1, -0.26, math.pi),
        ("back", "l", 1, 0.34, math.pi), ("back", "r", -1, 0.34, 0)]


def boulderback(root):
    n = {}
    b = n["body"] = empty((0, 0, 0.34), root)
    put(b, orb(0.40, (0, 0.03, 0.03), INDIGO_DARK, GRIM, (1.02, 1.15, 0.78), 5, 0.03))
    r = random.Random(12)
    for i in range(26):  # the shell: rocks over the back, biggest at the hump
        a = i * 2.39996
        k = math.sqrt((i + 0.5) / 26)
        at = Vector((0.40 * k * math.cos(a), 0.06 + 0.44 * k * math.sin(a), 0.40 * math.sqrt(max(0, 1 - k * k * 0.8))))
        size = 0.25 - 0.08 * k + r.uniform(-0.02, 0.03)
        o = slab((size, size, size * 0.7), at, jit(r, INDIGO, 0.75, 1.35), ROCK, i, r=size * 0.22, chip=0.05)
        o.rotation_euler = Vector((at.x * 1.3, at.y - 0.06, 0.35)).to_track_quat("Z", "Y").to_euler()
        put(b, o)
    for base, lean, long in (((0.05, 0.02, 0.44), (0.05, 0.1, 1), 0.30), ((-0.12, 0.14, 0.40), (-0.45, 0.3, 1), 0.22),
                             ((0.20, 0.20, 0.36), (0.5, 0.45, 0.9), 0.19), ((-0.05, 0.32, 0.31), (-0.1, 0.8, 0.7), 0.17),
                             ((0.17, -0.07, 0.38), (0.55, -0.2, 0.8), 0.15)):
        tip = Vector(base) + Vector(lean).normalized() * long
        put(b, rod(base, tip, 0.062, CYAN, seg=6, r2=0.004, emit=0.55, rough=0.3))
    head = n["head"] = empty((0, -0.40, 0.02), b)
    put(head, orb(0.20, (0, -0.07, 0.0), INDIGO_DARK, GRIM, (1.1, 1.0, 0.85), 9, 0.03),
        slab((0.32, 0.18, 0.09), (0, -0.21, -0.135), INDIGO, ROCK, 5, r=0.035, chip=0.04),
        slab((0.27, 0.06, 0.07), (0, -0.262, -0.070), BLACK, DULL, 6, r=0.025),
        spike((0, -0.26, 0.10), (0, -0.40, 0.19), 0.055, PALE, HORN))
    scowl(head, (0, -0.225, 0.080), 0.225, 0.085, PALE, HORN, 0.120, 0.17, 4)
    fangs(head, -0.305, ((-0.055, -0.095, 0.060, 0.022, 0.006), (0.010, -0.095, 0.045, 0.020, -0.004), (0.062, -0.095, 0.070, 0.023, 0.008),
                         (-0.028, -0.038, -0.045, 0.018, 0.0), (0.038, -0.038, -0.038, 0.017, 0.0)))
    for k in (-1, 1):
        put(head, spike((k * 0.19, -0.19, 0.12), (k * 0.36, -0.28, 0.17), 0.072, PALE, HORN, tip=0.045),
            spike((k * 0.35, -0.27, 0.165), (k * 0.45, -0.38, 0.34), 0.048, PALE, HORN),
            spike((k * 0.115, -0.28, -0.11), (k * 0.165, -0.35, 0.01 + k * 0.012), 0.036, PALE, HORN))
        eye(head, (k * 0.105, -0.280, 0.025), 0.046, (0.1, 1.0, 1.0), 2.2)
    for s, k in (("l", 1), ("r", -1)):
        for part, y, thick in (("front", -0.26, 0.13), ("back", 0.34, 0.10)):
            leg = n[part + "." + s] = empty((k * 0.34, y, 0.30), root)
            put(leg, spike((0, 0, 0.04), (k * 0.05, 0, -0.19), thick * 0.85, INDIGO_DARK, GRIM, tip=thick * 0.8, seg=12),
                slab((thick * 1.9, thick * 2.0, 0.13), (k * 0.06, -0.03, -0.24), INDIGO, ROCK, 30 + k, r=0.05, chip=0.03),
                slab((thick * 1.6, thick * 1.5, 0.12), (k * 0.04, 0, 0.05), INDIGO, ROCK, 33 + k, r=0.05, chip=0.04))
            for x in (-0.075, 0.0, 0.075):
                put(leg, spike((k * 0.06 + x, -0.03 - thick * 0.9, -0.26), (k * 0.06 + x * 1.15, -0.13 - thick, -0.30), 0.032, PALE, HORN))
    return n


def pose_boulderback(n, clip, t):
    b, head = n["body"], n["head"]
    w = 2 * math.pi * t
    s, c = math.sin(w), math.cos(w)
    b.location = (0, 0, 0.34)
    b.scale = (1, 1, 1)
    b.rotation_euler = (0, 0, 0)
    head.location = (0, -0.40, 0.02)
    head.rotation_euler = (0, 0, 0)
    for part, side, k, y, _ in LEGS:
        n[f"{part}.{side}"].location = (k * 0.34, y, 0.30)
        n[f"{part}.{side}"].rotation_euler = (0, 0, 0)
    if clip == "walk":
        b.location.z = 0.34 + 0.03 * abs(s)
        b.rotation_euler = (0.04 * math.sin(2 * w), 0.07 * s, 0.03 * c)
        head.rotation_euler = (0.08 * math.sin(2 * w + 1), 0, -0.08 * c)
        for part, side, _, _, phase in LEGS:
            leg = n[f"{part}.{side}"]
            leg.rotation_euler.x = 0.45 * math.cos(w + phase)
            leg.location.z = 0.30 + max(0, math.sin(w + phase)) * 0.09
    elif clip == "attack":
        # 0 to 3 lowers its head, rump up, and paws; 4 and 5 skid to a halt; 6 and 7 dazed
        frame = round(t * 7)
        a, h, paw = [(0.4, 0, 0), (0.8, 0, 0.6), (1, 0, -0.5), (1, 0, 0.8), (0, 1, 0), (0, 0.7, 0), (0, 0.25, 0),
                     (0, 0.25, 0)][frame]
        dazed = frame - 6.5 if frame >= 6 else 0
        b.rotation_euler = (0.30 * a - 0.22 * h, dazed * 0.20, 0)
        b.location.z = 0.34 - 0.05 * a
        b.location.y = 0.10 * a - 0.08 * h
        head.rotation_euler = (0.28 * a - 0.35 * h + abs(dazed) * 0.5, 0, dazed * 0.45)
        for part, side, _, _, _ in LEGS:
            leg = n[f"{part}.{side}"]
            if part == "front":
                leg.rotation_euler.x = 0.55 * h - 0.25 * a
                if side == "r":
                    leg.rotation_euler.x += paw * 0.8
                    leg.location.z = 0.30 + max(0, paw) * 0.10
            else:
                leg.rotation_euler.x = -0.35 * h
    elif clip == "charge":
        # head down, at a gallop
        b.location.z = 0.34 + 0.07 * abs(s) - 0.05
        b.location.y = -0.04
        b.rotation_euler = (0.20 + 0.10 * c, 0, 0)
        head.rotation_euler = (0.30, 0, 0)
        for part, side, _, _, _ in LEGS:
            leg = n[f"{part}.{side}"]
            leg.rotation_euler.x = (0.8 if part == "front" else -0.8) * c + (0.12 if side == "l" else -0.12)
            leg.location.z = 0.30 + max(0, s if part == "front" else -s) * 0.13
    elif clip == "die":
        # its legs give way and the shell settles on the floor
        k = [0.2, 0.55, 0.85, 1.0][round(t * 3)]
        b.location.z = 0.34 - 0.22 * k
        b.scale = (1 + 0.15 * k, 1 + 0.15 * k, 1 - 0.40 * k)
        b.rotation_euler = (0, 0.22 * k, 0)
        head.rotation_euler = (0.55 * k, 0, 0.3 * k)
        head.location.z = 0.02 - 0.03 * k
        for part, side, sign, _, _ in LEGS:
            leg = n[f"{part}.{side}"]
            leg.location.z = 0.30 - 0.17 * k
            leg.rotation_euler.y = -sign * 0.7 * k


FIENDS = {"mudling": (mudling, pose_mudling), "puffcap": (puffcap, pose_puffcap),
          "boulderback": (boulderback, pose_boulderback)}


def render_entry(entry, out, only):
    make, pose_ = FIENDS[entry["id"]]
    turner = empty()
    turner.scale = (entry["scale"],) * 3
    root = empty((0, 0, 0), turner)
    model = make(root)
    for clip, count in entry["animations"].items():
        for i in range(count):
            pose_(model, clip, i / (count if clip in ("walk", "charge") else count - 1))
            for d_ in range(entry["directions"]):
                name = f"{entry['id']}_{clip}_{d_}_{i:02d}"
                if only and not only.fullmatch(name):
                    continue
                turner.rotation_euler = (0, 0, math.radians(45 + 45 * d_))
                colour_shot(os.path.join(out, name + ".png"), entry["samples"])
                normal_shot(os.path.join(out, name + "_n.png"), 8)
