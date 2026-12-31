"""The rogue: a slight, quick woman in slate leather with bone-white wrappings, always half crouched,
a dagger in each hand, the left one held point down. A copper ponytail and the two long ends of a
scarf stream behind her. Scarf, the wrap round the hips and the bands on her arms take the player's
colour. An original design, sculpted and moved by sculpt.py like the others."""

include("heroes.py")
include("trunk.py")

SLATE, COAL, BOOT = (0.044, 0.050, 0.075), (0.026, 0.027, 0.036), (0.062, 0.040, 0.034)
SEAM, BONE = (0.145, 0.150, 0.185), (0.50, 0.44, 0.35)
BLUED, BRASS = (0.36, 0.40, 0.47), (0.62, 0.40, 0.13)
COPPER = (0.46, 0.125, 0.030)
SKIN_ROGUE = (0.56, 0.31, 0.205)
POLISHED = (0.80, 0.83, 0.90)

SHADOW = Build(shoulder=0.166, hip=0.090, chest=(0.132, 0.095), waist=(0.098, 0.077), pelvis=0.134, limb=0.86, neck=0.039,
               bust=0.3, size=1.0, bright=1.6)


# ---------------------------------------------------------------- hair
class Tress:
    """A thick tail of hair hung on a narrow drape: every strand keeps its place across the tail while
    the drape swings. Used like a sheet of cloth."""

    def __init__(self, figure, drape, color, strands, thick, profile, seed=1, steps=22, seg=4):
        self.drape = figure.drapes.index(drape)
        self.steps = steps
        r = np.random.default_rng(seed)
        a, b, faces = [], [], []
        for s in range(strands):
            turn, deep, late = r.uniform(0, 6.283), math.sqrt(r.uniform(0.02, 1)), r.uniform(0, 6.283)
            end = r.uniform(0.80, 1.0)
            base = len(a)
            for j in range(steps):
                t = j / (steps - 1)
                wide = profile(t) * deep * (1 + 0.10 * math.sin(9 * t + late))
                w = thick * (1 - 0.92 * min(1, t / end) ** 3)
                for k in range(seg):
                    c = 2 * math.pi * k / seg
                    a.append(wide * math.cos(turn + 0.9 * t) + w * math.cos(c))
                    b.append(wide * math.sin(turn + 0.9 * t) * 0.85 + w * math.sin(c))
            faces += [(base + j * seg + k, base + j * seg + (k + 1) % seg, base + (j + 1) * seg + (k + 1) % seg, base + (j + 1) * seg + k)
                      for j in range(steps - 1) for k in range(seg)]
        self.a, self.b, self.count, self.seg = np.array(a), np.array(b), strands, seg
        self.o = figure.mesh(self.laid(drape.shape), faces, color, LOCKS, "head")
        figure.parts.pop()

    def laid(self, x):
        middle, side = x[:, 1], x[:, 2] - x[:, 0]
        u = np.linspace(0, len(x) - 1, self.steps)
        pick = lambda v: np.stack([np.interp(u, np.arange(len(v)), v[:, i]) for i in range(3)], 1)
        middle, side = pick(middle), pick(side)
        along = np.gradient(middle, axis=0)
        along /= np.maximum(np.linalg.norm(along, axis=1, keepdims=True), 1e-9)
        side -= (side * along).sum(1, keepdims=True) * along
        side /= np.maximum(np.linalg.norm(side, axis=1, keepdims=True), 1e-9)
        over = np.cross(side, along)
        rows = np.tile(np.repeat(np.arange(self.steps), self.seg), self.count)
        return middle[rows] + self.a[:, None] * side[rows] + self.b[:, None] * over[rows]

    def shape(self, drapes):
        self.o.data.vertices.foreach_set("co", self.laid(drapes[self.drape]).astype(F).ravel())
        self.o.data.update()


KNOT = np.array([0, 0.128, 1.730])  # where the tail is tied


