"""The Warrior: a broad man in worn plate over mail. An open helm with cheek plates, a brass brow
band and a horsehair comb, beard, fur collar, layered shoulder plates, round shield, broad sword,
long cloak. An original design, sculpted and moved by sculpt.py. Comb, surcoat, shoulder cloth,
shield and cloak are rendered a second time by themselves, in white, and tinted in the game."""

include("sculpt.py")

STEEL, DARK_STEEL, GOLD = (0.42, 0.44, 0.49), (0.27, 0.28, 0.31), (0.66, 0.40, 0.12)
LEATHER, DARK_LEATHER, PADDING = (0.20, 0.095, 0.042), (0.095, 0.05, 0.028), (0.075, 0.062, 0.055)
SKIN, BEARD, FUR = (0.56, 0.30, 0.20), (0.20, 0.075, 0.028), (0.23, 0.145, 0.085)
BLADE_STEEL, WOOD = (0.82, 0.85, 0.90), (0.30, 0.16, 0.07)

HERO = Build(shoulder=0.232, hip=0.112, chest=(0.195, 0.135), waist=(0.155, 0.112), pelvis=0.165, limb=1.14, neck=0.062, size=0.94, bright=1.38)


def plume(f):
    """The comb: horsehair standing in a crest from the brow over the crown and down behind."""
    r = np.random.default_rng(4)
    roots, ways, tail = [], [], []
    for i in range(420):
        a = r.uniform(-0.95, 1.45)
        out = np.array([r.normal(0, 0.16), math.sin(a) + 0.35, math.cos(a)])
        roots.append((r.normal(0, 0.008), 0.005 + 0.150 * math.sin(a), 1.650 + 0.150 * math.cos(a)))
        ways.append(out)
    f.strands(roots, ways, 0.125, 0.0105, CLOTH_GREY, DYED, "head", True, bend=(0, 0.45, -0.25), seed=5)
    for i in range(110):
        a = r.uniform(1.0, 1.6)
        roots[i] = (r.normal(0, 0.012), 0.005 + 0.150 * math.sin(a), 1.650 + 0.150 * math.cos(a))
        tail.append((r.normal(0, 0.10), 1.0, -0.15))
    f.strands(roots[:110], tail, 0.17, 0.011, CLOTH_GREY, DYED, "head", True, bend=(0, 0.1, -0.55), seed=6)
    f.sculpt(lambda p: np.maximum(np.abs(np.hypot(p[1] - 0.005, p[2] - 1.650) - 0.146) - 0.014,
                                  np.maximum(np.abs(p[0]) - 0.012, -(p[2] - 1.62) - 1.2 * np.maximum(0, p[1]))),
             (0, -0.18, 1.55), (0.03, 0.19, 1.84), GOLD, GILT, "head", voxel=0.005)


def helm(f):
    def shell(p, off):
        d = ell(p, (0, 0.006, 1.640), (0.108 + off, 0.132 + off, 0.142 + off))
        low = tube(p, (0, 0.006), 0.107 + off + 0.05 * step(1.60, 1.47, p[2]) * step(-0.02, 0.09, p[1]),
                   0.131 + off + 0.05 * step(1.60, 1.47, p[2]) * step(-0.02, 0.09, p[1]))
        d = np.where(p[2] < 1.640, low, d)
        return d

    def opening(p):
        """Eyes and mouth free: a wide slot above a narrow one."""
        eyes = brick(p, (0, -0.13, 1.606), (0.066, 0.10, 0.024), 0.018)
        mouth = brick(p, (0, -0.13, 1.51), (0.030 + 0.12 * np.maximum(0, 1.53 - p[2]), 0.10, 0.10), 0.012)
        return np.minimum(eyes, mouth)

    def rim(p):
        front = 1.468 + 0.035 * step(0.0, 0.10, p[1])
        return front - p[2]

    f.sculpt(lambda p: np.maximum.reduce([shell(p, 0.006), -shell(p, -0.007), rim(p), -opening(p)]),
             (0, -0.17, 1.44), (0.19, 0.21, 1.80), STEEL, PLATE, "head", voxel=0.0052)
    # a raised edge round the opening and the skirt, a band over the brow, a nose bar
    f.sculpt(lambda p: np.maximum.reduce([shell(p, 0.012), -shell(p, 0.0), rim(p), -opening(p), np.minimum(opening(p) - 0.013, -rim(p) - 0.013)]),
             (0, -0.18, 1.44), (0.20, 0.22, 1.68), GOLD, GILT, "head", voxel=0.0052)
    f.sculpt(lambda p: np.maximum.reduce([shell(p, 0.013), -shell(p, 0.0), np.abs(p[2] - 1.652 - 0.018 * bump(p[0], 0.03) * (p[1] < 0)) - 0.013]),
             (0, -0.18, 1.61), (0.15, 0.17, 1.70), GOLD, GILT, "head", voxel=0.0052)
    f.sculpt(lambda p: joined(0.01, brick(p, (0, -0.143, 1.606), (0.0095 - 0.05 * (p[2] - 1.606), 0.009, 0.046), 0.004)),
             (0, -0.17, 1.54), (0.03, -0.11, 1.67), GOLD, GILT, "head", voxel=0.004)
    # rivets along the band and a round hinge on each cheek
    r = [(0.123 * math.sin(a), 0.006 - 0.147 * math.cos(a), 1.652) for a in np.linspace(0.45, 2.9, 7)]
    f.sculpt(lambda p: np.minimum.reduce([ell(p, c, (0.007,) * 3) for c in r] + [ell(p, (0.120, -0.045, 1.575), (0.008, 0.016, 0.016))]),
             (0.01, -0.17, 1.55), (0.15, 0.17, 1.67), DARK_STEEL, PLATE, "head", voxel=0.004)


