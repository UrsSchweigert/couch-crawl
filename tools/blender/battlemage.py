"""The Battlemage: a tall gaunt man in a long midnight coat, open in front over a blackened breast
plate. A high flared collar, ash-grey hair swept back, a pointed beard, one plated shoulder, a heavy
book on the hip, and a war staff with a moon-shaped blade round a crystal; a spell turns over his
left hand. Collar, cuffs, sash and the lining and hem of the coat take the player's colour. An
original design, sculpted and moved by sculpt.py like the others."""

include("heroes.py")
include("trunk.py")

MIDNIGHT, INK = (0.040, 0.041, 0.120), (0.034, 0.033, 0.060)
BLACKENED, SILVER = (0.115, 0.120, 0.155), (0.66, 0.69, 0.76)
ASH, ASH_DARK = (0.50, 0.50, 0.53), (0.13, 0.125, 0.135)
SKIN_PALE = (0.50, 0.295, 0.215)
AMETHYST, VIOLET = (0.46, 0.20, 1.0), (0.17, 0.03, 0.80)

MAGE = Build(shoulder=0.196, hip=0.096, chest=(0.156, 0.108), waist=(0.118, 0.090), pelvis=0.138, limb=0.94, neck=0.046,
             size=0.965, bright=1.5)
MOON = 0.83  # from the hand to the crystal of the staff


# ---------------------------------------------------------------- head
def mane(f):
    """Hair combed straight back from a high brow, its ends standing off the nape; a pointed beard."""
    def cap_(p):
        d = ell(p, (0, 0.026, 1.664), (0.096, 0.116, 0.108))
        d = cut(d, -ell(p, (0, -0.138, 1.590), (0.078, 0.104, 0.096)), 0.010)
        return join(d, ell(p, (0, 0.105, 1.575), (0.074, 0.045, 0.075)), 0.03)
    f.sculpt(cap_, (0, -0.13, 1.48), (0.12, 0.17, 1.80), ASH_DARK, LOCKS, "head", voxel=0.005)
    r = np.random.default_rng(12)
    combed = []
    for i in range(330):
        x0 = r.uniform(-0.099, 0.099)
        round_ = math.sqrt(max(0.03, 1 - (x0 / 0.104) ** 2))
        start = -1.02 + 1.25 * abs(x0 / 0.1) ** 2.2 + r.uniform(-0.06, 0.25)
        late, off, long = r.uniform(0, 6.28), r.uniform(0.0, 0.010), r.uniform(0.75, 1.15)
        points = []
        for t in np.linspace(0, 1, 15):
            a = mix(start, 2.0, t)
            lift = off + 0.022 * bump(a + 0.45, 0.55) + 0.004 * math.sin(a * 5 + late)
            y, z = 0.028 + (0.122 + lift) * round_ * math.sin(a), 1.662 + (0.114 + lift) * round_ * math.cos(a)
            tail = max(0.0, t - 0.72) / 0.28
            y += 0.012 * long * tail
            z += -0.100 * long * tail + 0.045 * long * tail ** 3
            points.append((x0 * (1 - 0.15 * tail) + 0.004 * math.sin(6 * t + late), y, z))
        combed.append(np.array(points))
    for i, shade in enumerate((1.0, 0.62, 1.35, 0.30)):
        f.cords(combed[i::4], lambda t: 0.0092 * (1 - 0.8 * t ** 2.5), tuple(min(0.85, c * shade) for c in ASH), LOCKS, "head", seg=5)

    def beard_(p):
        d = joined(0.012, ell(p, (0, -0.092, 1.487), (0.030, 0.024, 0.028)), cap(p, (0, -0.104, 1.470), (0, -0.128, 1.392), 0.021, 0.004),
                   cap(p, (0.030, -0.070, 1.505), (0.062, -0.030, 1.545), 0.012, 0.007))
        d = join(d, cap(p, (0.006, -0.121, 1.551), (0.034, -0.107, 1.530), 0.0065, 0.004), 0.004)
        d = join(d, cap(p, (0.034, -0.107, 1.530), (0.040, -0.098, 1.490), 0.0055, 0.006), 0.006)
        return d + 0.0028 * np.sin(p[0] * 300 + 2 * np.sin(p[2] * 45))
    f.sculpt(beard_, (0, -0.15, 1.37), (0.09, 0.0, 1.57), (0.27, 0.265, 0.285), LOCKS, "head", voxel=0.0036)


def collar_high(f):
    """Stands up behind the head like an open hand and leaves the throat free."""
    c = (0, 0.028)

    def shell(p, off=0.0):
        up = np.maximum(0, p[2] - 1.425)
        a = np.arctan2(np.abs(p[0]), -(p[1] - c[1]))
        out = 0.090 + 0.40 * up + 0.22 * up * bump(a - 1.95, 0.55) + 0.20 * up * step(2.2, 2.9, a)
        return np.abs(tube(p, c, out, out * 1.02) - 0.003 * np.sin(a * 16)) - 0.0065 - off, a

    def edge(p, a):
        """Below 0 inside: open in front, two points behind the ears, a dip at the nape."""
        top = 1.485 + 0.070 * step(0.75, 1.3, a) + 0.180 * bump(a - 2.05, 0.42) + 0.105 * step(2.0, 2.9, a)
        return np.maximum.reduce([p[2] - top, 1.415 - p[2], 0.62 - a])

    def cloth_(p):
        d, a = shell(p)
        return np.maximum(d, edge(p, a))

    def trim(p):
        d, a = shell(p, 0.0045)
        e = edge(p, a)
        return np.maximum.reduce([d, e, -e - 0.012, 1.44 - p[2]])
    box_ = ((0, -0.22, 1.40), (0.36, 0.34, 1.84))
    f.sculpt(cloth_, *box_, CLOTH_GREY, DYED, "chest", True, voxel=0.0062)
    f.sculpt(trim, *box_, SILVER, PLATE, "chest", voxel=0.0055)