def copper_hair(f):
    """Combed back hard into a tail tied high behind; loose strands at the temples."""
    def cap_(p):
        d = ell(p, (0, 0.024, 1.660), (0.093, 0.113, 0.107))
        d = cut(d, -ell(p, (0, -0.138, 1.588), (0.074, 0.100, 0.092)), 0.010)
        return join(d, ell(p, (0, 0.095, 1.585), (0.066, 0.038, 0.060)), 0.03)
    f.sculpt(cap_, (0, -0.13, 1.48), (0.12, 0.17, 1.80), tuple(c * 0.55 for c in COPPER), LOCKS, "head", voxel=0.005)
    r = np.random.default_rng(21)
    combed = []
    for i in range(260):
        # from anywhere on the hairline over the skull to the knot
        a = r.uniform(-2.75, 2.75)
        start = np.array([0.098 * math.sin(a), 0.024 - 0.108 * math.cos(a) * (1 if abs(a) < 1.6 else 0.9), 1.690 - 0.100 * (1 - math.cos(a * 0.62)) + r.uniform(-0.012, 0.004)])
        points = []
        for t in np.linspace(0, 1, 12):
            q = start * (1 - t) + KNOT * t
            c = np.array([0, 0.024, 1.662])
            d = q - c
            n = np.linalg.norm(d / np.array([0.099, 0.119, 0.113]))
            on = c + d / max(n, 0.2)
            points.append(on * (1 - step(0.80, 1.0, t)) + (KNOT + (on - KNOT) * 0.25) * step(0.80, 1.0, t))
        combed.append(np.array(points))
    for i, shade in enumerate((1.0, 0.66, 1.45)):
        f.cords(combed[i::3], lambda t: 0.0085, tuple(min(0.9, c * shade) for c in COPPER), LOCKS, "head", seg=5)
    loose = []
    for k in (1, -1):
        for i in range(5):
            late = r.uniform(0, 6)
            loose.append(np.array([(k * (0.070 + 0.022 * t + 0.004 * i), -0.078 - 0.012 * math.sin(3 * t + late), 1.672 - (0.115 + 0.018 * i) * t) for t in np.linspace(0, 1, 9)]))
    f.cords(loose, lambda t: 0.0056 * (1 - 0.85 * t ** 2), COPPER, LOCKS, "head", seg=5)
    f.sculpt(lambda p: np.sqrt((np.hypot(p[0], (p[2] - KNOT[2]) * 0.8 - (p[1] - KNOT[1]) * 0.6) - 0.030) ** 2 + ((p[1] - KNOT[1]) * 0.8 + (p[2] - KNOT[2]) * 0.6) ** 2) - 0.0125,
             (0, 0.07, 1.67), (0.06, 0.19, 1.79), CLOTH_GREY, DYED, "head", True, voxel=0.0042)

    rows, cols = 15, 3
    shape, hold = np.zeros((rows, cols, 3)), np.zeros((rows, cols))
    for j in range(rows):
        t = j / (rows - 1)
        for i in range(cols):
            shape[j, i] = (0.022 * (i - 1) + 0.115 * math.sin(min(1.0, t * 2.4) * 1.57), KNOT[1] + 0.085 * math.sin(min(1.0, t * 2.2) * 1.57), KNOT[2] + 0.035 * math.sin(min(1, t * 3) * 3.14) - 0.56 * max(0, t - 0.10) ** 1.1)
        hold[j] = 1.0 if j < 3 else 0.35 if j == 3 else 0.0
    tail = f.drape(shape, hold, "head", drag=2.0, weight=9.0, wind=1.7, body=1.15, stiff=0.7)
    full = lambda t: 0.012 + 0.040 * math.sin(math.pi * min(1, 0.06 + 0.98 * t)) ** 0.75 * (1 - 0.35 * t)
    for i, shade in enumerate((1.0, 0.60, 1.5)):
        f.sheets.append(Tress(f, tail, tuple(min(0.9, c * shade) for c in COPPER), (46, 40, 24)[i], 0.0105, full, seed=30 + i))


