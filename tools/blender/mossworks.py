"""The Mossworks: three props, a teal glow-lamp, the bog trap and its slow patch; Bramblet,
Bogbelly and Stumphorn, re-dressed from the crypt's fiends; and the boss, Mother Morel."""
include("surface.py")
include("redress.py")
include("regalia.py")

BARK_ = painted("bark2", 17, (1, 1, 0.3), 0.55, 1.4, 1.8, 0.45, 0.0, 0.8, RIM)
SKIN = painted("skin", 19, None, 0.65, 1.3, 1.6, 0.5, 0.35, 0.8, RIM)
WARTY = painted("warty", 24, None, 0.45, 1.25, 1.8, 0.30, 0.25, 0.8, RIM)  # the toad's, harsher
CLOTH = painted("cloth", 28, None, 0.8, 1.2, 1.4, 0.5, 0.0, 0.7, (1.0, 0.85, 1.0))
MUD = painted("mud", 9, None, 0.7, 1.3, 1.4, 0.6, 0.5)
MUD_BROWN, MUD_DARK = (0.17, 0.085, 0.028), (0.07, 0.035, 0.014)
PLUM, PLUM_DARK, THORN = (0.24, 0.035, 0.25), (0.11, 0.015, 0.13), (0.85, 0.62, 0.66)
TOAD, TOAD_DARK, BELLY = (0.02, 0.34, 0.40), (0.012, 0.17, 0.24), (0.72, 0.66, 0.24)


def around_(rng, n, radius, at):
    """Places spread evenly over a ball, with the way out from its middle."""
    for i in range(n):
        z = 1 - 2 * (i + 0.5) / n
        a = i * 2.39996
        way_ = Vector((math.cos(a) * math.sqrt(1 - z * z), math.sin(a) * math.sqrt(1 - z * z), z))
        yield way_, Vector(at) + way_ * radius


# ---------------------------------------------------------------- Bramblet
def bramblet(root):
    eyes_in((0.80, 1.0, 0.10))
    made = len(objs)
    n = mudling(root)
    recolor(objs[made:], [(TEAL, PLUM), (TEAL_DARK, PLUM_DARK), (SLATE, None), ((0.30, 0.40, 0.04), None),
                          ((0.55, 0.62, 0.08), None)])
    b = n["body"]
    rng = random.Random(9)
    center = (0, 0.03, 0.24)
    for way_, at in around_(rng, 54, 0.31, center):
        if way_.y < -0.45 and way_.z > -0.5:
            continue  # the face stays free
        out_ = (way_ + Vector([rng.gauss(0, 0.16) for _ in range(3)])).normalized()
        put(b, spike(at - out_ * 0.02, at + out_ * rng.uniform(0.13, 0.20), 0.038, jit(rng, THORN, 0.55, 0.95), HORN, tip=0.003))
    for tilt in ((0.5, 0.2, 0), (-0.6, -0.4, 1), (1.2, 0.6, 2), (0.1, 1.3, 0.5), (-1.3, 0.1, 2.6)):
        vine = dress(ring(center, 0.34, 0.035, PLUM_DARK, rot=tilt), BARK_, (0.20, 0.07, 0.09))
        put(b, vine)
    for at in ((0.17, 0.12, 0.55), (-0.21, 0.03, 0.51), (-0.02, 0.28, 0.48)):
        put(b, orb(0.055, at, (0.90, 0.20, 0.60), FLESH))
    return n


# ---------------------------------------------------------------- Bogbelly
def bogbelly(root):
    """A fat toad on the joints of the Puffcap, so that it moves like one."""
    n = {}
    b = n["body"] = empty((0, 0, 0.10), root)
    put(b, orb(0.34, (0, 0.04, 0.17), TOAD, WARTY, (1.18, 1.05, 0.82), 3, 0.045),
        orb(0.27, (0, -0.135, 0.13), BELLY, WARTY, (1.05, 0.78, 0.80), 4))
    sac = n["sac"] = empty((0, -0.27, 0.27), b)
    put(sac, orb(0.135, (0, 0, 0), BELLY, WARTY, (1.3, 0.75, 0.85), 6))
    head = n["head"] = empty((0, 0.01, 0.60), b)
    put(head, orb(0.235, (0, -0.10, -0.20), TOAD, WARTY, (1.42, 1.05, 0.66), 5, 0.03))
    scowl(head, (0, -0.290, -0.110), 0.225, 0.105, TOAD_DARK, WARTY, 0.078, 0.15, 21, 0.40)
    for x in (-0.175, 0.175):
        put(head, orb(0.105, (x, -0.135, -0.055), TOAD, WARTY, seed=int(x * 100) + 40, lumps=0.03))
        eye(head, (x * 1.02, -0.245, -0.070), 0.060, AMBER, 1.7)
        put(head, slab((0.017, 0.02, 0.060), (x * 1.02, -0.290, -0.075), BLACK, DULL, 2, r=0.008))
    mouth = n["mouth"] = empty((0, -0.335, -0.235), head)
    put(mouth, slab((0.30, 0.07, 0.070), (0, 0, -0.005), BLACK, DULL, 3, r=0.025))
    for k in (-1, 1):  # its corners turn down
        put(mouth, slab((0.15, 0.07, 0.050), (k * 0.185, 0.035, -0.030), BLACK, DULL, 5 + k, (0, k * 0.55, -k * -0.35), r=0.02))
    fangs(mouth, -0.040, ((-0.150, 0.030, -0.085, 0.024, -0.006), (-0.085, 0.032, -0.045, 0.019, 0.0), (-0.030, 0.032, -0.062, 0.021, 0.005),
                          (0.045, 0.032, -0.040, 0.018, 0.0), (0.095, 0.032, -0.055, 0.020, -0.004), (0.155, 0.030, -0.095, 0.025, 0.008),
                          (-0.115, -0.045, 0.055, 0.020, 0.0), (0.008, -0.045, 0.060, 0.021, 0.0), (0.120, -0.045, 0.045, 0.019, 0.0)))
    n["cap"] = empty((0, 0, 0), head)
    rng = random.Random(31)
    for at, size in (((0.20, 0.20, 0.39), 0.075), ((-0.16, 0.27, 0.36), 0.06), ((0.0, 0.14, 0.47), 0.085),
                     ((-0.30, 0.08, 0.29), 0.065), ((0.33, 0.04, 0.24), 0.05), ((0.08, 0.37, 0.27), 0.055),
                     ((-0.12, 0.02, 0.45), 0.045)):
        wart = jit(rng, (0.36, 0.05, 0.50), 0.85, 1.2)
        out_ = (Vector(at) - Vector((0, 0.04, 0.17))).normalized()
        put(b, orb(size, at, wart, CAP, (1, 1, 0.8)), spike(Vector(at) + out_ * size * 0.5, Vector(at) + out_ * size * 1.40, size * 0.45, wart, CAP))
    for s, k in (("l", 1), ("r", -1)):
        leg = n["leg." + s] = empty((k * 0.11, 0, 0.10), root)
        put(leg, orb(0.155, (k * 0.26, 0.10, 0.04), TOAD_DARK, WARTY, (0.85, 1.25, 0.9), 8),
            slab((0.17, 0.30, 0.055), (k * 0.30, -0.08, -0.07), TOAD_DARK, WARTY, 9 + k, (0, 0, k * 0.45), r=0.025))
        claws(leg, (k * 0.36, -0.205, -0.065), (k * 0.2, -1, -0.25), 0.055, 0.055, 0.027, BELLY)
        arm = n["arm." + s] = empty((k * 0.16, -0.01, 0.30), b)
        put(arm, spike((k * 0.10, -0.12, -0.04), (k * 0.17, -0.26, -0.28), 0.075, TOAD, WARTY, tip=0.05),
            slab((0.14, 0.14, 0.05), (k * 0.18, -0.30, -0.295), TOAD_DARK, WARTY, 14 + k, r=0.025))
        claws(arm, (k * 0.18, -0.36, -0.29), (k * 0.15, -1, -0.2), 0.045, 0.065, 0.021, BELLY)
    puff = n["puff"] = empty((0, -0.4, 0.42), root)
    for _ in range(11):
        at = (rng.uniform(-0.13, 0.13), rng.uniform(-0.12, 0.06), rng.uniform(-0.09, 0.14))
        put(puff, ball(rng.uniform(0.03, 0.062), at, (0.36, 0.20, 0.07), emit=0.45))
    return n