# ---------------------------------------------------------------- clothes
def mage_clothes(f, b):
    body, along, leg, arm = (lambda p: torso(p, b)), (lambda p: in_arm(p, b)), (lambda p: legs(p, b)), (lambda p: arms(p, b))

    # hose and tall boots with iron on the shins, seen where the coat falls open
    f.sculpt(lambda p: cut(join(leg(p) - 0.009 - crease(p[2], np.arctan2(p[1], p[0] - b.hip), 0.009, 70) * (0.35 + bump(p[2] - Z_KNEE - 0.04, 0.10)), body(p) - 0.009, 0.03),
                           np.maximum(p[2] - 1.0, 0.30 - p[2])), (0, -0.18, 0.28), (0.24, 0.18, 1.02), INK, WEAVE, voxel=0.0085)
    h = b.hip + 0.01

    def boot(p):
        shaft_ = np.maximum(leg(p) - 0.018 - crease(p[2], np.arctan2(p[1], p[0] - h), 0.007, 90) * bump(p[2] - 0.15, 0.07), between(p[2], 0.09, 0.43))
        return join(shaft_, feet(p, b, 0.98) - 0.005, 0.015)
    f.sculpt(boot, (0, -0.21, 0), (0.22, 0.14, 0.45), DARK_LEATHER, HIDE, voxel=0.0072)

    def greave(p, off=0.026):
        ridge = 0.014 * bump(p[0] - h, 0.020)
        top = 0.475 - 1.6 * (p[0] - h) ** 2 / 0.05
        return np.maximum(leg(p) - off - ridge - 0.008 * bump(p[2] - 0.40, 0.014), np.maximum(between(p[2], 0.135, top), p[1] - 0.012))
    f.sculpt(greave, (0, -0.15, 0.1), (0.24, 0.06, 0.52), BLACKENED, PLATE, "shin", voxel=0.0068)
    f.sculpt(lambda p: np.maximum(greave(p, 0.030), np.minimum(np.abs(p[2] - 0.155), np.abs(p[2] - 0.300)) - 0.010), (0, -0.15, 0.1), (0.24, 0.06, 0.36), SILVER, PLATE, "shin", voxel=0.0055)

    # the breast plate: blackened, ribbed below, a silver edge and a violet stone set into it
    def plate(p, off):
        keel = 0.014 * bump(p[0], 0.045) * (p[1] < 0) * step(1.42, 1.25, p[2])
        return body(p) - off - keel - 0.005 * np.sin(np.clip((p[2] - 1.03) * 75, 0, 9.42)) * (p[2] < 1.16)

    def limits(p):
        hole = 0.084 - np.sqrt((p[0] - b.shoulder - 0.005) ** 2 + (p[1] * 0.9) ** 2 + (p[2] - Z_SHOULDER) ** 2)
        neck_ = 0.080 - np.sqrt((p[0] / 1.15) ** 2 + p[1] ** 2 + (p[2] - 1.455) ** 2)
        return np.maximum.reduce([1.03 - p[2], p[2] - 1.435, hole, neck_])
    box_ = ((0, -0.24, 1.0), (0.26, 0.20, 1.46))
    f.sculpt(lambda p: cut(plate(p, 0.018), limits(p), 0.006), *box_, BLACKENED, PLATE, trunk(b), voxel=0.0075)
    f.sculpt(lambda p: np.maximum(plate(p, 0.024), np.maximum(limits(p), -limits(p) - 0.011)), *box_, SILVER, PLATE, trunk(b), voxel=0.006)
    f.sculpt(lambda p: np.maximum(ell(p, (0, -0.143, 1.285), (0.034, 0.018, 0.046)), -ell(p, (0, -0.165, 1.285), (0.020, 0.03, 0.030))), (0, -0.18, 1.22), (0.05, -0.10, 1.35), SILVER, PLATE, "chest", voxel=0.0038)
    gem(f, (0, -0.158, 1.285), 0.034, 0.019, AMETHYST, "chest")

    # the coat to the waist, and its sleeves; it stands open over the plate
    def gap(p):
        return np.maximum(p[0] - 0.052 - 0.20 * np.maximum(0, p[2] - 1.08), p[1] + 0.01)

    def coat(p, off=0.0):
        q = along(p)
        a = arm(p) - 0.019 - crease(q[0], np.arctan2(q[1], q[2]), 0.012, 72) * (0.35 + 0.9 * bump(q[0] - UPPER_ARM, 0.09))
        d = join(body(p) - 0.031 - 0.004 * np.sin(np.arctan2(p[0], -p[1]) * 18) * step(1.24, 1.05, p[2]), a, 0.03)
        return np.maximum(d - off, np.maximum(q[0] - 0.47, np.maximum(p[2] - 1.452, 0.985 - p[2])))
    f.sculpt(lambda p: cut(coat(p), -gap(p), 0.006), (0, -0.21, 0.96), (0.62, 0.20, 1.48), MIDNIGHT, WEAVE, trunk(b, True), voxel=0.0075)
    f.sculpt(lambda p: np.maximum.reduce([coat(p, 0.005), -gap(p), gap(p) - 0.013, p[1]]), (0, -0.21, 0.98), (0.20, 0.02, 1.44), SILVER, PLATE, trunk(b, True), voxel=0.0055)
    # a crescent stitched between the shoulder blades
    f.sculpt(lambda p: np.maximum.reduce([coat(p, 0.005), np.hypot(p[0], p[2] - 1.225) - 0.082, 0.070 - np.hypot(p[0], p[2] - 1.262), -p[1]]), (-0.10, 0.0, 1.12), (0.10, 0.20, 1.32), SILVER, PLATE, trunk(b, True), voxel=0.0048, both=False)
    # frogs across the chest, two on each side
    frogs = [np.array([(k * (0.070 + 0.20 * (z - 1.08)), -0.128 - 0.16 * bump(z - 1.25, 0.10) * 0.12, z), (k * (0.100 + 0.20 * (z - 1.08)), -0.134, z + 0.006), (k * (0.125 + 0.20 * (z - 1.08)), -0.112, z + 0.012)])
             for z in (1.13, 1.20) for k in (1, -1)]
    f.cords(frogs, lambda t: 0.0075, SILVER, PLATE, "auto", seg=6)

    # great turned-back cuffs
    def cuff(p, off=0.0):
        q = along(p)
        return np.abs(np.hypot(q[1], q[2]) - 0.056 - 0.34 * np.maximum(0, 0.500 - q[0]) - 0.003 * np.sin(np.arctan2(q[1], q[2]) * 8)) - 0.0075 - off
    f.sculpt(lambda p: np.maximum(cuff(p), between(along(p)[0], 0.375, 0.505)), (0.36, -0.14, 0.92), (0.68, 0.14, 1.26), CLOTH_GREY, DYED, "lower", True, voxel=0.006)
    f.sculpt(lambda p: np.maximum(cuff(p, 0.004), between(along(p)[0], 0.375, 0.389)), (0.36, -0.14, 0.92), (0.68, 0.14, 1.26), SILVER, PLATE, "lower", voxel=0.0052)

    # gloves; the right hand holds the staff, the left one is open
    f.sculpt(lambda p: np.maximum(arm(p) - 0.013, between(along(p)[0], 0.47, 0.555)), (0.45, -0.08, 0.90), (0.70, 0.08, 1.15), DARK_LEATHER, HIDE, "lower", voxel=0.0055)
    f.sculpt(lambda p: open_hand(along(p), 1.10) - 0.002, (0.50, -0.12, 0.76), (0.80, 0.12, 1.12), DARK_LEATHER, HIDE, left_hand(f), voxel=0.0045)
    f.sculpt(lambda p: fist(in_arm([-p[0], p[1], p[2]], b), 1.1), (-0.80, -0.11, 0.78), (-0.50, 0.11, 1.12), DARK_LEATHER, HIDE, "hand.r", voxel=0.0045, both=False)

    # the plated left shoulder: three lames with bright edges
    def lame(i, off, trim=False):
        lo, hi = ((-0.075, 0.060), (0.030, 0.100), (0.072, 0.142))[i]
        r_ = (0.112, 0.103, 0.094)[i]

        def field(p):
            q = along(p)
            d = np.abs(ell(q, (0.020 + 0.020 * i, 0.0, 0.002), (0.145, r_, r_ * 1.02))) - 0.0065 - off
            limit = np.maximum(between(q[0], lo, hi - 0.12 * np.abs(q[1])), -q[2] - 0.040 + 0.35 * np.maximum(0, q[0]))
            if trim:
                d = np.maximum(d, (hi - 0.12 * np.abs(q[1]) - 0.012) - q[0])
            return np.maximum(d, limit)
        return field
    box_ = ((0.08, -0.14, 1.14), (0.44, 0.14, 1.53))
    for i in range(3):
        f.sculpt(lame(i, 0), *box_, BLACKENED, PLATE, arm_share((0.45, 0.65, 0.85)[i]), voxel=0.0062, both=False)
        f.sculpt(lame(i, 0.004, True), *box_, SILVER, PLATE, arm_share((0.45, 0.65, 0.85)[i]), voxel=0.0055, both=False)

    # sash, belt and buckle
    ring_ = lambda p, off: np.abs(tube(p, (0, 0.008), 0.152 + off, 0.126 + off))
    f.sculpt(lambda p: np.maximum(ring_(p, 0.006) - 0.010 - 0.0035 * np.sin(p[2] * 260 + p[0] * 22), np.abs(p[2] - 1.015) - 0.047), (-0.21, -0.19, 0.95), (0.21, 0.19, 1.08), CLOTH_GREY, DYED, "spine", True, voxel=0.006, both=False)
    f.sculpt(lambda p: np.maximum(ring_(p, 0.017) - 0.0075, np.abs(p[2] - 1.018 - 0.10 * p[0]) - 0.015), (-0.21, -0.19, 0.96), (0.21, 0.19, 1.07), DARK_LEATHER, HIDE, "spine", voxel=0.0055, both=False)
    f.sculpt(lambda p: np.maximum(brick(p, (0, -0.152, 1.016), (0.034, 0.010, 0.030), 0.010), -brick(p, (0, -0.152, 1.016), (0.019, 0.05, 0.015), 0.006)), (0, -0.19, 0.97), (0.05, -0.12, 1.06), SILVER, PLATE, "spine", voxel=0.0042)

    # the book on the left hip, bound in iron, on two short chains; a scroll case behind on the right
    tilt = (0.10, -0.16, -0.30)
    at = (0.215, -0.030, 0.845)
    f.sculpt(lambda p: brick(p, at, (0.032, 0.072, 0.092), 0.010, tilt), (0.13, -0.15, 0.71), (0.31, 0.09, 0.98), (0.17, 0.045, 0.060), HIDE, "hips", voxel=0.0052, both=False)
    f.sculpt(lambda p: brick(p, at, (0.024, 0.078, 0.084), 0.004, tilt), (0.13, -0.15, 0.71), (0.31, 0.09, 0.98), IVORY, WEAVE, "hips", voxel=0.0052, both=False)

    def bound(p):
        m = np.array(Euler(tilt).to_matrix().transposed())
        q = [p[i] - at[i] for i in range(3)]
        y, z = (m[i][0] * q[0] + m[i][1] * q[1] + m[i][2] * q[2] for i in (1, 2))
        corner = np.maximum(0.096 - np.abs(y) - np.abs(z) * 0.62, -1)
        boss = np.hypot(y, z) - 0.024
        return np.maximum(brick(p, at, (0.0365, 0.077, 0.097), 0.010, tilt), np.minimum(corner, boss))
    f.sculpt(bound, (0.13, -0.15, 0.71), (0.31, 0.09, 0.98), SILVER, PLATE, "hips", voxel=0.0046, both=False)
    f.cords([np.array([(0.150, -0.085, 1.0), (0.185, -0.088, 0.965), (0.205, -0.075, 0.930)]), np.array([(0.158, 0.030, 1.0), (0.195, 0.030, 0.970), (0.215, 0.015, 0.935)])], lambda t: 0.0065 + 0.0028 * math.sin(t * 38), SILVER, PLATE, "hips", seg=6)
    f.sculpt(lambda p: cap(p, (-0.205, 0.085, 0.955), (-0.120, 0.165, 0.860), 0.027), (-0.26, 0.03, 0.81), (-0.07, 0.22, 1.0), LEATHER, HIDE, "hips", voxel=0.0055, both=False)
    f.sculpt(lambda p: np.minimum(cap(p, (-0.211, 0.079, 0.962), (-0.199, 0.091, 0.948), 0.031), cap(p, (-0.126, 0.159, 0.867), (-0.114, 0.171, 0.853), 0.031)), (-0.27, 0.02, 0.80), (-0.06, 0.23, 1.01), SILVER, PLATE, "hips", voxel=0.0052, both=False)


