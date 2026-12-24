"""The people of the village and the host's ghost, sculpted with the heroes' bodies (sculpt.py) and dressed
in what they stand up in. Each villager stands before a hut and breathes: `<name><frame>`, one direction.
The ghost has no legs, only a tail that sways, in eight directions: `ghost_<direction>_<frame>`; the game
makes it see-through and lets it float. Part of village.py."""
include("heroes.py")

FRAMES = 4
GHOST_TURNS = 8
WHITE_HAIR, GREY_HAIR, RED_HAIR, BLACK_HAIR = (0.60, 0.58, 0.54), (0.28, 0.265, 0.25), (0.33, 0.11, 0.03), (0.022, 0.018, 0.016)
SKIN_PALE, SKIN_WARM, SKIN_DARK, SKIN_DEEP = (0.60, 0.36, 0.26), (0.50, 0.285, 0.19), (0.30, 0.155, 0.095), (0.17, 0.085, 0.05)
SHIRT, WINE, FOREST, NAVY = (0.52, 0.47, 0.38), (0.26, 0.045, 0.05), (0.09, 0.16, 0.075), (0.06, 0.10, 0.19)
EARTH, RUSSET, MUSTARD = (0.17, 0.10, 0.06), (0.36, 0.14, 0.055), (0.46, 0.29, 0.07)


# ---------------------------------------------------------------- clothes
def top(f, b, color, skin, sleeve=0.545, belly=0.0, material=None):
    """Shirt or coat to the hips, sleeves as far down the arm as `sleeve`, and hands."""
    def field(p):
        q = in_arm(p, b)
        a = arms(p, b) - 0.013 - crease(q[0], np.arctan2(q[1], q[2]), 0.007, 80) * (0.3 + bump(q[0] - UPPER_ARM, 0.09))
        d = torso(p, b) - 0.013
        if belly:
            d = join(d, ell(p, (0, -0.045, 1.07), (0.155 + belly * 0.3, 0.12 + belly, 0.16)), 0.05)
        return cut(join(d, a, 0.03), np.maximum(q[0] - sleeve, p[2] - 1.445), 0.004)
    f.sculpt(field, (0, -0.32, 0.88), (0.68, 0.20, 1.47), color, material or WEAVE, voxel=0.0075)
    f.sculpt(lambda p: np.maximum(arms(p, b), sleeve - 0.03 - in_arm(p, b)[0]), (0.25, -0.10, 0.80), (0.72, 0.10, 1.35), skin, FLESH, voxel=0.006)
    f.sculpt(lambda p: open_hand(in_arm(p, b), 1.08), (0.48, -0.11, 0.78), (0.78, 0.11, 1.12), skin, FLESH, "hand", voxel=0.0048)


def around_hips(p, high, low, wide, flare, folds, deep):
    """Distance to a skirt from `high` to `low`, in even folds."""
    v = np.clip((high - p[2]) / (high - low), 0, 1)
    a = np.arctan2(p[0], -p[1])
    fold = deep * v * np.cos(a * folds + 0.9 * np.sin(a * 3))
    d = tube(p, (0, 0.006 + 0.01 * v), wide + flare * v ** 0.9 + fold, wide * 0.80 + flare * v ** 0.9 + fold)
    return np.maximum(d, between(p[2], low, high))


def skirt(f, color, high=1.04, low=0.05, wide=0.140, flare=0.15, folds=13, deep=0.013, material=None):
    f.sculpt(lambda p: around_hips(p, high, low, wide, flare, folds, deep), (0, -0.36, low - 0.02), (0.40, 0.38, high + 0.02), color, material or WEAVE, "hips", voxel=0.0088)


def apron(f, b, color, high=1.30, low=0.32, wide=0.140, flare=0.15, half=0.125, belly=0.0, base=0.05, folds=13, deep=0.013):
    """Over the front of a skirt or of trousers, with a bib and a band."""
    def body(p):
        d = np.minimum(torso(p, b) - 0.015, around_hips(p, 1.04, base, wide, flare, folds, deep))
        return join(d, ell(p, (0, -0.045, 1.07), (0.155 + belly * 0.3, 0.12 + belly, 0.16)), 0.05) if belly else d

    def field(p):
        w = half + 0.05 * step(1.0, 0.4, p[2]) - 0.035 * step(1.04, 1.14, p[2])
        return np.maximum.reduce([np.abs(body(p) - 0.012) - 0.007, np.abs(p[0]) - w, p[1], between(p[2], low, high)])
    f.sculpt(field, (0, -0.42, low - 0.02), (0.26, 0.02, high + 0.02), color, WEAVE, lambda v: soft_front(f, v), voxel=0.0068)
    f.sculpt(lambda p: np.maximum(np.abs(body(p) - 0.013) - 0.009, np.abs(p[2] - 1.035) - 0.020), (0, -0.34, 0.99), (0.30, 0.22, 1.08), color, WEAVE, lambda v: soft_front(f, v), voxel=0.0065)


