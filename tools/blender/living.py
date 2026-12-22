"""What lives on the floors (apps/game/src/living.ts): small plants for each place, and the critters
in eight directions. Critters look along +x, which is direction 0; the others follow clockwise as
seen from above, a turn of 45 degrees each. The rat's fur is pale, so that the game can tint it."""
include("surface.py")
include("redress.py")

FUR = painted("fur", 60, (1, 1, 0.3), 0.8, 1.2, 1.3, 0.55, 0.0, 0.35, RIM)
WET = painted("wet", 24, None, 0.7, 1.25, 1.4, 0.5, 0.45, 0.35, RIM)
SHELL = painted("shell", 20, None, 0.8, 1.2, 1.7, 0.4, 0.7, 0.3, RIM)
ROOT = painted("root", 24, (1, 1, 0.3), 0.6, 1.3, 1.8, 0.4)
FROST = painted("frost", 30, None, 0.9, 1.1, 1.3, 0.8, 0.3)
EYE = (0.012, 0.010, 0.012)


# ---------------------------------------------------------------- plants
def blades(rng, n, spread, reach, high, wide, tones):
    """Broad leaves of grass that bend outwards from one root."""
    shapes = [[] for _ in tones]
    for k in range(n):
        a = k * 2.39996 + rng.uniform(-0.3, 0.3)
        out_ = Vector((math.cos(a), math.sin(a), 0))
        side = Vector((-out_.y, out_.x, 0))
        far_, tall, w = reach * rng.uniform(0.35, 1.0), high * rng.uniform(0.55, 1.0), wide * rng.uniform(0.7, 1.1)
        foot = out_ * spread * rng.uniform(0.2, 1.0)
        last = None
        for i in range(6):
            t = i / 5
            at = foot + out_ * far_ * t ** 1.6 + Vector((0, 0, tall * math.sin(t * 2.0) / math.sin(2.0) if t < 1 else tall * 0.98))
            half = side * w * (0.45 + 1.1 * t if t < 0.5 else 1) * (1 - t) ** 0.7 * 0.5
            if last:
                shapes[k % len(tones)].append((last[0] - last[1], last[0] + last[1], at + half * 1.001 + side * 1e-4, at - half))
            last = (at, half)
    for some, tone in zip(shapes, tones):
        quads(some, tone, LEAF)


def weeds(seed, n, reach, high):
    ground()
    blades(random.Random(seed), n, 0.07, reach, high, 0.034, ((0.09, 0.115, 0.04), (0.145, 0.17, 0.055), (0.22, 0.225, 0.09)))


def straw():
    ground()
    blades(random.Random(5), 15, 0.06, 0.17, 0.24, 0.026, ((0.24, 0.26, 0.29), (0.38, 0.42, 0.47), (0.55, 0.62, 0.70)))


def clover(seed, n):
    """A low cushion of round leaves on thin stalks."""
    ground()
    rng = random.Random(seed)
    for k in range(n):
        a, d = k * 2.39996, 0.17 * math.sqrt((k + 0.5) / n)
        x, y, z = d * math.cos(a), d * math.sin(a), rng.uniform(0.04, 0.12) * (1.25 - d / 0.17 * 0.6)
        rod((x * 0.6, y * 0.6, 0), (x, y, z), 0.005, (0.16, 0.24, 0.07), seg=5)
        tone = hue(rng, (0.085, 0.145, 0.045), 0.6, 1.5)
        for i in range(3):
            b = i * 2.094 + a
            orb(0.024, (x + 0.021 * math.cos(b), y + 0.021 * math.sin(b), z), tone, LEAF, (1, 1, 0.35))


def shrooms(seed, places):
    ground()
    rng = random.Random(seed)
    for x, y, high, r in places:
        lean = rng.uniform(-0.02, 0.02)
        loft([(0, x, y, r * 0.36, r * 0.36), (high * 0.5, x + lean * 0.5, y, r * 0.24, r * 0.24),
              (high, x + lean, y, r * 0.24, r * 0.24)], (0.44, 0.38, 0.29), FLESH, seed=int(high * 1000), seg=14)
        cap = hue(rng, (0.30, 0.165, 0.09), 0.8, 1.2)
        loft([(high - r * 0.12, x + lean, y, r, r), (high + r * 0.2, x + lean, y, r * 0.92, r * 0.92),
              (high + r * 0.55, x + lean, y, r * 0.58, r * 0.58), (high + r * 0.7, x + lean, y, r * 0.16, r * 0.16)],
             cap, CAP, seg=22, seed=int(r * 900), dent=0.006)