def gem(f, at, half, wide, color, joint, seg=6):
    """A cut stone that glows, upright at a place of the body."""
    points = [(at[0], at[1], at[2] - half)]
    for z in (-0.25, 0.25):
        points += [(at[0] + wide * math.cos(a), at[1] + 0.8 * wide * math.sin(a), at[2] + z * half) for a in np.arange(seg) * 2 * math.pi / seg]
    points.append((at[0], at[1], at[2] + half * 1.2))
    top = 2 * seg + 1
    faces = [(0, 1 + (i + 1) % seg, 1 + i) for i in range(seg)] + [(1 + i, 1 + (i + 1) % seg, 1 + seg + (i + 1) % seg, 1 + seg + i) for i in range(seg)]
    faces += [(1 + seg + i, 1 + seg + (i + 1) % seg, top) for i in range(seg)]
    return f.mesh(np.array(points), faces, color, LIGHT, joint, smooth=False)


def coat_tails(f, b):
    """The coat below the belt: two halves, open in front and slit behind, that fly apart in a stride."""
    for k in (1, -1):
        rows, cols = 24, 33
        shape, hold = np.zeros((rows, cols, 3)), np.zeros((rows, cols))
        for j in range(rows):
            v = j / (rows - 1)
            for i in range(cols):
                u = i / (cols - 1)
                a = mix(0.40, 3.10, u) if k > 0 else 2 * math.pi - mix(3.10, 0.40, u)
                deep = 0.003 + 0.036 * v ** 1.1
                fold = deep * math.cos(a * 11 + 0.8 * math.sin(a * 2))
                rx, ry = 0.156 + 0.128 * v ** 0.9 + fold, 0.130 + 0.155 * v ** 0.9 + fold
                low = 0.075 + 0.05 * abs(math.cos(a / 2)) ** 3
                shape[j, i] = (rx * math.sin(a), -ry * math.cos(a) + 0.008 + 0.03 * v, 1.0 - (1.0 - low) * v)
            hold[j] = 1.0 if j < 1 else 0.6 if j == 1 else 0.2 if j == 2 else 0.0
        half = f.drape(shape, hold, "hips", drag=2.4, weight=11.0, wind=0.9, around=True)
        f.sheet(half, MIDNIGHT, WEAVE, thick=0.009)
        f.sheet(half, CLOTH_GREY, DYED, True, off=0.0085, thick=0.006)
        f.sheet(half, CLOTH_GREY, DYED, True, rows=(rows - 5, rows), off=-0.006, thick=0.010)
        f.sheet(half, SILVER, PLATE, rows=(rows - 7, rows - 5), off=-0.0085, thick=0.010)
        front = (0, 2) if k > 0 else (cols - 2, cols)
        f.sheet(half, SILVER, PLATE, cols=front, off=-0.0065, thick=0.012)
        # a turned-back facing beside the edge shows the colour from the front as well
        facing_ = (2, 7) if k > 0 else (cols - 7, cols - 2)
        f.sheet(half, CLOTH_GREY, DYED, True, cols=facing_, rows=(0, rows - 6), off=-0.006, thick=0.009)
    # the ends of the sash in front
    for x0, long, wide in ((-0.030, 0.52, 0.066), (0.036, 0.40, 0.054)):
        rows, cols = 13, 6
        shape, hold = np.zeros((rows, cols, 3)), np.zeros((rows, cols))
        for j in range(rows):
            v = j / (rows - 1)
            for i in range(cols):
                u = i / (cols - 1) - 0.5
                shape[j, i] = (x0 + wide * (0.75 + 0.5 * v) * u + 0.02 * v * (1 if x0 > 0 else -1), -0.150 - 0.045 * v + 0.006 * math.cos(u * 9), 0.985 - long * v)
            hold[j] = 1.0 if j < 1 else 0.0
        end = f.drape(shape, hold, "hips", drag=2.2)
        f.sheet(end, CLOTH_GREY, DYED, True, thick=0.009)
        f.sheet(end, SILVER, PLATE, rows=(rows - 3, rows - 1), off=-0.004, thick=0.011)


