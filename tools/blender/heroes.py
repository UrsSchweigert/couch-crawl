"""The Cleric and the Ranger, sculpted and moved by sculpt.py like the Warrior: the same scale,
clips and ground point, their cloth tinted with the player's colour. Original designs.

The Cleric: a slender woman, long dark hair under a gold circlet, a floor-long ivory robe with wide
sleeves, a tall staff with a crystal in a ring of rays. Mantle, stole and hem take the colour.
The Ranger: a lean man in layered leather over moss-green cloth, tall strapped boots, a long pale
bow, a quiver over the right shoulder. Hood, shoulder cape and sash take the colour."""

include("sculpt.py")

GOLD, LEATHER, DARK_LEATHER = (0.70, 0.44, 0.13), (0.21, 0.105, 0.047), (0.085, 0.045, 0.026)
STEEL, IRON = (0.46, 0.48, 0.53), (0.24, 0.25, 0.28)
IVORY, CREAM = (0.56, 0.47, 0.33), (0.40, 0.32, 0.215)
MOSS, BARK, TAN = (0.085, 0.115, 0.045), (0.085, 0.062, 0.042), (0.30, 0.165, 0.070)
WOOD, PALE_WOOD = (0.17, 0.085, 0.038), (0.56, 0.36, 0.15)
STRING, FEATHER = (0.75, 0.70, 0.60), (0.72, 0.69, 0.62)
CRYSTAL, RAY = (1.0, 0.74, 0.30), (1.0, 0.60, 0.13)


def ribs(p, x0, amp, freq):
    return amp * np.sin((p[0] - x0) * freq)


# ---------------------------------------------------------------- Cleric
PRIEST = Build(shoulder=0.172, hip=0.088, chest=(0.138, 0.098), waist=(0.102, 0.080), pelvis=0.138, limb=0.84, neck=0.041, bust=1.0, size=0.94, bright=1.22)


def tresses(f, color):
    """Long hair parted over the brow, tucked under the circlet and falling behind the shoulders."""
    def cap_(p):
        d = ell(p, (0, 0.024, 1.662), (0.100, 0.118, 0.112))
        face_ = ell(p, (0, -0.135, 1.585), (0.066, 0.095, 0.082))
        d = cut(d, -face_, 0.012)
        d = join(d, cap(p, (0.082, -0.030, 1.640), (0.088, 0.000, 1.52), 0.022, 0.022), 0.025)
        return d
    f.sculpt(cap_, (0, -0.14, 1.46), (0.13, 0.17, 1.80), color, LOCKS, "head", voxel=0.0048)
    r = np.random.default_rng(2)
    # combed from the parting down to both sides and the back
    comb = []
    for i in range(230):
        y0, k, late = r.uniform(-0.085, 0.135), 1 if i % 2 else -1, r.uniform(0, 6.28)
        end = r.uniform(1.52, 1.60)
        c0 = np.array([0, 0.024, 1.662])
        points = []
        for t in np.linspace(0, 1, 14):
            a = t * r.uniform(1.95, 2.05)
            y = mix(y0, 0.03 + (y0 - 0.03) * 0.85 + 0.02 * t, t)
            r_ = math.sqrt(max(0.05, 1 - ((y - 0.024) / 0.122) ** 2))
            points.append((k * (0.004 + 0.103 * r_ * math.sin(min(a, 1.62))), y + 0.004 * math.sin(6 * t + late),
                           1.662 + 0.1145 * r_ * math.cos(a) if a < 1.62 else max(end, 1.66 - (a - 1.62) * 0.30)))
        comb.append(np.array(points))
    for i, shade in enumerate((1.0, 0.65, 1.6)):
        f.cords(comb[i::3], lambda t: 0.0085 * (1 - 0.5 * t ** 2), tuple(c * shade for c in color), LOCKS, "head", seg=5)
    curves = []
    for i in range(150):
        a = r.uniform(-1.9, 1.9)
        wide = r.uniform(0.75, 1.0)
        top = np.array([0.098 * math.sin(a) * wide, 0.024 + 0.105 * math.cos(a) * wide * (1 if abs(a) < 1.57 else 0.5), 1.63 + r.uniform(-0.03, 0.03)])
        low = 1.17 + 0.05 * abs(a) + r.uniform(-0.05, 0.06)
        spread, wave, late = r.uniform(0.85, 1.15), r.uniform(0.004, 0.012), r.uniform(0, 6.28)
        points = []
        for t in np.linspace(0, 1, 16):
            z = mix(top[2], low, t)
            neck_ = math.exp(-((z - 1.49) / 0.06) ** 2)
            x = mix(top[0], 0.115 * math.sin(a * 0.8) * spread, step(0, 1, t)) * (1 - 0.18 * neck_)
            y = mix(top[1], 0.135 + 0.02 * math.cos(a), step(0.1, 0.75, t)) - 0.020 * neck_
            points.append((x + wave * math.sin(t * 13 + late), y + wave * math.cos(t * 11 + late), z))
        curves.append(np.array(points))

    def hang_(v):
        w = np.zeros((len(v), len(JOINTS)), F)
        down = step(1.54, 1.38, v[:, 2])
        w[:, INDEX["head"]], w[:, INDEX["chest"]] = 1 - down, down
        return w
    for i, shade in enumerate((1.0, 0.7, 1.45)):
        f.cords(curves[i::3], lambda t: 0.0165 * (1 - 0.75 * t ** 3) * (0.6 + 0.4 * min(1, t * 6)), tuple(c * shade for c in color), LOCKS, hang_, seg=6)
    # a lock in front of each shoulder
    front = []
    for k in (1, -1):
        for i in range(9):
            late, x = r.uniform(0, 6.28), r.uniform(-0.012, 0.012)
            front.append(np.array([(k * (0.088 + 0.018 * t + x + 0.007 * math.sin(t * 12 + late)), -0.022 - 0.105 * step(0.25, 0.8, t) + 0.005 * math.cos(t * 9 + late),
                                    1.60 - (0.36 + 0.03 * math.sin(i)) * t) for t in np.linspace(0, 1, 16)]))
    f.cords(front, lambda t: 0.0125 * (1 - 0.8 * t ** 3), color, LOCKS, hang_, seg=6)