def beard(f):
    def hair(p):
        d = ell(p, (0, -0.062, 1.492), (0.064, 0.064, 0.052))
        d = join(d, ell(p, (0, -0.088, 1.445), (0.040, 0.034, 0.052)), 0.03)
        d = join(d, ell(p, (0.024, -0.1135, 1.546), (0.022, 0.010, 0.008), (0, 0.45, 0)), 0.008)
        d = cut(d, -ell(p, (0, -0.125, 1.528), (0.019, 0.022, 0.0085)), 0.004)
        return d + 0.0035 * np.sin(p[0] * 260 + 3 * np.sin(p[2] * 40)) * step(1.56, 1.50, p[2])
    f.sculpt(hair, (0, -0.15, 1.37), (0.09, 0.02, 1.57), BEARD, LOCKS, "head", voxel=0.004)


def armour(f, b):
    body = lambda p: torso(p, b)

    def under(p):
        """Padded coat and hose, all in one, wrinkled where it bends."""
        q = in_arm(p, b)
        a = arms(p, b) - 0.012 - crease(q[0], np.arctan2(q[1], q[2]), 0.008, 95) * bump(q[0] - UPPER_ARM, 0.10)
        g = legs(p, b) - 0.010 - crease(p[2], np.arctan2(p[1], p[0] - b.hip), 0.010, 75) * (0.35 + bump(p[2] - Z_KNEE, 0.10))
        return joined(0.03, body(p) - 0.010, a, g)
    f.sculpt(under, (0, -0.2, 0.10), (0.74, 0.2, 1.50), PADDING, WEAVE, voxel=0.010)

    # mail: sleeves to above the elbow and a skirt with a ragged fall
    def sleeves(p):
        q = in_arm(p, b)
        return cut(joined(0.03, arms(p, b) - 0.020, body(p) - 0.018), np.maximum(q[0] - 0.225, 1.25 - p[2]))
    f.sculpt(sleeves, (0, -0.2, 1.22), (0.50, 0.2, 1.52), DARK_STEEL, MAIL, voxel=0.0085)

    def skirt(p):
        fall = step(1.0, 0.68, p[2])
        a = np.arctan2(p[1], p[0])
        wave = 0.012 * fall * np.sin(a * 11 + 0.6)
        d = np.abs(tube(p, (0, 0.012), 0.175 + 0.060 * fall + wave, 0.135 + 0.070 * fall + wave)) - 0.007
        return np.maximum(d, between(p[2], 0.690 + 0.010 * np.sin(a * 22), 1.02))
    f.sculpt(skirt, (0, -0.24, 0.66), (0.27, 0.26, 1.04), DARK_STEEL, MAIL, voxel=0.008)

    # breast and back plate, with a keel, a rolled neck and arm holes
    def plate(p, off):
        keel = 0.016 * bump(p[0], 0.05) * (p[1] < 0) * step(1.42, 1.25, p[2])
        return body(p) - off - keel - 0.004 * np.sin(np.clip((p[2] - 1.05) * 60, 0, 6.28)) * (p[2] < 1.155)

    def limits(p):
        hole = 0.088 - np.sqrt((p[0] - b.shoulder - 0.005) ** 2 + (p[1] * 0.9) ** 2 + (p[2] - Z_SHOULDER) ** 2)
        neck_ = 0.085 - np.sqrt((p[0] / 1.2) ** 2 + (p[1] - 0.0) ** 2 + ((p[2] - 1.455) * 1.0) ** 2)
        return np.maximum.reduce([1.035 - p[2], p[2] - 1.435, hole, neck_])
    box_ = ((0, -0.26, 1.0), (0.30, 0.24, 1.47))
    f.sculpt(lambda p: cut(plate(p, 0.030), limits(p), 0.006), *box_, STEEL, PLATE, "auto", voxel=0.0075)
    f.sculpt(lambda p: np.maximum(plate(p, 0.038), np.maximum(limits(p), -limits(p) - 0.013)), *box_, GOLD, GILT, "auto", voxel=0.0065)

    # surcoat over the breast plate, in the player's colour, edged with gold
    def coat(p, off, wide):
        d = plate(p, off) - 0.004 * np.sin(p[0] * 95 + 2.5 * np.sin(p[2] * 14)) * step(1.36, 1.1, p[2])
        return np.maximum(d, np.maximum(between(p[2], 1.03, 1.345), np.maximum(p[0] - wide - 0.10 * np.maximum(0, p[2] - 1.12), p[1] + 0.02)))
    f.sculpt(lambda p: coat(p, 0.041, 0.080), (0, -0.27, 1.0), (0.16, 0, 1.37), CLOTH_GREY, DYED, "auto", True, voxel=0.0065)
    f.sculpt(lambda p: np.maximum(coat(p, 0.045, 0.092), 0.076 + 0.10 * np.maximum(0, p[2] - 1.12) - p[0]), (0, -0.27, 1.0), (0.16, 0, 1.37),
             GOLD, WEAVE, "auto", voxel=0.0055)

    # gorget
    f.sculpt(lambda p: np.maximum(np.abs(tube(p, (0, 0.012), 0.080 + 0.55 * np.maximum(0, 1.455 - p[2]), 0.086 + 0.5 * np.maximum(0, 1.455 - p[2]))) - 0.007
                                  - 0.004 * bump(p[2] - 1.480, 0.008), between(p[2], 1.40, 1.487)),
             (0, -0.16, 1.38), (0.16, 0.18, 1.50), STEEL, PLATE, "chest", voxel=0.006)

    # fauld: overlapping hoops from the waist down, then a plate over each thigh
    def hoop(i):
        top, low = 1.050 - 0.040 * i, 0.995 - 0.040 * i

        def field(p):
            t = np.clip((top - p[2]) / 0.055, 0, 1)
            return np.maximum(np.abs(tube(p, (0, 0.010), 0.176 + 0.010 * i + 0.014 * t, 0.136 + 0.010 * i + 0.014 * t)) - 0.006,
                              between(p[2], low, top))
        return field
    for i in range(3):
        f.sculpt(hoop(i), (0, -0.21, 0.9), (0.24, 0.23, 1.07), STEEL, PLATE, "auto", voxel=0.0062)

    def tasset(p, off):
        x, z = (p[0] - 0.135) * 0.95, p[2] - 0.845
        outline = np.maximum(np.abs(x) - 0.072 + 0.25 * np.maximum(0, -z), np.abs(z) - 0.090)
        arc = -(0.168 + 0.035 * step(0.93, 0.75, p[2]) - 1.5 * (p[0] - 0.09) ** 2 - 2.0 * np.maximum(0, p[0] - 0.15) ** 1.5)
        return np.maximum(np.abs(p[1] - arc) - 0.007 - off, outline), outline
    f.sculpt(lambda p: tasset(p, 0)[0], (0.02, -0.26, 0.72), (0.26, 0.0, 0.96), STEEL, PLATE, "auto", voxel=0.0062)
    f.sculpt(lambda p: np.maximum(tasset(p, 0.004)[0], -tasset(p, 0)[1] - 0.011), (0.02, -0.26, 0.72), (0.26, 0.0, 0.96), GOLD, GILT, "auto", voxel=0.0055)

    # legs: thigh plate, knee with a wing, greave with a ridge, plated shoe
    leg = lambda p: legs(p, b)
    out_x = b.hip + 0.01

    def cuisse(p):
        return np.maximum(leg(p) - 0.022 - 0.006 * bump(p[2] - 0.545, 0.012), np.maximum(between(p[2], 0.530, 0.75), p[1] - 0.045))
    f.sculpt(cuisse, (0.0, -0.17, 0.5), (0.27, 0.15, 0.78), STEEL, PLATE, "thigh", voxel=0.0075)
    f.sculpt(lambda p: joined(0.012, np.maximum(ell(p, (out_x, -0.018, Z_KNEE + 0.004), (0.075, 0.080, 0.074)), p[1] - 0.02),
                              np.maximum(ell(p, (out_x + 0.066, 0.005, Z_KNEE + 0.004), (0.016, 0.050, 0.050)), -0.2 + 0 * p[0]))
             - 0.010 * bump(p[2] - Z_KNEE, 0.009) * (p[1] < 0),
             (0, -0.13, 0.36), (0.25, 0.09, 0.56), STEEL, PLATE, "auto", voxel=0.0065)

    def greave(p, off=0.018):
        ridge = 0.012 * bump(p[0] - out_x, 0.022) * (p[1] < 0)
        flare = 0.010 * bump(p[2] - 0.400, 0.014) + 0.008 * bump(p[2] - 0.13, 0.014)
        return np.maximum(leg(p) - off - ridge - flare, between(p[2], 0.120, 0.405))
    f.sculpt(greave, (0, -0.13, 0.1), (0.25, 0.14, 0.43), STEEL, PLATE, "shin", voxel=0.0068)
    f.sculpt(lambda p: np.maximum(leg(p) - 0.024 - 0.0, np.minimum(np.abs(p[2] - 0.335), np.abs(p[2] - 0.205)) - 0.010),
             (0, -0.13, 0.18), (0.25, 0.14, 0.37), LEATHER, HIDE, "shin", voxel=0.006)
    f.sculpt(lambda p: feet(p, b, 1.0) - 0.012 - 0.005 * (((-p[1] * 26) % 1) ** 2) * step(0.02, -0.03, p[1]), (0, -0.23, 0), (0.25, 0.13, 0.17),
             STEEL, PLATE, "auto", voxel=0.0062)
    f.sculpt(lambda p: np.maximum(feet(p, b, 1.0) - 0.018, p[2] - 0.018), (0, -0.24, 0), (0.25, 0.14, 0.03), DARK_LEATHER, HIDE, "auto", voxel=0.0062)

    # shoulders: a cap and three lames, brass at the edges, cloth hung from the cap's back
    def pauldron(i, off, trim=False):
        lo, hi = ((-0.085, 0.052), (0.020, 0.092), (0.062, 0.130), (0.100, 0.165))[i]
        r_ = (0.126, 0.118, 0.109, 0.100)[i]

        def field(p):
            q = in_arm(p, b)
            d = np.abs(ell(q, (0.020 + 0.022 * i, 0.0, -0.004), (0.150, r_, r_))) - 0.0065 - off
            edge = np.maximum(between(q[0], lo + 0.0, hi - 0.12 * np.abs(q[1])), -q[2] - 0.045 + 0.35 * np.maximum(0, q[0]))
            if trim:
                d = np.maximum(d, (hi - 0.12 * np.abs(q[1]) - 0.013) - q[0])
            return np.maximum(d, edge)
        return field

    box_ = ((0.10, -0.15, 1.16), (0.48, 0.15, 1.55))
    for i in range(4):
        f.sculpt(pauldron(i, 0), *box_, STEEL, PLATE, arm_share((0.45, 0.62, 0.8, 0.95)[i]), voxel=0.0065)
        f.sculpt(pauldron(i, 0.004, True), *box_, GOLD, GILT, arm_share((0.45, 0.62, 0.8, 0.95)[i]), voxel=0.0055)

    def mantle(p):
        q = in_arm(p, b)
        d = np.abs(ell(q, (0.015, 0.0, 0.004), (0.156, 0.133, 0.128))) - 0.008 - 0.004 * np.sin(q[1] * 75)
        return np.maximum(d, np.maximum(between(q[0], -0.10, 0.018 - 0.5 * np.abs(q[1])), -q[2] + 0.01))
    f.sculpt(mantle, *box_, CLOTH_GREY, DYED, arm_share(0.45), True, voxel=0.0065)

    # arms: plate above the elbow, elbow cop, vambrace, gauntlet with a flared cuff
    arm = lambda p: arms(p, b)
    along = lambda p: in_arm(p, b)
    f.sculpt(lambda p: np.maximum(arm(p) - 0.020, between(along(p)[0], 0.155, 0.235)), (0.2, -0.12, 1.1), (0.6, 0.12, 1.4), STEEL, PLATE, "upper", voxel=0.0068)
    f.sculpt(lambda p: np.minimum(ell(along(p), (UPPER_ARM, 0.012, 0), (0.056, 0.068, 0.064)), ell(along(p), (UPPER_ARM, 0.03, 0.055), (0.045, 0.050, 0.014)))
             - 0.008 * bump(along(p)[0] - UPPER_ARM, 0.008), (0.3, -0.12, 1.05), (0.6, 0.12, 1.35), STEEL, PLATE, "auto", voxel=0.0062)

    def vambrace(p, off=0.015):
        u = along(p)[0]
        return np.maximum(arm(p) - off - 0.007 * bump(u - 0.335, 0.010), between(u, 0.325, 0.50))
    f.sculpt(vambrace, (0.4, -0.12, 0.95), (0.75, 0.12, 1.25), STEEL, PLATE, "lower", voxel=0.0062)

    def cuff(p, off=0.0):
        q = along(p)
        return np.abs(np.hypot(q[1], q[2]) - 0.040 - 0.36 * np.maximum(0, 0.545 - q[0])) - 0.006 - off
    f.sculpt(lambda p: np.maximum(cuff(p), between(along(p)[0], 0.455, 0.562)), (0.45, -0.12, 0.9), (0.8, 0.12, 1.2), STEEL, PLATE, "lower", voxel=0.0058)
    f.sculpt(lambda p: np.maximum(cuff(p, 0.004), between(along(p)[0], 0.455, 0.468)), (0.45, -0.12, 0.9), (0.8, 0.12, 1.2), GOLD, GILT, "lower", voxel=0.0055)
    f.sculpt(lambda p: fist(along(p), 1.2), (0.55, -0.12, 0.8), (0.85, 0.12, 1.1), LEATHER, HIDE, "hand", voxel=0.005)
    f.sculpt(lambda p: np.maximum(fist(along(p), 1.2) - 0.008, 0.016 - along(p)[2]) - 0.003 * np.sin(along(p)[0] * 230), (0.55, -0.12, 0.8), (0.85, 0.12, 1.1),
             STEEL, PLATE, "hand", voxel=0.005)

    # belts, buckle, pouch, a strap over the chest
    ring_ = lambda p, z, off: np.maximum(np.abs(tube(p, (0, 0.010), 0.192 + off, 0.168 + off)) - 0.009, np.abs(p[2] - z) - 0.022)
    f.sculpt(lambda p: ring_(p, 1.052, 0.006), (0, -0.23, 1.0), (0.24, 0.23, 1.10), LEATHER, HIDE, "spine", voxel=0.006)
    f.sculpt(lambda p: np.maximum(brick(p, (0, -0.182, 1.052), (0.040, 0.010, 0.033), 0.008), -brick(p, (0, -0.182, 1.052), (0.022, 0.05, 0.017), 0.006)),
             (0, -0.22, 1.0), (0.06, -0.14, 1.1), GOLD, GILT, "spine", voxel=0.0045)
    f.sculpt(lambda p: joined(0.004, brick(p, (-0.205, -0.075, 0.965), (0.030, 0.045, 0.045), 0.016, (0, 0, 0.35)),
                              brick(p, (-0.215, -0.078, 0.988), (0.034, 0.050, 0.024), 0.012, (0, 0, 0.35))),
             (-0.29, -0.16, 0.88), (-0.13, 0.03, 1.04), LEATHER, HIDE, "hips", voxel=0.005, both=False)