# ---------------------------------------------------------------- the staff
def moon(p, z0, big, out, shift):
    """A crescent in the plane of the staff's head, thick on one side; below 0 inside."""
    x, z = p[0], p[2] - z0
    return np.maximum(np.hypot(x - 0.03, z) - big, out - np.hypot(x + shift[0], z - shift[1]))


def edged(p, flat, thick, slope=0.28):
    """A flat shape with ground edges."""
    return np.maximum(flat, np.abs(p[1]) - np.minimum(thick, slope * np.maximum(0, -flat) + 0.0015))


def pole(f, wood, wood_material, metal, material, thick, bands=(-0.28, 0.24, 0.42)):
    f.lathe([(z, thick + 0.0020 * math.sin(z * 23) + 0.0014 * math.sin(z * 61 + 1)) for z in np.linspace(-0.50, 0.62, 60)], wood, wood_material, "weapon", 14)
    f.lathe([(-0.69, 0.001), (-0.62, 0.013), (-0.53, 0.026), (-0.50, 0.030), (-0.46, 0.026), (-0.45, thick)], metal, material, "weapon", 10)
    f.lathe([(z, thick + 0.0045 + 0.002 * math.sin(z * 480)) for z in np.linspace(-0.11, 0.12, 50)], (0.09, 0.035, 0.065), HIDE, "weapon", 14)
    for z in bands:
        f.lathe([(z - 0.022, thick), (z - 0.012, thick + 0.011), (z + 0.012, thick + 0.011), (z + 0.022, thick)], metal, material, "weapon", 16)