def cleric_clothes(f, b):
    body, along = (lambda p: torso(p, b)), (lambda p: in_arm(p, b))

    def dress_(p):
        q = along(p)
        a = arms(p, b) - 0.011 - crease(q[0], np.arctan2(q[1], q[2]), 0.007, 85) * (0.3 + bump(q[0] - UPPER_ARM, 0.09))
        d = body(p) - 0.010 - 0.004 * np.sin(np.arctan2(p[0], -p[1]) * 26) * step(1.22, 1.08, p[2]) * step(0.95, 1.02, p[2])
        return cut(join(d, a, 0.03), np.maximum(q[0] - 0.545, p[2] - 1.445), 0.004)
    f.sculpt(dress_, (0, -0.19, 0.90), (0.66, 0.18, 1.46), IVORY, WEAVE, voxel=0.0075)
    # seams and embroidery in gold: down the front edges, under the bust, at the wrists, at the neck
    f.sculpt(lambda p: np.maximum(body(p) - 0.0155, np.maximum(np.abs(p[2] - 1.165 - 0.35 * np.abs(p[0]) * (p[1] < 0)) - 0.0075, -1 + 0 * p[0])),
             (0, -0.17, 1.12), (0.18, 0.15, 1.26), GOLD, GILT, voxel=0.005)
    f.sculpt(lambda p: np.maximum(arms(p, b) - 0.019, between(along(p)[0], 0.500, 0.553)), (0.4, -0.08, 0.95), (0.66, 0.08, 1.15), GOLD, GILT, "lower", voxel=0.0048)
    f.sculpt(lambda p: np.maximum(np.abs(tube(p, (0, 0.018), 0.056 + 0.5 * np.maximum(0, 1.455 - p[2]), 0.060 + 0.5 * np.maximum(0, 1.455 - p[2]))) - 0.005, between(p[2], 1.425, 1.488 - 0.25 * np.maximum(0, -p[1] - 0.02))),
             (0, -0.10, 1.40), (0.10, 0.12, 1.50), IVORY, WEAVE, "chest", voxel=0.0048)
    f.sculpt(lambda p: open_hand(along(p), 1.0), (0.50, -0.10, 0.80), (0.76, 0.10, 1.10), SKIN_FAIR, FLESH, left_hand(f), voxel=0.0045)

    # belts: a broad sash, a gold cord with hanging ends, a small book and two flasks
    def band(p, z, tall, off):
        return np.maximum(body(p) - off, np.abs(p[2] - z - 0.10 * p[1]) - tall)
    f.sculpt(lambda p: band(p, 1.025, 0.036, 0.022 + 0.003 * np.sin(p[2] * 330)), (0, -0.17, 0.95), (0.18, 0.15, 1.10), LEATHER, HIDE, voxel=0.006)
    f.sculpt(lambda p: np.minimum(band(p, 1.056, 0.006, 0.027), band(p, 0.994, 0.006, 0.027)), (0, -0.17, 0.95), (0.18, 0.15, 1.10), GOLD, GILT, voxel=0.005)
    f.sculpt(lambda p: np.maximum(ell(p, (0, -0.112, 1.012), (0.034, 0.018, 0.038)), -ell(p, (0, -0.130, 1.012), (0.019, 0.02, 0.022))), (0, -0.15, 0.96), (0.05, -0.08, 1.06), GOLD, GILT, "spine", voxel=0.0038)
    f.sculpt(lambda p: ell(p, (0, -0.120, 1.012), (0.019, 0.012, 0.022)), (0, -0.15, 0.98), (0.03, -0.09, 1.04), CRYSTAL, LIGHT, "spine", voxel=0.0035)
    f.sculpt(lambda p: brick(p, (-0.168, -0.055, 0.905), (0.016, 0.040, 0.052), 0.006, (0, 0.10, 0.35)), (-0.21, -0.11, 0.84), (-0.12, 0.0, 0.97), LEATHER, HIDE, "hips", voxel=0.0042, both=False)
    f.sculpt(lambda p: brick(p, (-0.168, -0.055, 0.905), (0.011, 0.044, 0.047), 0.003, (0, 0.10, 0.35)), (-0.21, -0.11, 0.84), (-0.12, 0.0, 0.97), IVORY, WEAVE, "hips", voxel=0.0042, both=False)
    f.sculpt(lambda p: np.minimum(brick(p, (-0.172, -0.057, 0.905), (0.018, 0.045, 0.006), 0.003, (0, 0.10, 0.35)), brick(p, (-0.158, -0.050, 0.975), (0.004, 0.010, 0.045), 0.003)),
             (-0.21, -0.12, 0.84), (-0.12, 0.0, 1.03), GOLD, GILT, "hips", voxel=0.004, both=False)
    f.sculpt(lambda p: np.minimum(joined(0.008, ell(p, (0.160, -0.048, 0.925), (0.021, 0.021, 0.026)), cap(p, (0.160, -0.048, 0.94), (0.160, -0.048, 0.968), 0.009)),
                                  joined(0.008, ell(p, (0.170, 0.002, 0.915), (0.018, 0.018, 0.024)), cap(p, (0.170, 0.002, 0.93), (0.170, 0.002, 0.958), 0.008))),
             (0.13, -0.08, 0.88), (0.20, 0.03, 0.98), (0.30, 0.055, 0.045), PLAIN, "hips", voxel=0.004, both=False)

    # the mantle over the shoulders, with a gold border and a clasp
    def mantle(p, off):
        q = along(p)
        d = joined(0.05, body(p), arms(p, b)) - 0.022 - 0.35 * np.maximum(0, 1.40 - p[2]) * step(0.05, 0.16, np.abs(p[0]) + np.abs(p[1]) * 0.7) * 0.36
        a = np.arctan2(p[0], -p[1])
        d = d - 0.009 * np.sin(a * 15 + 0.5 + 0.8 * np.sin(a * 4)) * step(1.43, 1.29, p[2])
        return np.abs(d) - 0.006 - off

    def drop(p):
        """Below 0 inside the mantle: lower at the shoulders, a notch in front."""
        fall = 1.265 + 0.040 * bump(p[1] - 0.02, 0.10) * 0 + 0.055 * step(0.05, 0.0, p[0]) * (p[1] < 0) - 0.02 * step(0.1, 0.25, p[0])
        return np.maximum(fall - p[2], throat(p, 0.060))
    box_ = ((0, -0.22, 1.20), (0.34, 0.22, 1.50))
    f.sculpt(lambda p: np.maximum(mantle(p, 0), drop(p)), *box_, CLOTH_GREY, DYED, yoke(f), True, voxel=0.0065)
    f.sculpt(lambda p: np.maximum(mantle(p, 0.004), np.maximum(drop(p), -drop(p) - 0.013) + 10.0 * (p[2] > 1.375)), *box_, GOLD, GILT, yoke(f), voxel=0.0055)
    f.sculpt(lambda p: np.minimum(ell(p, (0, -0.118, 1.375), (0.024, 0.012, 0.024)), np.abs(np.hypot(p[0], p[2] - 1.375) - 0.032) - 0.004 + 3 * np.maximum(0, np.abs(p[1] + 0.114) - 0.006)),
             (0, -0.15, 1.33), (0.05, -0.09, 1.42), GOLD, GILT, "chest", voxel=0.0038)

    # stockings and shoes under the hem
    f.sculpt(lambda p: legs(p, b) - 0.006, (0, -0.14, 0.08), (0.20, 0.14, 0.80), CREAM, WEAVE, voxel=0.010)
    f.sculpt(lambda p: feet(p, b, 0.86) - 0.004, (0, -0.21, 0), (0.17, 0.11, 0.17), DARK_LEATHER, HIDE, voxel=0.0075)


SKIN_FAIR, HAIR = (0.60, 0.345, 0.235), (0.060, 0.028, 0.016)


def throat(p, wide):
    """Below 0 outside the neck: where a cape begins."""
    return np.maximum(wide - np.hypot(p[0], p[1] - 0.022), p[2] - 1.50)


def left_hand(f):
    """An open hand on the left; the right one is a fist and made on its own."""
    return lambda v: np.where((v[:, 0] > 0)[:, None], rigid(v, "hand"), 0) + np.where((v[:, 0] <= 0)[:, None], gone_(v), 0)


def gone_(v):
    w = np.zeros((len(v), len(JOINTS)), F)
    w[:, INDEX["loose.3"]] = 1
    return w


def yoke(f):
    """What lies over the shoulders goes a little with the arms."""
    def weights(v):
        w = auto(v, f.b)
        for s in "lr":
            for name in ("upper.", "lower."):
                part = w[:, INDEX[name + s]].copy()
                w[:, INDEX[name + s]] = 0
                w[:, INDEX["upper." + s]] += 0.55 * part
                w[:, INDEX["chest"]] += 0.45 * part
        for name in ("head", "neck", "spine"):
            w[:, INDEX["chest"]] += w[:, INDEX[name]]
            w[:, INDEX[name]] = 0
        return w
    return weights


def circlet(f):
    ring_ = lambda p, off: np.maximum(np.abs(tube(p, (0, 0.022), 0.105, 0.122)) - 0.0045 - off, np.abs(p[2] - 1.672 - 0.07 * (p[1] - 0.02) * -1 * 0.4) - 0.0085)
    f.sculpt(lambda p: ring_(p, 0), (0, -0.13, 1.64), (0.13, 0.17, 1.71), GOLD, GILT, "head", voxel=0.004)
    f.sculpt(lambda p: joined(0.005, cap(p, (0, -0.106, 1.675), (0, -0.100, 1.735), 0.010, 0.003), cap(p, (0.016, -0.105, 1.675), (0.026, -0.098, 1.712), 0.007, 0.0025)),
             (0, -0.13, 1.65), (0.05, -0.07, 1.75), GOLD, GILT, "head", voxel=0.0035)
    f.sculpt(lambda p: ell(p, (0, -0.114, 1.681), (0.010, 0.008, 0.014)), (0, -0.13, 1.66), (0.02, -0.10, 1.70), CRYSTAL, LIGHT, "head", voxel=0.003)


TIP = 0.93  # from the hand to the crystal


def staff(f):
    f.lathe([(z, 0.0150 + 0.0022 * math.sin(z * 23) + 0.002 * math.sin(z * 61 + 1)) for z in np.linspace(-0.98, 0.74, 70)], WOOD, TIMBER, "weapon", 14)
    f.lathe([(-1.01, 0.001), (-1.00, 0.013), (-0.96, 0.021), (-0.93, 0.021), (-0.925, 0.012)], GOLD, GILT, "weapon", 16)
    f.lathe([(z, 0.0185 + 0.002 * math.sin(z * 480)) for z in np.linspace(-0.10, 0.11, 50)], LEATHER, HIDE, "weapon", 14)
    f.lathe([(0.66, 0.014), (0.665, 0.026), (0.675, 0.028), (0.685, 0.020), (0.72, 0.024), (0.745, 0.036), (0.765, 0.040), (0.775, 0.030), (0.785, 0.010)], GOLD, GILT, "weapon", 24)

    def head(p):
        q = np.hypot(p[0], p[2] - TIP)
        a = np.arctan2(p[0], p[2] - TIP)
        y = np.abs(p[1])
        ring_ = np.sqrt((q - 0.108) ** 2 + y ** 2) - 0.0125 + 0.003 * np.cos(a * 16)
        near = (a + math.pi / 8) % (math.pi / 4) - math.pi / 8
        long = np.where(np.abs(a) < 0.3, 0.215, np.where(np.abs(np.abs(a) - math.pi / 4) < 0.3, 0.172, np.where(np.abs(np.abs(a) - math.pi / 2) < 0.3, 0.190, 0.0)))
        x, side = q * np.cos(near), np.abs(q * np.sin(near))
        ray = np.maximum(np.hypot(side, y) - 0.0125 * np.clip((long - x) / 0.09, 0, 1), 0.105 - x)
        prong = np.minimum(cap([np.abs(p[0]), p[1], p[2]], (0.018, 0, TIP - 0.115), (0.036, 0, TIP - 0.028), 0.008, 0.004), 9)
        return joined(0.006, ring_, np.where(long > 0, ray, 9), prong, cap(p, (0, 0, TIP - 0.16), (0, 0, TIP - 0.11), 0.014, 0.009))
    f.sculpt(head, (-0.23, -0.03, TIP - 0.15), (0.23, 0.03, TIP + 0.24), GOLD, GILT, "weapon", voxel=0.0045, both=False)
    # the crystal: a long eight-sided gem
    f.lathe([(TIP - 0.062, 0.001), (TIP - 0.012, 0.036), (TIP + 0.012, 0.036), (TIP + 0.068, 0.001)], CRYSTAL, LIGHT, "weapon", 8)
    burst(f, RAY, CRYSTAL)