def soft_front(f, v):
    """Goes with the body above the hips and with the hips below."""
    w = rigid(v, "hips")
    up = step(0.98, 1.06, v[:, 2])[:, None]
    return w * (1 - up) + auto(np.maximum(v, (-9, -9, 1.0)).astype(F), f.b) * up


def trousers(f, b, color, boots=DARK_LEATHER, high_boot=0.34):
    f.sculpt(lambda p: join(legs(p, b) - 0.014, ell(p, (0, 0.01, 0.92), (b.pelvis + 0.012, 0.125, 0.10)), 0.04),
             (0, -0.18, 0.12), (0.26, 0.18, 1.03), color, WEAVE, voxel=0.0085)
    f.sculpt(lambda p: np.maximum(join(feet(p, b, 1.12) - 0.004, legs(p, b) - 0.018, 0.02), p[2] - high_boot), (0, -0.23, 0), (0.22, 0.14, high_boot + 0.02), boots, HIDE, voxel=0.0075)


def shoes(f, b):
    f.sculpt(lambda p: feet(p, b, 0.95) - 0.004, (0, -0.22, 0), (0.18, 0.12, 0.17), DARK_LEATHER, HIDE, voxel=0.0075)


def coat_tails(f, b, color, low, trim=None, belly=0.0, open_=0.05):
    """The skirts of a coat, open in front."""
    def field(p, off=0.0):
        d = np.abs(around_hips(p, 1.06, low, 0.176 + belly * 0.35, 0.14, 9, 0.010)) - 0.009 - off
        gap = open_ + 0.05 * step(1.0, low, p[2]) - np.abs(p[0]) + 10 * (p[1] > 0)
        return np.maximum(d, np.where(p[1] > 0, -1, gap))
    f.sculpt(field, (0, -0.38, low - 0.02), (0.40, 0.38, 1.08), color, DYED, "hips", voxel=0.0075)
    if trim:
        f.sculpt(lambda p: np.maximum(field(p, 0.004), p[2] - low - 0.05), (0, -0.38, low - 0.02), (0.40, 0.38, low + 0.07), trim, WEAVE, "hips", voxel=0.0068)


def belt(f, b, color=DARK_LEATHER, belly=0.0, buckle=GOLD):
    def field(p, off, tall):
        d = torso(p, b) - off
        if belly:
            d = join(d, ell(p, (0, -0.045, 1.07), (0.155 + belly * 0.3, 0.12 + belly, 0.16)) - off + 0.013, 0.05)
        return np.maximum(d, np.abs(p[2] - 1.015 - 0.08 * p[1]) - tall)
    f.sculpt(lambda p: field(p, 0.026, 0.026), (0, -0.34, 0.95), (0.26, 0.20, 1.09), color, HIDE, voxel=0.0062)
    if buckle:
        f.sculpt(lambda p: np.maximum(field(p, 0.034, 0.030), np.abs(p[0]) - 0.030 + 10 * (p[1] > 0)), (0, -0.34, 0.95), (0.05, 0.0, 1.09), buckle, GILT, voxel=0.005)


def shawl(f, b, color, trim=None, low=1.20):
    def body(p, off):
        d = joined(0.05, torso(p, b), arms(p, b)) - 0.030 - 0.10 * np.maximum(0, 1.40 - p[2])
        a = np.arctan2(p[0], -p[1])
        return np.abs(d - 0.008 * np.sin(a * 13 + 0.8 * np.sin(a * 4)) * step(1.43, 1.29, p[2])) - 0.008 - off

    def edge(p):
        front = low - 0.10 * bump(p[0], 0.10) * (p[1] < 0) + 0.05 * step(0.10, 0.28, p[0])
        return np.maximum(front - p[2], throat(p, 0.058))
    box_ = ((0, -0.27, low - 0.14), (0.36, 0.25, 1.51))
    f.sculpt(lambda p: np.maximum(body(p, 0), edge(p)), *box_, color, DYED, yoke(f), voxel=0.0068)
    if trim:
        f.sculpt(lambda p: np.maximum(body(p, 0.004), np.maximum(edge(p), -edge(p) - 0.020) + 10.0 * (p[2] > 1.375)), *box_, trim, WEAVE, yoke(f), voxel=0.0062)


