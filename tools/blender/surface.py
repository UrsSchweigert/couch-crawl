"""Floor 0, above ground: meadow, broken paving, ruined walls, trees, bushes and rocks. Daylight
is the game's; as everywhere, only the key from the top left is painted into the colour."""

LEAF = painted("leaf", 14, None, 0.75, 1.25, 1.0, 1.0)
BARK = painted("bark", 18, (1, 1, 0.3), 0.6, 1.3, 1.6, 0.5)
GREENS = ((0.27, 0.36, 0.085), (0.34, 0.43, 0.10), (0.42, 0.49, 0.125), (0.52, 0.54, 0.16), (0.58, 0.56, 0.21))
CANOPY = ((0.06, 0.125, 0.03), (0.095, 0.175, 0.035), (0.15, 0.235, 0.045), (0.24, 0.29, 0.06))
PINE = ((0.03, 0.085, 0.05), (0.045, 0.12, 0.06), (0.075, 0.16, 0.07), (0.12, 0.20, 0.08))
SOIL = (0.20, 0.22, 0.07)
MEADOW = 3  # tiles after which the grass repeats, each way


def quads(shapes, color, material):
    """Many flat four-cornered shapes as one object."""
    if not shapes:
        return None
    bm = bmesh.new()
    for corners in shapes:
        bm.faces.new([bm.verts.new(c) for c in corners])
    return dress(_finish(bm, "quads", material, (0, 0, 0), (0, 0, 0), None, False), material, color)


def blade(x, y, high, wide, turn, lean):
    """A blade of grass, always broad side to the viewer, leaning along `turn`."""
    side = Vector((SQ2 / 2, SQ2 / 2, 0)) * wide / 2
    foot = Vector((x, y, -0.01))
    tip = foot + Vector((math.cos(turn) * lean, math.sin(turn) * lean, high))
    middle = foot.lerp(tip, 0.55) + Vector((0, 0, high * 0.1))
    return (foot - side, foot + side, middle + side * 0.8, tip), (foot - side, middle + side * 0.8, tip, middle - side * 0.8)


def grass(places, colors=GREENS, rng=None):
    """Blades from (x, y, height, shade 0 to 1); the shade picks the colour."""
    rng = rng or random.Random(4)
    groups = [[] for _ in colors]
    for x, y, high, tone in places:
        k = min(len(colors) - 1, max(0, int(tone * len(colors))))
        groups[k].extend(blade(x, y, high, rng.uniform(0.022, 0.036), rng.uniform(0, 6.3), high * rng.uniform(0.1, 0.6)))
    for shapes, color in zip(groups, colors):
        quads(shapes, color, LEAF)


def around(x, y, n):
    """A place on the repeating patch as a point in space whose noise repeats with it."""
    a, b = (2 * math.pi * v / n for v in (x, y))
    return Vector((math.cos(a) * 1.5 + math.cos(b) * 0.7, math.sin(a) * 1.5 + 5, math.sin(b) * 1.5 + math.cos(b)))


def meadow_tile(u, v):
    box((4, 4, 0.02), (0, 0, -0.012), SOIL)
    rng = random.Random(77)
    places = []
    for _ in range(1150 * MEADOW * MEADOW):
        x, y = rng.uniform(0, MEADOW), rng.uniform(0, MEADOW)
        p = around(x, y, MEADOW)
        lush = mnoise.noise(p * 1.4) * 0.5 + 0.5
        high = rng.uniform(0.035, 0.065) + 0.05 * lush * rng.random()
        tone = 0.42 + 0.55 * mnoise.noise(p * 2.1 + Vector((9, 3, 1))) + rng.uniform(-0.2, 0.2)
        places.append((x, y, high, min(0.79, max(0.0, tone))))
    near = []
    cx, cy = u + 0.5, v + 0.5
    for x, y, high, tone in places:
        for a in (-MEADOW, 0, MEADOW):
            for b in (-MEADOW, 0, MEADOW):
                dx, dy = x + a - cx, y + b - cy
                if abs(dx) < 0.85 and abs(dy) < 0.85:
                    near.append((dx, -dy, high, tone))
    # The same order from every tile, so that the same blade gets the same shape.
    index = {(round(h, 9), round(t, 9)): k for k, (_, _, h, t) in enumerate(places)}
    groups = [[] for _ in GREENS]
    for x, y, high, tone in near:
        own = random.Random(index[(round(high, 9), round(tone, 9))])
        k = min(len(GREENS) - 1, int(tone * len(GREENS)))
        groups[k].extend(blade(x, y, high, own.uniform(0.024, 0.038), own.uniform(0, 6.3), high * own.uniform(0.1, 0.6)))
    for shapes, color in zip(groups, GREENS):
        quads(shapes, color, LEAF)


