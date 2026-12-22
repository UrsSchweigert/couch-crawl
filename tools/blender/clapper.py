"""Old Clapper, the boss of the crypt: a walking bell of verdigris bronze with a face in a dark
arch, its clapper swinging between two iron boots, and a small bell on a chain in each hand."""
include("redress.py")

VERDIGRIS = painted("verdigris", 13, None, 0.6, 1.35, 1.8, 0.45, 0.45, 0.8, RIM)
BRONZE = painted("bronze", 18, None, 0.7, 1.25, 1.7, 0.45, 0.5, 0.5, RIM)
IRON_ = painted("iron", 26, None, 0.65, 1.3, 1.8, 0.4, 0.3, 0.6, RIM)
BELL, BELL_DARK, GOLD = (0.035, 0.30, 0.30), (0.015, 0.11, 0.15), (0.50, 0.40, 0.16)
METAL_, SOUL = (0.10, 0.11, 0.18), (0.62, 0.20, 1.0)
PROFILE = [(0.36, 0.60), (0.40, 0.62), (0.47, 0.55), (0.60, 0.46), (0.82, 0.40), (1.08, 0.385), (1.28, 0.36),
           (1.41, 0.27), (1.48, 0.15), (1.50, 0.05)]


def band(z, r, thick, color, material):
    return dress(ring((0, 0, z), r, thick, color, rot=(0, 0, 0)), material, color)


def small_bell(at, color):
    x, y, z = at
    return [loft([(z - 0.17, x, y, 0.135, 0.135), (z - 0.11, x, y, 0.10, 0.10), (z - 0.02, x, y, 0.08, 0.08),
                  (z + 0.02, x, y, 0.035, 0.035)], color, BRONZE, seed=5),
            orb(0.04, (x, y, z - 0.19), METAL_, IRON_)]


def clapper(root):
    n = {}
    b = n["body"] = empty((0, 0, 0), root)
    put(b, loft([(z, 0, 0, r, r) for z, r in PROFILE], BELL, VERDIGRIS, seg=40, seed=3, dent=0.012))
    put(b, loft([(0.37, 0, 0, 0.55, 0.55), (0.50, 0, 0, 0.40, 0.40)], BELL_DARK, IRON_, caps=False))
    for z, r, thick in ((0.375, 0.61, 0.04), (0.50, 0.535, 0.022), (1.14, 0.385, 0.028), (1.33, 0.335, 0.018)):
        put(b, band(z, r, thick, GOLD, BRONZE))
    # The yoke it hung from.
    put(b, slab((0.62, 0.16, 0.14), (0, 0, 1.58), METAL_, IRON_, 4, r=0.05, chip=0.03),
        band(1.52, 0.13, 0.045, METAL_, IRON_))
    for k in (-1, 1):
        put(b, orb(0.09, (k * 0.33, 0, 1.58), GOLD, BRONZE))
    # The face: a dark arch with a brow and glowing eyes.
    put(b, orb(0.24, (0, -0.335, 0.82), BLACK, DULL, (1.05, 0.42, 1.0)))
    for k in (-1, 1):
        eye_at = (k * 0.105, -0.445, 0.86)
        put(b, ball(0.062, eye_at, SOUL, scale=(1, 0.6, 0.8), emit=2.2))
        put(b, slab((0.24, 0.08, 0.07), (k * 0.125, -0.455, 0.98), GOLD, BRONZE, 7 + k, (0, k * -0.34, 0), r=0.025))
    for x in (-0.09, -0.03, 0.03, 0.09):
        put(b, spike((x, -0.425, 0.70), (x, -0.45, 0.77), 0.026, PALE, HORN))
    # A crack that glows.
    for a, c in (((0.24, -0.34, 1.20), (0.30, -0.30, 1.04)), ((0.30, -0.30, 1.04), (0.24, -0.36, 0.98)),
                 ((0.24, -0.36, 0.98), (0.31, -0.33, 0.83))):
        put(b, rod(a, c, 0.018, SOUL, seg=6, emit=1.2))
    tongue = n["tongue"] = empty((0, 0, 0.62), b)
    put(tongue, spike((0, 0, 0), (0, -0.05, -0.38), 0.045, METAL_, IRON_, tip=0.055),
        orb(0.13, (0, -0.06, -0.42), METAL_, IRON_, (1, 1, 1.15)))
    for s, k in (("l", 1), ("r", -1)):
        arm = n["arm." + s] = empty((k * 0.40, -0.02, 0.98), b)
        put(arm, orb(0.10, (0, 0, 0), METAL_, IRON_),
            spike((0, 0, 0), (k * 0.20, -0.06, -0.20), 0.065, METAL_, IRON_, tip=0.055),
            orb(0.085, (k * 0.22, -0.07, -0.22), BELL_DARK, VERDIGRIS))
        for i in range(2):
            put(arm, band(-0.30 - 0.07 * i, 0.028, 0.012, METAL_, IRON_))
            arm.children[-1].location = (k * 0.23, -0.08, -0.29 - 0.07 * i)
            arm.children[-1].rotation_euler = (math.pi / 2, 0, i * math.pi / 2)
        put(arm, *small_bell((k * 0.23, -0.08, -0.43), GOLD))
        leg = n["leg." + s] = empty((k * 0.26, 0, 0.40), root)
        put(leg, spike((0, 0, 0.02), (0, 0, -0.28), 0.075, METAL_, IRON_, tip=0.085),
            slab((0.26, 0.38, 0.14), (0, -0.07, -0.32), METAL_, IRON_, 12 + k, r=0.06, chip=0.03),
            band(-0.24, 0.10, 0.03, GOLD, BRONZE))
        leg.children[-1].location = (0, 0, -0.22)
    return n