def collar(f):
    r = np.random.default_rng(9)
    roots, ways = [], []
    for i in range(1500):
        a, k = r.uniform(0, 2 * math.pi), r.uniform(0.0, 1.0)
        front = max(0.0, -math.sin(a))
        x, y = (0.105 + 0.110 * k) * math.cos(a), (0.100 + 0.045 * k) * math.sin(a) + 0.03
        z = 1.462 - 0.050 * k - 0.05 * front ** 2
        roots.append((x, y, z))
        ways.append((math.cos(a) + r.normal(0, 0.3), math.sin(a) + r.normal(0, 0.3), 0.55 - 0.7 * k + r.normal(0, 0.25)))
    colors = [(0.24, 0.150, 0.088), (0.13, 0.078, 0.045), (0.36, 0.245, 0.155)]
    for i, c in enumerate(colors):
        f.strands(roots[i::3], ways[i::3], 0.062, 0.0085, c, LOCKS, "chest", bend=(0, 0, -0.55), seed=i + 3, steps=4)
    f.sculpt(lambda p: np.sqrt((np.hypot(p[0] / 1.18, p[1] - 0.03) - 0.125) ** 2 + (p[2] - 1.425 + 0.05 * np.clip(-p[1] * 6, 0, 1)) ** 2) - 0.032,
             (0, -0.18, 1.33), (0.22, 0.22, 1.48), (0.13, 0.078, 0.045), LOCKS, "chest", voxel=0.008)