def roots(turn):
    """Out of the foot of a wall: along +x, or turned to -y."""
    ground()
    rng = random.Random(11)
    c, s = math.cos(turn), math.sin(turn)
    for start, way_, long_, thick in ((-0.10, -0.25, 0.42, 0.030), (0.0, 0.12, 0.55, 0.036), (0.09, 0.45, 0.36, 0.026),
                                      (0.05, -0.05, 0.30, 0.020)):
        u, v, a, last = -0.05, start, way_, None
        steps = 11
        for i in range(steps + 1):
            t = i / steps
            z = 0.075 * (1 - t) ** 3 + 0.008
            at, r = Vector((u * c - v * s, u * s + v * c, z)), thick * (1 - t) ** 0.8 + 0.004
            if last:
                dress(rod(last[0], at, last[1], (0.2, 0.13, 0.08), r2=r, seg=8), ROOT, hue(rng, (0.105, 0.070, 0.046)), seed=i)
                orb(r, at, (0.105, 0.070, 0.046), ROOT, seed=i)
            last = (at, r)
            a += rng.uniform(-0.38, 0.38)
            u, v = u + math.cos(a) * long_ / steps, v + math.sin(a) * long_ / steps


def frost(turn, ways, long_):
    """Feathers of ice that grow over the floor."""
    for k, way_ in enumerate(ways):
        a = way_ + turn
        along, side = Vector((math.cos(a), math.sin(a), 0)), Vector((-math.sin(a), math.cos(a), 0))
        reach = long_ * (0.8 + 0.2 * (k % 2))
        white, blue = (0.50, 0.60, 0.72), (0.28, 0.40, 0.56)
        dress(rod((0, 0, 0.006), along * reach + Vector((0, 0, 0.006)), 0.009, white, r2=0.002, seg=6), FROST, white)
        for i in range(1, 7):
            at = along * reach * i / 7 + Vector((0, 0, 0.006))
            twig = reach * (1 - i / 7) * 0.40 + 0.012
            for hand in (-1, 1):
                dress(rod(at, at + along * twig * 0.75 + side * hand * twig, 0.006, blue, r2=0.001, seg=5), FROST, blue)


# ---------------------------------------------------------------- critters, looking along +x
def rat(root, step):
    fur, bare = (0.52, 0.49, 0.47), (0.50, 0.33, 0.30)
    put(root, orb(0.068, (-0.035, 0, 0.066), fur, FUR, (1.35, 0.95, 0.92), 1, 0.008),
        orb(0.052, (0.052, 0, 0.066), fur, FUR, (1.25, 0.9, 0.92), 2, 0.006),
        orb(0.037, (0.122, 0, 0.066), fur, FUR, (1.45, 0.85, 0.85), 3),
        orb(0.010, (0.174, 0, 0.060), bare, FLESH))
    for side in (-1, 1):
        put(root, orb(0.022, (0.098, side * 0.029, 0.100), bare, FLESH, (0.45, 1, 1.1)),
            orb(0.0075, (0.143, side * 0.024, 0.080), EYE, DULL))
        for x, phase in ((0.07, 1), (-0.07, -1)):
            foot = x + 0.032 * step * side * phase
            put(root, rod((x, side * 0.034, 0.045), (foot, side * 0.046, 0.008), 0.014, bare, r2=0.009))
    last = Vector((-0.115, 0, 0.055))
    for i in range(1, 9):
        t = i / 8
        at = Vector((-0.115 - 0.19 * t, 0.035 * math.sin(t * 5 + 1.6 * step), 0.055 * (1 - t) ** 2 + 0.008))
        put(root, dress(rod(last, at, 0.010 * (1 - t) + 0.005, bare, seg=6), FLESH, bare))
        last = at


def beetle(root, step):
    dark, sheen = (0.045, 0.035, 0.055), (0.085, 0.065, 0.105)
    put(root, orb(0.043, (-0.012, 0, 0.032), sheen, SHELL, (1.3, 0.95, 0.72)),
        orb(0.024, (0.052, 0, 0.028), dark, SHELL, (0.9, 1.1, 0.8)))
    put(root, rod((-0.062, 0, 0.046), (0.036, 0, 0.056), 0.0025, EYE, seg=5))
    for side in (-1, 1):
        for k, x in enumerate((0.032, -0.008, -0.045)):
            swing = 0.014 * step * side * (1 if k % 2 else -1)
            knee = (x * 1.2 + swing / 2, side * 0.052, 0.036)
            put(root, rod((x, side * 0.025, 0.022), knee, 0.006, dark, seg=5),
                rod(knee, (x * 1.4 + swing, side * 0.074, 0.002), 0.005, dark, seg=5))
        put(root, rod((0.066, side * 0.010, 0.032), (0.105, side * 0.030, 0.040), 0.0035, dark, seg=5))