def crystal(f, half, wide, color, bright):
    f.lathe([(MOON - half, 0.001), (MOON - half * 0.25, wide), (MOON + half * 0.25, wide), (MOON + half * 1.25, 0.001)], color, LIGHT, "weapon", 6)
    f.lathe([(MOON - half * 0.6, 0.001), (MOON, wide * 1.06), (MOON + half * 0.75, 0.001)], bright, LIGHT, "weapon", 6)


def spell(f, ray, spark, big=1.0, shards=5):
    """The burst at the staff's head (loose.1), and what turns over the open hand (loose.2): a small
    burning core with splinters round it."""
    burst(f, ray, spark, big)
    f.sculpt(lambda p: ell(p, (0, 0, 0), (0.036 * big,) * 3), (-0.06,) * 3, (0.06,) * 3, spark, LIGHT, "loose.2", voxel=0.004, both=False)
    curves, rings = [], []
    for i in range(shards):
        a = i * 2 * math.pi / shards
        d, t_ = np.array([math.cos(a), math.sin(a), 0.35 * math.sin(2 * a)]), np.array([-math.sin(a), math.cos(a), 0.5])
        curves.append(np.array([d * 0.088 * big + t_ * s * 0.050 * big for s in np.linspace(-1, 1, 5)]))
    f.cords(curves, lambda t: 0.0145 * big * math.sin(math.pi * (0.06 + 0.90 * t)) + 0.0008, ray, LIGHT, "loose.2", seg=5)
    for tilt, r_ in ((0.5, 0.122), (-0.6, 0.140)):
        rings.append(np.array([(r_ * big * math.cos(a), r_ * big * math.sin(a), tilt * r_ * big * math.sin(a + tilt)) for a in np.linspace(0.2, 4.6, 26)]))
    f.cords(rings, lambda t: 0.0048 * big * math.sin(math.pi * (0.04 + 0.92 * t)) + 0.0006, ray, LIGHT, "loose.2", seg=5)


def head_box(big):
    return (-big, -0.05, MOON - big), (big, 0.05, MOON + big)


def staff_plain(f):
    """Dark iron on black wood: a moon blade with a hook behind and a violet crystal in its hollow."""
    pole(f, (0.075, 0.050, 0.050), TIMBER, IRON, PLATE, 0.0165)
    f.lathe([(0.56, 0.016), (0.58, 0.032), (0.62, 0.036), (0.66, 0.026), (0.72, 0.034), (0.745, 0.012)], IRON, PLATE, "weapon", 12)
    blade_ = lambda p: moon(p, MOON + 0.015, 0.225, 0.178, (0.045, 0.045))
    f.sculpt(lambda p: edged(p, blade_(p), 0.015), *head_box(0.30), (0.74, 0.76, 0.84), PLATE, "weapon", voxel=0.0048, both=False)
    f.sculpt(lambda p: joined(0.010, cap(p, (0, 0, 0.66), (0.110, 0, 0.690), 0.022, 0.014), cap(p, (0, 0, 0.68), (-0.085, 0, 0.715), 0.018, 0.012), cap(p, (-0.085, 0, 0.715), (-0.125, 0, 0.800), 0.012, 0.002)),
             (-0.16, -0.04, 0.60), (0.16, 0.04, 0.82), IRON, PLATE, "weapon", voxel=0.0046, both=False)
    crystal(f, 0.078, 0.040, VIOLET, AMETHYST)
    spell(f, VIOLET, AMETHYST)