def pose_bogbelly(n, clip, t):
    pose_puffcap(n, clip, t)
    k = n["cap"].scale.z  # the throat swells as the Puffcap's cap does
    n["sac"].scale = (max(0.6, 1 + (k - 1) * 1.8),) * 3
    mouth = n["mouth"]
    mouth.scale = (1, 1, 1 + (mouth.scale.z - 1) * 2.2)
    n["puff"].location.y -= 0.10


# ---------------------------------------------------------------- Stumphorn
def stumphorn(root):
    eyes_in((0.75, 1.0, 0.15))
    made = len(objs)
    n = boulderback(root)
    bark, bark_dark = (0.17, 0.085, 0.19), (0.08, 0.04, 0.10)
    b, head = n["body"], n["head"]
    # The shell and its crystals go, the legs and the head turn to wood.
    for o in objs[made:]:
        if o.data and o.parent == b:
            if o.name.startswith(("block", "cone")):
                o.hide_render = True
    recolor(objs[made:], [(INDIGO, bark), (INDIGO_DARK, bark_dark), (PALE, (0.74, 0.60, 0.40))])
    put(b, loft([(0.02, 0, 0.12, 0.40, 0.46), (0.18, 0, 0.13, 0.33, 0.37), (0.42, 0, 0.13, 0.29, 0.31),
                 (0.64, 0, 0.13, 0.31, 0.33)], bark, BARK_, seed=8, dent=0.035),
        loft([(0.60, 0, 0.13, 0.27, 0.29), (0.67, 0, 0.13, 0.26, 0.28)], (0.62, 0.44, 0.24), HORN, seed=3))
    for r in (0.08, 0.16, 0.235):
        put(b, dress(ring((0, 0.13, 0.675), r, 0.011, bark_dark, rot=(0, 0, 0)), DULL, (0.20, 0.10, 0.07)))
    rng = random.Random(44)
    for k in range(12):  # splinters where the trunk broke, and ridges of bark
        a = k * math.pi / 6 + rng.uniform(-0.2, 0.2)
        at = Vector((0.29 * math.cos(a), 0.13 + 0.31 * math.sin(a), 0.62))
        if k % 2 == 0:
            put(b, spike(at, at + Vector((0.03 * math.cos(a), 0.03 * math.sin(a), rng.uniform(0.07, 0.19))), 0.055, bark, BARK_, tip=0.006))
        put(b, spike((at.x * 1.04, at.y * 1.04, 0.58), (at.x * 1.28, 0.13 + (at.y - 0.13) * 1.28, 0.04), 0.04, bark_dark, BARK_, tip=0.055))
    for at, size in (((0.20, 0.25, 0.64), 0.13), ((-0.24, 0.30, 0.45), 0.12), ((0.30, -0.02, 0.38), 0.09), ((-0.14, -0.06, 0.66), 0.08)):
        put(b, orb(size, at, (0.035, 0.36, 0.26), LEAF, (1.1, 1.1, 0.55), seed=int(size * 1000), lumps=0.06))
    for at in ((0.34, 0.20, 0.30), (0.37, 0.11, 0.24)):
        put(b, orb(0.075, at, (0.75, 0.30, 0.85), CAP, (1, 1, 0.45)))
    for k in (-1, 1):  # branches on the brow
        root_ = Vector((k * 0.15, -0.14, 0.14))
        mid = Vector((k * 0.40, -0.18, 0.34))
        for a, c, thick in ((root_, mid, 0.085), (mid, Vector((k * 0.50, -0.36, 0.55)), 0.055),
                            (mid, Vector((k * 0.60, -0.06, 0.48)), 0.045)):
            put(head, spike(a, c, thick, (0.78, 0.64, 0.42), HORN, tip=0.012 if c != mid else 0.055))
        put(head, orb(0.075, mid, (0.78, 0.64, 0.42), HORN))
    return n