# ---------------------------------------------------------------- clothes
def rogue_clothes(f, b):
    body, along, leg, arm = (lambda p: torso(p, b)), (lambda p: in_arm(p, b)), (lambda p: legs(p, b)), (lambda p: arms(p, b))
    h = b.hip + 0.01

    # a dark shirt under it all, and close hose with a stitched seam down the side
    def shirt(p):
        q = along(p)
        a = arm(p) - 0.009 - crease(q[0], np.arctan2(q[1], q[2]), 0.009, 85) * (0.4 + 0.8 * bump(q[0] - UPPER_ARM, 0.08))
        return cut(join(body(p) - 0.007, a, 0.03), np.maximum(q[0] - 0.36, p[2] - 1.47))
    f.sculpt(shirt, (0, -0.17, 0.95), (0.52, 0.17, 1.48), COAL, WEAVE, trunk(b, True), voxel=0.0075)

    def hose(p):
        g = leg(p) - 0.006 - crease(p[2], np.arctan2(p[1], p[0] - b.hip), 0.007, 75) * (0.3 + bump(p[2] - Z_KNEE - 0.03, 0.09))
        return cut(join(g, body(p) - 0.007, 0.03), np.maximum(p[2] - 1.0, 0.28 - p[2]))
    f.sculpt(hose, (0, -0.17, 0.26), (0.24, 0.17, 1.02), COAL, HIDE, voxel=0.0075)

    # the jerkin: slate leather in panels, high at the neck, buckled down the left side
    def jerkin(p, off):
        panel = 0.0045 * bump(p[0] - 0.060 - 0.16 * np.abs(p[2] - 1.12), 0.0045) + 0.0045 * bump(p[2] - 1.165 + 0.25 * p[0], 0.0045)
        return body(p) - off + panel

    def limits(p):
        hole = 0.072 - np.sqrt((p[0] - b.shoulder - 0.005) ** 2 + (p[1] * 0.9) ** 2 + (p[2] - Z_SHOULDER) ** 2)
        return np.maximum.reduce([0.985 - p[2] - 0.045 * bump(p[0], 0.05) * (p[1] < 0), p[2] - 1.455, hole])
    box_ = ((0, -0.18, 0.92), (0.23, 0.16, 1.48))
    f.sculpt(lambda p: np.maximum(jerkin(p, 0.019), limits(p)), *box_, SLATE, HIDE, trunk(b), voxel=0.0062)
    f.sculpt(lambda p: np.maximum(jerkin(p, 0.0245), np.maximum(limits(p), -limits(p) - 0.010)), *box_, SEAM, HIDE, trunk(b), voxel=0.0054)
    straps = lambda p: np.minimum.reduce([np.abs(p[2] - z + 0.05 * np.abs(p[0] - 0.05)) for z in (1.075, 1.135, 1.195)]) - 0.0075
    f.sculpt(lambda p: np.maximum.reduce([body(p) - 0.0265, straps(p), between(p[0], 0.018, 0.105), p[1]]), (0.0, -0.18, 1.03), (0.12, 0.0, 1.24), SEAM, HIDE, trunk(b), voxel=0.005, both=False)
    f.sculpt(lambda p: np.maximum(np.minimum.reduce([brick(p, (0.050, -0.110 - 0.030 * k, z), (0.011, 0.016, 0.0125), 0.004) for z, k in ((1.075, 0.0), (1.135, 0.12), (1.195, 0.45))]), body(p) - 0.031),
             (0.02, -0.18, 1.04), (0.08, -0.06, 1.23), BRASS, GILT, trunk(b), voxel=0.0042, both=False)

    # a lamellar guard on the right shoulder only
    def scales(i, off=0.0):
        lo, hi = ((-0.060, 0.045), (0.018, 0.080), (0.054, 0.114), (0.088, 0.146))[i]
        r_ = (0.094, 0.088, 0.081, 0.074)[i]

        def field(p):
            q = along([-p[0], p[1], p[2]])
            d = np.abs(ell(q, (0.016 + 0.018 * i, 0.0, 0.0), (0.130, r_, r_ * 1.03))) - 0.0060 - off
            tooth = 0.012 * np.abs(np.sin(q[1] * 52))
            return np.maximum(d, np.maximum(between(q[0], lo, hi - tooth - 0.10 * np.abs(q[1])), -q[2] - 0.030 + 0.35 * np.maximum(0, q[0])))
        return field
    box_r = ((-0.42, -0.12, 1.14), (-0.06, 0.12, 1.51))
    for i in range(4):
        f.sculpt(scales(i), *box_r, SLATE if i % 2 else SEAM, HIDE, arm_share((0.45, 0.6, 0.78, 0.92)[i]), voxel=0.0056, both=False)

    # a bandolier from the right shoulder to the left hip with five throwing knives
    across = lambda p: p[0] * 0.70 + (p[2] - 1.185) * 0.71
    f.sculpt(lambda p: np.maximum(body(p) - 0.0285, np.maximum(np.abs(across(p)) - 0.020, between(p[2], 1.0, 1.40))), (-0.22, -0.18, 1.0), (0.19, 0.16, 1.42), (0.125, 0.060, 0.030), HIDE, trunk(b), voxel=0.0056, both=False)
    knives, grips = [], []
    for i in range(5):
        s_ = -0.085 + 0.046 * i
        c = np.array([-0.71 * s_ * 1.0, 0, 1.185 + 0.70 * s_])
        d = np.array([0.45, 0, -0.89])
        out = lambda u, off: np.array([*(c + d * u)[[0]], chest_front(b, (c + d * u)[0], (c + d * u)[2]) - off, (c + d * u)[2]])
        knives.append(np.array([out(u, 0.040) for u in (-0.005, 0.020, 0.048, 0.072)]))
        grips.append(np.array([out(u, 0.041) for u in (-0.058, -0.034, -0.008)]))
    f.cords(knives, lambda t: 0.0160 * (1 - t) ** 0.6 + 0.001, POLISHED, PLATE, "chest", seg=6, flat=0.5, up=(0, 1, 0))
    f.cords(grips, lambda t: 0.0078, (0.26, 0.15, 0.075), WEAVE, "chest", seg=6)

    # wrappings on the forearms, a band of the player's colour above each elbow, gloves without fingers
    wrap = lambda p, off: arm(p) - off - 0.0045 * np.abs(np.sin(along(p)[0] * 95 + 0.9 * np.arctan2(along(p)[1], along(p)[2])))
    f.sculpt(lambda p: np.maximum(wrap(p, 0.010), between(along(p)[0], 0.335, 0.530)), (0.37, -0.09, 0.93), (0.64, 0.09, 1.22), BONE, WEAVE, "auto", voxel=0.0052)
    f.sculpt(lambda p: np.maximum(arm(p) - 0.022 - 0.004 * np.sin(along(p)[0] * 330), np.abs(along(p)[0] - 0.205) - 0.026), (0.22, -0.11, 1.10), (0.44, 0.11, 1.35), CLOTH_GREY, DYED, "upper", True, voxel=0.0055)
    f.sculpt(lambda p: np.maximum(arm(p) - 0.019 - 0.004 * bump(along(p)[0] - 0.505, 0.008), between(along(p)[0], 0.485, 0.528)), (0.45, -0.09, 0.93), (0.66, 0.09, 1.10), SLATE, HIDE, "lower", voxel=0.005)
    f.sculpt(lambda p: fist(along(p), 0.98), (0.50, -0.10, 0.80), (0.77, 0.10, 1.10), SKIN_ROGUE, FLESH, "hand", voxel=0.0045)
    f.sculpt(lambda p: np.maximum(fist(along(p), 0.98) - 0.0045, along(p)[0] - UPPER_ARM - FOREARM - 0.080), (0.50, -0.10, 0.80), (0.77, 0.10, 1.10), SLATE, HIDE, "hand", voxel=0.0048)

    # boots to the middle of the thigh, folded, strapped; bone wrappings above the ankle
    def boot(p):
        shaft_ = np.maximum(leg(p) - 0.014 - crease(p[2], np.arctan2(p[1], p[0] - h), 0.007, 85) * (bump(p[2] - 0.15, 0.06) + 0.8 * bump(p[2] - Z_KNEE, 0.06)), between(p[2], 0.09, 0.625 + 0.03 * np.sin(np.arctan2(p[1], p[0] - h))))
        return join(shaft_, feet(p, b, 0.86) - 0.004, 0.015)
    f.sculpt(boot, (0, -0.20, 0), (0.22, 0.13, 0.67), BOOT, HIDE, voxel=0.0068)
    f.sculpt(lambda p: np.maximum.reduce([np.abs(leg(p) - 0.020 - 0.05 * np.maximum(0, p[2] - 0.565)) - 0.0062, 0.010 - p[0], between(p[2], 0.565 + 0.02 * np.sin(np.arctan2(p[1], p[0] - h) * 2), 0.640 + 0.03 * np.sin(np.arctan2(p[1], p[0] - h)))]),
             (0, -0.14, 0.52), (0.23, 0.13, 0.69), SEAM, HIDE, "thigh", voxel=0.0056)
    f.sculpt(lambda p: np.maximum(leg(p) - 0.018 - 0.0045 * np.abs(np.sin(p[2] * 95 + 0.9 * np.arctan2(p[1], p[0] - h))), between(p[2], 0.150, 0.300)), (0, -0.11, 0.13), (0.20, 0.13, 0.32), BONE, WEAVE, "shin", voxel=0.0054)
    f.sculpt(lambda p: np.maximum(leg(p) - 0.0215, np.minimum(np.abs(p[2] - 0.345), np.abs(p[2] - 0.520)) - 0.0085), (0, -0.14, 0.32), (0.22, 0.13, 0.55), (0.125, 0.060, 0.030), HIDE, voxel=0.0052)
    f.sculpt(lambda p: np.minimum.reduce([brick(p, (h + 0.055, -0.030, z), (0.010, 0.013, 0.012), 0.004, (0, 0, -0.5)) for z in (0.345, 0.520)]), (0.1, -0.08, 0.31), (0.20, 0.02, 0.55), BRASS, GILT, voxel=0.004)
    f.sculpt(lambda p: ell(p, (h, -0.060, Z_KNEE + 0.010), (0.044, 0.030, 0.060)) - 0.004 * bump(p[0] - h, 0.006), (0, -0.12, 0.37), (0.18, 0.0, 0.56), SEAM, HIDE, "auto", voxel=0.0052)
    f.sculpt(lambda p: np.maximum(feet(p, b, 0.86) - 0.010, p[2] - 0.015), (0, -0.21, 0), (0.20, 0.13, 0.03), COAL, HIDE, voxel=0.006)

    # belts, a pouch, and a spare knife on the right thigh
    belt = lambda p, z, slope, off, tall: np.maximum(np.abs(tube(p, (0, 0.008), 0.142 + off, 0.117 + off)) - 0.007, np.abs(p[2] - z - slope * p[0]) - tall)
    f.sculpt(lambda p: belt(p, 1.000, 0.0, -0.006, 0.018), (-0.19, -0.17, 0.95), (0.19, 0.17, 1.05), (0.125, 0.060, 0.030), HIDE, "spine", voxel=0.0055, both=False)
    f.sculpt(lambda p: belt(p, 0.945, -0.26, 0.018, 0.014), (-0.2, -0.18, 0.86), (0.2, 0.18, 1.03), (0.125, 0.060, 0.030), HIDE, "hips", voxel=0.0055, both=False)
    f.sculpt(lambda p: np.maximum(brick(p, (0, -0.120, 1.000), (0.028, 0.009, 0.025), 0.007), -brick(p, (0, -0.120, 1.000), (0.017, 0.05, 0.014), 0.005)), (0, -0.15, 0.96), (0.04, -0.09, 1.04), BRASS, GILT, "spine", voxel=0.0038)
    pouch = lambda p, c, rot: joined(0.004, brick(p, c, (0.028, 0.019, 0.032), 0.012, rot), brick(p, (c[0], c[1], c[2] + 0.018), (0.031, 0.023, 0.017), 0.010, rot))
    f.sculpt(lambda p: np.minimum(pouch(p, (-0.135, -0.092, 0.955), (0, 0, -0.75)), pouch(p, (-0.165, 0.020, 0.965), (0, 0, -1.5))), (-0.23, -0.15, 0.88), (-0.07, 0.08, 1.02), (0.125, 0.060, 0.030), HIDE, "hips", voxel=0.0048, both=False)
    side = (-h - 0.092, -0.004)
    f.sculpt(lambda p: brick(p, (*side, 0.700), (0.010, 0.020, 0.075), 0.006), (-0.24, -0.05, 0.60), (-0.15, 0.05, 0.80), COAL, HIDE, "thigh.r", voxel=0.0045, both=False)
    f.sculpt(lambda p: np.minimum(brick(p, (*side, 0.782), (0.011, 0.026, 0.006), 0.004), ell(p, (*side, 0.862), (0.012, 0.014, 0.011))), (-0.24, -0.05, 0.76), (-0.15, 0.05, 0.89), BRASS, GILT, "thigh.r", voxel=0.004, both=False)
    f.sculpt(lambda p: cap(p, (*side, 0.785), (*side, 0.855), 0.0105), (-0.24, -0.03, 0.77), (-0.15, 0.03, 0.88), BONE, WEAVE, "thigh.r", voxel=0.004, both=False)
    f.sculpt(lambda p: np.maximum(leg([-p[0], p[1], p[2]]) - 0.016, np.abs(p[2] - 0.735) - 0.010), (-0.24, -0.13, 0.71), (0.0, 0.13, 0.76), (0.125, 0.060, 0.030), HIDE, "thigh.r", voxel=0.0055, both=False)