def burst(f, ray, spark, big=1.0):
    """The burst of a cast, flat towards the viewer: long thin rays and sparks, scaled by the pose."""
    r = random.Random(5)
    rays, sparks = [], []
    for i in range(22):
        a = i * 2 * math.pi / 22 + r.uniform(-0.1, 0.1)
        lo, hi = r.uniform(0.11, 0.17), r.uniform(0.21, 0.36) * big
        d = np.array([math.cos(a), 0, math.sin(a)])
        rays.append(np.array([d * mix(lo, hi, t) for t in np.linspace(0, 1, 6)]))
        if i % 2:
            sparks.append(d * (hi + r.uniform(0.02, 0.07)))
    f.cords(rays, lambda t: 0.0085 * big * math.sin(math.pi * (0.12 + 0.88 * t)) ** 0.8 + 0.0008, ray, LIGHT, "loose.1", seg=5, up=(0, 1, 0))
    f.sculpt(lambda p: np.minimum.reduce([ell(p, c, (0.009 * big,) * 3) for c in sparks]), (-0.52, -0.02, -0.52), (0.52, 0.02, 0.52), spark, LIGHT, "loose.1", voxel=0.006, both=False)


def shaft(f, wood, wood_material, metal, material, thick):
    f.lathe([(z, thick + 0.0022 * math.sin(z * 23) + 0.0015 * math.sin(z * 61 + 1)) for z in np.linspace(-0.98, 0.74, 70)], wood, wood_material, "weapon", 14)
    f.lathe([(-1.04, 0.001), (-1.01, 0.022), (-0.96, 0.033), (-0.92, 0.030), (-0.91, 0.015)], metal, material, "weapon", 16)
    f.lathe([(z, thick + 0.0045 + 0.002 * math.sin(z * 480)) for z in np.linspace(-0.10, 0.11, 50)], LEATHER, HIDE, "weapon", 14)
    for z in (-0.55, 0.30, 0.52):
        f.lathe([(z - 0.022, thick), (z - 0.012, thick + 0.012), (z + 0.012, thick + 0.012), (z + 0.022, thick)], metal, material, "weapon", 16)


def flat_cords(f, curves, thick, color, material, taper=1.0):
    """Tapering prongs in the plane of the staff's head."""
    f.cords([np.array([(x, 0, TIP + z) for x, z in curve]) for curve in curves], lambda t: thick * (1 - taper * t) + 0.003, color, material, "weapon", seg=8, up=(0, 1, 0))


def staff_fine(f):
    """A white staff that ends in a wide silver crescent holding a blue crystal."""
    shaft(f, (0.62, 0.66, 0.72), TIMBER, BRIGHT, PLATE, 0.021)
    f.lathe([(0.66, 0.018), (0.68, 0.045), (0.72, 0.038), (0.76, 0.050), (0.79, 0.018)], BRIGHT, PLATE, "weapon", 24)
    moon = [[(k * 0.175 * math.sin(a), 0.01 - 0.175 * math.cos(a)) for a in np.linspace(0, 2.45, 16)] for k in (1, -1)]
    flat_cords(f, moon, 0.036, BRIGHT, PLATE, 0.92)
    f.lathe([(TIP - 0.095, 0.001), (TIP - 0.020, 0.058), (TIP + 0.030, 0.058), (TIP + 0.135, 0.001)], ICE_GLOW, LIGHT, "weapon", 8)
    burst(f, ICE_GLOW, ICE, 1.1)


def staff_legend(f):
    """A golden staff crowned by a great sun: a thick ring, long rays and a burning heart."""
    shaft(f, SUN, GILT, SUN, GILT, 0.023)
    f.lathe([(0.60, 0.018), (0.63, 0.050), (0.68, 0.036), (0.72, 0.055), (0.76, 0.020)], SUN, GILT, "weapon", 24)
    ring_ = lambda p: np.sqrt((np.hypot(p[0], p[2] - TIP) - 0.135) ** 2 + p[1] ** 2) - 0.024
    f.sculpt(ring_, (-0.18, -0.03, TIP - 0.18), (0.18, 0.03, TIP + 0.18), SUN, GILT, "weapon", voxel=0.005, both=False)
    rays = []
    for i in range(12):
        a = i * math.pi / 6
        long = 0.31 if i % 2 == 0 else 0.23
        if abs(a - math.pi) < 0.6:
            continue
        rays.append([(r * math.sin(a), r * math.cos(a)) for r in np.linspace(0.14, long, 5)])
    flat_cords(f, rays, 0.030, SUN, GILT)
    flat_cords(f, [[(k * x, z) for x, z in ((0.03, -0.20), (0.15, -0.17), (0.23, -0.06), (0.25, 0.05))] for k in (1, -1)], 0.028, SUN, GILT)
    f.sculpt(lambda p: ell(p, (0, 0, TIP), (0.085, 0.055, 0.085)), (-0.1, -0.07, TIP - 0.1), (0.1, 0.07, TIP + 0.1), EMBER, LIGHT, "weapon", voxel=0.005, both=False)
    f.lathe([(TIP - 0.10, 0.001), (TIP, 0.040), (TIP + 0.10, 0.001)], (1.0, 0.85, 0.45), LIGHT, "weapon", 8)
    burst(f, (1.0, 0.35, 0.05), (1.0, 0.85, 0.45), 1.35)


def priest_fine(f, b):
    """A tall silver crown with a blue stone, and round silver plates on the shoulders."""
    spots = ((0.0, 0.20, 0.0), (0.55, 0.15, 0.03), (-0.55, 0.15, 0.03), (1.1, 0.11, 0.05), (-1.1, 0.11, 0.05))
    curves = [np.array([(math.sin(a) * (0.106 + 0.05 * t * high * 3), 0.022 - math.cos(a) * (0.122 + 0.02 * t), 1.69 - low * 0.2 + high * t) for t in np.linspace(0, 1, 6)])
              for a, high, low in spots]
    f.cords(curves, lambda t: 0.021 * (1 - t) + 0.003, BRIGHT, PLATE, "head", seg=8)
    band_ = lambda p: np.maximum(np.abs(tube(p, (0, 0.022), 0.109, 0.126)) - 0.008, np.abs(p[2] - 1.685) - 0.020)
    f.sculpt(band_, (0, -0.14, 1.64), (0.14, 0.17, 1.73), BRIGHT, PLATE, "head", voxel=0.0042)
    f.sculpt(lambda p: ell(p, (0, -0.128, 1.695), (0.022, 0.016, 0.030)), (0, -0.16, 1.65), (0.04, -0.09, 1.74), ICE_GLOW, LIGHT, "head", voxel=0.0035)
    dome(f, b, NIGHT_STEEL, PLATE, BRIGHT, PLATE, 0.112, (0.075, 0.040), 0.55)
    for k in (1, -1):
        at = on_arm(b, k, 0.075, -0.035, 0.145)
        f.sculpt(lambda p: ell(p, at, (0.028, 0.028, 0.028)), at - 0.05, at + 0.05, ICE_GLOW, LIGHT, arm_share(0.55), voxel=0.004, both=False)


def priest_legend(f, b):
    """A golden halo behind the head and golden wings on the shoulders."""
    centre, radius = np.array([0, 0.125, 1.70]), 0.245
    f.sculpt(lambda p: np.sqrt((np.hypot(p[0] - centre[0], p[2] - centre[2]) - radius) ** 2 + (p[1] - centre[1]) ** 2) - 0.019,
             (-0.30, 0.09, 1.42), (0.30, 0.16, 1.99), SUN, GILT, "head", voxel=0.005, both=False)
    rays = []
    for i in range(16):
        a = i * math.pi / 8
        if math.cos(a) < -0.6:
            continue
        long = 0.11 if i % 2 == 0 else 0.065
        rays.append(np.array([centre + np.array([math.sin(a), 0, math.cos(a)]) * r for r in np.linspace(radius, radius + long, 4)]))
    f.cords(rays, lambda t: 0.020 * (1 - t) + 0.002, SUN, GILT, "head", seg=7, up=(0, 1, 0))
    dome(f, b, SUN, GILT, BRIGHT, PLATE, 0.112, (0.075, 0.040), 0.55)
    for i, (lift, out) in enumerate(((0.25, 0.10), (0.19, 0.17), (0.11, 0.20))):
        curve = [(0.05 + out * t, 0.03 + 0.03 * i, 0.13 - 0.02 * i + lift * t * t) for t in np.linspace(0, 1, 8)]
        for k in (1, -1):
            f.cords([np.array([on_arm(b, k, *q) for q in curve])], lambda t: 0.036 * math.sin(math.pi * (0.25 + 0.75 * t)) + 0.002,
                    (1.0, 0.80, 0.30) if i == 0 else SUN, GILT, arm_share(0.55), seg=8, flat=0.45, up=(0, 1, 0))