def frog(root, leaping):
    skin, belly = (0.20, 0.19, 0.075), (0.46, 0.40, 0.22)
    body = empty((0, 0, 0), root)
    body.rotation_euler = (0, -0.12 if leaping else -0.38, 0)
    put(body, orb(0.066, (0, 0, 0.062), skin, WET, (1.25, 1.0, 0.72), 5, 0.012),
        orb(0.050, (0.055, 0, 0.066), skin, WET, (1.0, 1.05, 0.66), 6),
        orb(0.052, (0.03, 0, 0.046), belly, FLESH, (1.2, 0.95, 0.6)))
    for side in (-1, 1):
        put(body, orb(0.018, (0.066, side * 0.033, 0.100), skin, WET),
            orb(0.012, (0.074, side * 0.039, 0.104), EYE, DULL))
        if leaping:
            parts_ = [((-0.05, 0.05, 0.05), (-0.13, 0.065, 0.045), 0.020), ((-0.13, 0.065, 0.045), (-0.21, 0.05, 0.025), 0.013),
                      ((0.05, 0.045, 0.045), (0.11, 0.06, 0.02), 0.012)]
        else:
            parts_ = [((-0.07, 0.05, 0.03), (0.02, 0.085, 0.045), 0.025), ((0.02, 0.085, 0.04), (-0.07, 0.092, 0.008), 0.014),
                      ((0.05, 0.045, 0.045), (0.075, 0.062, 0.006), 0.012)]
        for (ax, ay, az), (bx, by, bz), r in parts_:
            put(root, dress(rod((ax, side * ay, az), (bx, side * by, bz), r, skin, r2=r * 0.7), WET, skin), orb(r * 0.95, (ax, side * ay, az), skin, WET))


def sparrow(root, wings):
    """0: on the ground; 1 and 2: wings up and down in flight."""
    brown, breast, dark = (0.25, 0.155, 0.085), (0.56, 0.48, 0.38), (0.10, 0.065, 0.045)
    high = 0.085 if wings == 0 else 0.06
    put(root, orb(0.056, (0, 0, high), breast, FUR, (1.35, 0.95, 0.95), 1),
        orb(0.052, (-0.012, 0, high + 0.012), brown, FUR, (1.35, 0.98, 0.88), 2),
        orb(0.037, (0.070, 0, high + 0.050), brown, FUR, seed=3), orb(0.027, (0.080, 0, high + 0.037), breast, FUR),
        spike((0.098, 0, high + 0.050), (0.132, 0, high + 0.043), 0.011, dark, HORN))
    for side in (-1, 1):
        put(root, orb(0.006, (0.094, side * 0.022, high + 0.060), EYE, DULL))
        if wings == 0:
            put(root, orb(0.045, (-0.022, side * 0.036, high + 0.012), dark, FUR, (1.45, 0.42, 0.7), 4),
                rod((0.008, side * 0.018, 0.04), (0.014, side * 0.020, 0.002), 0.005, (0.40, 0.24, 0.14), seg=5))
    back = high + 0.015
    feathers = [[(-0.055, -0.020, back), (-0.055, 0.020, back), (-0.150, 0.028, back - 0.012), (-0.150, -0.028, back - 0.012)]]
    if wings:
        lift = 0.11 if wings == 1 else -0.055
        for side in (-1, 1):
            feathers += [[(0.035, side * 0.03, back + 0.01), (-0.045, side * 0.03, back + 0.01),
                          (-0.062, side * 0.10, back + lift * 0.7), (0.030, side * 0.10, back + lift * 0.7)],
                         [(0.030, side * 0.10, back + lift * 0.7), (-0.062, side * 0.10, back + lift * 0.7),
                          (-0.066, side * 0.185, back + lift), (-0.018, side * 0.185, back + lift)]]
    put(root, quads(feathers, dark, DULL))


def looking(build, direction, *pose):
    def made():
        ground()
        root = empty((0, 0, 0))
        build(root, *pose)
        root.rotation_euler = (0, 0, -direction * math.pi / 4)
    return made


PLANTS = [
    ("weeds0", lambda: weeds(3, 17, 0.19, 0.25)), ("weeds1", lambda: weeds(8, 11, 0.16, 0.16)),
    ("weeds2", lambda: weeds(21, 14, 0.22, 0.19)), ("straw", straw),
    ("clover0", lambda: clover(4, 26)), ("clover1", lambda: clover(9, 16)),
    ("shrooms0", lambda: shrooms(2, ((0.02, 0.03, 0.17, 0.075), (-0.10, -0.03, 0.10, 0.055), (0.09, -0.07, 0.07, 0.042)))),
    ("shrooms1", lambda: shrooms(6, ((-0.04, 0.02, 0.10, 0.052), (0.06, -0.01, 0.065, 0.040)))),
    ("rootsx", lambda: roots(-math.pi / 2)), ("rootsy", lambda: roots(0)),
    ("frostx", lambda: frost(-math.pi / 2, (-0.95, -0.3, 0.35, 1.0), 0.36)),
    ("frosty", lambda: frost(0, (-0.95, -0.3, 0.35, 1.0), 0.36)),
    ("frost0", lambda: frost(0.3, [k * math.pi / 3 for k in range(6)], 0.25)),
]
CRITTERS = {"rat": (rat, (-1, 1)), "beetle": (beetle, (-1, 1)), "frog": (frog, (False, True)), "sparrow": (sparrow, (0, 1, 2))}


def render_entry(entry, out, only):
    pictures(PLANTS + [(f"{name}{d}{i}", looking(build, d, pose))
                       for name, (build, poses) in CRITTERS.items() for d in range(8) for i, pose in enumerate(poses)],
             out, only)