def staff_night(f):
    """Blackened steel with a bright edge: a larger moon, thorns on its back, blue light."""
    pole(f, NIGHT_STEEL, PLATE, BRIGHT, PLATE, 0.020)
    f.lathe([(0.55, 0.020), (0.57, 0.042), (0.62, 0.046), (0.66, 0.030), (0.71, 0.044), (0.74, 0.016)], BRIGHT, PLATE, "weapon", 16)
    blade_ = lambda p: moon(p, MOON + 0.02, 0.275, 0.205, (0.062, 0.050))
    f.sculpt(lambda p: edged(p, blade_(p) + 0.018, 0.021), *head_box(0.34), NIGHT_STEEL, PLATE, "weapon", voxel=0.005, both=False)
    f.sculpt(lambda p: np.maximum(edged(p, blade_(p), 0.013), -blade_(p) - 0.030), *head_box(0.34), BRIGHT, PLATE, "weapon", voxel=0.005, both=False)
    # three thorns off its back
    f.cords([np.array([(0.03 + r_ * math.sin(a + 0.10 * (r_ - 0.25) / 0.12), 0, MOON + 0.02 + r_ * math.cos(a + 0.10 * (r_ - 0.25) / 0.12)) for r_ in np.linspace(0.25, long, 6)])
             for a, long in ((0.75, 0.40), (1.40, 0.36), (2.05, 0.33))], lambda t: 0.028 * (1 - t) + 0.002, BRIGHT, PLATE, "weapon", seg=8, flat=0.55, up=(0, 1, 0))
    f.sculpt(lambda p: joined(0.010, cap(p, (0, 0, 0.66), (0.150, 0, 0.690), 0.026, 0.016), cap(p, (0, 0, 0.68), (-0.110, 0, 0.705), 0.024, 0.016), cap(p, (-0.110, 0, 0.705), (-0.190, 0, 0.840), 0.016, 0.002)),
             (-0.22, -0.04, 0.60), (0.20, 0.04, 0.88), BRIGHT, PLATE, "weapon", voxel=0.005, both=False)
    crystal(f, 0.105, 0.054, ICE_GLOW, ICE)
    spell(f, ICE_GLOW, ICE, 1.12, 6)


def staff_sun(f):
    """Gold: the moon has become a sun's rim with flames for an edge, a burning heart in it."""
    pole(f, (0.22, 0.02, 0.02), HIDE, SUN, GILT, 0.022)
    f.lathe([(0.53, 0.022), (0.56, 0.050), (0.61, 0.038), (0.65, 0.056), (0.70, 0.042), (0.74, 0.018)], SUN, GILT, "weapon", 20)

    def rim(p):
        x, z = p[0] - 0.03, p[2] - MOON - 0.02
        a = np.arctan2(x, z)
        # tongues that lean the way the blade swings
        tongue = ((a / 0.42 + 0.25 * np.sin(a * 2)) % 1)
        flame_ = 0.075 * tongue ** 1.7 * step(-0.5, 0.2, a) * step(3.0, 2.5, a)
        return np.maximum(np.hypot(x, z) - 0.262 - flame_, 0.200 - np.hypot(p[0] + 0.062, z - 0.035))
    f.sculpt(lambda p: edged(p, rim(p), 0.022), *head_box(0.42), SUN, GILT, "weapon", voxel=0.005, both=False)
    f.sculpt(lambda p: joined(0.010, cap(p, (0, 0, 0.65), (0.140, 0, 0.680), 0.028, 0.018), cap(p, (0, 0, 0.67), (-0.130, 0, 0.690), 0.028, 0.018), cap(p, (-0.130, 0, 0.690), (-0.225, 0, 0.850), 0.018, 0.002),
                              cap(p, (-0.10, 0, 0.685), (-0.155, 0, 0.590), 0.016, 0.002)), (-0.26, -0.04, 0.56), (0.20, 0.04, 0.88), SUN, GILT, "weapon", voxel=0.005, both=False)
    f.cords([np.array([(0.03 + 0.235 * math.sin(a), 0, MOON + 0.02 + 0.235 * math.cos(a)) for a in np.linspace(0.2, 2.5, 24)])], lambda t: 0.024 * math.sin(math.pi * (0.05 + 0.9 * t)) + 0.002, EMBER, LIGHT, "weapon", seg=8, up=(0, 1, 0))
    crystal(f, 0.115, 0.062, EMBER, (1.0, 0.72, 0.30))
    spell(f, (1.0, 0.35, 0.05), (1.0, 0.85, 0.45), 1.3, 7)


# ---------------------------------------------------------------- armour
def fan(f, blades, thick, color, material, share=0.5, flat=0.42):
    """Blades that stand up behind the collar: (x, height, back, outward lean)."""
    for k in (1, -1):
        curves = []
        for x, high, back, lean in blades:
            if x == 0 and k < 0:
                continue
            curves.append(np.array([(k * (x + lean * t ** 1.3), 0.125 + back * t - 0.05 * t * t, 1.44 + high * t) for t in np.linspace(0, 1, 9)]))
        f.cords(curves, lambda t: thick * math.sin(math.pi * (0.20 + 0.80 * t)) + 0.002, color, material, "chest", seg=8, flat=flat, up=(0, 1, 0))