def chest_front(b, x, z):
    """How far ahead the body reaches at this place."""
    y = np.linspace(-0.25, 0.05, 301)
    d = torso([np.full(301, abs(x)), y, np.full(301, z)], b)
    return float(y[np.argmax(d <= 0)])


def scarf(f, b):
    """Wound twice round the neck, two long ends behind."""
    def roll(p):
        a = np.arctan2(p[0], -(p[1] - 0.015))
        q = np.hypot(p[0], (p[1] - 0.015) * 0.98)
        low = np.sqrt((q - 0.098 - 0.010 * np.cos(a)) ** 2 + ((p[2] - 1.425 + 0.024 * np.cos(a)) * 0.95) ** 2) - 0.040
        high = np.sqrt((q - 0.084) ** 2 + ((p[2] - 1.468 + 0.016 * np.cos(a)) * 1.05) ** 2) - 0.027
        fold = 0.0065 * np.sin(a * 7 + 60 * (p[2] - 1.45) + 1.6 * np.sin(a * 2)) + 0.003 * np.sin(a * 17 + p[2] * 80)
        return join(low, high, 0.018) - fold
    f.sculpt(roll, (-0.17, -0.17, 1.36), (0.17, 0.19, 1.54), CLOTH_GREY, DYED, "chest", True, voxel=0.0056, both=False)

    for x0, long, wide, late in ((0.060, 0.80, 0.105, 0.0), (0.005, 0.62, 0.090, 1.3)):
        rows, cols = 19, 7
        shape, hold = np.zeros((rows, cols, 3)), np.zeros((rows, cols))
        for j in range(rows):
            v = j / (rows - 1)
            for i in range(cols):
                u = i / (cols - 1) - 0.5
                shape[j, i] = (x0 + wide * (0.45 + 0.75 * v) * u + 0.05 * v * (1 if x0 > 0.03 else -0.6), 0.128 + 0.055 * v + 0.012 * math.cos(u * 8 + late) * (0.4 + v), 1.440 - long * v)
            hold[j] = 1.0 if j < 1 else 0.3 if j == 1 else 0.0
        end = f.drape(shape, hold, "chest", drag=2.8, weight=6.5, wind=2.1, body=1.05)
        f.sheet(end, CLOTH_GREY, DYED, True, thick=0.009)
        f.sheet(end, BONE, WEAVE, rows=(rows - 4, rows - 3 + 1), off=-0.004, thick=0.010)