def robe(f, b):
    rows, cols = 24, 84
    shape, hold = np.zeros((rows, cols, 3)), np.zeros((rows, cols))
    for j in range(rows):
        v = j / (rows - 1)
        for i in range(cols):
            a = 2 * math.pi * i / cols
            deep = 0.004 + 0.052 * v ** 1.1
            fold = deep * math.cos(a * 13 + 0.8 * math.sin(a * 2))
            rx, ry = 0.140 + 0.190 * v ** 0.9 + fold, 0.112 + 0.205 * v ** 0.9 + fold
            shape[j, i] = (rx * math.sin(a), -ry * math.cos(a) + 0.008 + 0.02 * v, 0.985 - 0.945 * v)
        hold[j] = 1.0 if j < 1 else 0.6 if j == 1 else 0.2 if j == 2 else 0.0
    skirt = f.drape(shape, hold, "hips", closed=True, drag=2.0, weight=14.0, wind=0.22, around=True)
    f.sheet(skirt, IVORY, WEAVE, thick=0.009)
    f.sheet(skirt, CLOTH_GREY, DYED, True, rows=(rows - 5, rows), off=-0.007, thick=0.010)
    f.sheet(skirt, GOLD, GILT, rows=(rows - 6, rows - 4), off=-0.010, thick=0.011)

    # the stole: two bands from the shoulders to the belt, and on down the skirt
    for lo in (-6, 1):
        band_ = (lo, lo + 6)
        f.sheet(skirt, CLOTH_GREY, DYED, True, rows=(0, rows - 8), cols=band_, off=-0.007, thick=0.010)
        f.sheet(skirt, GOLD, GILT, rows=(rows - 10, rows - 8), cols=band_, off=-0.0095, thick=0.011)
        f.sheet(skirt, GOLD, GILT, rows=(rows - 13, rows - 12 + 1), cols=band_, off=-0.0095, thick=0.011)
    strip = lambda p, off, w: np.maximum(torso(p, b) - off, np.maximum(np.abs(p[0] - 0.040 - 0.10 * np.maximum(0, p[2] - 1.05)) - w, np.maximum(between(p[2], 0.975, 1.42), p[1])))
    f.sculpt(lambda p: strip(p, 0.019, 0.024), (0, -0.18, 0.95), (0.14, 0, 1.44), CLOTH_GREY, DYED, "auto", True, voxel=0.0055)
    f.sculpt(lambda p: np.maximum(strip(p, 0.0215, 0.0275), 0.0215 - np.abs(p[0] - 0.040 - 0.10 * np.maximum(0, p[2] - 1.05))), (0, -0.18, 0.95), (0.14, 0, 1.44), GOLD, WEAVE, "auto", voxel=0.005)

    # wide sleeves over tight ones
    for s, k in SIDES:
        rows, cols = 13, 30
        shape, hold = np.zeros((rows, cols, 3)), np.zeros((rows, cols))
        for j in range(rows):
            v = j / (rows - 1)
            for i in range(cols):
                a = 2 * math.pi * i / cols
                r_ = 0.050 + 0.052 * v + 0.007 * v * math.cos(a * 6)
                u = 0.225 + 0.27 * v - 0.055 * v * math.cos(a)
                at = np.array([b.shoulder, 0, Z_SHOULDER]) + ARM * u + ARM_UP * (r_ * math.cos(a) - 0.035 * v) + np.array([0, r_ * math.sin(a), 0])
                shape[j, i] = at * np.array([k, 1, 1])
            hold[j] = 1.0 if j < 2 else 0.0
        sleeve = f.drape(shape, hold, "auto", closed=True, drag=3.0, body=0.8)
        f.sheet(sleeve, IVORY, WEAVE, thick=0.008)
        f.sheet(sleeve, GOLD, GILT, rows=(rows - 2, rows), off=0.003 * -k, thick=0.012)


# The cast: twist, lean, the right arm (angle, height) twice, the staff (angle, height), the left
# arm twice, the reach of the burst and the lunge.
CAST = (
    (-0.45, -0.10, -100, -0.45, -60, 0.30, -150, 2.2, 40, -0.8, 20, -0.2, 0.0, 0.2),
    (-0.15, 0.08, -60, -0.20, -25, 0.15, -20, 2.0, 45, -0.4, 20, 0.1, 0.0, 0.6),
    (0.20, 0.20, -30, 0.05, -8, 0.05, 0, 0.85, 50, -0.2, 30, 0.2, 0.55, 0.9),
    (0.30, 0.24, -20, 0.10, -4, 0.05, 0, 0.60, 60, -0.1, 45, 0.3, 0.95, 1.0),
    (0.30, 0.22, -20, 0.10, -4, 0.05, 0, 0.60, 65, -0.1, 55, 0.3, 1.2, 1.0),
    (0.22, 0.16, -25, 0.00, -6, 0.02, 0, 0.80, 65, -0.3, 50, 0.1, 1.3, 0.8),
    (0.10, 0.08, -55, -0.60, -15, -0.10, -5, 2.5, 60, -0.8, 30, -0.4, 0.0, 0.4),
    (0.00, 0.02, -75, -1.20, -18, -0.20, -20, 6.0, 60, -1.5, 20, -0.9, 0.0, 0.1),
)


def make_cleric(root):
    b = PRIEST
    f = Figure(b, root)
    f.bulk = 0.92
    face(f, b, SKIN_FAIR, 1.0, 0.90, iris=(0.05, 0.10, 0.09), lip=(0.46, 0.12, 0.10), brow=HAIR)
    tresses(f, HAIR)
    circlet(f)
    cleric_clothes(f, b)
    fist_right = lambda p: fist(in_arm([-p[0], p[1], p[2]], b), 1.02)
    f.sculpt(fist_right, (-0.76, -0.10, 0.80), (-0.50, 0.10, 1.10), SKIN_FAIR, FLESH, "hand.r", voxel=0.0045, both=False)
    robe(f, b)
    for name, make in (("w0", staff), ("w1", staff_fine), ("w2", staff_legend)):
        f.layer = name
        make(f)
    for name, make in (("a1", priest_fine), ("a2", priest_legend)):
        f.layer = name
        make(f, b)
    f.layer = None

    def pose_at(clip, t, camera=None):
        turn = 2 * math.pi * t
        s, c = math.sin(turn), math.cos(turn)
        q = still(b, 0.02, 0.03)
        arm_l = [way(0.30, -0.02, -0.92), way(0.06, -0.72, -0.62)]
        arm_r = [way(-0.42, -0.12, -0.86), way(-0.36, -0.86, -0.05)]
        aim, reach = way(-0.10, -0.06, 1.0), 0.0
        if clip == "idle":
            q["root"] = (-0.01, 0, -0.022 + 0.003 * s)
            q["chest"] = (0.0 + 0.022 * s, -0.02, 0.0)
            q["head"] = (0.03 - 0.02 * s, 0.03, 0.06 * c)
        elif clip == "run":
            a = running(q, b, t, 0.88, 0.75, 0.16, 0.16, 0.028)
            arm_l = [way(0.36, 0.42 * a, -0.82), way(0.14, -0.50 + 0.38 * a, -0.62)]
            arm_r = [way(-0.42, -0.10 - 0.14 * a, -0.84), way(-0.36, -0.86, 0.02 + 0.08 * s)]
            aim = way(-0.16, -0.26 - 0.06 * a, 1.0)
        elif clip == "swing":
            twist, lean, ua, uh, la, lh, angle, high, l1, h1, l2, h2, reach, stride = smooth_table(CAST, t * (len(CAST) - 1))
            q["pelvis"], q["spine"], q["chest"] = (lean * 0.35, 0, twist * 0.35), (lean * 0.3, 0, twist * 0.3), (lean * 0.35, 0, twist * 0.35)
            q["head"] = (-lean * 0.4, 0, -twist * 0.75)
            q["root"] = (0, -0.07 * stride, -0.022 - 0.05 * stride)
            x = b.hip + 0.03
            q["leg.l"] = ((x, -0.03 - 0.24 * stride, Z_ANKLE), 0.0, 0.10, 0.0)
            q["leg.r"] = ((x + 0.01, 0.04 + 0.18 * stride, Z_ANKLE + 0.03 * stride), 0.38 * stride, 0.35, 0.38 * stride)
            if camera is not None:
                # pointed at the viewer the staff would be a dot: keep its head up then
                ahead = level(angle, 0).dot(Vector((camera.x, camera.y, 0)).normalized())
                high += 0.9 * ahead if ahead > 0 and high < 2 else 0
            arm_r, aim = [level(ua, uh), level(la, lh)], level(angle, high)
            arm_l = [level(l1, h1), level(l2, h2)]
        elif clip == "down":
            kneeling(q, b, t * 1.1)
            k = ease(t * 1.1)
            arm_l = [way(0.40, mix(-0.02, -0.40, k), -0.80), way(mix(0.06, -0.30, k), -0.75, -0.55)]
            arm_r = [way(-0.42, mix(-0.12, -0.55, k), -0.80), way(mix(-0.36, -0.15, k), -0.86, mix(-0.05, 0.30, k))]
            aim = way(-0.10, mix(-0.06, -0.16, k), 1.0)
        q["arm.l"] = (*arm_l, None)
        q["arm.r"] = (*arm_r, aim)

        def things(grip, carried):
            m = basis(aim, Vector((0, -1, 0)) if abs(aim.y) < 0.9 else Vector((0, 0, 1)))
            hand = grip("r")
            # local Z along the staff, its ring square to the way ahead
            slide = max(0.0, (1.02 * aim.z - hand[2]) / max(0.3, aim.z)) if clip != "swing" else 0.0
            out = {"weapon": placed_at(Matrix((m.col[2], -m.col[1], m.col[0])).transposed(), hand + np.array(aim) * slide)}
            if reach > 0.05 and camera is not None:
                face_ = Vector((0, -1, 0)).rotation_difference(camera)
                out["loose.1"] = placed_at(face_, hand + np.array(aim) * TIP, 0.45 + 0.55 * reach)
            return out
        q["things"] = things
        return q
    return f, pose_at


# ---------------------------------------------------------------- Ranger
HUNTER = Build(shoulder=0.192, hip=0.096, chest=(0.155, 0.108), waist=(0.120, 0.090), pelvis=0.138, limb=0.93, neck=0.048, size=0.99, bright=1.45)
SKIN_TAN, HAIR_BROWN = (0.52, 0.285, 0.18), (0.10, 0.045, 0.02)