def mage_fine(f, b):
    """Night steel on both shoulders, four bright blades behind the collar, a band with a blue stone."""
    dome(f, b, NIGHT_STEEL, PLATE, BRIGHT, PLATE, 0.132, (0.070, 0.040), 0.55)
    spikes(f, b, [((0.06, 0.0, 0.14), (0.08, 0.01, 0.21), (0.13, 0.03, 0.27))], 0.030, BRIGHT, PLATE, 0.55)
    fan(f, [(0.105, 0.42, 0.10, 0.09), (0.170, 0.30, 0.07, 0.15)], 0.032, BRIGHT, PLATE)
    band_ = lambda p: np.maximum(np.abs(tube(p, (0, 0.024), 0.108, 0.130)) - 0.008, np.abs(p[2] - 1.678 - 0.12 * p[1]) - 0.015)
    f.sculpt(band_, (0, -0.14, 1.62), (0.14, 0.18, 1.74), BRIGHT, PLATE, "head", voxel=0.0045)
    gem(f, (0, -0.128, 1.690), 0.040, 0.022, ICE_GLOW, "head")


def mage_legend(f, b):
    """Gold: a fan of flames behind the head, thorned shoulders, a brow band with an ember."""
    dome(f, b, SUN, GILT, BRIGHT, PLATE, 0.142, (0.070, 0.042), 0.55)
    spikes(f, b, [((0.03, 0.0, 0.16), (0.03, 0.0, 0.25), (0.06, 0.01, 0.33)),
                  ((0.12, 0.0, 0.14), (0.17, 0.0, 0.21), (0.24, 0.01, 0.26))], 0.036, SUN, GILT, 0.55)
    fan(f, [(0.0, 0.50, 0.12, 0.0), (0.075, 0.58, 0.11, 0.06), (0.135, 0.47, 0.09, 0.14), (0.180, 0.33, 0.06, 0.20)], 0.040, SUN, GILT)
    fan(f, [(0.040, 0.36, 0.085, 0.02), (0.105, 0.34, 0.075, 0.08)], 0.020, EMBER, LIGHT)
    band_ = lambda p: np.maximum(np.abs(tube(p, (0, 0.024), 0.109, 0.131)) - 0.010, np.abs(p[2] - 1.680 - 0.12 * p[1]) - 0.018 - 0.022 * bump(p[0], 0.03) * (p[1] < 0))
    f.sculpt(band_, (0, -0.14, 1.60), (0.14, 0.18, 1.75), SUN, GILT, "head", voxel=0.0045)
    gem(f, (0, -0.130, 1.700), 0.046, 0.026, EMBER, "head")


# ---------------------------------------------------------------- motion
# The cast: the staff comes from behind the right shoulder over the head and points; the open hand
# goes from the aim to far behind. Twist, lean, right arm (angle, height) twice, the staff (angle,
# height), left arm twice, the size of the spell in the hand, the reach of the burst, the lunge.
BLAST = (
    (-0.85, -0.20, -125, 0.45, -95, 1.60, -150, 1.30, 12, -0.10, 0, 0.25, 1.25, 0.0, 0.30),
    (-0.30, 0.16, -80, 0.55, -45, 0.85, -70, 1.90, 25, -0.15, 5, 0.10, 0.8, 0.0, 0.75),
    (0.35, 0.42, -32, 0.10, -8, 0.00, -2, 0.42, 60, -0.35, 35, -0.10, 0.0, 0.70, 1.10),
    (0.70, 0.52, -12, 0.06, 6, 0.04, 10, 0.16, 105, -0.10, 95, 0.05, 0.0, 1.10, 1.30),
    (0.76, 0.50, -8, 0.04, 8, 0.04, 12, 0.12, 128, 0.05, 124, 0.25, 0.0, 1.35, 1.34),
    (0.60, 0.40, -12, -0.02, 6, 0.00, 10, 0.16, 120, -0.15, 112, 0.10, 0.0, 1.15, 1.15),
    (0.25, 0.16, -50, -0.60, -15, -0.12, -20, 0.95, 80, -0.9, 50, -0.35, 0.35, 0.0, 0.6),
    (0.05, 0.04, -75, -1.10, -28, -0.45, -50, 1.60, 50, -1.4, 18, -0.10, 0.7, 0.0, 0.15),
)