def hip_wrap(f, b):
    """A cloth round the hips, knotted on the right, long over the left leg and behind."""
    rows, cols = 15, 43
    shape, hold = np.zeros((rows, cols, 3)), np.zeros((rows, cols))
    for j in range(rows):
        v = j / (rows - 1)
        for i in range(cols):
            u = i / (cols - 1)
            a = mix(-0.35, 4.35, u)  # from the front over the left hip to behind the right one
            long = 0.13 + 0.33 * math.sin(math.pi * min(1, 0.10 + 0.95 * u)) ** 0.9
            fold = (0.003 + 0.022 * v) * math.cos(a * 9 + 0.7 * math.sin(a * 2))
            rx, ry = 0.150 + 0.085 * v + fold, 0.126 + 0.095 * v + fold
            shape[j, i] = (rx * math.sin(a), -ry * math.cos(a) + 0.008, 0.985 + 0.018 * math.cos(a) - long * v)
        hold[j] = 1.0 if j < 1 else 0.4 if j == 1 else 0.0
    wrap = f.drape(shape, hold, "hips", drag=2.4, weight=10.0, wind=1.1, body=1.25, around=True)
    f.sheet(wrap, CLOTH_GREY, DYED, True, thick=0.009)
    f.sheet(wrap, SEAM, HIDE, rows=(rows - 2, rows), off=-0.003, thick=0.012)
    f.sculpt(lambda p: np.maximum(np.abs(tube(p, (0, 0.008), 0.151, 0.127)) - 0.0095 - 0.003 * np.sin(p[2] * 300 + p[0] * 30), np.abs(p[2] - 0.972 - 0.05 * p[0]) - 0.022), (-0.19, -0.17, 0.92), (0.19, 0.17, 1.02), CLOTH_GREY, DYED, "hips", True, voxel=0.0058, both=False)
    f.sculpt(lambda p: joined(0.012, ell(p, (-0.085, -0.122, 0.965), (0.030, 0.021, 0.025)), ell(p, (-0.110, -0.112, 0.945), (0.018, 0.016, 0.030))), (-0.15, -0.16, 0.90), (-0.03, -0.08, 1.01), CLOTH_GREY, DYED, "hips", True, voxel=0.0048, both=False)


# ---------------------------------------------------------------- the daggers
HANDS = ("weapon", "shield")  # the joints of the right and the left dagger


def knife_blade(f, joint, rows, color, material, groove=0.6, curve=0.0):
    """A blade along +Z: rows of (z, half width, half thickness); `curve` bends it in its plane."""
    points = []
    for z, half, thick in rows:
        y0 = curve * (z - 0.05) ** 2
        points += [(x, y0 + y, z) for x, y in ((0, half), (thick * 0.8, half * 0.55), (thick, half * 0.22), (thick * groove, 0), (thick, -half * 0.22), (thick * 0.8, -half * 0.55),
                                               (0, -half), (-thick * 0.8, -half * 0.55), (-thick, -half * 0.22), (-thick * groove, 0), (-thick, half * 0.22), (-thick * 0.8, half * 0.55))]
    n = 12
    faces = [(j * n + i, j * n + (i + 1) % n, (j + 1) * n + (i + 1) % n, (j + 1) * n + i) for j in range(len(rows) - 1) for i in range(n)]
    faces += [tuple(range(n))[::-1], tuple(range(len(points) - n, len(points)))]
    f.mesh(np.array(points), faces, color, material, joint, smooth=False)