def scarf(f, color, ends=True):
    turn = lambda p: np.sqrt((np.hypot(p[0], (p[1] - 0.012) * 0.95) - 0.070) ** 2 + ((p[2] - 1.452 - 0.25 * p[1]) * 0.8) ** 2) - 0.027 - 0.004 * np.sin(np.arctan2(p[0], p[1]) * 9 + p[2] * 60)
    f.sculpt(turn, (0, -0.15, 1.36), (0.14, 0.15, 1.54), color, DYED, "chest", voxel=0.0055)
    if ends:
        f.sculpt(lambda p: brick(p, (0.045, -0.125, 1.30), (0.030, 0.010, 0.12), 0.008, (0.10, 0.06, 0)) - 0.003 * np.sin(p[0] * 220), (0.0, -0.18, 1.16), (0.10, -0.08, 1.44), color, DYED, "chest", voxel=0.0055, both=False)


# ---------------------------------------------------------------- heads
def kind_face(f, b, skin, soft, jaw, iris, lip, brow):
    """The heroes' face with raised brows and a smile."""
    face(f, b, skin, soft, jaw, iris=iris, lip=lip)
    f.sculpt(lambda p: joined(0.004, cap(p, (0.017, -0.113, 1.6535), (0.038, -0.107, 1.6620), 0.0052 - 0.002 * soft),
                              cap(p, (0.038, -0.107, 1.6620), (0.062, -0.082, 1.6500), 0.0048 - 0.002 * soft, 0.0025)),
             (0, -0.14, 1.63), (0.08, -0.06, 1.68), brow, LOCKS, "head", voxel=0.0028)
    f.sculpt(lambda p: cap(p, (0.012, -0.116 + 0.006 * soft, 1.527), (0.034, -0.099 + 0.004 * soft, 1.538), 0.0042, 0.0030), (0, -0.14, 1.51), (0.05, -0.08, 1.55),
             tuple(c * 0.45 for c in lip), PLAIN, "head", voxel=0.0025)


def short_hair(f, color, long=1.56, fringe=0.0):
    def field(p):
        d = ell(p, (0, 0.026, 1.660), (0.099, 0.117, 0.112))
        d = cut(d, -ell(p, (0, -0.135, 1.578 - fringe), (0.071, 0.095, 0.092)), 0.012)
        d = np.maximum(d, long - p[2])
        return d - 0.004 * np.sin(p[0] * 150 + p[2] * 40) * np.sin(p[1] * 130)
    f.sculpt(field, (0, -0.14, 1.48), (0.13, 0.17, 1.80), color, LOCKS, "head", voxel=0.0046)


def beard_(f, color, long=0.12, wide=0.066, chin_only=False):
    def field(p):
        d = join(ell(p, (0, -0.070, 1.512), (wide, 0.052, 0.050)), ell(p, (0, -0.100, 1.490 - long * 0.45), (wide * 0.72, 0.034, 0.030 + long * 0.55)), 0.03)
        d = join(d, cap(p, (0.060, -0.045, 1.545), (0.080, -0.015, 1.60), 0.020, 0.014), 0.02)
        d = np.maximum(d, -ell(p, (0, -0.135, 1.533), (0.024, 0.030, 0.010)))
        return d - 0.004 * np.sin(p[0] * 190 + 2 * np.sin(p[2] * 40))
    f.sculpt(field, (0, -0.18, 1.32), (0.12, 0.03, 1.64), color, LOCKS, "head", voxel=0.0044)


def moustache(f, color, droop=0.030):
    f.sculpt(lambda p: joined(0.006, cap(p, (0.004, -0.128, 1.549), (0.034, -0.112, 1.543), 0.0115, 0.010), cap(p, (0.034, -0.112, 1.543), (0.058, -0.090, 1.543 - droop), 0.010, 0.004)),
             (0, -0.16, 1.48), (0.09, -0.05, 1.58), color, LOCKS, "head", voxel=0.0036)


def bun(f, color):
    f.sculpt(lambda p: ell(p, (0, 0.135, 1.715), (0.052, 0.050, 0.050)) - 0.004 * np.sin(p[0] * 120 + p[2] * 90), (0, 0.05, 1.64), (0.08, 0.21, 1.79), color, LOCKS, "head", voxel=0.005)


def kerchief(f, color, material=None):
    """A cloth tied over the hair, its point behind."""
    def field(p):
        d = join(ell(p, (0, 0.030, 1.668), (0.107, 0.126, 0.118)), cap(p, (0, 0.10, 1.62), (0, 0.155, 1.50), 0.055, 0.014), 0.05)
        return np.maximum(d - 0.004 * np.sin(p[1] * 55 + p[0] * 35), 1.648 - 0.75 * (p[1] - 0.0) - p[2] - 0.12 * (p[1] > 0.06) * 1.0)
    f.sculpt(field, (0, -0.13, 1.44), (0.14, 0.22, 1.81), color, material or WEAVE, "head", voxel=0.0055)