# ---------------------------------------------------------------- Mother Morel
GOWN, SHAWL, FACE = (0.30, 0.09, 0.42), (0.02, 0.27, 0.34), (0.86, 0.76, 0.70)
MOREL, PIT = (0.78, 0.48, 0.20), (0.09, 0.035, 0.03)


MOSS_CLOTH, LINEN, STITCH = (0.055, 0.14, 0.055), (0.70, 0.60, 0.46), (0.34, 0.06, 0.13)
ROOT, IRONWARE, GLOW_ = (0.30, 0.17, 0.10), (0.24, 0.22, 0.24), (0.55, 1.0, 0.18)
SKIRT = [(0.02, 0.62, 0.58), (0.12, 0.55, 0.52), (0.40, 0.40, 0.37), (0.68, 0.27, 0.25), (0.86, 0.30, 0.26)]


def skirt_at(a, z, off=0.0):
    """A place on the gown, or `off` before it; `a` in degrees, -90 is the front."""
    k = next((i for i in range(len(SKIRT) - 1) if z < SKIRT[i + 1][0]), len(SKIRT) - 2)
    (z0, *low), (z1, *high) = SKIRT[k], SKIRT[k + 1]
    rx, ry = (mix(p, q, (z - z0) / (z1 - z0)) + off for p, q in zip(low, high))
    return Vector((rx * math.cos(math.radians(a)), ry * math.sin(math.radians(a)), z))


def gown():
    """Pleats that open towards the floor, a lace hem and two bands of ribbon."""
    def at(u, v):
        return skirt_at(360 * u - 90, 0.84 - 0.825 * v, 0.012 + 0.050 * ease(v * 1.3) * folds(u, 19, 4.0) * (0.4 + 0.6 * v))

    def tint(u, v):
        if v > 0.93:
            return LINEN if int(u * 76) % 2 else tuple(c * 0.62 for c in LINEN)
        if 0.90 < v < 0.93 or 0.78 < v < 0.80:
            return (0.55, 0.33, 0.09)
        return tuple(c * (1.15 - 0.45 * v) for c in GOWN)
    return sheet(at, 228, 50, tint, closed=True, move=0.10, ripples=0.35)


def overskirt():
    """Moss-green, torn, open in front."""
    torn = rag(33, 12, 0.40)

    def at(u, v):
        v_ = v * torn(u)
        return skirt_at(90 + (0.5 - u) * 268, 0.70 - 0.46 * v_, 0.055 + 0.050 * ease(v_ * 1.4) * (1 + folds(u, 12, 1.0)) * 0.8)
    return sheet(at, 170, 34, lambda u, v: (0.30, 0.38, 0.10) if v > 0.94 or min(u, 1 - u) < 0.015 else tuple(c * (1.45 - 0.75 * v) for c in MOSS_CLOTH),
                 move=0.12, ripples=0.5, gone=lambda u, v: ((u - 0.36) * 3) ** 2 + ((v - 0.6) * 0.8) ** 2 < 0.003)


def apron():
    """Linen with a scalloped edge, two stitched mushrooms and a patch."""
    def at(u, v):
        x = u * 7 % 1.0
        v_ = v * (0.93 + 0.07 * math.sqrt(max(0.0, 1 - (2 * x - 1) ** 2)))
        half = mix(26, 34, v_)
        return skirt_at(-90 + (u - 0.5) * 2 * half, 0.71 - 0.55 * v_, 0.075 + 0.012 * folds(u, 5, 0.5) * v_)

    def tint(u, v):
        if min(u, 1 - u) < 0.035 or v > 0.93:
            return tuple(c * 0.72 for c in LINEN)
        for x, y, r in ((0.27, 0.66, 0.095), (0.73, 0.73, 0.075)):
            dx, dy = (u - x) * 0.80, v - y
            if dx * dx + dy * dy < r * r and dy < 0:
                return (0.42, 0.05, 0.16)
            if abs(dx) < r * 0.28 and 0 <= dy < r * 1.1:
                return (0.50, 0.36, 0.20)
        if 0.56 < u < 0.84 and 0.40 < v < 0.56:  # the patch and its stitches
            edge = u < 0.59 or u > 0.81 or v < 0.415 or v > 0.545
            return STITCH if edge and int((u + v) * 40) % 2 else (0.12, 0.26, 0.30)
        return tuple(c * (1.05 - 0.2 * v) for c in LINEN)
    return sheet(at, 80, 64, tint, move=0.10, ripples=0.25)


def shawl():
    """Knitted in rows, longest in front and behind, with a fringe."""
    count = 66

    def at(u, v):
        a = 360 * u - 90
        point = abs(math.cos(math.radians(a + 90))) ** 3
        v_ = v * (0.74 + 0.26 * point)
        out_ = ease(v_ / 0.55)
        r = mix(0.185, 0.415, out_) + 0.018 * math.sin(2 * math.pi * 13 * u) * v_
        z = 1.015 - 0.10 * out_ - 0.26 * v_
        return Vector((r * math.cos(math.radians(a)), r * 0.86 * math.sin(math.radians(a)), z))

    def tint(u, v):
        if v > 0.80:
            return (0.50, 0.42, 0.18)
        row = int(v * 20)
        knit = 1.0 + 0.35 * ((int(u * count * 2) + row) % 2)
        if row in (6, 7, 12):
            return tuple(c * knit * 0.8 for c in (0.42, 0.33, 0.12))
        return tuple(c * knit for c in SHAWL)
    return sheet(at, count * 4, 40, tint, closed=True, move=0.05, ripples=0.25, thick=0.016,
                 gone=lambda u, v: v > 0.82 and (u * count) % 1.0 > 0.60)