def sword(f):
    """Along +Z from the grip, the flat towards +X; the edge lies in Y."""
    rows, points, faces = [], [], []
    for z, half, thick in [(0.055, 0.047, 0.0105), (0.30, 0.044, 0.010), (0.62, 0.040, 0.009), (0.82, 0.034, 0.008), (0.90, 0.020, 0.006), (0.945, 0.002, 0.002)]:
        groove = 0.45 if z < 0.7 else 1.0
        rows.append([(0, half), (thick * 0.75, half * 0.62), (thick, half * 0.30), (thick * groove, 0),
                     (thick, -half * 0.30), (thick * 0.75, -half * 0.62), (0, -half), (-thick * 0.75, -half * 0.62), (-thick, -half * 0.30),
                     (-thick * groove, 0), (-thick, half * 0.30), (-thick * 0.75, half * 0.62)])
        points += [(x, y, z) for x, y in rows[-1]]
    n = 12
    faces = [(j * n + i, j * n + (i + 1) % n, (j + 1) * n + (i + 1) % n, (j + 1) * n + i) for j in range(len(rows) - 1) for i in range(n)]
    faces += [tuple(range(n))[::-1], tuple(range(len(points) - n, len(points)))]
    f.mesh(np.array(points), faces, BLADE_STEEL, PLATE, "weapon", smooth=False)
    f.sculpt(lambda p: joined(0.012, cap([p[0], np.abs(p[1]), p[2]], (0, 0, 0.048), (0, 0.085, 0.052), 0.015, 0.012),
                              cap([p[0], np.abs(p[1]), p[2]], (0, 0.085, 0.052), (0, 0.118, 0.074), 0.012, 0.010),
                              ell([p[0], np.abs(p[1]), p[2]], (0, 0.122, 0.079), (0.016,) * 3), ell(p, (0, 0, 0.050), (0.021, 0.034, 0.024))),
             (-0.04, -0.15, 0), (0.04, 0.15, 0.11), GOLD, GILT, "weapon", voxel=0.0045, both=False)
    f.lathe([(z, 0.0165 + 0.0022 * math.sin(z * 420)) for z in np.linspace(-0.085, 0.045, 40)], LEATHER, HIDE, "weapon", 16)
    f.lathe([(-0.128, 0.001), (-0.126, 0.014), (-0.118, 0.024), (-0.105, 0.028), (-0.092, 0.024), (-0.084, 0.015), (-0.080, 0.001)], GOLD, GILT, "weapon", 20)