def knife_hilt(f, joint, guard, color, material, grip_color, pommel=0.018):
    f.cords([np.array([(0, k * y, z) for y, z in guard]) for k in (1, -1)], lambda t: 0.0145 * (1 - 0.6 * t), color, material, joint, seg=8, up=(1, 0, 0))
    f.lathe([(z, 0.0135 + 0.0018 * math.sin(z * 460)) for z in np.linspace(-0.075, 0.040, 36)], grip_color, HIDE, joint, 14)
    f.lathe([(-0.078 - 2 * pommel, 0.001), (-0.078 - 1.4 * pommel, pommel * 0.8), (-0.078 - 0.5 * pommel, pommel), (-0.070, 0.011)], color, material, joint, 14)


def daggers_plain(f):
    """A pair of long steel daggers, broad at the hilt."""
    for joint in HANDS:
        knife_blade(f, joint, [(0.045, 0.034, 0.0095), (0.10, 0.038, 0.0095), (0.24, 0.031, 0.009), (0.38, 0.021, 0.007), (0.47, 0.002, 0.002)], POLISHED, PLATE)
        knife_hilt(f, joint, ((0.0, 0.040), (0.040, 0.044), (0.066, 0.066)), BRASS, GILT, (0.125, 0.060, 0.030))


def daggers_night(f):
    """Curved blades of night steel with a bright edge and a line of blue light."""
    for joint in HANDS:
        rows = [(z, 0.045 * (1 - ((z - 0.05) / 0.60) ** 2.2) + 0.002, 0.012 * (1 - 0.7 * (z - 0.05) / 0.60)) for z in np.linspace(0.05, 0.65, 14)]
        knife_blade(f, joint, rows, BRIGHT, PLATE, 0.5, 0.42)
        knife_blade(f, joint, [(z, half * 0.55, thick * 1.35) for z, half, thick in rows[:-3]], NIGHT_STEEL, PLATE, 0.9, 0.42)
        f.cords([np.array([(k * 0.0125, 0.42 * (z - 0.05) ** 2, z) for z in np.linspace(0.08, 0.50, 12)]) for k in (1, -1)], lambda t: 0.0105 * math.sin(math.pi * (0.08 + 0.88 * t)) + 0.001, ICE_GLOW, LIGHT, joint, seg=6)
        knife_hilt(f, joint, ((0.0, 0.042), (0.050, 0.030), (0.090, 0.050), (0.100, 0.095)), BRIGHT, PLATE, COAL, 0.022)
        f.sculpt(lambda p: ell(p, (0, 0, 0.046), (0.026, 0.030, 0.026)), (-0.04, -0.04, 0.01), (0.04, 0.04, 0.09), ICE_GLOW, LIGHT, joint, voxel=0.004, both=False)


def daggers_sun(f):
    """Gold blades like two flames, a burning core in each."""
    for joint in HANDS:
        rows = [(z, (0.062 * (1 - ((z - 0.06) / 0.72) ** 1.8) + 0.002) * (1 + 0.26 * math.sin((z - 0.06) * 34)), 0.013 * (1 - 0.7 * (z - 0.06) / 0.72)) for z in np.linspace(0.06, 0.78, 32)]
        knife_blade(f, joint, rows, SUN, GILT, 0.6)
        f.lathe([(0.07, 0.006), (0.16, 0.026), (0.42, 0.021), (0.64, 0.002)], EMBER, LIGHT, joint, 8)
        knife_hilt(f, joint, ((0.0, 0.050), (0.070, 0.030), (0.120, 0.055), (0.125, 0.125)), SUN, GILT, (0.22, 0.02, 0.02), 0.028)
        knife_hilt(f, joint, ((0.0, 0.040), (0.060, -0.008), (0.105, -0.040)), SUN, GILT, (0.22, 0.02, 0.02), 0.028)
        f.sculpt(lambda p: ell(p, (0, 0, 0.055), (0.032, 0.036, 0.032)), (-0.05, -0.05, 0.01), (0.05, 0.05, 0.10), EMBER, LIGHT, joint, voxel=0.004, both=False)


# ---------------------------------------------------------------- armour
def crest(f, blades, thick, color, material):
    """Blades swept back from the temples like the wings of a swift: (forward, height, length, rise, spread)."""
    curves = [np.array([(k * (0.100 + spread * t ** 1.2), y + long * t, z + rise * math.sin(t * 1.9)) for t in np.linspace(0, 1, 9)])
              for y, z, long, rise, spread in blades for k in (1, -1)]
    f.cords(curves, lambda t: thick * math.sin(math.pi * (0.22 + 0.78 * t)) + 0.0015, color, material, "head", seg=8, flat=0.40, up=(1, 0, 0))