def morel_cap():
    """The honeycomb: sharp ridges round deep pits of every size."""
    rows = [(0.00, 0.0, 0.0, 0.33, 0.32), (0.04, 0.0, 0.0, 0.42, 0.40), (0.14, 0.0, 0.01, 0.455, 0.435), (0.32, 0.0, 0.03, 0.43, 0.41),
            (0.52, 0.02, 0.05, 0.325, 0.305), (0.66, 0.05, 0.08, 0.20, 0.19), (0.745, 0.07, 0.09, 0.06, 0.055), (0.76, 0.07, 0.09, 0.004, 0.004)]

    def smooth_at(u, v):
        x = v * (len(rows) - 1)
        k = min(int(x), len(rows) - 2)
        z, cu, cv, ru, rv = (mix(p, q, x - k) for p, q in zip(rows[k], rows[k + 1]))
        a = 2 * math.pi * u
        return Vector((cu + ru * math.cos(a), cv + rv * math.sin(a), z))
    rng = random.Random(61)
    pits = []
    for v, count in ((0.24, 13), (0.40, 12), (0.52, 11), (0.63, 9), (0.74, 7), (0.85, 4)):
        off = rng.random()
        pits += [smooth_at((k + off + rng.uniform(-0.18, 0.18)) / count, v + rng.uniform(-0.015, 0.015)) for k in range(count)]

    def deep(u, v):
        """0 on a ridge, 1 in the middle of a pit."""
        p = smooth_at(u, v)
        p = Vector((p.x, p.y, p.z * 0.8))
        near = sorted((Vector((q.x, q.y, q.z * 0.8)) - p).length for q in pits)[:2]
        return ease((near[1] - near[0] - 0.012) / 0.055) * ease((v - 0.10) / 0.06)

    def at(u, v):
        p = smooth_at(u, v)
        way = Vector((p.x, p.y - 0.03, (p.z - 0.25) * 0.8)).normalized()
        return p + way * (0.022 - 0.062 * deep(u, v))

    def tint(u, v):
        d_ = deep(u, v)
        return tuple(mix(p, q, d_) for p, q in zip((0.66, 0.36, 0.105), (0.20, 0.075, 0.030)))
    return sheet(at, 190, 96, tint, TINTED_CAP, thick=0.008, closed=True, still=True, out=-1)


def veil():
    """Threads of mycelium that hang from the cap behind the face."""
    torn = rag(8, 15, 0.55)

    def at(u, v):
        a = math.radians(90 + (0.5 - u) * 236)
        v_ = v * torn(u)
        r = 0.355 + 0.02 * v_ + 0.014 * folds(u, 15, 1.0)
        return Vector((r * math.cos(a), 0.02 + 0.95 * r * math.sin(a), 0.03 - 0.27 * v_))
    return sheet(at, 180, 22, lambda u, v: (0.62, 0.55, 0.50) if v < 0.8 else (0.45, 0.60, 0.42), thick=0.008, move=0.06, ripples=0.3,
                 gone=lambda u, v: v > 0.25 and mnoise.noise(Vector((u * 70, v * 9, 3))) > 0.22)


def toadstool(at, size, color, lean=0.0):
    x, y, z = at
    return [pipe(curve([(x, y, z), (x + lean * 0.4, y, z + size * 0.7), (x + lean, y, z + size * 1.4)], 6), lambda t: size * (0.34 - 0.10 * t), FACE, FLESH, seg=8),
            loft([(z + size * 1.15, x + lean, y, size * 0.6, size * 0.6), (z + size * 1.2, x + lean, y, size, size), (z + size * 1.55, x + lean, y, size * 0.72, size * 0.72),
                  (z + size * 1.8, x + lean, y, size * 0.15, size * 0.15)], color, CAP, seg=16, dent=0.004),
            studs([(Vector((x + lean + size * 0.66 * math.cos(q), y + size * 0.66 * math.sin(q), z + size * 1.60)), Vector((math.cos(q), math.sin(q), 1))) for q in (0.3, 2.3, 4.2)],
                  size * 0.17, (0.90, 0.78, 0.66), FLESH, 0.5)]