def make_battlemage(root):
    b = MAGE
    f = Figure(b, root)
    f.bulk = 1.05
    face(f, b, SKIN_PALE, 0.05, 0.94, iris=(0.30, 0.16, 0.55), lip=(0.34, 0.13, 0.11), brow=ASH_DARK)
    mane(f)
    collar_high(f)
    mage_clothes(f, b)
    coat_tails(f, b)
    for name, make in (("w0", staff_plain), ("w1", staff_night), ("w2", staff_sun)):
        f.layer = name
        make(f)
    for name, make in (("a1", mage_fine), ("a2", mage_legend)):
        f.layer = name
        make(f, b)
    f.layer = None

    def pose_at(clip, t, camera=None):
        turn = 2 * math.pi * t
        s, c = math.sin(turn), math.cos(turn)
        q = still(b, 0.06, 0.13)
        q["pelvis"], q["chest"] = (0.0, 0.03, -0.10), (0.02, -0.02, -0.10)
        # the staff leans out from the right hand, the left one is held up with the spell over it
        arm_r = [way(-0.55, 0.06, -0.84), way(-0.42, -0.86, -0.12)]
        aim, palm = way(-0.42, -0.10, 0.90), way(1.0, 0.25, 0.10)
        arm_l = [way(0.42, 0.06, -0.90), way(0.34, -0.88, 0.22)]
        glow, turning, reach = 0.80, 0.0, 0.0
        if clip == "idle":
            q["root"] = (-0.014, 0, -0.026 + 0.004 * s)
            q["chest"] = (0.02 + 0.022 * s, -0.02, -0.10)
            q["head"] = (0.04 - 0.02 * s, 0.0, 0.14 + 0.06 * c)
            arm_l[1] = way(0.34, -0.88, 0.22 + 0.05 * s)
            glow, turning = 0.80 + 0.10 * s, turn / 5 * 2
        elif clip == "run":
            a = running(q, b, t, 1.10, 0.95, 0.28, 0.20, 0.036)
            # the staff trails low behind, its blade up; the open hand is thrown back on the other side
            arm_r = [way(-0.52, 0.42 - 0.20 * a, -0.74), way(-0.40, 0.10 - 0.25 * a, -0.62)]
            aim = way(-0.52, 0.72, 0.42 + 0.06 * s)
            if camera is not None:
                # trailing towards the viewer it would be a stub: carried higher then
                ahead = aim.dot(Vector((camera.x, camera.y, 0)).normalized())
                aim = way(-0.52 - 0.25 * max(0, ahead), 0.72, 0.42 + 0.06 * s + 0.9 * max(0, ahead))
            arm_l = [way(0.50, 0.18 + 0.35 * a, -0.78), way(0.34, -0.62 + 0.30 * a, -0.10)]
            glow = 0.0
        elif clip == "swing":
            twist, lean, ua, uh, la, lh, angle, high, l1, h1, l2, h2, glow, reach, stride = smooth_table(BLAST, t * (len(BLAST) - 1))
            q["pelvis"], q["spine"], q["chest"] = (lean * 0.4, 0, twist * 0.38), (lean * 0.3, 0, twist * 0.30), (lean * 0.3, 0, twist * 0.32)
            q["head"] = (-lean * 0.35, 0, -twist * 0.80)
            q["root"] = (0, -0.08 * stride, -0.022 - 0.075 * stride)
            x = b.hip + 0.03
            q["leg.l"] = ((x + 0.01, -0.05 - 0.30 * stride, Z_ANKLE), 0.0, 0.10, 0.0)
            q["leg.r"] = ((x + 0.03, 0.05 + 0.26 * stride, Z_ANKLE + 0.035 * stride), 0.42 * stride, 0.45, 0.42 * stride)
            if camera is not None:
                # pointed at the viewer the staff would be a dot: keep its head up then
                ahead = level(angle, 0).dot(Vector((camera.x, camera.y, 0)).normalized())
                high += 0.75 * ahead if ahead > 0 and high < 1.2 else 0
            arm_r, aim = [level(ua, uh), level(la, lh)], level(angle, high)
            arm_l = [level(l1, h1), level(l2, h2)]
            palm, turning = way(0.7, 0.2, 0.7), 2.4 * t
        elif clip == "down":
            kneeling(q, b, t * 1.1)
            k = ease(t * 1.1)
            # hangs on the staff, the open hand on the floor
            arm_r = [way(mix(-0.55, -0.40, k), mix(0.06, -0.72, k), mix(-0.84, -0.30, k)), way(mix(-0.42, -0.10, k), -0.75, mix(-0.12, 0.45, k))]
            aim = way(mix(-0.42, -0.16, k), mix(-0.10, -0.12, k), 0.92)
            arm_l = [way(0.42, mix(0.06, -0.42, k), -0.84), way(mix(0.34, 0.18, k), mix(-0.88, -0.50, k), mix(0.22, -0.85, k))]
            palm = way(1.0, 0.25, 0.10).lerp(way(-0.5, -0.8, 0.0), k).normalized()
            glow = 0.80 * (1 - 1.3 * k)
        q["arm.l"] = (*arm_l, palm)
        q["arm.r"] = (*arm_r, aim)

        def things(grip, carried):
            hand = grip("r")
            if clip == "swing" and camera is not None:
                # the flat of the blade towards the viewer
                m = basis(aim, camera if abs(aim.dot(camera)) < 0.95 else Vector((0, 0, 1)))
            else:
                m = basis(aim, Vector((0.35, -1, 0)))
            # its foot stays off the floor
            slide = max(0.0, (0.71 * aim.z - hand[2]) / max(0.3, aim.z)) if clip in ("idle", "down") else 0.0
            out = {"weapon": placed_at(Matrix((m.col[2], -m.col[1], m.col[0])).transposed(), hand + np.array(aim) * slide)}
            if reach > 0.05 and camera is not None:
                face_ = Vector((0, -1, 0)).rotation_difference(camera)
                out["loose.1"] = placed_at(face_, hand + np.array(aim) * MOON, 0.45 + 0.60 * reach)
            if glow > 0.1:
                over = grip("l", (0.0, 0, 0.0)) + np.array([0, -0.01, 0.115])
                out["loose.2"] = placed_at(turned(z=turning) if clip != "swing" else turned(x=0.9, z=turning), over, glow)
            return out
        q["things"] = things
        return q
    return f, pose_at


def render_entry(entry, out, only):
    render_figure(entry, out, only, make_battlemage)