def shield(f):
    """Flat side at z = 0, the face bulging towards +Z; painted boards, steel rim, brass boss."""
    r = 0.285
    dome = lambda q: 0.070 * (1 - (q / r) ** 2)
    f.lathe([(dome(q) + 0.004, q) for q in np.linspace(r - 0.02, 0.075, 12)], CLOTH_GREY, DYED, "shield", 72, cloth=True)
    f.lathe([(-0.004, 0.02)] + [(dome(q) - 0.012, q) for q in np.linspace(0.03, r - 0.01, 8)], WOOD, TIMBER, "shield", 48)
    f.lathe([(-0.016, r - 0.016), (-0.017, r + 0.004), (-0.004, r + 0.016), (0.012, r + 0.012), (0.018, r - 0.004), (0.022, r - 0.026), (0.012, r - 0.034)],
            STEEL, PLATE, "shield", 72)
    f.lathe([(0.060, 0.100), (0.071, 0.098), (0.074, 0.082), (0.080, 0.070), (0.104, 0.056), (0.122, 0.034), (0.132, 0.014), (0.150, 0.001)],
            GOLD, GILT, "shield", 40)
    # four steel straps from boss to rim, forked at the end, with rivets
    points = []

    def bands(p):
        a = np.arctan2(p[1], p[0])
        q = np.hypot(p[0], p[1])
        a = (a + math.pi / 4) % (math.pi / 2) - math.pi / 4
        x, y = q * np.cos(a), np.abs(q * np.sin(a))
        z = p[2] - 0.070 * (1 - (q / r) ** 2)
        flare = 0.013 + 0.03 * step(0.17, 0.255, x)
        body_ = np.maximum(np.maximum(y - flare, 0.004 + 0.022 * step(0.19, 0.26, x) - 0.013 - y), np.maximum(np.abs(z - 0.004) - 0.008, between(x, 0.09, r - 0.012)))
        nail = np.sqrt((x - 0.155) ** 2 + y ** 2 + (z - 0.010) ** 2) - 0.010
        return np.minimum(body_, nail)
    f.sculpt(bands, (-0.3, -0.3, -0.02), (0.3, 0.3, 0.10), STEEL, PLATE, "shield", voxel=0.0055, both=False)
    nails = [(0.283 * math.cos(a), 0.283 * math.sin(a), 0.020) for a in np.arange(12) * math.pi / 6 + 0.26]
    f.sculpt(lambda p: np.minimum.reduce([ell(p, c, (0.011, 0.011, 0.009)) for c in nails]), (-0.31, -0.31, 0), (0.31, 0.31, 0.04), GOLD, GILT, "shield", voxel=0.005, both=False)