def morel(root):
    n = {}
    b = n["body"] = empty((0, 0, 0.06), root)
    put(b, loft([(0.03, 0, 0, 0.55, 0.51), (0.12, 0, 0, 0.50, 0.47), (0.40, 0, 0, 0.36, 0.33),
                 (0.68, 0, 0, 0.245, 0.225), (0.86, 0, 0, 0.28, 0.24)], tuple(c * 0.4 for c in GOWN), CLOTH, seg=36, seed=6))
    cloths = n["cloths"] = [gown(), overskirt(), apron(), shawl()]
    put(b, *cloths, orb(0.18, (0, 0, 0.98), FACE, FLESH, (1, 0.9, 0.7)))
    # Her sash, tied behind, and what a housekeeper carries on it.
    put(b, pipe([skirt_at(a, 0.695, 0.060) for a in range(0, 360, 10)], 0.030, STITCH, CLOTH, closed=True, flat=0.55))
    for k in (-1, 1):
        put(b, pipe(curve([(0, 0.32, 0.70), (k * 0.12, 0.40, 0.78), (k * 0.20, 0.41, 0.70), (k * 0.11, 0.38, 0.655), (0, 0.33, 0.69)], 18), 0.030, STITCH, CLOTH, flat=0.5),
            pipe(curve([(k * 0.02, 0.33, 0.69), (k * 0.07, 0.42, 0.55), (k * 0.10, 0.50, 0.40)], 10), lambda t: 0.028 + 0.014 * t, STITCH, CLOTH, flat=0.35))
    put(b, orb(0.045, (0, 0.335, 0.695), STITCH, CLOTH),
        dress(ring((0, -0.402, 0.775), 0.056, 0.014, IRONWARE, rot=(math.pi / 2 - 0.3, 0, 0)), CAP, (0.60, 0.40, 0.10)),
        orb(0.048, (0, -0.400, 0.775), AMBER, HORN, (1, 0.6, 1)))
    belt = n["belt"] = empty(skirt_at(-38, 0.68, 0.085), b)
    put(belt, dress(ring((0, 0, -0.025), 0.034, 0.010, IRONWARE, rot=(math.pi / 2, 0, 0.7)), DULL, IRONWARE),
        chain([(0.0, 0, -0.04), (0.010, 0, -0.22)], IRONWARE, DULL_METAL, long=0.058, wide=0.042, wire=0.0095),
        chain([(0.02, 0, -0.04), (0.075, 0.02, -0.17)], IRONWARE, DULL_METAL, long=0.058, wide=0.042, wire=0.0095),
        # A key and a small bottle.
        *[dress(o, DULL_METAL, (0.50, 0.34, 0.10)) for o in (ring((0.012, 0, -0.255), 0.032, 0.010, AMBER), rod((0.012, 0, -0.28), (0.012, 0, -0.39), 0.011, AMBER, seg=7),
                                                             rod((0.012, 0, -0.38), (0.050, 0, -0.38), 0.010, AMBER, seg=6), rod((0.012, 0, -0.345), (0.044, 0, -0.345), 0.010, AMBER, seg=6))],
        loft([(-0.30, 0.085, 0.02, 0.018, 0.018), (-0.285, 0.085, 0.02, 0.042, 0.042), (-0.235, 0.085, 0.02, 0.040, 0.040), (-0.205, 0.085, 0.02, 0.016, 0.016), (-0.175, 0.085, 0.02, 0.018, 0.018)],
             (0.10, 0.45, 0.30), CAP, seg=14, dent=0))
    head = n["head"] = empty((0, -0.03, 1.08), b)
    put(head, orb(0.235, (0, -0.02, 0.01), FACE, FLESH, (1.05, 0.95, 0.95)))
    for k in (-1, 1):
        put(head, orb(0.066, (k * 0.092, -0.21, 0.035), BLACK, DULL, (1, 0.5, 0.85)),
            ball(0.045, (k * 0.092, -0.243, 0.035), (0.65, 1.0, 0.25), scale=(1, 0.6, 0.75), emit=1.9),
            dress(ring((k * 0.096, -0.262, 0.035), 0.078, 0.012, BLACK), DULL, (0.50, 0.32, 0.08)),
            pipe(curve([(k * 0.172, -0.258, 0.04), (k * 0.215, -0.19, 0.05), (k * 0.235, -0.05, 0.045)], 8), 0.009, (0.50, 0.32, 0.08), DULL),
            orb(0.05, (k * 0.16, -0.185, -0.055), (0.80, 0.30, 0.55), FLESH, (1, 0.5, 0.7)),
            # Lines of age, a brow, and the bead chain of her glasses.
            pipe(curve([(k * 0.04, -0.243, 0.125), (k * 0.10, -0.235, 0.135), (k * 0.165, -0.195, 0.105)], 6), 0.016, (0.62, 0.50, 0.42), FLESH, flat=0.8),
            studs(curve([(k * 0.178, -0.250, 0.03), (k * 0.235, -0.235, -0.08), (k * 0.215, -0.215, -0.165), (k * 0.17, -0.16, -0.20)], 13), 0.0145, (0.62, 0.42, 0.10), DULL, 1.0))
    put(head, orb(0.042, (0, -0.258, -0.035), (0.80, 0.55, 0.52), FLESH, (1, 1, 0.9)),
        orb(0.013, (0.026, -0.292, -0.026), (0.45, 0.24, 0.20), FLESH),
        pipe(curve([(-0.075, -0.222, -0.092), (0, -0.236, -0.112), (0.075, -0.222, -0.092)], 8), 0.011, (0.20, 0.03, 0.08), DULL))
    cap = n["cap"] = empty((0, 0.03, 0.17), head)
    veil_ = veil()
    cloths.append(veil_)
    put(cap, morel_cap(), veil_, loft([(0.02, 0, 0, 0.12, 0.12), (-0.005, 0, 0, 0.36, 0.35), (0.04, 0, 0, 0.41, 0.39)], (0.34, 0.20, 0.11), FLESH, seg=30, caps=False))
    for i in range(44):  # gills
        a = 2 * math.pi * i / 44
        put(cap, dress(rod((0.17 * math.cos(a), 0.17 * math.sin(a), -0.004), (0.375 * math.cos(a), 0.36 * math.sin(a), 0.006), 0.010, FACE, seg=4),
                       FLESH, (0.55, 0.38, 0.24)))
    put(cap, *toadstool((-0.27, -0.13, 0.36), 0.055, (0.45, 0.06, 0.42), -0.05), *toadstool((-0.325, -0.05, 0.31), 0.038, (0.45, 0.06, 0.42), -0.04),
        *toadstool((0.30, 0.16, 0.36), 0.050, (0.06, 0.36, 0.38), 0.05))
    for s, k in (("l", 1), ("r", -1)):
        arm = n["arm." + s] = empty((k * 0.32, -0.02, 0.82), b)
        way = Vector((k * 0.19, -0.10, -0.24))
        sleeve = pipe([way * t for t in (i / 14 for i in range(15))], lambda t: 0.100 + 0.030 * math.sin(math.pi * min(1, t * 1.25)) - 0.022 * t + 0.006 * math.sin(t * 38), GOWN, CLOTH, seg=22)
        ruff = sheet(lambda u, v, way=way: way * (0.93 + 0.22 * v) + way.orthogonal().normalized() * ((0.080 + 0.045 * v + 0.012 * v * math.cos(2 * math.pi * 9 * u)) * math.cos(2 * math.pi * u))
                     + way.cross(way.orthogonal()).normalized() * ((0.080 + 0.045 * v + 0.012 * v * math.cos(2 * math.pi * 9 * u)) * math.sin(2 * math.pi * u)),
                     54, 8, lambda u, v: (0.55, 0.33, 0.09) if v > 0.86 else LINEN, closed=True, still=True)
        put(arm, sleeve, ruff, orb(0.11, (0, 0, 0), SHAWL, CLOTH), orb(0.072, (k * 0.215, -0.118, -0.275), FACE, FLESH))
        for i in range(4):
            put(arm, pipe(curve([(k * 0.225 + (i - 1.5) * 0.030, -0.155, -0.262), (k * 0.225 + (i - 1.5) * 0.032, -0.185, -0.300), (k * 0.222 + (i - 1.5) * 0.028, -0.150, -0.332)], 5),
                          0.0185, FACE, FLESH, seg=7))
    # A gnarled root for a walking stick, bound with cord; a jar of glowing spores hangs in its crook.
    stick = n["arm.r"]
    put(stick, pipe(curve([(-0.245, -0.165, -0.74), (-0.215, -0.150, -0.55), (-0.250, -0.150, -0.36), (-0.215, -0.140, -0.18), (-0.245, -0.135, 0.02), (-0.235, -0.125, 0.20),
                          (-0.290, -0.120, 0.325), (-0.375, -0.120, 0.335), (-0.410, -0.120, 0.265)], 44), lambda t: 0.034 + 0.018 * math.sin(math.pi * min(1, t * 1.3)) + 0.006 * math.sin(t * 60), ROOT, BARK_, seg=11),
        *rope(curve([(-0.262, -0.180, -0.05), (-0.195, -0.115, -0.035), (-0.285, -0.120, -0.015), (-0.225, -0.185, 0.005), (-0.200, -0.115, 0.025), (-0.285, -0.135, 0.045)], 30), 0.017, (0.55, 0.42, 0.22), CLOTH, turns=6),
        pipe(curve([(-0.250, -0.20, -0.60), (-0.185, -0.130, -0.50), (-0.270, -0.105, -0.42), (-0.285, -0.18, -0.34), (-0.19, -0.18, -0.26)], 26), 0.013, (0.10, 0.24, 0.06), CLOTH),
        *toadstool((-0.215, -0.145, 0.19), 0.036, (0.45, 0.06, 0.42), 0.03))
    for at, turn in (((-0.19, -0.175, -0.49), 0.6), ((-0.295, -0.13, -0.38), 2.2), ((-0.20, -0.195, -0.28), -0.8)):
        put(stick, slab((0.055, 0.035, 0.010), at, (0.12, 0.34, 0.07), CLOTH, 3, (0.5, 0.4, turn), r=0.004))
    jar = n["jar"] = empty((-0.410, -0.120, 0.265), stick)
    put(jar, chain([(0, 0, 0.0), (0, 0, -0.13)], IRONWARE, DULL_METAL, long=0.055, wide=0.040, wire=0.009), *lantern_cage((0, 0, -0.155), 0.062, (0.40, 0.27, 0.09), DULL_METAL, GLOW_, 1.3))
    rng = random.Random(70)
    for s, k in (("l", 1), ("r", -1)):
        leg = n["leg." + s] = empty((k * 0.28, -0.30, 0.10), root)
        for i in range(4):
            a = -math.pi / 2 + k * 0.40 + (i - 1.5) * 0.42
            c, s_ = math.cos(a), math.sin(a)
            long = 0.36 + rng.uniform(-0.05, 0.03)
            put(leg, pipe(curve([(0, 0.10, 0.02), (c * long * 0.45 + 0.02 * k, s_ * long * 0.45, 0.005 + rng.uniform(0, 0.02)), (c * long * 0.8, s_ * long * 0.8, -0.055), (c * long * 1.02, s_ * long, -0.088)], 12),
                          lambda t: 0.066 * (1 - t) ** 0.7 + 0.010, (0.24, 0.13, 0.075), BARK_, seg=9),
                pipe(curve([(c * long * 0.55, s_ * long * 0.55, -0.01), (c * long * 0.75 + 0.05, s_ * long * 0.68, -0.05), (c * long * 0.85 + 0.09, s_ * long * 0.72, -0.088)], 6),
                     lambda t: 0.022 * (1 - t) + 0.005, (0.24, 0.13, 0.075), BARK_, seg=6))
    for at, size in (((0.56, 0.22, 0.02), 0.095), ((0.50, 0.36, 0.01), 0.062), ((-0.54, 0.26, 0.02), 0.105), ((0.18, 0.55, 0.01), 0.080), ((0.05, 0.58, 0.01), 0.050)):
        put(b, *toadstool(at, size, (0.45, 0.06, 0.42)))
    return n