def hood(f, b):
    """A deep hood with a rolled edge, its point hanging behind, on a cape over the shoulders."""
    def shell(p):
        d = ell(p, (0, 0.022, 1.652), (0.106, 0.128, 0.118))
        d = join(d, cap(p, (0, 0.075, 1.710), (0, 0.235, 1.665), 0.062, 0.012), 0.05)
        d = join(d, cap(p, (0, 0.03, 1.60), (0, 0.035, 1.47), 0.094, 0.090), 0.05)
        a = np.arctan2(p[1] - 0.02, p[2] - 1.60)
        return d - 0.008 * np.sin(a * 9 + 9 * np.abs(p[0]) + 1.5 * np.sin(p[0] * 30)) * step(-0.09, 0.03, p[1]) - 0.004 * np.sin(p[2] * 85 + p[0] * 40) * step(1.56, 1.48, p[2])

    def mouth(p):
        """The face looks out of a pointed opening."""
        return ell(p, (0, -0.140, 1.600), (0.080 - 0.22 * np.maximum(0, p[2] - 1.63), 0.125, 0.128))
    f.sculpt(lambda p: np.maximum.reduce([shell(p), -(shell(p) + 0.014), -mouth(p), 1.435 - p[2]]), (0, -0.16, 1.42), (0.16, 0.27, 1.83), CLOTH_GREY, DYED, "auto", True, voxel=0.0058)
    f.sculpt(lambda p: np.maximum.reduce([shell(p) - 0.0045, -(shell(p) + 0.018), -mouth(p), mouth(p) - 0.013, 1.45 - p[2]]), (0, -0.17, 1.42), (0.16, 0.10, 1.83), LEATHER, HIDE, "auto", voxel=0.0055)

    def cape(p, off=0.0):
        d = joined(0.05, torso(p, b), arms(p, b)) - 0.024 - 0.06 * np.maximum(0, 1.38 - p[2]) * step(0.04, 0.16, np.abs(p[0]) + np.abs(p[1]) * 0.6)
        a = np.arctan2(p[0], -p[1])
        return np.abs(d - 0.011 * np.sin(a * 11 + 0.9 * np.sin(a * 3)) * step(1.45, 1.29, p[2])) - 0.0065 - off

    def edge(p):
        a = np.arctan2(p[0], -p[1])
        return np.maximum(1.325 - 0.075 * step(0.0, 0.55, a) - 0.02 * step(1.2, 2.2, a) + 0.012 * np.abs(np.sin(a * 7)) - p[2], throat(p, 0.062))
    box_ = ((0, -0.23, 1.17), (0.36, 0.23, 1.50))
    f.sculpt(lambda p: np.maximum(cape(p), edge(p)), *box_, CLOTH_GREY, DYED, yoke(f), True, voxel=0.0065)
    f.sculpt(lambda p: np.maximum(cape(p, 0.003), np.maximum(edge(p), -edge(p) - 0.010) + 10.0 * (p[2] > 1.375)), *box_, LEATHER, HIDE, yoke(f), voxel=0.0055)
    # a clasp of antler and brass at the throat
    f.sculpt(lambda p: joined(0.006, ell(p, (0, -0.142, 1.395), (0.017, 0.012, 0.017)), cap(p, (0, -0.142, 1.395), (0.046, -0.130, 1.404), 0.008, 0.004)),
             (0, -0.17, 1.36), (0.07, -0.10, 1.43), GOLD, GILT, "chest", voxel=0.0038)
    # hair over the brow
    r = np.random.default_rng(8)
    curves = []
    for i in range(46):
        x = r.uniform(-0.052, 0.052)
        side = r.uniform(-0.012, 0.03)
        curves.append(np.array([(x + side * t, 0.02 - 0.112 * math.sin(t * 1.5) + 0.35 * abs(x) * t * t, 1.728 - 0.10 * t ** 2 - 0.55 * abs(x) - 0.01 * math.sin(i)) for t in np.linspace(0, 1, 9)]))
    f.cords(curves, lambda t: 0.0095 * (1 - 0.85 * t ** 2), HAIR_BROWN, LOCKS, "head", seg=6)
    f.sculpt(lambda p: cut(ell(p, (0, 0.022, 1.650), (0.086, 0.104, 0.092)), -ell(p, (0, -0.120, 1.580), (0.074, 0.088, 0.080)), 0.01), (0, -0.12, 1.50), (0.12, 0.15, 1.78),
             HAIR_BROWN, LOCKS, "head", voxel=0.005)