def hat(f, rows, color, material, band=None, tilt=(-0.10, 0.0, 0.0), at=(0, 0.022, 1.715), wave=None):
    """Turned on a lathe: rows of (height, radius) from the inside of the brim to the crown."""
    o = f.lathe(rows, color, material, "head", wave=wave)
    made = [f.parts[-1]]
    if band:
        f.lathe(band[0], band[1], WEAVE, "head")
        made.append(f.parts[-1])
    m = np.array(Euler(tilt).to_matrix())
    for part in made:  # to its place on the head at rest
        part[1] = (part[1] @ m.T + np.array(at)).astype(F)
        part[0].data.attributes["rest"].data.foreach_set("vector", part[1].ravel())
        part[2] = rigid(part[1], "head")
    return o


def pole_(f, long, color=WOOD):
    f.cords([np.array([(0, 0, z) for z in np.linspace(-long * 0.55, long * 0.45, 12)])], lambda t: 0.0135, color, TIMBER, "weapon", seg=10, up=(0, 1, 0))
    return long * 0.45


def holding(f, b, skin):
    """A closed right hand, for a pole."""
    f.sculpt(lambda p: fist(in_arm([-p[0], p[1], p[2]], b), 1.08), (-0.78, -0.11, 0.78), (-0.48, 0.11, 1.12), skin, FLESH, "hand.r", voxel=0.0048, both=False)
    # The open hand made with the sleeves is not there then.
    for part in f.parts:
        if part[3] == "hand":
            part[2] = left_hand(f)(part[1])


def standing(b, arm_l, arm_r, sway=1.0, head=(0.0, 0.0, 0.0), aim=None, wide=0.02, late=0.0):
    """At ease, breathing; `aim` is the way a pole in the right hand points."""
    def pose_at(clip, t, camera=None):
        s, c = math.sin(2 * math.pi * t + late), math.cos(2 * math.pi * t + late)
        q = still(b, wide, 0.03)
        q["root"] = (-0.01 + 0.004 * c * sway, 0, -0.022 + 0.003 * s)
        q["chest"] = (0.024 * s * sway, -0.02, 0.012 * c * sway)
        q["head"] = (head[0] - 0.03 * s * sway, head[1] + 0.02 * c * sway, head[2] + 0.07 * c * sway)
        moved = lambda w: way(w[0], w[1] + 0.03 * s * sway, w[2])
        q["arm.l"] = (way(*arm_l[0]), moved(arm_l[1]), None)
        q["arm.r"] = (way(*arm_r[0]), moved(arm_r[1]), way(*aim) if aim else None)
        if aim:
            def things(grip, carried):
                a = way(*aim)
                m = basis(a, Vector((0, -1, 0)))
                hand = grip("r")
                return {"weapon": placed_at(Matrix((m.col[2], -m.col[1], m.col[0])).transposed(), hand)}
            q["things"] = things
        return q
    return pose_at


EASY_L, EASY_R = ((0.30, 0.02, -0.92), (0.10, -0.45, -0.85)), ((-0.30, 0.02, -0.92), (-0.10, -0.45, -0.85))
FOLDED_L, FOLDED_R = ((0.30, 0.06, -0.92), (-0.72, -0.62, 0.10)), ((-0.30, 0.06, -0.92), (0.72, -0.62, 0.02))
ON_HIP_L = ((0.62, 0.22, -0.75), (-0.72, -0.42, -0.45))
POLE_R = ((-0.36, -0.20, -0.86), (-0.34, -0.86, 0.12))


# ---------------------------------------------------------------- who there is
def tallow(root):
    """Mrs. Tallow, the candle maker."""
    b = Build(shoulder=0.178, hip=0.10, chest=(0.158, 0.118), waist=(0.150, 0.118), pelvis=0.165, limb=0.95, neck=0.045, bust=0.8, size=0.90, bright=1.25)
    f = Figure(b, root)
    kind_face(f, b, SKIN_PALE, 0.8, 0.98, iris=(0.05, 0.08, 0.10), lip=(0.45, 0.15, 0.12), brow=GREY_HAIR)
    short_hair(f, GREY_HAIR)
    bun(f, GREY_HAIR)
    kerchief(f, SHIRT)
    top(f, b, RUSSET, SKIN_PALE, 0.42)
    skirt(f, EARTH, wide=0.168, flare=0.15)
    apron(f, b, SHIRT, wide=0.168, flare=0.15, half=0.14)
    shawl(f, b, FOREST, MUSTARD)
    shoes(f, b)
    return f, standing(b, EASY_L, ((-0.40, -0.10, -0.86), (0.10, -0.90, 0.10)), head=(0.05, 0.03, -0.06))