TINTED_CAP = tinted("tinted-cap", 26, None, 0.8, 1.2, 1.5, 0.45, 0.0, 0.5, (1.0, 0.9, 0.8))
DULL_METAL = painted("dull-metal", 26, None, 0.7, 1.3, 1.8, 0.4, 0.45, 0.4, RIM)


def rustle(n, w, back=0.0, lift=0.0, still=1.0):
    """Cloth, belt and jar of Mother Morel, after her joints are set."""
    sway(n["cloths"], w=w, ripple=still, x=0.35 * still * math.sin(w - 0.8), y=back, flare=lift)
    tilt, arm = n["body"].rotation_euler, n["arm.r"].rotation_euler
    n["belt"].rotation_euler = (-0.8 * tilt[0] - 0.25, -0.8 * tilt[1] + 0.12 * still * math.sin(w - 0.4), 0)
    n["jar"].rotation_euler = (-0.85 * (tilt[0] + arm[0]), -0.85 * (tilt[1] + arm[1]) + 0.16 * still * math.sin(w - 1.0), 0)


def pose_morel(n, clip, t):
    b, head, cap = n["body"], n["head"], n["cap"]
    w = 2 * math.pi * t
    s, c = math.sin(w), math.cos(w)
    b.location, b.scale, b.rotation_euler = (0, 0, 0.06), (1, 1, 1), (0, 0, 0)
    head.rotation_euler, cap.scale = (0, 0, 0), (1, 1, 1)
    for side, k in (("l", 1), ("r", -1)):
        n["arm." + side].rotation_euler = (0, 0, 0)
        n["leg." + side].location = (k * 0.28, -0.30, 0.10)
        n["leg." + side].rotation_euler = (0, 0, 0)
    back, lift, still = 0.0, 0.0, 1.0
    if clip == "walk":
        b.location.z = 0.06 + 0.035 * abs(s)
        b.rotation_euler = (0.04, 0.08 * s, 0.07 * c)
        head.rotation_euler = (0.03 * math.sin(2 * w), -0.07 * math.sin(w - 0.8), 0)
        for k, side in ((1, "l"), (-1, "r")):
            n["leg." + side].location = (k * 0.28, -0.30 - k * 0.10 * c, 0.10 + max(0, k * s) * 0.08)
            n["arm." + side].rotation_euler = (-k * 0.25 * c, 0, 0)
    elif clip == "attack":
        # 0 to 2 rises and swells with arms up, 3 stamps down, 4 and 5 settles
        up, down = [(0.4, 0), (0.75, 0), (1, 0), (0, 1), (0, 0.6), (0, 0.2)][round(t * 5)]
        w, back, lift = 0.0, 0.2 * up, 0.4 * down - 0.2 * up
        b.location.z = 0.06 + 0.04 * up - 0.05 * down
        b.scale = (1 - 0.05 * up + 0.14 * down, 1 - 0.05 * up + 0.14 * down, 1 + 0.08 * up - 0.14 * down)
        b.rotation_euler = (0.22 * down - 0.10 * up, 0, 0)
        head.rotation_euler = (-0.25 * up + 0.2 * down, 0, 0)
        cap.scale = (1 + 0.18 * up - 0.05 * down, 1 + 0.18 * up - 0.05 * down, 1 - 0.04 * up - 0.12 * down)
        for side, k in (("l", 1), ("r", -1)):
            n["arm." + side].rotation_euler = (-0.5 * down, -k * (1.7 * up + 0.3 * down), 0)
    elif clip == "charge":
        # bent forward, cap first, the roots flying
        back = 0.9
        b.rotation_euler = (0.55 + 0.05 * s, 0.05 * c, 0)
        b.location = (0, 0.10, 0.10 + 0.05 * abs(s))
        head.rotation_euler = (-0.12, 0, 0)
        for side, k in (("l", 1), ("r", -1)):
            n["arm." + side].rotation_euler = (0.9, -k * 0.5, 0)
            n["leg." + side].location = (k * 0.28, -0.26 - k * 0.20 * c, 0.10 + max(0, k * s) * 0.14)
    elif clip == "die":
        # wilts: sinks into the gown and the cap slumps over
        k = [0.2, 0.5, 0.8, 1.0][round(t * 3)]
        w, still, lift = 0.0, 1 - k, 0.4 * k
        b.scale = (1 + 0.20 * k, 1 + 0.20 * k, 1 - 0.55 * k)
        b.location.z = 0.06 - 0.03 * k
        head.rotation_euler = (0.55 * k, 0.45 * k, 0)
        cap.scale = (1 + 0.08 * k, 1 + 0.08 * k, 1 - 0.30 * k)
        for side, sign in (("l", 1), ("r", -1)):
            n["arm." + side].rotation_euler = (0, -sign * 0.8 * k, 0)
    rustle(n, w, back, lift, still)