def paving(seed):
    """What is left of a pavement: a few worn flagstones with grass in the joints."""
    ground()
    rng = random.Random(seed)
    taken = []
    for i, j, w, h, s in _flags():
        x, y = (i + w / 2) * CELL - 2.5, 2.5 - (j + h / 2) * CELL
        reach = math.hypot(x, y) + 0.25 * mnoise.noise(Vector((x * 1.7, y * 1.7, seed * 3.1)))
        if reach > 1.0 or rng.random() < 0.1:
            continue
        if abs(x + y) / SQ2 + (w + h) * CELL / 2 / SQ2 > 1.33:
            continue  # would be cut off by the canvas
        color = tuple(c * 1.35 for c in hue(rng, FLAG, 0.88, 1.15))
        block((w * CELL - 0.05, h * CELL - 0.05, 0.08), (x, y, -0.022 + rng.uniform(-0.01, 0.008)), color, s + seed, r=0.03,
              rough=0.012, chip=0.03, step=0.04, moss=rng.choice([0.0, 0.05, 0.12]), crack=float(rng.random() < 0.4),
              rot=(rng.uniform(-0.03, 0.03), rng.uniform(-0.03, 0.03), rng.uniform(-0.07, 0.07)))
        taken.append((x, y, w * CELL / 2, h * CELL / 2))
    blades = []
    for x, y, a, b in taken:
        for _ in range(int(120 * (a + b))):
            t, side = rng.uniform(-1, 1), rng.choice((-1, 1))
            px, py = (x + a * t, y + side * b) if rng.random() < a / (a + b) else (x + side * a, y + b * t)
            blades.append((px + rng.gauss(0, 0.018), py + rng.gauss(0, 0.018), rng.uniform(0.03, 0.10), rng.uniform(0.1, 0.75)))
    grass(blades, rng=rng)


def ruin(along, phase):
    """A cell of a wall that has come down to different heights; the ends of a run fit."""
    lo, hi = phase * CELL, (phase + 1) * CELL
    seen = (lo - OVERLAP, hi + OVERLAP)
    shift_ = 0.0 if along == "x" else 1.9

    def height(s):
        a = 2 * math.pi * s / RUN
        return max(0.30, min(1.0, 0.60 + 0.27 * math.sin(a + shift_) + 0.20 * math.sin(3 * a + 1 + shift_)))

    ground()
    parts = []
    for i, stones in enumerate(_courses(along)):
        if i == len(COURSES) - 1:
            break  # no cap stone is left
        z0, z1 = COURSES[i], COURSES[i + 1]
        for s0, s1, seed in stones:
            for shift in (-RUN, 0, RUN):
                a, b = s0 + shift, s1 + shift
                if b < lo - 0.5 or a > hi + 0.5 or z1 > min(height(s0), height(s1), height((s0 + s1) / 2)) + 0.06:
                    continue
                rng = random.Random(seed + 5)
                args = (along, a, b, -THICK / 2, THICK / 2 + rng.uniform(-0.01, 0.014), z0, z1, hue(rng, DRESSED, 0.9, 1.2),
                        rng.randrange(1 << 30))
                kw = dict(moss=0.24 if rng.random() < 0.35 else 0.04, crack=float(rng.random() < 0.35), r=0.026, chip=0.025)
                for part in (seen, (lo - 0.5, seen[0]), (seen[1], hi + 0.5)):
                    if b > part[0] and a < part[1]:
                        parts.append(run_box(*args, window=part, hidden=part is not seen, **kw))
    # The rough middle of the wall, a little lower than its faces.
    n = 6
    for k in range(n):
        a = lo + CELL * k / n
        inner = max([c for c in COURSES if c <= min(height(a - 0.35), height(a), height(a + 0.35)) - 0.05] or [0.19]) - 0.04
        size, at = CELL / n + 0.004, a + CELL / n / 2
        parts.append(box((size, 0.15, inner) if along == "x" else (0.15, size, inner),
                         (at, 0, inner / 2) if along == "x" else (0, -at, inner / 2), (0.10, 0.09, 0.075)))
    middle = (lo + hi) / 2
    for o in parts:
        if o:
            o.location += Vector((-middle, 0, 0)) if along == "x" else Vector((0, middle, 0))
    rng = random.Random(phase * 7 + (3 if along == "x" else 0))
    foot = []
    for _ in range(46):
        s, t = rng.uniform(-0.25, 0.25), 0.11 + abs(rng.gauss(0, 0.03))
        x, y = (s, -t) if along == "x" else (t, s)
        foot.append((x, y, rng.uniform(0.05, 0.17), rng.uniform(0.05, 0.75)))
    grass(foot, rng=rng)