def mayor(root):
    """The mayor: stout, a chain of office, a tall hat."""
    b = Build(shoulder=0.198, hip=0.105, chest=(0.172, 0.130), waist=(0.170, 0.140), pelvis=0.165, limb=0.98, neck=0.058, size=0.96, bright=1.25)
    f = Figure(b, root)
    kind_face(f, b, SKIN_DARK, 0.2, 1.06, iris=(0.04, 0.025, 0.015), lip=(0.27, 0.10, 0.08), brow=GREY_HAIR)
    short_hair(f, GREY_HAIR)
    moustache(f, WHITE_HAIR, 0.020)
    top(f, b, WINE, SKIN_DARK, belly=0.075, material=DYED)
    coat_tails(f, b, WINE, 0.52, MUSTARD, 0.075)
    trousers(f, b, EARTH, high_boot=0.40)
    f.sculpt(lambda p: np.maximum.reduce([np.abs(join(torso(p, b) - 0.013, ell(p, (0, -0.045, 1.07), (0.178, 0.195, 0.16)), 0.05) - 0.008) - 0.006,
                                          np.abs(p[0]) - 0.075 - 0.1 * np.maximum(0, p[2] - 1.2), p[1], between(p[2], 0.96, 1.42)]),
             (0, -0.34, 0.94), (0.14, 0.0, 1.44), MUSTARD, DYED, voxel=0.0062)
    belt(f, b, belly=0.075)
    chain_ = lambda k: [np.array([(k * (0.115 - 0.10 * t ** 1.5), -0.075 - 0.150 * math.sin(math.pi * min(1, t * 0.75 + 0.02)) ** 0.8, 1.43 - 0.24 * t) for t in np.linspace(0, 1, 14)])]
    for k in (1, -1):
        f.cords(chain_(k), lambda t: 0.0105 + 0.004 * abs(math.sin(t * 34)), GOLD, GILT, "chest", seg=8)
    f.sculpt(lambda p: ell(p, (0, -0.215, 1.170), (0.036, 0.014, 0.040)), (0, -0.25, 1.11), (0.06, -0.18, 1.23), GOLD, GILT, "chest", voxel=0.0045)
    scarf(f, SHIRT, False)
    hat(f, ((-0.02, 0.085), (0.0, 0.10), (0.0, 0.165), (0.010, 0.170), (0.016, 0.160), (0.020, 0.106), (0.10, 0.098), (0.19, 0.108), (0.20, 0.100), (0.203, 0.0)), (0.055, 0.045, 0.050), DYED,
        (((0.022, 0.110), (0.060, 0.106), (0.061, 0.095)), GOLD))
    return f, standing(b, ON_HIP_L, EASY_R, head=(-0.05, 0.0, 0.08), wide=0.05, late=1.0)


def gardener(root):
    """Who looked after the kitchen garden before it looked after itself: straw hat and rake."""
    b = Build(shoulder=0.174, hip=0.092, chest=(0.142, 0.102), waist=(0.112, 0.086), pelvis=0.146, limb=0.88, neck=0.043, bust=0.8, size=0.95, bright=1.25)
    f = Figure(b, root)
    kind_face(f, b, SKIN_WARM, 0.9, 0.94, iris=(0.06, 0.05, 0.02), lip=(0.42, 0.13, 0.10), brow=BLACK_HAIR)
    tresses(f, BLACK_HAIR)
    top(f, b, SHIRT, SKIN_WARM, 0.30)
    skirt(f, FOREST, low=0.20, wide=0.155, flare=0.15)
    apron(f, b, EARTH, low=0.40, wide=0.155, flare=0.15, base=0.20)
    f.sculpt(lambda p: legs(p, b) - 0.006, (0, -0.14, 0.08), (0.20, 0.14, 0.60), EARTH, WEAVE, voxel=0.009)
    shoes(f, b)
    holding(f, b, SKIN_WARM)
    top_ = pole_(f, 1.75, PALE_WOOD)
    f.cords([np.array([(x, 0, top_) for x in np.linspace(-0.17, 0.17, 8)])], lambda t: 0.015, WOOD, TIMBER, "weapon", seg=8)
    f.cords([np.array([(x, 0, top_), (x, -0.045, top_ + 0.012), (x, -0.085, top_ - 0.004)]) for x in np.linspace(-0.155, 0.155, 9)], lambda t: 0.0075, PALE_WOOD, TIMBER, "weapon", seg=6)
    straw = (0.55, 0.40, 0.15)
    hat(f, ((-0.012, 0.09), (-0.008, 0.10), (-0.026, 0.235), (-0.018, 0.242), (0.004, 0.115), (0.055, 0.107), (0.098, 0.080), (0.108, 0.0)), straw, WEAVE,
        (((0.006, 0.119), (0.036, 0.113), (0.037, 0.10)), RUSSET), tilt=(-0.16, 0.05, 0), wave=lambda a: 1 + 0.025 * np.sin(a * 3) + 0.008 * np.sin(a * 24))
    return f, standing(b, ON_HIP_L, POLE_R, head=(0.02, 0.05, 0.05), aim=(-0.06, -0.05, 1.0), late=2.0)