# ---------------------------------------------------------------- gear (M1-33)
# Looks by rarity, each a layer of its own: weapons w0 to w2, added armour a1 and a2 (none for the
# plain look). Silhouette and colour first: w1 a long, broad blade that glows pale blue, w2 a huge
# waved golden blade with a burning core; a1 blackened blue steel with bright edges, round shoulder
# domes, two short horns; a2 gilt, spiked shoulders, a pair of tall wings on the helm.
def blade(f, rows, color, material, groove=1.0):
    """A blade along +Z: rows of (z, half width, half thickness)."""
    points = []
    for z, half, thick in rows:
        points += [(x, y, z) for x, y in (
            (0, half), (thick * 0.75, half * 0.62), (thick, half * 0.30), (thick * groove, 0),
            (thick, -half * 0.30), (thick * 0.75, -half * 0.62), (0, -half), (-thick * 0.75, -half * 0.62), (-thick, -half * 0.30),
            (-thick * groove, 0), (-thick, half * 0.30), (-thick * 0.75, half * 0.62))]
    n = 12
    faces = [(j * n + i, j * n + (i + 1) % n, (j + 1) * n + (i + 1) % n, (j + 1) * n + i) for j in range(len(rows) - 1) for i in range(n)]
    faces += [tuple(range(n))[::-1], tuple(range(len(points) - n, len(points)))]
    f.mesh(np.array(points), faces, color, material, "weapon", smooth=False)


def hilt(f, guard, pommel, guard_color, material, grip_color):
    """A crossguard of curves in the Y-Z plane, a grip and a round pommel."""
    f.cords([np.array([(0, k * y, z) for y, z in guard]) for k in (1, -1)], lambda t: 0.021 * (1 - 0.6 * t), guard_color, material, "weapon", seg=8, up=(1, 0, 0))
    f.lathe([(z, 0.020 + 0.0025 * math.sin(z * 420)) for z in np.linspace(-0.125, 0.045, 40)], grip_color, HIDE, "weapon", 16)
    f.lathe([(-0.128 - pommel, 0.001), (-0.128 - pommel * 0.7, pommel * 0.7), (-0.128 - pommel * 0.3, pommel * 0.75), (-0.118, 0.016)], guard_color, material, "weapon", 16)


def sword_fine(f):
    blade(f, [(0.06, 0.070, 0.014), (0.16, 0.058, 0.014), (0.70, 0.066, 0.013), (0.92, 0.074, 0.012), (1.04, 0.040, 0.008), (1.13, 0.002, 0.002)], ICE, PLATE, 0.4)
    # the light in it, standing a little proud of both flats
    f.lathe([(0.09, 0.004), (0.20, 0.019), (0.80, 0.022), (0.98, 0.004)], ICE_GLOW, LIGHT, "weapon", 8)
    hilt(f, ((0.0, 0.050), (0.09, 0.046), (0.16, 0.075), (0.185, 0.130)), 0.045, BRIGHT, PLATE, DARK_LEATHER)
    f.sculpt(lambda p: ell(p, (0, 0, 0.052), (0.034, 0.040, 0.036)), (-0.05, -0.05, 0.01), (0.05, 0.05, 0.10), ICE_GLOW, LIGHT, "weapon", voxel=0.004, both=False)


def sword_legend(f):
    rows = []
    for z in np.linspace(0.07, 1.12, 36):
        wave = 1 + 0.30 * math.sin((z - 0.07) * 24)
        rows.append((z, (0.092 - 0.020 * z) * wave, 0.015))
    blade(f, rows + [(1.22, 0.046, 0.010), (1.33, 0.002, 0.002)], SUN, GILT, 0.5)
    f.lathe([(0.08, 0.008), (0.18, 0.033), (0.90, 0.032), (1.18, 0.004)], EMBER, LIGHT, "weapon", 8)
    hilt(f, ((0.0, 0.055), (0.11, 0.040), (0.20, 0.070), (0.23, 0.160), (0.20, 0.230)), 0.058, SUN, GILT, (0.22, 0.02, 0.02))
    hilt(f, ((0.04, 0.050), (0.10, -0.005), (0.19, -0.025)), 0.01, SUN, GILT, (0.22, 0.02, 0.02))
    f.sculpt(lambda p: ell(p, (0, 0, 0.055), (0.044, 0.050, 0.048)), (-0.06, -0.07, 0.0), (0.06, 0.07, 0.12), EMBER, LIGHT, "weapon", voxel=0.004, both=False)


def armour_fine(f, b):
    dome(f, b, NIGHT_STEEL, PLATE, BRIGHT, PLATE, 0.158, (0.055, 0.035))
    # two horns curving up from the temples
    horn = lambda k: np.array([(k * x, y, z) for x, y, z in ((0.110, -0.02, 1.690), (0.170, -0.02, 1.705), (0.212, -0.01, 1.755), (0.222, 0.0, 1.830), (0.205, 0.005, 1.885))])
    f.cords([horn(1), horn(-1)], lambda t: 0.034 * (1 - t) + 0.003, BRIGHT, PLATE, "head", seg=10, up=(0, 1, 0))
    f.sculpt(lambda p: ell(p, (0.115, -0.02, 1.690), (0.035, 0.045, 0.045)), (0.07, -0.08, 1.63), (0.17, 0.04, 1.75), NIGHT_STEEL, PLATE, "head", voxel=0.0045)
    shield_rim(f, BRIGHT, PLATE, NIGHT_STEEL, 0.0)


def armour_legend(f, b):
    dome(f, b, SUN, GILT, BRIGHT, PLATE, 0.175, (0.060, 0.042))
    spikes(f, b, [((0.0, 0.0, 0.17), (-0.02, 0.0, 0.26), (-0.055, 0.0, 0.335)),
                  ((0.09, -0.06, 0.16), (0.115, -0.085, 0.235), (0.11, -0.10, 0.30)),
                  ((0.09, 0.06, 0.16), (0.115, 0.085, 0.235), (0.11, 0.10, 0.30))], 0.040, SUN, GILT)
    # wings: a fan of long feathers on each side of the helm, sweeping up and back
    for k in (1, -1):
        for i, (long, lean) in enumerate(((0.36, 0.0), (0.30, 0.45), (0.23, 0.9))):
            curve = [(k * (0.112 + 0.13 * math.sin(t * 1.5) * (1 - 0.2 * i)), -0.02 + (0.03 + 0.22 * lean) * t * t * long * 3,
                      1.665 + long * t * (1 - 0.35 * lean)) for t in np.linspace(0, 1, 8)]
            f.cords([np.array(curve)], lambda t: 0.038 * math.sin(math.pi * (0.22 + 0.78 * t)) + 0.002, SUN if i else (1.0, 0.78, 0.25), GILT, "head", seg=8, flat=0.4, up=(0, 1, 0))
    f.sculpt(lambda p: ell(p, (0.115, -0.02, 1.665), (0.038, 0.05, 0.05)), (0.07, -0.08, 1.60), (0.18, 0.04, 1.73), EMBER, LIGHT, "head", voxel=0.0045)
    shield_rim(f, SUN, GILT, SUN, 0.075)