def ruin_joint(mask):
    """A corner or end that still stands. Its neighbours may be lower, so its sides stay light."""
    global _beyond
    whole, _beyond = _beyond, lambda mask: None
    wall_joint(mask)
    _beyond = whole
    rng = random.Random(mask)
    grass([(rng.choice((-1, 1)) * rng.uniform(0.10, 0.16), rng.uniform(-0.18, 0.12), rng.uniform(0.05, 0.16), rng.uniform(0.05, 0.75))
           for _ in range(30)], rng=rng)


def foliage(lumps, colors, seed, count, size=0.055):
    """Clumps of leaves on round lumps (x, y, z, radius), lightest at the top left."""
    rng = random.Random(seed)
    for k, (x, y, z, r) in enumerate(lumps):
        orb(r * 0.93, (x, y, z), colors[0], LEAF, seed=seed + k, lumps=0.05)
    groups = [[] for _ in colors]
    for _ in range(count):
        x, y, z, r = rng.choices(lumps, [l[3] ** 2 for l in lumps])[0]
        n = Vector([rng.gauss(0, 1) for _ in range(3)]).normalized()
        if n.dot(Vector(VIEW)) < -0.35:
            continue
        p = Vector((x, y, z)) + n * r * rng.uniform(0.9, 1.08)
        lit = n.dot(Vector((-0.45, -0.25, 0.86)))
        tone = 0.45 + 0.45 * lit + rng.uniform(-0.18, 0.18)
        out_ = (n + Vector([rng.gauss(0, 0.35) for _ in range(3)])).normalized()
        u = out_.orthogonal().normalized()
        u = (u * math.cos(k_ := rng.uniform(0, 6.3)) + out_.cross(u) * math.sin(k_)) * size * rng.uniform(0.7, 1.3)
        w = out_.cross(u) * 0.6
        groups[min(len(colors) - 1, max(0, int(tone * len(colors))))].append((p - u, p - w, p + u, p + w))
    for shapes, color in zip(groups, colors):
        quads(shapes, color, LEAF)


def trunk(points, r):
    for k, (a, b) in enumerate(zip(points, points[1:])):
        dress(rod(a, b, r * (1 - 0.16 * k), (0.15, 0.09, 0.05), seg=14, r2=r * (1 - 0.16 * (k + 1))), BARK, (0.15, 0.09, 0.05), k)


def tree(seed):
    ground()
    rng = random.Random(seed)
    trunk([(0, 0, 0), (0.03, 0.02, 0.3), (-0.02, 0, 0.62), (0.03, 0.02, 0.95)], 0.10)
    for k in range(5):
        a = k * 1.26 + 0.4
        dress(rod((0.17 * math.cos(a), 0.17 * math.sin(a), 0), (0, 0, 0.14), 0.035, (0.15, 0.09, 0.05), r2=0.06), BARK, (0.15, 0.09, 0.05), k)
    lumps = [(0, 0, 1.2, 0.42)]
    for k in range(6):
        a = k * 1.05 + rng.uniform(-0.3, 0.3)
        lumps.append((0.36 * math.cos(a), 0.36 * math.sin(a), rng.uniform(0.92, 1.2), rng.uniform(0.25, 0.33)))
    foliage(lumps, CANOPY, seed, 3600)


def pine(seed):
    ground()
    trunk([(0, 0, 0), (0, 0, 0.4)], 0.075)
    rng = random.Random(seed)
    groups = [[] for _ in PINE]
    for tier in range(6):
        z, r = 0.38 + 0.26 * tier, 0.50 - 0.078 * tier
        cone(r * 0.85, r * 0.2, 0.30, (0, 0, z), PINE[0], seg=20)
        for k in range(int(420 * r) + 60):
            a = rng.uniform(0, 6.3)
            t = rng.random() ** 0.7
            d = r * (0.25 + 0.80 * t) * (1 + 0.10 * math.sin(a * 7 + tier))
            p = Vector((d * math.cos(a), d * math.sin(a), z + 0.29 * (1 - t) - 0.02))
            way_ = Vector((math.cos(a), math.sin(a), -0.55)).normalized()
            side = way_.cross(Vector((0, 0, 1))).normalized() * 0.026
            tone = 0.40 + 0.30 * -math.cos(a) + 0.35 * (t - 0.5) + rng.uniform(-0.2, 0.2)
            groups[min(3, max(0, int(tone * 4)))].append((p - way_ * 0.05, p - side, p + way_ * 0.075, p + side))
    for shapes, color in zip(groups, PINE):
        quads(shapes, color, LEAF)