# ---------------------------------------------------------------- props
def fern():
    ground()
    rng = random.Random(14)
    fronds = [[], [], []]
    for k in range(13):
        a = k * 2.39996
        reach, high = rng.uniform(0.24, 0.40), rng.uniform(0.24, 0.50)
        side = Vector((-math.sin(a), math.cos(a), 0))
        last = Vector((0.03 * math.cos(a), 0.03 * math.sin(a), 0.02))
        for i in range(1, 10):
            t = i / 9
            at = Vector((reach * t * math.cos(a), reach * t * math.sin(a), 0.02 + high * math.sin(t * 2.3) * 0.9))
            wide = 0.095 * (1 - t) + 0.012
            along = (at - last).normalized()
            for s in (-1, 1):
                tip = last + side * s * wide + along * 0.05
                fronds[min(2, int(t * 1.6 + rng.random()))].append((last, last.lerp(tip, 0.5) - along * 0.022, tip,
                                                                   last.lerp(tip, 0.5) + along * 0.030))
            rod(last, at, 0.008, (0.10, 0.20, 0.06), seg=5)
            last = at
    for shapes, color in zip(fronds, ((0.035, 0.17, 0.09), (0.07, 0.27, 0.12), (0.17, 0.40, 0.17))):
        quads(shapes, color, LEAF)


def planter():
    """A broken planter: cracked clay, spilled soil and something pale growing out of it."""
    ground()
    rng = random.Random(27)
    clay = (0.36, 0.17, 0.09)
    for k in range(11):
        a = 2 * math.pi * k / 11
        high = 0.30 if k not in (8, 9, 10) else (0.13, 0.07, 0.17)[k - 8]
        block((0.135, 0.05, high), (0.22 * math.cos(a), 0.22 * math.sin(a), high / 2), hue(rng, clay), 40 + k, r=0.012,
              rough=0.006, chip=0.02, rot=(0, 0, a + math.pi / 2), moss=0.22 if k % 3 == 0 else 0.0, crack=1.0)
        if high == 0.30:
            block((0.155, 0.075, 0.055), (0.235 * math.cos(a), 0.235 * math.sin(a), 0.315), hue(rng, clay, 0.9, 1.2), 60 + k,
                  r=0.016, rot=(0, 0, a + math.pi / 2), moss=0.15)
    orb(0.20, (0, 0, 0.19), MUD_DARK, MUD, (1, 1, 0.45), seed=3, lumps=0.05)
    orb(0.16, (0.23, -0.24, 0.0), MUD_DARK, MUD, (1.2, 1.0, 0.35), seed=4, lumps=0.05)
    for a, d in ((0.3, 0.36), (-0.9, 0.40), (-0.2, 0.44)):
        block((0.11, 0.07, 0.022), (d * math.cos(a), d * math.sin(a), 0.02), hue(rng, clay), int(d * 100), r=0.008,
              rot=(rng.uniform(-0.3, 0.3), rng.uniform(-0.3, 0.3), a))
    for x, y, high in ((0.02, 0.0, 0.62), (-0.10, 0.05, 0.50), (0.08, 0.07, 0.45)):
        rod((x * 0.5, y * 0.5, 0.2), (x, y, high), 0.014, (0.12, 0.24, 0.07), seg=6)
        orb(0.07, (x, y, high), (0.10, 0.34, 0.20), LEAF, (1.3, 0.7, 0.35), seed=int(high * 100))
    for x, y in ((0.02, 0.0), (-0.10, 0.05)):
        orb(0.028, (x, y - 0.03, 0.66 if x > 0 else 0.54), (0.90, 0.82, 0.55), LEAF)