def child(root):
    """A child of the village with a cap, a long scarf and a great deal to tell."""
    b = Build(shoulder=0.165, hip=0.088, chest=(0.140, 0.108), waist=(0.125, 0.100), pelvis=0.142, limb=0.95, neck=0.045, size=0.70, bright=1.25)
    f = Figure(b, root)
    kind_face(f, b, SKIN_PALE, 1.0, 0.98, iris=(0.05, 0.11, 0.06), lip=(0.48, 0.16, 0.13), brow=RED_HAIR)
    short_hair(f, RED_HAIR, 1.50, 0.012)
    for part in f.parts:  # a child's head is larger
        middle = np.array([0, 0.0, 1.50])
        part[1] = np.where(part[1][:, 2:] > 1.47, middle + (part[1] - middle) * 1.20, part[1]).astype(F)
    top(f, b, NAVY, SKIN_PALE, 0.50, material=DYED)
    coat_tails(f, b, NAVY, 0.66, None, 0.0, 0.0)
    trousers(f, b, EARTH, high_boot=0.32)
    belt(f, b)
    scarf(f, MUSTARD)
    hat(f, ((-0.03, 0.128), (-0.02, 0.140), (0.010, 0.143), (0.055, 0.128), (0.095, 0.085), (0.112, 0.0)), RUSSET, WEAVE,
        (((-0.034, 0.136), (-0.034, 0.150), (-0.002, 0.153), (0.004, 0.142)), SHIRT), tilt=(-0.16, 0.08, 0), at=(0, 0.024, 1.768))
    f.sculpt(lambda p: ell(p, (0.0, 0.045, 1.892), (0.034, 0.034, 0.032)) - 0.005 * np.sin(p[0] * 200) * np.sin(p[1] * 200) * np.sin(p[2] * 200), (0, -0.01, 1.84), (0.06, 0.10, 1.95), SHIRT, WEAVE, "head", voxel=0.0055)
    return f, standing(b, ((0.42, -0.05, -0.80), (0.30, -0.62, 0.62)), EASY_R, 1.6, head=(-0.12, -0.08, 0.05), late=0.5)


def icecutter(root):
    """The old man who cut the winter ice: white beard, fur, a long hook."""
    b = Build(shoulder=0.202, hip=0.10, chest=(0.168, 0.122), waist=(0.145, 0.112), pelvis=0.155, limb=1.0, neck=0.052, size=0.98, bright=1.28)
    f = Figure(b, root)
    kind_face(f, b, SKIN_PALE, 0.0, 1.04, iris=(0.08, 0.13, 0.17), lip=(0.40, 0.15, 0.12), brow=WHITE_HAIR)
    short_hair(f, WHITE_HAIR, 1.52)
    beard_(f, WHITE_HAIR, 0.24)
    moustache(f, WHITE_HAIR, 0.045)
    top(f, b, NAVY, (0.16, 0.085, 0.04), 0.50, material=DYED)
    coat_tails(f, b, NAVY, 0.46, SHIRT, 0.0, 0.03)
    trousers(f, b, EARTH, high_boot=0.42)
    belt(f, b)
    fur = (0.50, 0.44, 0.34)
    f.sculpt(lambda p: np.sqrt((np.hypot(p[0] * 0.85, p[1] - 0.012) - 0.092) ** 2 + ((p[2] - 1.430 - 0.18 * p[1]) * 0.8) ** 2) - 0.036 - 0.006 * np.sin(p[0] * 120) * np.sin(p[1] * 130) * np.sin(p[2] * 110),
             (0, -0.18, 1.33), (0.19, 0.18, 1.53), fur, WEAVE, "chest", voxel=0.006)
    hat(f, ((-0.03, 0.105), (-0.03, 0.128), (0.030, 0.136), (0.038, 0.118), (0.090, 0.095), (0.125, 0.050), (0.130, 0.0)), NAVY, DYED,
        (((-0.040, 0.112), (-0.040, 0.142), (0.024, 0.150), (0.034, 0.125)), fur), at=(0, 0.024, 1.700))
    holding(f, b, (0.16, 0.085, 0.04))
    top_ = pole_(f, 1.95)
    f.cords([np.array([(0, 0, top_ - 0.05), (0, 0, top_ + 0.10)]), np.array([(0, 0, top_), (0, -0.07, top_ + 0.030), (0, -0.115, top_ - 0.015), (0, -0.105, top_ - 0.065)])],
            lambda t: 0.014 * (1 - 0.6 * t), IRON, PLATE, "weapon", seg=8, up=(1, 0, 0))
    return f, standing(b, EASY_L, POLE_R, 0.8, head=(0.04, 0.0, -0.05), aim=(-0.10, -0.03, 1.0), wide=0.04, late=3.0)