def pose_clapper(n, clip, t):
    b, tongue = n["body"], n["tongue"]
    w = 2 * math.pi * t
    s, c = math.sin(w), math.cos(w)
    b.location, b.scale, b.rotation_euler = (0, 0, 0), (1, 1, 1), (0, 0, 0)
    tongue.rotation_euler = (0, 0, 0)
    for side, k in (("l", 1), ("r", -1)):
        n["arm." + side].rotation_euler = (0, 0, 0)
        n["leg." + side].location = (k * 0.26, 0, 0.40)
    if clip == "walk":
        b.location.z = 0.05 * abs(s)
        b.rotation_euler = (0.03, 0.12 * s, 0.06 * c)
        tongue.rotation_euler = (0, -0.55 * math.sin(w - 0.8), 0)
        for k, side in ((1, "l"), (-1, "r")):
            n["leg." + side].location = (k * 0.26, -k * 0.13 * c, 0.40 + max(0, k * s) * 0.11)
            n["arm." + side].rotation_euler = (-k * 0.35 * c, 0, 0)
    elif clip == "attack":
        # 0 to 2 leans far over with the bells raised, 3 the toll, 4 and 5 rings out
        lean, arms, swing, drop = [(0.14, 0.9, -0.3, 0), (0.24, 1.7, -0.6, 0), (0.30, 1.9, -0.8, -0.04),
                                   (-0.26, 0.5, 0.95, 0.06), (0.14, 0.3, -0.55, 0.02), (-0.05, 0.1, 0.25, 0)][round(t * 5)]
        b.rotation_euler = (0, lean, 0)
        b.location.z = -drop
        b.scale = (1 + drop, 1 + drop, 1 - drop)
        tongue.rotation_euler = (0, swing, 0)
        for side, k in (("l", 1), ("r", -1)):
            n["arm." + side].rotation_euler = (0, -k * arms, 0)
    elif clip == "die":
        # the boots give way and the bell tips over and settles
        k = [0.2, 0.5, 0.85, 1.0][round(t * 3)]
        b.location = (-0.06 * k, 0, -0.22 * k)
        b.rotation_euler = (-0.15 * k, 0.60 * k, 0)
        tongue.rotation_euler = (0, -0.9 * k, 0)
        for side, sign in (("l", 1), ("r", -1)):
            n["arm." + side].rotation_euler = (0, -sign * 0.7 * k, 0)
            n["leg." + side].location = (sign * (0.26 + 0.14 * k), -0.10 * k, 0.40 - 0.05 * k)


def render_entry(entry, out, only):
    figure(entry, out, only, clapper, pose_clapper)