def mushroom():
    """A giant toadstool and two small ones."""
    ground()
    rng = random.Random(52)
    stalk = (0.66, 0.55, 0.46)
    for x, y, high, r, color in ((0.02, 0.03, 0.62, 0.34, (0.34, 0.08, 0.46)), (-0.27, -0.10, 0.28, 0.17, (0.42, 0.12, 0.50)),
                                 (0.24, -0.20, 0.18, 0.12, (0.30, 0.07, 0.42))):
        loft([(0.0, x, y, r * 0.34, r * 0.34), (high * 0.5, x + r * 0.08, y, r * 0.21, r * 0.21),
              (high, x, y, r * 0.24, r * 0.24)], stalk, FLESH, seed=int(r * 100))
        loft([(high - 0.02, x, y, r, r), (high + r * 0.16, x, y, r * 0.93, r * 0.93), (high + r * 0.48, x, y, r * 0.63, r * 0.63),
              (high + r * 0.66, x, y, r * 0.22, r * 0.22)], color, CAP, seg=32, seed=int(r * 90), dent=0.015)
        loft([(high - 0.06, x, y, r * 0.3, r * 0.3), (high - 0.015, x, y, r * 0.96, r * 0.96)], (0.60, 0.46, 0.52), FLESH, caps=False)
        for k in range(int(r * 34)):
            a, d = rng.uniform(0, 6.3), r * rng.uniform(0.25, 0.85)
            z = high + r * (0.62 - 0.55 * (d / r) ** 2)
            orb(rng.uniform(0.022, 0.042) * r / 0.34, (x + d * math.cos(a), y + d * math.sin(a), z), (0.82, 0.74, 0.70), FLESH, (1, 1, 0.5))


def glow_lamp():
    """A teal glass globe on a crooked brass post: the Mossworks' light."""
    ground()
    iron = (0.10, 0.075, 0.035)
    block((0.30, 0.30, 0.09), (0, 0, 0.045), (0.14, 0.11, 0.09), 5, r=0.025, moss=0.2)
    rod((0, 0, 0.08), (0, 0, 0.56), 0.035, iron, r2=0.026, metal=0.5, rough=0.5)
    for z in (0.14, 0.54):
        ring((0, 0, z), 0.05, 0.018, BRASS, rot=(0, 0, 0))
    ball(0.145, (0, 0, 0.71), (0.04, 0.72, 0.80), emit=1.25, rough=0.2)
    ball(0.05, (-0.05, -0.10, 0.76), (0.75, 1.0, 1.0), emit=1.3)
    for k in range(4):
        a = k * math.pi / 2 + 0.4
        c, s = math.cos(a), math.sin(a)
        rod((0.05 * c, 0.05 * s, 0.56), (0.17 * c, 0.17 * s, 0.70), 0.012, iron, metal=0.5, rough=0.5)
        rod((0.17 * c, 0.17 * s, 0.70), (0.04 * c, 0.04 * s, 0.87), 0.012, iron, metal=0.5, rough=0.5)
    cone(0.07, 0.008, 0.08, (0, 0, 0.85), BRASS, metal=0.4, rough=0.5)


# ---------------------------------------------------------------- hazards: brown with bubbles
def bubble(x, y, r):
    ball(r, (x, y, r * 0.25), (0.34, 0.19, 0.07), scale=(1, 1, 0.75), rough=0.15)
    ball(r * 0.25, (x - r * 0.35, y - r * 0.2, r * 0.92), (0.95, 0.80, 0.58), emit=0.6)


def puddle(rng, reach, strength, seed):
    o = box((2.5, 2.5, 0.002), (0, 0, 0.001), MUD_BROWN)
    o.data.materials.clear()
    o.data.materials.append(STAIN_MAT)
    o.color = (*MUD_BROWN, 1)
    o["off"], o["reach"], o["strength"] = [rng.uniform(-9, 9) for _ in range(3)], reach, strength


def slow_patch():
    """A patch of radius 40 world units (one tile) on the floor."""
    rng = random.Random(8)
    puddle(rng, 1.05, 0.92, 1)
    for _ in range(9):
        orb(rng.uniform(0.12, 0.24), (rng.uniform(-0.5, 0.5), rng.uniform(-0.5, 0.5), 0.0), jit(rng, MUD_BROWN, 0.8, 1.15), MUD,
            (1.2, 1.0, 0.10), seed=rng.randrange(99), lumps=0.04)
    for _ in range(19):
        a, d = rng.uniform(0, 6.3), 0.82 * math.sqrt(rng.random())
        bubble(d * math.cos(a), d * math.sin(a), rng.uniform(0.028, 0.085))


def bog_trap(up):
    """A wooden frame of one tile with mud in it; sprung, the mud heaves up in bubbles."""
    rng = random.Random(19)
    box((0.94, 0.94, 0.02), (0, 0, -0.012), MUD_DARK)
    for k in range(4):
        a = k * math.pi / 2
        _planks(None, (0.94, 0.09, 0.055), (math.sin(a) * 0.43, math.cos(a) * 0.43, 0.0), hue(rng, (0.17, 0.115, 0.07)),
                70 + k, rot=(0, 0, -a))
    for _ in range(7):
        orb(rng.uniform(0.12, 0.2), (rng.uniform(-0.22, 0.22), rng.uniform(-0.22, 0.22), 0.0), jit(rng, MUD_BROWN, 0.85, 1.1), MUD,
            (1.1, 1.0, 0.45 if up else 0.14), seed=rng.randrange(99), lumps=0.04)
    for _ in range(18 if up else 6):
        bubble(rng.uniform(-0.30, 0.30), rng.uniform(-0.30, 0.30), rng.uniform(0.05, 0.13) if up else rng.uniform(0.025, 0.05))
    if up:
        for k in range(11):
            a = k * 0.57
            at = Vector((0.24 * math.cos(a), 0.24 * math.sin(a), 0.05))
            tip = at * 1.45 + Vector((0, 0, rng.uniform(0.16, 0.36)))
            dress(rod(at, tip, 0.055, MUD_BROWN, r2=0.012), MUD, MUD_BROWN)
            orb(0.035, tip, MUD_BROWN, MUD)


FIGURES = {"bramblet": (bramblet, pose_mudling), "bogbelly": (bogbelly, pose_bogbelly),
           "stumphorn": (stumphorn, pose_boulderback), "morel": (morel, pose_morel)}


def render_entry(entry, out, only):
    if entry["id"] in FIGURES:
        figure(entry, out, only, *FIGURES[entry["id"]])
        return
    pictures([("fern", fern), ("planter", planter), ("mushroom", mushroom), ("lampMoss", glow_lamp),
              ("slowPatch", slow_patch), ("trapBogArmed", lambda: bog_trap(False)), ("trapBogUp", lambda: bog_trap(True))],
             out, only)