def innkeeper(root):
    """Who keeps the inn: sleeves rolled up, a cloth over the shoulder, arms folded over an apron."""
    b = Build(shoulder=0.204, hip=0.10, chest=(0.174, 0.128), waist=(0.158, 0.126), pelvis=0.160, limb=1.06, neck=0.056, size=0.98, bright=1.28)
    f = Figure(b, root)
    kind_face(f, b, SKIN_DEEP, 0.2, 1.05, iris=(0.03, 0.018, 0.01), lip=(0.20, 0.07, 0.055), brow=BLACK_HAIR)
    beard_(f, BLACK_HAIR, 0.05, 0.068)
    moustache(f, BLACK_HAIR, 0.020)
    kerchief(f, RUSSET, DYED)
    top(f, b, SHIRT, SKIN_DEEP, 0.24, belly=0.05)
    trousers(f, b, EARTH, high_boot=0.32)
    apron(f, b, (0.30, 0.085, 0.055), low=0.42, wide=0.158, flare=0.04, half=0.15, belly=0.05, base=0.42, folds=7, deep=0.006)
    f.sculpt(lambda p: np.maximum(np.abs(joined(0.05, torso(p, b), arms(p, b)) - 0.024) - 0.008, np.maximum(np.abs(p[0] - 0.115) - 0.045, 1.20 - p[2] + 0.06 * (p[1] > 0))),
             (0.05, -0.24, 1.12), (0.18, 0.20, 1.52), (0.60, 0.57, 0.50), WEAVE, "chest", voxel=0.0065, both=False)
    return f, standing(b, FOLDED_L, FOLDED_R, head=(0.0, 0.0, 0.07), wide=0.06, late=4.0)


PEOPLE = {"tallow": (tallow, -8), "mayor": (mayor, 10), "gardener": (gardener, 16), "child": (child, -14), "icecutter": (icecutter, 8), "innkeeper": (innkeeper, -10)}


# ---------------------------------------------------------------- the host
MIST = (0.25, 0.43, 0.53)
TAIL = ((0, 0.01, 0.80), (0, 0.03, 0.56), (0, 0.05, 0.34))