def shield_rim(f, color, material, boss, spike):
    """A broad second rim round the shield, studded, or with spikes that long."""
    r = 0.285
    f.lathe([(-0.020, r - 0.004), (-0.020, r + 0.030), (0.004, r + 0.040), (0.026, r + 0.026), (0.030, r - 0.008)], color, material, "shield", 72)
    f.sculpt(lambda p: np.minimum.reduce([ell(p, (0.300 * math.cos(a), 0.300 * math.sin(a), 0.026), (0.026, 0.026, 0.024)) for a in np.arange(8) * math.pi / 4 + 0.4]),
             (-0.34, -0.34, -0.01), (0.34, 0.34, 0.07), boss, material, "shield", voxel=0.005, both=False)
    if spike:
        curves = [np.array([(x * math.cos(a), x * math.sin(a), 0.006) for x in np.linspace(r + 0.03, r + 0.03 + spike, 4)]) for a in np.arange(8) * math.pi / 4 + 0.0]
        f.cords(curves, lambda t: 0.030 * (1 - t) + 0.002, color, material, "shield", seg=8)


def cloths(f, b):
    # the cloak: cut wide, laid in folds, held along the shoulders
    rows, cols = 26, 45
    shape, hold = np.zeros((rows, cols, 3)), np.zeros((rows, cols))
    for j in range(rows):
        v = j / (rows - 1)
        for i in range(cols):
            u = 2 * i / (cols - 1) - 1
            fold = math.cos(u * 6.5 * math.pi) * (0.010 + 0.034 * v)
            wide = 0.215 + 0.13 * v
            y = 0.105 + 0.085 * v - 0.14 * abs(u) ** 2.5 * (1 - 0.5 * v) + fold + 0.05 * step(0, 0.12, v)
            shape[j, i] = (wide * u + 0.012 * v * math.sin(u * 21), y, 1.432 - 0.035 * abs(u) ** 2 - (1.432 - 0.10) * v)
        hold[j] = 1.0 if j == 0 else 0.25 if j == 1 else 0.0
    cloak = f.drape(shape, hold, "chest", drag=2.6, body=1.3)
    f.sheet(cloak, CLOTH_GREY, DYED, True, thick=0.010)
    f.sheet(cloak, GOLD, WEAVE, rows=(rows - 3, rows - 1), off=0.004, thick=0.012)

    # the tail of the surcoat; the cloak hides the back
    for front in (1,):
        rows, cols = 15, 13
        shape = np.zeros((rows, cols, 3))
        for j in range(rows):
            v = j / (rows - 1)
            for i in range(cols):
                u = 2 * i / (cols - 1) - 1
                out = 0.172 + 0.055 * v + 0.010 * math.cos(u * 3 * math.pi) * (0.3 + v)
                shape[j, i] = ((0.082 + 0.025 * v) * u, -front * out + 0.012, 1.035 - 0.47 * v + 0.02 * abs(u) * v)
        hold = np.zeros((rows, cols))
        hold[:2] = 1.0
        tail = f.drape(shape, hold, "hips", drag=2.0)
        f.sheet(tail, CLOTH_GREY, DYED, True, thick=0.009)
        f.sheet(tail, GOLD, WEAVE, rows=(rows - 3, rows - 1), off=-0.004 * front, thick=0.012)
        f.sheet(tail, GOLD, WEAVE, cols=(0, 2), off=-0.004 * front, thick=0.012)
        f.sheet(tail, GOLD, WEAVE, cols=(cols - 2, cols), off=-0.004 * front, thick=0.012)


# The blow, from the right hip's side all the way round to behind the left: a short pull-back, four
# frames of strike, a held follow-through, two frames of recovery. Twist, lean, then angle and height
# of upper arm, forearm and sword, the sword's size, the lunge, and the shield arm's swing back.
SWING = (
    (-0.75, -0.06, -112, 0.10, -150, 0.45, -172, 0.70, 1.05, 0.15, 0.0),
    (-0.45, 0.10, -88, 0.10, -100, 0.15, -112, 0.22, 1.12, 0.65, 0.3),
    (0.05, 0.24, -50, 0.00, -42, 0.02, -40, 0.05, 1.16, 1.0, 0.7),
    (0.45, 0.30, -20, -0.05, 12, 0.00, 30, 0.00, 1.18, 1.05, 1.0),
    (0.78, 0.32, 8, -0.15, 52, -0.05, 92, 0.00, 1.18, 1.0, 1.0),
    (0.95, 0.28, 20, -0.35, 80, -0.15, 138, 0.10, 1.12, 0.9, 0.9),
    (0.55, 0.16, 0, -0.80, 50, -0.25, 78, 0.45, 1.03, 0.5, 0.5),
    (0.18, 0.05, -35, -1.40, -5, -0.60, 5, 0.70, 1.00, 0.15, 0.1),
)