def brow(f, color, material, stone):
    """A band low over the brow that dips to a point between the eyes."""
    band_ = lambda p: np.maximum(np.abs(tube(p, (0, 0.022), 0.103, 0.124)) - 0.0075, np.abs(p[2] - 1.668 + 0.022 * bump(p[0], 0.022) * (p[1] < 0) - 0.12 * p[1]) - 0.0145)
    f.sculpt(band_, (0, -0.13, 1.60), (0.13, 0.17, 1.73), color, material, "head", voxel=0.0042)
    f.sculpt(lambda p: ell(p, (0, -0.112, 1.662), (0.014, 0.012, 0.024)), (0, -0.14, 1.63), (0.02, -0.09, 1.70), stone, LIGHT, "head", voxel=0.0032)


def shadow_fine(f, b):
    """Night steel on the shoulders, a brow band with a blue stone, bright blades swept back."""
    dome(f, b, NIGHT_STEEL, PLATE, BRIGHT, PLATE, 0.112, (0.070, 0.034), 0.6)
    brow(f, BRIGHT, PLATE, ICE_GLOW)
    crest(f, [(-0.045, 1.695, 0.24, 0.060, 0.120), (-0.035, 1.660, 0.18, 0.005, 0.125)], 0.027, BRIGHT, PLATE)


def shadow_legend(f, b):
    """Gold: three pairs of long swept blades from the brow, shoulders layered like feathers."""
    dome(f, b, SUN, GILT, BRIGHT, PLATE, 0.118, (0.070, 0.036), 0.6)
    for i, (lift, out, back) in enumerate(((0.115, 0.20, 0.10), (0.070, 0.235, 0.04), (0.105, 0.15, 0.17))):
        curve = [(0.05 + out * t, 0.02 + back * t, 0.125 + lift * math.sin(t * 2.0)) for t in np.linspace(0, 1, 8)]
        for k in (1, -1):
            f.cords([np.array([on_arm(b, k, *q) for q in curve])], lambda t: 0.034 * math.sin(math.pi * (0.25 + 0.75 * t)) + 0.002, (1.0, 0.80, 0.30) if i == 0 else SUN, GILT, arm_share(0.6), seg=8, flat=0.45, up=(0, 0, 1))
    brow(f, SUN, GILT, EMBER)
    crest(f, [(-0.050, 1.725, 0.29, 0.150, 0.105), (-0.043, 1.692, 0.27, 0.065, 0.180), (-0.035, 1.655, 0.21, -0.010, 0.195)], 0.034, SUN, GILT)
    crest(f, [(-0.046, 1.709, 0.20, 0.095, 0.115)], 0.015, EMBER, LIGHT)


# ---------------------------------------------------------------- motion
# Two cuts in one leap: the right dagger from the outside across, then the left one after it. Twist,
# lean, for each arm upper arm, forearm and blade (angle, height; the left one's angles grow to her
# left like all others), then lunge and crouch.
CUTS = (
    (-0.85, 0.10, -118, 0.25, -140, 0.55, -165, 0.60, 38, -0.35, -10, -0.05, 40, 0.10, 0.25, 0.75),
    (-0.45, 0.34, -92, 0.15, -88, 0.12, -95, 0.10, 55, -0.35, 5, -0.05, 60, 0.05, 0.75, 0.90),
    (0.25, 0.48, -45, 0.05, -20, -0.05, -8, 0.00, 85, -0.20, 60, 0.05, 110, 0.20, 1.15, 1.00),
    (0.55, 0.50, -12, -0.10, 40, -0.15, 78, -0.10, 112, 0.05, 105, 0.15, 135, 0.25, 1.35, 1.00),
    (0.05, 0.50, -25, -0.35, 42, -0.40, 100, -0.35, 62, 0.05, 35, 0.00, 15, 0.05, 1.45, 1.05),
    (-0.55, 0.46, -70, -0.35, -100, -0.20, -135, 0.05, 22, -0.05, -30, -0.10, -72, -0.05, 1.45, 1.05),
    (-0.40, 0.30, -80, -0.60, -70, -0.30, -80, 0.20, 40, -0.50, -8, -0.25, -20, 0.05, 0.80, 0.90),
    (-0.12, 0.24, -72, -0.95, -38, -0.45, -40, 0.15, 65, -0.95, 32, -0.35, 80, -0.20, 0.30, 0.80),
)