def bush(seed):
    ground()
    rng = random.Random(seed)
    lumps = [(rng.uniform(-0.17, 0.17), rng.uniform(-0.17, 0.17), rng.uniform(0.10, 0.19), rng.uniform(0.14, 0.2)) for _ in range(5)]
    foliage(lumps, CANOPY, seed, 1300, 0.045)
    if seed % 2:
        for _ in range(26):
            x, y, z, r = rng.choice(lumps)
            n = (Vector([rng.gauss(0, 1) for _ in range(3)]) + Vector(VIEW) * 1.2).normalized()
            orb(0.020, Vector((x, y, z)) + n * r * 1.06, (0.75, 0.62, 0.42), LEAF)


def rocks(seed):
    ground()
    rng = random.Random(seed)
    for k in range(3 + seed % 2):
        size = (0.42, 0.26, 0.17, 0.13)[k]
        a = 0.9 + k * 2.2 + seed
        d = 0 if k == 0 else 0.33
        block((size, size * 0.8, size * 0.75), (d * math.cos(a), d * math.sin(a), size * 0.26), hue(rng, (0.33, 0.315, 0.29), 0.9, 1.15),
              seed * 10 + k, r=size * 0.3, rough=size * 0.10, chip=size * 0.12, step=0.02, moss=0.16, crack=0.6,
              rot=(rng.uniform(-0.25, 0.25), rng.uniform(-0.25, 0.25), rng.uniform(0, 3)))
    grass([(math.cos(t) * r, math.sin(t) * r, rng.uniform(0.05, 0.13), rng.uniform(0.1, 0.7))
           for t, r in ((rng.uniform(0, 6.3), rng.uniform(0.2, 0.36)) for _ in range(90))], rng=rng)


def tuft(seed, flowers=None):
    ground()
    rng = random.Random(seed)
    grass([(rng.gauss(0, 0.085), rng.gauss(0, 0.085), rng.uniform(0.08, 0.22), rng.uniform(0.1, 0.78)) for _ in range(120)], rng=rng)
    for k in range(9 if flowers else 0):
        x, y, z = rng.gauss(0, 0.13), rng.gauss(0, 0.13), rng.uniform(0.10, 0.2)
        rod((x, y, 0), (x, y, z), 0.006, GREENS[1], seg=5)
        for i in range(5):
            a = i * 1.257 + k
            orb(0.017, (x + 0.02 * math.cos(a), y + 0.02 * math.sin(a), z), flowers, LEAF, (1, 1, 0.6))
        orb(0.013, (x, y, z + 0.008), (0.85, 0.5, 0.08), LEAF)


def render_entry(entry, out, only):
    jobs = [(f"grass{u}{v}", lambda u=u, v=v: meadow_tile(u, v)) for u in range(MEADOW) for v in range(MEADOW)]
    jobs += [(f"paving{k}", lambda k=k: paving(k + 1)) for k in range(3)]
    jobs += [(f"ruin{a}{p}", lambda a=a, p=p: ruin(a, p)) for a in "xy" for p in range(PHASES)]
    jobs += [(f"ruin{m}", lambda m=m: ruin_joint(m)) for m in (1, 2, 4, 8, 5, 6, 9, 10)]
    jobs += [("tree0", lambda: tree(3)), ("tree1", lambda: tree(8)), ("pine0", lambda: pine(2)),
             ("bush0", lambda: bush(4)), ("bush1", lambda: bush(7)), ("rock0", lambda: rocks(4)), ("rock1", lambda: rocks(5)),
             ("tuft0", lambda: tuft(1)), ("tuft1", lambda: tuft(2)),
             ("flowers0", lambda: tuft(3, (0.85, 0.80, 0.68))), ("flowers1", lambda: tuft(5, (0.80, 0.42, 0.12)))]
    for name, build in jobs:
        if only and not only.fullmatch(name):
            continue
        clear()
        build()
        # Blades shade one another; an open meadow is brighter than that.
        set_world((1, 1, 1), 1.75 if name.startswith("grass") else 1.0)
        colour_shot(os.path.join(out, name + ".png"), 64)
        set_world((1, 1, 1), 1.0)
        normal_shot(os.path.join(out, name + "_n.png"), 12)