def ranger_clothes(f, b):
    body, along, leg, arm = (lambda p: torso(p, b)), (lambda p: in_arm(p, b)), (lambda p: legs(p, b)), (lambda p: arms(p, b))

    def shirt(p):
        q = along(p)
        a = arm(p) - 0.012 - crease(q[0], np.arctan2(q[1], q[2]), 0.011, 80) * (0.45 + 0.8 * bump(q[0] - UPPER_ARM, 0.08))
        return cut(join(body(p) - 0.009, a, 0.03), q[0] - 0.40)
    f.sculpt(shirt, (0, -0.18, 0.95), (0.56, 0.18, 1.47), MOSS, WEAVE, voxel=0.0078)

    def hose(p):
        g = leg(p) - 0.009 - crease(p[2], np.arctan2(p[1], p[0] - b.hip), 0.010, 70) * (0.35 + bump(p[2] - Z_KNEE - 0.04, 0.10))
        return cut(join(g, body(p) - 0.009, 0.03), np.maximum(p[2] - 1.0, 0.30 - p[2]))
    f.sculpt(hose, (0, -0.18, 0.28), (0.24, 0.18, 1.02), BARK, WEAVE, voxel=0.0078)

    # jerkin: hard leather over the chest, laced in front, its skirt cut in flaps
    def jerkin(p, off):
        seam = 0.004 * bump(p[0] - 0.062 - 0.10 * np.abs(p[2] - 1.12), 0.005)
        return body(p) - off + seam

    def limits(p):
        hole = 0.080 - np.sqrt((p[0] - b.shoulder - 0.005) ** 2 + (p[1] * 0.9) ** 2 + (p[2] - Z_SHOULDER) ** 2)
        return np.maximum.reduce([1.0 - p[2], p[2] - 1.42, hole])
    f.sculpt(lambda p: cut(np.maximum(jerkin(p, 0.022), limits(p)), -(np.maximum(np.abs(p[0]) - 0.007, p[1])), 0.004), (0, -0.19, 0.98), (0.24, 0.18, 1.44), LEATHER, HIDE, voxel=0.0068)
    f.sculpt(lambda p: np.maximum(jerkin(p, 0.029), np.maximum(limits(p), -limits(p) - 0.012)), (0, -0.19, 0.98), (0.24, 0.18, 1.44), TAN, HIDE, voxel=0.0058)
    laces = []
    for i in range(7):
        z = 1.09 + 0.032 * i
        y = -0.098 - 0.028 * math.exp(-((z - 1.28) / 0.08) ** 2) - 0.012
        laces += [np.array([(-0.022, y + 0.004, z), (0, y - 0.004, z + 0.016), (0.022, y + 0.004, z + 0.032)]), np.array([(0.022, y + 0.004, z), (0, y - 0.006, z + 0.016), (-0.022, y + 0.004, z + 0.032)])]
    f.cords(laces, lambda t: 0.0042, FEATHER, WEAVE, "auto", seg=5)

    def flaps(p, off=0.0):
        a = np.arctan2(p[0], -p[1])
        part = np.abs(((a / (math.pi / 5)) % 1) - 0.5) * 2  # 1 at the cut between two flaps
        fall = np.maximum(0, 1.0 - p[2])
        d = np.abs(tube(p, (0, 0.010), 0.148 + 0.17 * fall, 0.122 + 0.20 * fall)) - 0.0065 - off
        low = 0.800 + 0.030 * part ** 2
        return np.maximum(d, np.maximum(between(p[2], low, 1.01), 0.030 * step(0.985, 0.95, p[2]) * 1.0 - (1 - part) * 0.09 + 0.0)), np.maximum(low - p[2], 0.030 - (1 - part) * 0.09)
    f.sculpt(lambda p: flaps(p)[0], (0, -0.20, 0.78), (0.23, 0.22, 1.02), LEATHER, HIDE, voxel=0.0062)
    f.sculpt(lambda p: np.maximum(flaps(p, 0.004)[0], -flaps(p)[1] - 0.012), (0, -0.20, 0.78), (0.23, 0.22, 0.97), TAN, HIDE, voxel=0.0055)

    # belts, buckles, pouches, a long knife
    def belt(p, z, slope, off, tall):
        return np.maximum(np.abs(tube(p, (0, 0.010), 0.150 + off, 0.124 + off)) - 0.0075, np.abs(p[2] - z - slope * p[0]) - tall)
    f.sculpt(lambda p: belt(p, 1.018, 0.0, 0.002, 0.020), (-0.2, -0.18, 0.95), (0.2, 0.18, 1.07), DARK_LEATHER, HIDE, "spine", voxel=0.006, both=False)
    f.sculpt(lambda p: belt(p, 0.955, 0.22, 0.012, 0.015), (-0.2, -0.18, 0.88), (0.2, 0.18, 1.03), LEATHER, HIDE, "hips", voxel=0.006, both=False)
    frame = lambda p, c, w, h: np.maximum(brick(p, c, (w, 0.009, h), 0.006), -brick(p, c, (w - 0.011, 0.05, h - 0.010), 0.004))
    f.sculpt(lambda p: np.minimum(frame(p, (0, -0.132, 1.018), 0.030, 0.028), frame(p, (0.045, -0.138, 0.965), 0.022, 0.022)), (-0.05, -0.17, 0.92), (0.09, -0.10, 1.06), GOLD, GILT, "spine", voxel=0.004, both=False)

    def pouch(p, c, rot):
        return joined(0.004, brick(p, c, (0.030, 0.020, 0.036), 0.012, rot), brick(p, (c[0], c[1], c[2] + 0.020), (0.033, 0.024, 0.019), 0.010, rot))
    f.sculpt(lambda p: np.minimum(pouch(p, (0.140, -0.100, 0.925), (0, 0, 0.75)), pouch(p, (-0.095, -0.140, 0.895), (0, 0, -0.45))), (-0.16, -0.19, 0.83), (0.20, -0.04, 1.0), TAN, HIDE, "hips", voxel=0.005, both=False)
    f.sculpt(lambda p: np.minimum(ell(p, (0.150, -0.118, 0.932), (0.007,) * 3), ell(p, (-0.103, -0.163, 0.902), (0.007,) * 3)), (-0.13, -0.18, 0.88), (0.17, -0.10, 0.95), GOLD, GILT, "hips", voxel=0.0035, both=False)
    knife = lambda p: [p[0] + 0.178, p[1] - 0.10 * (0.95 - p[2]) - 0.005, p[2]]
    f.sculpt(lambda p: brick(knife(p), (0, 0, 0.83), (0.012, 0.022 - 0.0 * p[2], 0.105), 0.008), (-0.21, -0.05, 0.70), (-0.15, 0.08, 0.96), DARK_LEATHER, HIDE, "hips", voxel=0.0048, both=False)
    f.sculpt(lambda p: np.minimum(brick(knife(p), (0, 0, 0.930), (0.014, 0.034, 0.007), 0.005), np.minimum(ell(knife(p), (0, 0, 1.030), (0.015, 0.018, 0.013)), brick(knife(p), (0, 0, 0.74), (0.0145, 0.024, 0.014), 0.006))),
             (-0.21, -0.07, 0.70), (-0.15, 0.08, 1.06), GOLD, GILT, "hips", voxel=0.0042, both=False)
    f.sculpt(lambda p: cap(knife(p), (0, 0, 0.935), (0, 0, 1.025), 0.0125) - 0.0018 * np.sin(p[2] * 420), (-0.21, -0.05, 0.91), (-0.15, 0.05, 1.05), WOOD, HIDE, "hips", voxel=0.004, both=False)

    # the strap of the quiver, from the right shoulder to the left hip
    strap = lambda p: (p[0] * 0.74 + (p[2] - 1.17) * 0.67)
    f.sculpt(lambda p: np.maximum(joined(0.03, body(p)) - 0.034, np.maximum(np.abs(strap(p)) - 0.019, between(p[2], 1.0, 1.40))), (-0.26, -0.19, 1.0), (0.20, 0.18, 1.42), DARK_LEATHER, HIDE, voxel=0.006, both=False)

    # bracers with laces, a leather plate on the bow arm, gloves without fingers
    f.sculpt(lambda p: np.maximum(arm(p) - 0.016 - 0.005 * bump(along(p)[0] - 0.36, 0.008) - 0.005 * bump(along(p)[0] - 0.525, 0.008), between(along(p)[0], 0.350, 0.535)),
             (0.40, -0.10, 0.95), (0.68, 0.10, 1.22), LEATHER, HIDE, "lower", voxel=0.0055)
    f.sculpt(lambda p: np.maximum(arm(p) - 0.022, np.minimum(np.abs(along(p)[0] - 0.395), np.minimum(np.abs(along(p)[0] - 0.445), np.abs(along(p)[0] - 0.493))) - 0.006),
             (0.40, -0.10, 0.95), (0.68, 0.10, 1.22), TAN, HIDE, "lower", voxel=0.0048)

    f.sculpt(lambda p: fist(along(p), 1.05), (0.53, -0.10, 0.80), (0.80, 0.10, 1.10), SKIN_TAN, FLESH, "hand", voxel=0.0045)
    f.sculpt(lambda p: np.maximum(fist(along(p), 1.05) - 0.005, along(p)[0] - UPPER_ARM - FOREARM - 0.086), (0.53, -0.10, 0.80), (0.80, 0.10, 1.10), DARK_LEATHER, HIDE, "hand", voxel=0.005)

    # tall boots, folded over below the knee, with straps and buckles
    h = b.hip + 0.01

    def boot(p):
        shaft = np.maximum(leg(p) - 0.018 - crease(p[2], np.arctan2(p[1], p[0] - h), 0.008, 90) * bump(p[2] - 0.15, 0.07), between(p[2], 0.09, 0.405))
        return join(shaft, feet(p, b, 0.95) - 0.005, 0.015)
    f.sculpt(boot, (0, -0.21, 0), (0.21, 0.13, 0.42), LEATHER, HIDE, voxel=0.0068)
    f.sculpt(lambda p: np.maximum(np.abs(leg(p) - 0.026 - 0.10 * np.maximum(0, p[2] - 0.335)) - 0.007, between(p[2], 0.335 + 0.02 * np.sin(np.arctan2(p[1], p[0] - h) * 2), 0.415)),
             (0, -0.13, 0.30), (0.22, 0.14, 0.43), TAN, HIDE, "shin", voxel=0.0058)
    f.sculpt(lambda p: np.minimum(np.maximum(leg(p) - 0.026, np.minimum(np.abs(p[2] - 0.285), np.abs(p[2] - 0.215)) - 0.009),
                                  np.maximum(feet(p, b, 0.95) - 0.012, np.abs(p[2] - 0.115 - 0.5 * (p[1] + 0.02)) - 0.009)), (0, -0.15, 0.03), (0.21, 0.13, 0.33), DARK_LEATHER, HIDE, voxel=0.0052)
    f.sculpt(lambda p: np.minimum.reduce([brick(p, (h + 0.052, -0.035, z), (0.010, 0.013, 0.013), 0.004, (0, 0, -0.5)) for z in (0.285, 0.215)]), (0.1, -0.08, 0.18), (0.20, 0.02, 0.32), GOLD, GILT, "shin", voxel=0.004)
    f.sculpt(lambda p: np.maximum(feet(p, b, 0.95) - 0.012, p[2] - 0.016), (0, -0.21, 0), (0.21, 0.13, 0.03), DARK_LEATHER, HIDE, voxel=0.006)