def ghost(root):
    """Somebody who used to live here and still likes company: nightcap, waistcoat, and no legs."""
    shade = lambda k, warm=0.0: tuple(min(0.95, c * k + w) for c, w in zip(MIST, (warm, warm * 0.6, 0)))
    b = Build(shoulder=0.186, hip=0.095, chest=(0.158, 0.116), waist=(0.140, 0.112), pelvis=0.150, limb=0.94, neck=0.048, size=1.0, bright=1.0)
    f = Figure(b, root)
    kind_face(f, b, shade(1.25), 0.5, 1.0, iris=(0.03, 0.05, 0.07), lip=shade(0.75, 0.08), brow=shade(1.5))
    short_hair(f, shade(1.45), 1.53)
    moustache(f, shade(1.5), 0.034)
    top(f, b, shade(1.35), shade(1.25), belly=0.035)
    f.sculpt(lambda p: np.maximum.reduce([np.abs(join(torso(p, b) - 0.013, ell(p, (0, -0.045, 1.07), (0.1655, 0.155, 0.16)), 0.05) - 0.018) - 0.009,
                                          p[2] - 1.40, 0.93 - p[2], np.where(p[1] < 0, 0.018 + 0.12 * np.maximum(0, p[2] - 1.22) - p[0], -1), np.where(p[2] > 1.20, 0.022 - arms(p, b), -1)]),
             (0, -0.30, 0.91), (0.26, 0.20, 1.42), shade(0.46), DYED, voxel=0.0068)
    for z in (1.02, 1.10, 1.18):
        f.sculpt(lambda p, z=z: ell(p, (0.040, -0.205 + 0.30 * abs(z - 1.07), z), (0.010, 0.010, 0.010)), (0.02, -0.24, z - 0.02), (0.06, -0.12, z + 0.02), shade(1.6), PLAIN, voxel=0.004, both=False)
    scarf(f, shade(0.55, 0.10))

    def low(p):
        """The shirt runs out into a tail."""
        v = np.clip((0.99 - p[2]) / 0.87, 0, 1)
        a = np.arctan2(p[0], -p[1])
        r = 0.172 * (1 - v ** 1.7) * (1 + 0.10 * np.sin(np.pi * np.minimum(1, v * 2.4))) + 0.006 + 0.010 * v * (1 - v) * 4 * np.cos(a * 8 + 5 * v)
        y = 0.07 * v ** 2
        return np.maximum(tube(p, (0, y), r, r * 0.84), between(p[2], 0.12, 0.99))

    def follow(v):
        w = np.zeros((len(v), len(JOINTS)), F)
        cuts = [step(high + 0.09, high - 0.09, v[:, 2]) for _, _, high in TAIL]
        w[:, INDEX["hips"]] = 1 - cuts[0]
        w[:, INDEX["loose.1"]] = cuts[0] - cuts[1]
        w[:, INDEX["loose.2"]] = cuts[1] - cuts[2]
        w[:, INDEX["loose.3"]] = cuts[2]
        return w
    f.sculpt(low, (0, -0.24, 0.10), (0.24, 0.28, 1.01), shade(1.35), WEAVE, follow, voxel=0.0082)
    # The nightcap: its tip hangs over to one side.
    f.sculpt(lambda p: joined(0.05, np.maximum(ell(p, (0, 0.028, 1.690), (0.108, 0.126, 0.098)), 1.655 - 0.35 * p[1] - p[2]), cap(p, (0, 0.04, 1.755), (0.085, 0.09, 1.825), 0.062, 0.042),
                              cap(p, (0.085, 0.09, 1.825), (0.185, 0.10, 1.735), 0.040, 0.020), cap(p, (0.185, 0.10, 1.735), (0.205, 0.09, 1.640), 0.019, 0.012)) - 0.003 * np.sin(p[2] * 90 + p[0] * 40),
             (-0.14, -0.14, 1.58), (0.26, 0.20, 1.90), shade(0.52), DYED, "head", voxel=0.0058, both=False)
    f.sculpt(lambda p: np.abs(np.maximum(ell(p, (0, 0.028, 1.690), (0.113, 0.131, 0.103)), 1.648 - 0.35 * p[1] - p[2])) - 0.006 + 10 * (p[2] + 0.35 * p[1] > 1.690), (0, -0.15, 1.58), (0.14, 0.20, 1.76), shade(1.6), WEAVE, "head", voxel=0.0052)
    f.sculpt(lambda p: ell(p, (0.207, 0.09, 1.615), (0.030, 0.030, 0.030)) - 0.004 * np.sin(p[0] * 210) * np.sin(p[1] * 210) * np.sin(p[2] * 210), (0.16, 0.04, 1.57), (0.26, 0.14, 1.66), shade(1.7), WEAVE, "head", voxel=0.005, both=False)

    def pose_at(clip, t, camera=None):
        turn = 2 * math.pi * t
        s, c = math.sin(turn), math.cos(turn)
        q = still(b)
        q.update(root=(0, 0, 0), pelvis=(0.0, 0.0, 0.0), spine=(0.04, 0.02 * s, 0.0), chest=(0.03 + 0.02 * s, 0.02 * c, 0.02 * c), head=(-0.03 - 0.02 * s, 0.03 * c, 0.05 * s))
        q["arm.l"] = (way(0.55, -0.02 + 0.05 * s, -0.80), way(0.42, -0.72, -0.36 + 0.10 * c), None)
        q["arm.r"] = (way(-0.55, -0.02 - 0.05 * s, -0.80), way(-0.42, -0.72, -0.36 - 0.10 * c), None)

        def things(grip, carried):
            m, out = np.eye(4), {}
            for k, at in enumerate(TAIL):
                bend = np.eye(4)
                bend[:3, :3] = np.array(turned(0.10 + 0.13 * math.sin(turn - 0.9 * k), 0.17 * math.cos(turn - 0.9 * k), 0).to_matrix())
                bend[:3, 3] = np.array(at) - bend[:3, :3] @ np.array(at)
                m = m @ bend
                out[f"loose.{k + 1}"] = m[:3]
            return out
        q["things"] = things
        return q
    return f, pose_at


# ---------------------------------------------------------------- pictures
def render_people(entry, out, only):
    lamps = studio()
    scene.render.use_persistent_data = False
    try:
        if entry["id"] == "hostghost":
            jobs = [("ghost", ghost, [(f"_{d_}", 45 + 45 * d_) for d_ in range(GHOST_TURNS)], "_{:02d}")]
        else:
            jobs = [(name, make, [("", 45 + turn)], "{}") for name, (make, turn) in PEOPLE.items()]
        for name, make, turns, number in jobs:
            names = [f"{name}{tail}{number.format(i)}" for tail, _ in turns for i in range(FRAMES)]
            if only and not any(only.fullmatch(n) for n in names):
                continue
            clear()
            turner = empty()
            f, pose_at = make(turner)
            turner.scale = (entry["scale"] * f.b.size,) * 3
            for i in range(FRAMES):
                f.apply(f.solve(pose_at("idle", i / FRAMES)))
                for tail, degrees in turns:
                    path = f"{name}{tail}{number.format(i)}"
                    if only and not only.fullmatch(path):
                        continue
                    turner.rotation_euler = (0, 0, math.radians(degrees))
                    scene.view_settings.exposure = math.log2(f.b.bright)
                    colour_shot(os.path.join(out, path + ".png"), entry["samples"])
                    scene.view_settings.exposure = 0
                    normal_shot(os.path.join(out, path + "_n.png"), 8)
    finally:
        strike(lamps)