def make_warrior(root):
    f = Figure(HERO, root)
    f.bulk = 1.12
    face(f, HERO, SKIN, 0.0, 1.1, brow=BEARD)
    beard(f)
    helm(f)
    plume(f)
    armour(f, HERO)
    collar(f)
    shield(f)
    cloths(f, HERO)
    for name, make in (("w0", sword), ("w1", sword_fine), ("w2", sword_legend)):
        f.layer = name
        make(f)
    for name, make in (("a1", armour_fine), ("a2", armour_legend)):
        f.layer = name
        make(f, HERO)
    f.layer = None

    def pose_at(clip, t, camera=None):
        turn = 2 * math.pi * t
        s, c = math.sin(turn), math.cos(turn)
        q = still(HERO, 0.045, 0.09)
        arm_l = [way(0.42, 0.02, -0.90), way(0.12, -0.80, -0.42)]
        arm_r = [way(-0.46, 0.10, -0.88), way(-0.22, -0.55, -0.72)]
        face_, blade, size = way(0.62, -0.78, 0.16), way(-0.26, -0.80, 0.42), 1.0
        flat = None
        if clip == "idle":
            q["root"] = (-0.012, 0, -0.022 + 0.004 * s)
            q["chest"] = (0.02 + 0.025 * s, -0.02, 0.0)
            q["head"] = (0.02 - 0.02 * s, 0, 0.05 * c)
            blade = way(-0.26, -0.80, 0.42 + 0.05 * s)
            arm_r[1] = way(-0.22, -0.55, -0.72 + 0.03 * s)
        elif clip == "run":
            a = running(q, HERO, t, 1.05, 0.92, 0.22, 0.22)
            arm_l = [way(0.46, 0.25 * a + 0.05, -0.85), way(0.10, -0.80, -0.30 - 0.12 * a)]
            face_ = way(0.66, -0.72, 0.18)
            arm_r = [way(-0.42, 0.18 - 0.55 * a, -0.80), way(-0.30, -0.55 - 0.35 * a, -0.50 - 0.15 * a)]
            blade = way(-0.42, -0.30 - 0.25 * a, 0.80)
        elif clip == "swing":
            twist, lean, ua, uh, la, lh, angle, high, size, stride, back = smooth_table(SWING, t * (len(SWING) - 1))
            q["pelvis"], q["spine"], q["chest"] = (lean * 0.4, 0, twist * 0.40), (lean * 0.3, 0, twist * 0.30), (lean * 0.3, 0, twist * 0.30)
            q["head"] = (-lean * 0.5, 0, -twist * 0.75)
            q["root"] = (0, -0.09 * stride, -0.022 - 0.075 * stride)
            x = HERO.hip + 0.03
            q["leg.l"] = ((x + 0.02, -0.06 - 0.32 * stride, Z_ANKLE), 0.0, 0.10, 0.0)
            q["leg.r"] = ((x + 0.03, 0.05 + 0.24 * stride, Z_ANKLE + 0.035 * stride), 0.42 * stride, 0.45, 0.42 * stride)
            # Seen end on a sword is a dot: away from the viewer it points up, towards them down.
            if camera is not None:
                ahead = level(angle, 0).dot(Vector((camera.x, camera.y, 0)).normalized())
                high = mix(high, -0.45, ahead) if ahead > 0 else high - 0.65 * ahead
                flat = camera
            arm_r, blade = [level(ua, uh), level(la, lh)], level(angle, high)
            arm_l = [way(0.62, mix(-0.10, 0.50, back), -0.66), way(0.45, mix(-0.75, 0.0, back), -0.55)]
            face_ = way(0.88, mix(-0.55, 0.12, back), 0.22)
        elif clip == "down":
            # Sinks to one knee, the sword's point on the floor, the head hanging.
            kneeling(q, HERO, t * 1.1)
            k = ease(t * 1.1)
            arm_l = [way(0.50, mix(0.02, -0.35, k), -0.80), way(0.25, -0.75, mix(-0.42, -0.55, k))]
            face_ = way(0.55, -0.70, mix(0.16, 0.55, k))
            arm_r = [way(-0.46, mix(0.10, -0.55, k), -0.80), way(mix(-0.22, -0.05, k), -0.75, mix(-0.72, -0.30, k))]
            blade = way(-0.26, -0.80, 0.42).lerp(way(-0.20, -0.75, -0.60), k).normalized()

        q["arm.l"] = (*arm_l, face_.cross(arm_l[1]))
        q["arm.r"] = (*arm_r, blade)

        def hold_sword(grip):
            edge, blade = arm_r[1], q["arm.r"][2]
            if clip == "down" and grip("r")[2] + 0.95 * blade.z < 0.012:
                # the point rests on the floor and does not sink into it
                z = (0.012 - grip("r")[2]) / 0.95
                blade = (Vector((blade.x, blade.y, 0)).normalized() * math.sqrt(1 - z * z)) + Vector((0, 0, z))
            if flat is None:
                m = basis(blade, edge)
            else:
                m = basis(blade, blade.cross(flat) if blade.cross(flat).dot(edge) > 0 else flat.cross(blade))
            # local Z along the blade, Y along the edge
            return placed_at(Matrix((-m.col[2], m.col[1], m.col[0])).transposed(), grip("r"), size)

        def hold_shield(grip):
            m = basis(face_, arm_l[1])
            return placed_at(Matrix((m.col[1], m.col[2], m.col[0])).transposed(), grip("l", (-0.07, 0, 0)) + 0.062 * np.array(face_))
        q["things"] = lambda grip, carried: {"weapon": hold_sword(grip), "shield": hold_shield(grip)}
        return q
    return f, pose_at


def render_entry(entry, out, only):
    render_figure(entry, out, only, make_warrior)