def quiver(f):
    lo, hi = np.array([0.115, 0.195, 0.93]), np.array([-0.150, 0.215, 1.36])
    d = (hi - lo) / np.linalg.norm(hi - lo)
    at = lambda s: lo + d * s
    n = np.linalg.norm(hi - lo)

    def pipe(p, off, a, z):
        q = [p[i] - lo[i] for i in range(3)]
        s = q[0] * d[0] + q[1] * d[1] + q[2] * d[2]
        r_ = np.sqrt(np.maximum(0, q[0] ** 2 + q[1] ** 2 + q[2] ** 2 - s * s))
        return np.maximum(r_ - (0.044 + 0.012 * s / n) - off, between(s, a, z)), r_, s
    box_ = ((-0.26, 0.10, 0.86), (0.20, 0.30, 1.44))
    f.sculpt(lambda p: np.maximum(pipe(p, 0, 0, n)[0], -np.maximum(pipe(p, -0.008, n - 0.06, n + 1)[0], -1)), *box_, LEATHER, HIDE, "chest", voxel=0.0062, both=False)
    f.sculpt(lambda p: np.maximum(np.minimum.reduce([pipe(p, 0.006, a, z)[0] for a, z in ((-0.01, 0.035), (n - 0.035, n + 0.008), (n * 0.48, n * 0.48 + 0.022))]), -pipe(p, -0.008, n - 0.06, n + 1)[0]), *box_, GOLD, GILT, "chest", voxel=0.0058, both=False)
    f.sculpt(lambda p: np.minimum.reduce([pipe(p, 0.004, a, a + 0.012)[0] for a in (n * 0.25, n * 0.35, n * 0.70, n * 0.80)]), *box_, DARK_LEATHER, HIDE, "chest", voxel=0.0058, both=False)
    r = random.Random(3)
    side, over = np.cross(d, (0, 1, 0)), None
    side /= np.linalg.norm(side)
    over = np.cross(side, d)
    shafts, vanes = [], []
    for i in range(9):
        a, k = i * 2.4, 0.012 + 0.0095 * math.sqrt(i) * 1.1
        off = side * math.cos(a) * k + over * math.sin(a) * k
        top = n + r.uniform(0.13, 0.19)
        lean_ = off * 1.0
        shafts.append(np.array([at(n - 0.06) + off, at(top) + off + lean_]))
        for w in range(3):
            b_ = a + w * 2 * math.pi / 3
            out = side * math.cos(b_) + over * math.sin(b_)
            vanes.append([at(top - 0.090) + off + lean_ * 0.6, at(top - 0.070) + off + lean_ * 0.7 + out * 0.020, at(top - 0.012) + off + lean_ + out * 0.022, at(top - 0.006) + off + lean_])
    f.cords(shafts, lambda t: 0.0045, PALE_WOOD, TIMBER, "chest", seg=6)
    for i, c in enumerate((FEATHER, (0.42, 0.33, 0.24))):
        mine_ = [v for j, v in enumerate(vanes) if (j // 3) % 3 == 2 * i or (i == 0 and (j // 3) % 3 == 1)]
        f.mesh(np.array([p for v in mine_ for p in v]), [(4 * j, 4 * j + 1, 4 * j + 2, 4 * j + 3) for j in range(len(mine_))], c, WEAVE, "chest", smooth=False)


HALF = 0.60


def bow_line(u):
    """The bow's middle line in its own space: Z along it, the target towards -Y, u from -1 to 1."""
    a = abs(u)
    return np.array([0, 0.012 + 0.20 * a ** 1.9 - 0.105 * max(0, a - 0.72) ** 1.3 * 3.2, HALF * math.copysign(a ** 0.96, u)])


def bow(f):
    line = np.array([bow_line(u) for u in np.linspace(-1, 1, 61)])
    thick = lambda t: 0.0185 - 0.0105 * abs(2 * t - 1) ** 1.2
    f.cords([line], thick, PALE_WOOD, TIMBER, "weapon", seg=12, flat=0.75, up=(0, 1, 0))
    f.cords([np.array([bow_line(u) - np.array([0, 0.010, 0]) for u in np.linspace(a, b_, 14)]) for a, b_ in ((-0.88, -0.22), (0.22, 0.88))], lambda t: 0.0085, WOOD, TIMBER, "weapon", seg=6, up=(0, 1, 0))
    f.lathe([(z, 0.0215 + 0.0022 * math.sin(z * 450)) for z in np.linspace(-0.065, 0.065, 40)], LEATHER, HIDE, "weapon", 14)
    marks = [bow_line(u) for u in (-0.985, 0.985)] + [bow_line(u) for u in (-0.19, 0.19, -0.55, 0.55)]
    f.sculpt(lambda p: np.minimum.reduce([ell(p, c, (0.016, 0.016, 0.018 if i < 2 else 0.010)) for i, c in enumerate(marks)]), (-0.03, -0.03, -0.66), (0.03, 0.25, 0.66), GOLD, GILT, "weapon", voxel=0.0045, both=False)
    nocked(f, STRING, PLAIN, PALE_WOOD, STEEL, PLATE, FEATHER)


def nocked(f, string, string_material, shaft_color, head_color, head_material, vane_color):
    """The string: two threads one unit long, laid from tip to hand by the pose; an arrow."""
    thread = [np.array([(0, 0, z) for z in (0, 0.5, 1)])]
    f.cords(thread, lambda t: 0.0042, string, string_material, "loose.1", seg=6, up=(0, 1, 0))
    f.cords(thread, lambda t: 0.0042, string, string_material, "loose.2", seg=6, up=(0, 1, 0))
    f.cords([np.array([(0, 0, z) for z in (0, 0.4, ARROW)])], lambda t: 0.0062, shaft_color, TIMBER, "loose.3", seg=8, up=(0, 1, 0))
    f.mesh(np.array([(0, 0, ARROW + 0.075), (0.021, 0, ARROW - 0.008), (0, 0.009, ARROW + 0.01), (-0.021, 0, ARROW - 0.008), (0, -0.009, ARROW + 0.01), (0, 0, ARROW - 0.012)]),
           [(0, 1, 2), (0, 2, 3), (0, 3, 4), (0, 4, 1), (5, 2, 1), (5, 3, 2), (5, 4, 3), (5, 1, 4)], head_color, head_material, "loose.3", smooth=False)
    vane, faces = [], []
    for w in range(3):
        a = w * 2 * math.pi / 3 + 0.5
        c, s = math.cos(a), math.sin(a)
        faces.append(tuple(range(len(vane), len(vane) + 4)))
        vane += [(0, 0, 0.115), (0.024 * c, 0.024 * s, 0.085), (0.026 * c, 0.026 * s, 0.022), (0, 0, 0.012)]
    f.mesh(np.array(vane), faces, vane_color, WEAVE, "loose.3", smooth=False)


def limbs(f, color, material, thick, wide=1.0):
    """The bow itself: the same line for every look, so that the string fits."""
    line = np.array([bow_line(u) for u in np.linspace(-1, 1, 61)])
    f.cords([line], lambda t: thick - 0.45 * thick * abs(2 * t - 1) ** 1.2, color, material, "weapon", seg=12, flat=wide, up=(0, 1, 0))


def tips(f, curves, thick, color, material):
    """Tapering blades that grow from the bow, each given for the upper half as (ahead, height)."""
    for k in (1, -1):
        f.cords([np.array([(0, -ahead, k * z) for ahead, z in curve]) for curve in curves],
                lambda t: thick * (1 - t) ** 0.8 + 0.002, color, material, "weapon", seg=8, flat=0.5, up=(1, 0, 0))


def bow_fine(f):
    """Blackened steel with a line of blue light and long bright blades at both ends."""
    limbs(f, NIGHT_STEEL, PLATE, 0.031)
    f.cords([np.array([bow_line(u) - np.array([0, 0.026, 0]) for u in np.linspace(a, b_, 14)]) for a, b_ in ((-0.90, -0.14), (0.14, 0.90))],
            lambda t: 0.0125, ICE_GLOW, LIGHT, "weapon", seg=6, up=(0, 1, 0))
    tip = bow_line(1.0)
    tips(f, [[(-tip[1], tip[2] - 0.03), (-tip[1] + 0.02, tip[2] + 0.09), (-tip[1] - 0.04, tip[2] + 0.19)],
             [(-0.10, 0.40), (0.02, 0.47), (0.06, 0.58)]], 0.040, BRIGHT, PLATE)
    f.lathe([(z, 0.036 + 0.0022 * math.sin(z * 450)) for z in np.linspace(-0.070, 0.070, 40)], DARK_LEATHER, HIDE, "weapon", 14)
    f.sculpt(lambda p: ell(p, (0, -0.030, 0), (0.030, 0.030, 0.038)), (-0.05, -0.07, -0.05), (0.05, 0.02, 0.05), ICE_GLOW, LIGHT, "weapon", voxel=0.004, both=False)
    nocked(f, ICE_GLOW, LIGHT, BRIGHT, ICE_GLOW, LIGHT, ICE)


def bow_legend(f):
    """A great golden bow whose limbs carry wings, with a burning heart at the grip."""
    limbs(f, SUN, GILT, 0.034)
    tip = bow_line(1.0)
    feathers = []
    for u, long in ((0.30, 0.13), (0.48, 0.19), (0.66, 0.24), (0.84, 0.27)):
        at = bow_line(u)
        feathers.append([(-at[1], at[2]), (-at[1] + long * 0.62, at[2] + long * 0.30), (-at[1] + long * 0.85, at[2] + long * 0.95)])
    feathers.append([(-tip[1], tip[2] - 0.02), (-tip[1] - 0.06, tip[2] + 0.11), (-tip[1] - 0.14, tip[2] + 0.15)])
    tips(f, feathers, 0.044, SUN, GILT)
    f.lathe([(z, 0.038 + 0.0022 * math.sin(z * 450)) for z in np.linspace(-0.070, 0.070, 40)], (0.22, 0.02, 0.02), HIDE, "weapon", 14)
    for z in (-0.095, 0.095):
        f.sculpt(lambda p: ell(p, (0, -0.012, z), (0.046, 0.046, 0.028)), (-0.06, -0.08, z - 0.04), (0.06, 0.05, z + 0.04), SUN, GILT, "weapon", voxel=0.004, both=False)
    f.sculpt(lambda p: ell(p, (0, -0.040, 0), (0.042, 0.036, 0.052)), (-0.06, -0.09, -0.07), (0.06, 0.01, 0.07), EMBER, LIGHT, "weapon", voxel=0.004, both=False)
    nocked(f, (1.0, 0.55, 0.08), LIGHT, SUN, EMBER, LIGHT, SUN)


def hunter_fine(f, b):
    """Three tall white feathers on the hood and steel plates on the shoulders."""
    for i, (x, long, back) in enumerate(((0.0, 0.29, 0.06), (0.052, 0.23, 0.11), (-0.052, 0.23, 0.11))):
        curve = np.array([(x * (1 + 1.6 * t), 0.01 + back * t + 0.10 * t * t, 1.74 + long * t - 0.05 * t * t) for t in np.linspace(0, 1, 9)])
        f.cords([curve], lambda t: 0.036 * math.sin(math.pi * (0.18 + 0.82 * t)) + 0.002, (0.86, 0.88, 0.92), WEAVE, "head", seg=8, flat=0.35, up=(0, 1, 0))
    f.sculpt(lambda p: ell(p, (0, -0.070, 1.755), (0.030, 0.020, 0.030)), (-0.05, -0.11, 1.71), (0.05, -0.04, 1.80), ICE_GLOW, LIGHT, "head", voxel=0.0038, both=False)
    dome(f, b, NIGHT_STEEL, PLATE, BRIGHT, PLATE, 0.122, (0.072, 0.040), 0.55)


def hunter_legend(f, b):
    """A crown of golden antlers over the hood and gilt shoulder guards with three thorns."""
    for k in (1, -1):
        beam = [(0.075, -0.01, 1.735), (0.150, 0.01, 1.800), (0.215, 0.03, 1.875), (0.235, 0.02, 1.975), (0.200, 0.0, 2.035)]
        tines = [[(0.150, 0.01, 1.800), (0.130, -0.02, 1.885), (0.095, -0.04, 1.925)],
                 [(0.215, 0.03, 1.875), (0.295, 0.02, 1.915), (0.335, 0.0, 1.985)]]
        f.cords([np.array([(k * x, y, z) for x, y, z in beam])], lambda t: 0.028 * (1 - t) + 0.006, SUN, GILT, "head", seg=8, up=(0, 1, 0))
        f.cords([np.array([(k * x, y, z) for x, y, z in tine]) for tine in tines], lambda t: 0.020 * (1 - t) + 0.003, SUN, GILT, "head", seg=8, up=(0, 1, 0))
    band_ = lambda p: np.maximum(np.abs(tube(p, (0, 0.022), 0.110, 0.132)) - 0.010, np.abs(p[2] - 1.722 - 0.10 * p[1]) - 0.018)
    f.sculpt(band_, (0, -0.14, 1.66), (0.14, 0.19, 1.77), SUN, GILT, "head", voxel=0.0045)
    f.sculpt(lambda p: ell(p, (0, -0.116, 1.712), (0.024, 0.018, 0.032)), (-0.04, -0.15, 1.67), (0.04, -0.08, 1.76), EMBER, LIGHT, "head", voxel=0.0035, both=False)
    dome(f, b, SUN, GILT, (1.0, 0.82, 0.35), GILT, 0.130, (0.072, 0.040), 0.55)
    spikes(f, b, [((0.04, 0.0, 0.15), (0.05, 0.0, 0.23), (0.04, 0.0, 0.30)),
                  ((0.11, -0.05, 0.14), (0.15, -0.075, 0.21), (0.17, -0.085, 0.27)),
                  ((0.11, 0.05, 0.14), (0.15, 0.075, 0.21), (0.17, 0.085, 0.27))], 0.030, SUN, GILT, 0.55)


ARROW = 0.66


def ranger_cloth(f, b):
    # the back of the cape, to the hip, under the quiver
    rows, cols = 15, 31
    shape, hold = np.zeros((rows, cols, 3)), np.zeros((rows, cols))
    for j in range(rows):
        v = j / (rows - 1)
        for i in range(cols):
            u = 2 * i / (cols - 1) - 1
            shape[j, i] = ((0.150 + 0.10 * v) * u, 0.118 + 0.055 * v - 0.055 * abs(u) ** 2 + (0.006 + 0.022 * v) * math.cos(u * 4.5 * math.pi), 1.36 - (0.60 - 0.10 * abs(u) ** 2) * v)
        hold[j] = 1.0 if j < 1 else 0.3 if j == 1 else 0.0
    back = f.drape(shape, hold, "chest", drag=2.6)
    f.sheet(back, CLOTH_GREY, DYED, True, thick=0.009)
    f.sheet(back, LEATHER, HIDE, rows=(rows - 2, rows), off=0.003, thick=0.012)
    # the sash, knotted at the left hip
    for k, (x0, long, wide) in enumerate(((0.108, 0.40, 0.060), (0.148, 0.31, 0.048))):
        rows, cols = 12, 6
        shape, hold = np.zeros((rows, cols, 3)), np.zeros((rows, cols))
        for j in range(rows):
            v = j / (rows - 1)
            for i in range(cols):
                u = i / (cols - 1) - 0.5
                shape[j, i] = (x0 + wide * (0.55 + 0.6 * v) * u + 0.03 * v, -0.140 + 0.55 * max(0, x0 - 0.06) - 0.055 * v + 0.30 * wide * u + 0.007 * math.cos(u * 9), 1.0 - long * v)
            hold[j] = 1.0 if j < 1 else 0.0
        end = f.drape(shape, hold, "hips", drag=2.2)
        f.sheet(end, CLOTH_GREY, DYED, True, thick=0.009)
        f.sheet(end, TAN, WEAVE, rows=(rows - 2, rows), off=-0.003, thick=0.011)
    f.sculpt(lambda p: np.maximum(np.abs(tube(p, (0, 0.010), 0.158, 0.132)) - 0.0085 - 0.003 * np.sin(p[2] * 330 + p[0] * 30), np.abs(p[2] - 0.990 - 0.03 * p[0]) - 0.019), (-0.2, -0.18, 0.94), (0.2, 0.18, 1.04),
             CLOTH_GREY, DYED, "hips", True, voxel=0.006, both=False)
    f.sculpt(lambda p: joined(0.01, ell(p, (0.115, -0.112, 0.992), (0.030, 0.022, 0.026)), ell(p, (0.140, -0.100, 0.985), (0.020, 0.018, 0.024))), (0.06, -0.15, 0.95), (0.18, -0.05, 1.03),
             CLOTH_GREY, DYED, "hips", True, voxel=0.005, both=False)


# The shot: twist, lean, the bow arm (angle, height) twice, where the drawing hand is (across,
# ahead of the face, height), the bow's cant and the lunge.
SHOT = (
    (-0.55, -0.02, 5, -0.10, 0, -0.05, 0.00, 0.30, 1.38, 0.26, 0.4),
    (-0.95, -0.06, 2, 0.02, 0, 0.02, -0.055, 0.075, 1.47, 0.24, 0.9),
    (-0.98, -0.02, 2, 0.05, 0, 0.05, -0.17, -0.10, 1.47, 0.30, 1.0),
    (-0.95, 0.02, 3, 0.03, 0, 0.02, -0.24, -0.17, 1.42, 0.42, 1.0),
    (-0.88, 0.03, 5, -0.05, 0, -0.03, -0.28, -0.16, 1.30, 0.48, 0.9),
    (-0.65, 0.03, 15, -0.25, 5, -0.15, -0.30, -0.02, 1.42, 0.46, 0.6),
    (-0.38, 0.02, 32, -0.60, 15, -0.40, -0.24, 0.06, 1.20, 0.38, 0.3),
    (-0.12, 0.00, 45, -1.20, 20, -0.75, -0.26, 0.10, 0.98, 0.30, 0.1),
)


def make_ranger(root):
    b = HUNTER
    f = Figure(b, root)
    face(f, b, SKIN_TAN, 0.35, 1.0, iris=(0.07, 0.10, 0.05), brow=HAIR_BROWN)
    hood(f, b)
    ranger_clothes(f, b)
    quiver(f)
    ranger_cloth(f, b)
    for name, make in (("w0", bow), ("w1", bow_fine), ("w2", bow_legend)):
        f.layer = name
        make(f)
    for name, make in (("a1", hunter_fine), ("a2", hunter_legend)):
        f.layer = name
        make(f, b)
    f.layer = None
    ends = [bow_line(-0.985), bow_line(0.985)]

    def pose_at(clip, t, camera=None):
        turn = 2 * math.pi * t
        s, c = math.sin(turn), math.cos(turn)
        q = still(b, 0.04, 0.08)
        arm_l = [way(0.42, 0.0, -0.90), way(0.30, -0.62, -0.60)]
        arm_r = [way(-0.38, 0.12, -0.90), way(-0.16, -0.50, -0.84)]
        up, ahead = way(0.30, -0.20, 1.0), way(0.45, -1.0, 0.0)
        drawn = nocked = False
        if clip == "idle":
            q["root"] = (-0.014, 0, -0.022 + 0.004 * s)
            q["chest"] = (0.02 + 0.022 * s, -0.03, 0.0)
            q["head"] = (0.0 - 0.02 * s, 0, 0.08 * c)
        elif clip == "run":
            a = running(q, b, t, 1.12, 1.0, 0.30, 0.24, 0.040)
            arm_l = [way(0.44, 0.22 + 0.22 * a, -0.82), way(0.24, -0.72, -0.50 - 0.12 * a)]
            up, ahead = way(0.34, -0.80, 0.62 + 0.06 * s), way(0.3, -0.5, -0.8)
            arm_r = [way(-0.38, 0.10 - 0.72 * a, -0.72), way(-0.10, -0.75 - 0.25 * a, 0.05 - 0.30 * a)]
        elif clip == "swing":
            twist, lean, ua, uh, la, lh, x_, y_, z_, cant, stride = smooth_table(SHOT, t * (len(SHOT) - 1))
            q["pelvis"], q["spine"], q["chest"] = (lean * 0.4, 0, twist * 0.40), (lean * 0.3, 0, twist * 0.30), (lean * 0.3, 0, twist * 0.30)
            q["head"] = (-lean * 0.3, 0, -twist * 0.92)
            q["root"] = (0, 0.0, -0.022 - 0.045 * stride)
            x = b.hip + 0.03
            q["leg.l"] = ((x - 0.01, -0.03 - 0.22 * stride, Z_ANKLE), 0.0, 0.0, 0.0)
            q["leg.r"] = ((x + 0.02, 0.04 + 0.20 * stride, Z_ANKLE), 0.0, 0.30 + 0.75 * stride, 0.0)
            arm_l = [level(ua, uh), level(la, lh)]
            # canted towards the viewer's side, so the bow is a shape and not a stroke
            side = 1.0 if camera is None or camera.x >= 0 else -1.0
            up, ahead = way(cant * side, -0.05, 1.0), way(0.22 * side, -1.0, 0.0)
            drawn = nocked = t < 0.2
            arm_r = [lambda grip, carried: (x_, -y_, z_ - 0.045 * stride), Vector((-0.8, 0.55, 0.25))]
        elif clip == "down":
            kneeling(q, b, t * 1.1)
            k = ease(t * 1.1)
            arm_l = [way(0.50, mix(0.0, -0.35, k), -0.80), way(0.36, -0.72, mix(-0.60, -0.50, k))]
            up = way(0.30, -0.20, 1.0).lerp(way(0.75, -0.40, 0.50), k).normalized()
            arm_r = [way(-0.40, mix(0.12, -0.45, k), -0.80), way(mix(-0.16, 0.10, k), -0.70, -0.72)]
        q["arm.l"] = (*arm_l, up)
        q["arm.r"] = (*arm_r, None)

        def things(grip, carried):
            m = basis(up, ahead)
            turn_ = np.array(Matrix((m.col[2], -m.col[1], m.col[0])).transposed())
            hand = grip("l")
            low, high = (hand + turn_ @ p for p in ends)
            nock = grip("r", (0.02, 0, 0)) if drawn else (low + high) / 2

            def thread(a, c_):
                d = Vector(c_ - a)
                r_ = np.array(Vector((0, 0, 1)).rotation_difference(d.normalized()).to_matrix())
                r_[:, 2] *= d.length
                return np.column_stack([r_, a])
            out = {"weapon": placed_at(turn_, hand), "loose.1": thread(low, nock), "loose.2": thread(nock, high)}
            if nocked:
                rest_ = hand + turn_ @ np.array([0.024, 0, 0.03])
                aim = Vector(rest_ - nock)
                out["loose.3"] = placed_at(Vector((0, 0, 1)).rotation_difference(aim.normalized()), nock)
            return out
        q["things"] = things
        return q
    return f, pose_at


HEROES = {"cleric": make_cleric, "ranger": make_ranger}


def render_entry(entry, out, only):
    render_figure(entry, out, only, HEROES[entry["id"]])