def make_rogue(root):
    b = SHADOW
    f = Figure(b, root)
    f.bulk = 1.0
    face(f, b, SKIN_ROGUE, 1.0, 0.86, iris=(0.05, 0.16, 0.10), lip=(0.44, 0.105, 0.085), brow=(0.20, 0.06, 0.02))
    copper_hair(f)
    rogue_clothes(f, b)
    scarf(f, b)
    hip_wrap(f, b)
    for name, make in (("w0", daggers_plain), ("w1", daggers_night), ("w2", daggers_sun)):
        f.layer = name
        make(f)
    for name, make in (("a1", shadow_fine), ("a2", shadow_legend)):
        f.layer = name
        make(f, b)
    f.layer = None

    def crouched(q, k, stride=0.0):
        """Sunk between bent knees, one foot before the other, the chest forward and the head up."""
        x = b.hip + 0.03
        q["root"] = (0, 0.01 - 0.10 * stride, -0.022 - 0.105 * k - 0.045 * stride)
        q["leg.l"] = ((x + 0.055 * k, -0.02 - 0.13 * k - 0.30 * stride, Z_ANKLE), 0.0, 0.30 * (1 - 0.6 * stride), 0.0)
        q["leg.r"] = ((x + 0.075 * k, 0.04 + 0.13 * k + 0.26 * stride, Z_ANKLE + 0.03 * k + 0.05 * stride), 0.25 * k + 0.42 * stride, 0.55, 0.25 * k + 0.42 * stride)

    def pose_at(clip, t, camera=None):
        turn = 2 * math.pi * t
        s, c = math.sin(turn), math.cos(turn)
        q = still(b)
        crouched(q, 0.85)
        lean, twist = 0.40, -0.16
        # the right dagger low in front, the left one point down and out behind the forearm
        arm_r = [way(-0.60, 0.30, -0.74), way(-0.34, -0.84, -0.18)]
        arm_l = [way(0.62, 0.10, -0.76), way(0.16, -0.84, 0.10)]
        cut_r, cut_l = way(-0.52, -0.78, 0.24), way(0.86, 0.10, -0.34)
        if clip == "idle":
            # she never stands still: a slow weave from foot to foot
            crouched(q, 0.85 + 0.10 * s)
            q["root"] = (0.012 * c, q["root"][1], q["root"][2])
            lean += 0.03 * s
            q["head"] = (0, 0, 0.10 * c)
            arm_r[1] = way(-0.34, -0.84, -0.18 + 0.07 * s)
            cut_r = way(-0.52 + 0.06 * c, -0.78, 0.24 + 0.10 * s)
        elif clip == "run":
            a = running(q, b, t, 1.22, 1.05, 0.62, 0.22, 0.036)
            q["root"] = (0, -0.05, q["root"][2] - 0.045)
            # low and fast, both arms swept back, the blades trailing
            arm_r = [way(-0.46, 0.80 - 0.16 * a, -0.30), way(-0.38, 0.62 - 0.30 * a, -0.42)]
            arm_l = [way(0.46, 0.80 + 0.16 * a, -0.30), way(0.38, 0.62 + 0.30 * a, -0.42)]
            cut_r, cut_l = way(-0.46, 0.80, 0.02 + 0.08 * s), way(0.46, 0.80, 0.02 - 0.08 * s)
        elif clip == "swing":
            twist, lean, ua, uh, la, lh, wa, wh, ul, vl, ll, ml, bl, nl, stride, deep = smooth_table(CUTS, t * (len(CUTS) - 1))
            crouched(q, deep, stride)
            arm_r, arm_l = [level(ua, uh), level(la, lh)], [level(ul, vl), level(ll, ml)]
            high_r, high_l = wh, nl
            if camera is not None:
                # seen end on a blade is a dot: away from the viewer it points up, towards them down
                flat_ = Vector((camera.x, camera.y, 0)).normalized()
                for angle, sign in ((wa, "r"), (bl, "l")):
                    ahead = level(angle, 0).dot(flat_)
                    was = high_r if sign == "r" else high_l
                    now = mix(was, -0.55, ahead ** 2) if ahead > 0 else was + 0.55 * ahead ** 2
                    high_r, high_l = (now, high_l) if sign == "r" else (high_r, now)
            cut_r, cut_l = level(wa, high_r), level(bl, high_l)
        elif clip == "down":
            k = ease(t * 1.1)
            q = still(b)
            kneeling(q, b, t * 1.1)
            # the right dagger's point in the floor, the left hand beside the knee
            arm_r = [way(mix(-0.60, -0.42, k), mix(0.30, -0.50, k), -0.74), way(mix(-0.34, -0.10, k), mix(-0.84, -0.62, k), mix(-0.18, -0.50, k))]
            cut_r = way(-0.52, -0.78, 0.24).lerp(way(-0.12, -0.30, -0.95), k).normalized()
            arm_l = [way(0.52, mix(0.10, -0.25, k), -0.76), way(0.20, mix(-0.84, -0.55, k), mix(0.10, -0.80, k))]
            cut_l = way(0.86, 0.10, -0.34).lerp(way(0.75, -0.55, 0.05), k).normalized()
        if clip in ("idle", "swing"):
            q["pelvis"], q["spine"], q["chest"] = (lean * 0.30, 0, twist * 0.40), (lean * 0.35, 0, twist * 0.30), (lean * 0.35, 0, twist * 0.30)
            nod = q["head"][2] if clip == "idle" else 0.0
            q["head"] = (-lean * 0.75, 0, -twist * 0.85 + nod)
        # the left dagger is held the other way round but in the attack's middle
        q["arm.r"], q["arm.l"] = (*arm_r, cut_r), (*arm_l, -cut_l)

        def things(grip, carried):
            out = {}
            for name, side, cut_, fore in (("weapon", "r", cut_r, arm_r[1]), ("shield", "l", cut_l, arm_l[1])):
                hand = grip(side)
                cut_ = Vector(cut_)
                if clip == "down" and hand[2] + 0.42 * cut_.z < 0.012:
                    # the point rests on the floor and does not sink into it
                    z = max(-0.98, (0.012 - hand[2]) / 0.42)
                    cut_ = Vector((cut_.x, cut_.y, 0)).normalized() * math.sqrt(1 - z * z) + Vector((0, 0, z))
                edge = cut_.cross(camera) if camera is not None and abs(cut_.dot(camera)) < 0.97 else Vector(fore)
                if edge.dot(Vector(fore)) < 0:
                    edge = -edge
                m = basis(cut_, edge)
                out[name] = placed_at(Matrix((-m.col[2], m.col[1], m.col[0])).transposed(), hand)
            return out
        q["things"] = things
        return q
    return f, pose_at


def render_entry(entry, out, only):
    render_figure(entry, out, only, make_rogue)
