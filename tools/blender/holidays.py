"""Holiday surprises (docs/specs/holidays.md): one small scene for each occasion, all of festive
everyday things. No sacred signs, writing or figures; nothing that looks like a barrel, a crate to
break, a find or a trap. Lights are painted bright here, their glow is the game's
(apps/game/src/holidayView.ts). Pieces of wall come once for each way a wall runs."""
include("living.py")

PAINT = painted("paint", 26, None, 0.82, 1.18, 1.4, 0.55, 0.12)
FABRIC = painted("fabric", 60, None, 0.85, 1.15, 1.35, 0.55)
FOOD = painted("food", 34, None, 0.78, 1.2, 1.4, 0.55, 0.18)
CLAYPOT = painted("claypot", 22, None, 0.75, 1.2, 1.6, 0.45)
CREAM, RED, GOLD_, TEAL = (0.72, 0.64, 0.48), (0.55, 0.035, 0.03), (0.70, 0.46, 0.13), (0.05, 0.33, 0.34)
WOODEN, LEAFY = (0.27, 0.15, 0.07), (0.09, 0.17, 0.05)
FIRELIGHT = (1.0, 0.62, 0.20)
FRONT = math.pi / 4  # turns -y towards the viewer


def plank(size, loc, color, seed=1, rot=(0, 0, 0), parent=None):
    block(size, loc, color, seed, r=0.008, rough=0.003, chip=0.004, step=0.05, material=WOOD_MAT, parent=parent, rot=rot)


def dish(x, y, z, r, color, rim=None):
    """A plate; returns the height of what lies on it."""
    dress(cone(r * 0.62, r, 0.028, (x, y, z), color, seg=32), PAINT, color)
    dress(ring((x, y, z + 0.028), r * 0.97, 0.008, color, rot=(0, 0, 0)), PAINT, rim or color)
    return z + 0.03


def flame(x, y, z, s=0.022):
    ball(s, (x, y, z), FIRELIGHT, scale=(0.75, 0.75, 1.6), emit=1.1)
    ball(s * 0.55, (x, y, z - s * 0.2), (1.0, 0.92, 0.62), scale=(0.8, 0.8, 1.4), emit=1.2)


def bow(x, y, z, color, s=1.0):
    for side in (-1, 1):
        o = ring((x + 0.034 * s * side, y, z + 0.022 * s), 0.030 * s, 0.010 * s, color, rot=(math.pi / 2, 0.6 * side, FRONT), stretch=0.7)
        dress(o, FABRIC, color)
    orb(0.017 * s, (x, y, z + 0.016 * s), color, FABRIC)


def gift(x, y, z, size, paper, ribbon, turn=0.2):
    """A box in paper, square and stiff: not the soft blue bundle that is a find."""
    w, d_, h = size
    root = empty((x, y, z))
    root.rotation_euler = (0, 0, turn)
    slab((w, d_, h), (0, 0, h / 2), paper, PAINT, r=0.008, chip=0.0).parent = root
    slab((w * 1.06, d_ * 1.06, h * 0.22), (0, 0, h * 0.92), paper, PAINT, 2, r=0.008, chip=0.0).parent = root
    for s_ in ((w * 0.17, d_ * 1.075, h * 1.045), (w * 1.075, d_ * 0.17, h * 1.045)):
        o = box(s_, (0, 0, h * 0.525), ribbon, bevel=0.004, parent=root)
        dress(o, FABRIC, ribbon)
    bow(x, y, z + h * 1.05, ribbon, w / 0.22)


def scatter(rng, n, reach, colors, z=0.006, size=0.012):
    """Scraps of coloured paper on the floor."""
    shapes = [[] for _ in colors]
    for k in range(n):
        a, d = rng.uniform(0, 6.3), reach * math.sqrt(rng.random())
        c, t = Vector((d * math.cos(a), d * math.sin(a), z)), rng.uniform(0, 3.1)
        u, v = Vector((math.cos(t), math.sin(t), rng.uniform(0, 0.4))) * size, Vector((-math.sin(t), math.cos(t), 0)) * size * 0.6
        shapes[k % len(colors)].append((c - u - v, c + u - v, c + u + v, c - u + v))
    for some, color in zip(shapes, colors):
        quads(some, color, FABRIC)


def ribbon_(points, wide, color):
    """A paper band along points, broad side up or out."""
    shapes = []
    for (a, u), (b, v) in zip(points, points[1:]):
        a, b, u, v = Vector(a), Vector(b), Vector(u) * wide / 2, Vector(v) * wide / 2
        shapes.append((a - u, a + u, b + v, b - v))
    quads(shapes, color, FABRIC)


def streamer(x, y, z, turns, r, down, color, phase=0.0, wide=0.035):
    """A curl of paper that hangs or lies."""
    n = int(turns * 14)
    ribbon_([((x + r * math.cos(phase + 2 * math.pi * turns * i / n) + 0.0, y + r * math.sin(phase + 2 * math.pi * turns * i / n),
               z - down * i / n), (0, 0, 1)) for i in range(n + 1)], wide, color)


# ---------------------------------------------------------------- winter
def rocket_(root, color, tip, spent=False, stick=0.34):
    put(root, dress(rod((0, 0, 0), (0, 0, 0.17), 0.030, color, seg=16), PAINT, color),
        dress(rod((0, 0, 0.045), (0, 0, 0.065), 0.032, tip, seg=16), PAINT, tip),
        dress(rod((0.030, 0, 0.12), (0.030, 0, -stick), 0.007, WOODEN, seg=6), PAINT, (0.42, 0.29, 0.15)))
    if spent:
        put(root, dress(rod((0, 0, -0.004), (0, 0, 0.03), 0.031, GROUT, seg=16), DULL, (0.03, 0.026, 0.025)),
            dress(rod((0, 0, 0.165), (0, 0, 0.176), 0.031, GROUT, seg=16), DULL, (0.05, 0.04, 0.035)))
    else:
        put(root, dress(cone(0.040, 0.002, 0.075, (0, 0, 0.17), tip, seg=16), PAINT, tip))


def newyear():
    """An open tray, painted blue and low, of rockets that have been let off. One still has its cap."""
    ground()
    rng = random.Random(3)
    blue, pale = (0.055, 0.075, 0.20), (0.55, 0.52, 0.42)
    w, d_, h = 0.52, 0.36, 0.15
    for size, loc in (((w, 0.025, h), (0, -d_ / 2, h / 2)), ((w, 0.025, h), (0, d_ / 2, h / 2)),
                      ((0.025, d_, h), (-w / 2, 0, h / 2)), ((0.025, d_, h), (w / 2, 0, h / 2))):
        slab(size, loc, blue, PAINT, r=0.006, chip=0.004)
    slab((w + 0.03, 0.03, 0.028), (0, -d_ / 2, h), pale, PAINT, r=0.006)
    slab((0.03, d_ + 0.03, 0.028), (w / 2, 0, h), pale, PAINT, 2, r=0.006)
    box((w - 0.03, d_ - 0.03, 0.02), (0, 0, 0.05), (0.05, 0.035, 0.025))
    colors = (RED, TEAL, (0.62, 0.40, 0.08), (0.36, 0.10, 0.34))
    for k in range(7):
        root = empty((-0.18 + 0.06 * k, 0.07 - 0.15 * (k % 2), 0.20 + 0.02 * (k % 3)))
        root.rotation_euler = (rng.uniform(-0.35, 0.35), rng.uniform(-0.4, 0.4), rng.uniform(0, 6))
        rocket_(root, colors[k % 4], CREAM, k != 4, 0.14)
    for x, y, turn in ((0.02, -0.33, 0.5), (0.38, -0.14, 2.1), (-0.36, -0.26, 1.2)):
        root = empty((x, y, 0.032))
        root.rotation_euler = (math.pi / 2, 0, turn)
        rocket_(root, rng.choice(colors), CREAM, True, 0.2)
    scatter(rng, 50, 0.48, (RED, CREAM, TEAL, GOLD_))


def rocket():
    root = empty((0, 0, 0.0))
    rocket_(root, RED, GOLD_, False, 0.3)


def lunarnewyear():
    """Two paper lanterns on a stand; a puppet dragon of cloth is asleep at its foot."""
    ground()
    plank((0.30, 0.10, 0.045), (-0.24, 0.24, 0.022), WOODEN, 4)
    plank((0.10, 0.30, 0.045), (-0.24, 0.24, 0.026), WOODEN, 5)
    rod((-0.24, 0.24, 0), (-0.24, 0.24, 0.98), 0.018, WOODEN)
    rod((-0.44, 0.04, 0.93), (-0.04, 0.44, 0.97), 0.014, WOODEN)
    for x, y, z, r in ((-0.41, 0.07, 0.66, 0.115), (-0.08, 0.40, 0.72, 0.10)):
        rod((x, y, z + r), (x, y, 0.94), 0.004, GROUT, seg=5)
        rows = []
        for k in range(15):
            t = -1 + 2 * k / 14
            wide = r * (0.42 + 0.62 * math.sqrt(max(0.0, 1 - t * t))) * (1.0 if k % 2 else 0.955)
            rows.append((z + r * 0.86 * t, x, y, wide, wide))
        paper = loft(rows, RED, PAINT, seg=26, dent=0.001, sub=0)
        ball(r * 0.995, (x, y, z), (1.0, 0.13, 0.05), scale=(1, 1, 0.82), emit=0.55)
        for zz in (z - r * 0.92, z + r * 0.86):
            dress(cone(r * 0.44, r * 0.44, 0.022, (x, y, zz), GOLD_), PAINT, GOLD_)
        for k in range(6):
            a = k * 1.05
            rod((x + 0.012 * math.cos(a), y + 0.012 * math.sin(a), z - r * 0.9), (x + 0.02 * math.cos(a), y + 0.02 * math.sin(a), z - r * 1.9), 0.004, GOLD_, seg=5)
    skin, belly, mane = (0.10, 0.36, 0.22), (0.68, 0.50, 0.17), (0.75, 0.20, 0.05)
    spine = []
    for i in range(27):
        t = i / 26
        a = 0.35 + 4.9 * t
        d = 0.30 - 0.12 * t
        spine.append((0.13 + d * math.cos(a) * 1.05, -0.05 + d * math.sin(a), 0.105 * (1 - 0.62 * t)))
    for i, (x, y, r) in enumerate(spine):
        orb(r, (x, y, r * 0.92), skin if i % 3 else belly, FABRIC, (1, 1, 0.95), seed=i)
        if i % 2 and i < 25:
            spike((x, y, r * 1.7), (x, y, r * 2.35), 0.024, mane, FABRIC, tip=0.004)
    # The head rests on the floor, towards the viewer's left.
    hx, hy = spine[0][0] - 0.0, spine[0][1] - 0.22
    head = empty((hx, hy, 0))
    head.rotation_euler = (0, 0, 0.55)
    put(head, orb(0.120, (0, 0.03, 0.115), skin, FABRIC, (1.0, 1.0, 0.88)), orb(0.085, (0, -0.115, 0.072), skin, FABRIC, (1.05, 1.15, 0.72)),
        orb(0.080, (0, -0.110, 0.040), belly, FABRIC, (1.1, 1.18, 0.45)))
    for side in (-1, 1):
        put(head, orb(0.020, (side * 0.036, -0.200, 0.092), belly, FABRIC),
            dress(ring((side * 0.060, -0.078, 0.150), 0.027, 0.0065, EYE, rot=(1.15, 0, 0), stretch=0.5), DULL, EYE),
            orb(0.034, (side * 0.062, -0.050, 0.150), skin, FABRIC, (1, 1, 0.75)),
            spike((side * 0.05, 0.05, 0.20), (side * 0.10, 0.14, 0.31), 0.020, belly, HORN),
            orb(0.045, (side * 0.125, 0.045, 0.135), mane, FABRIC, (1.1, 0.5, 0.8)),
            dress(rod((side * 0.06, -0.19, 0.06), (side * 0.19, -0.24, 0.02), 0.006, belly, seg=6), FABRIC, belly))
    for k in range(9):
        a = math.pi * (0.05 + 0.9 * k / 8)
        put(head, spike((0.10 * math.cos(a), 0.09, 0.12 + 0.08 * math.sin(a)), (0.18 * math.cos(a), 0.16, 0.12 + 0.17 * math.sin(a)), 0.030, mane, FABRIC, tip=0.005))


def valentine(along):
    """Scratched into the stone by two fiends in love."""
    root = facing(along)
    rng = random.Random(5)
    pale, y = (0.80, 0.70, 0.62), -0.128

    def scratch(points, thick=0.0075):
        for again in range(2):
            line = [Vector((x + rng.uniform(-0.004, 0.004), y, z + rng.uniform(-0.004, 0.004))) for x, z in points]
            for a, b in zip(line, line[1:]):
                put(root, rod(a, b, thick / (1 + again * 0.8), pale, seg=6))
    heart = []
    for i in range(31):
        t = 2 * math.pi * i / 30
        heart.append((0.0118 * 16 * math.sin(t) ** 3, 0.535 + 0.0118 * (13 * math.cos(t) - 5 * math.cos(2 * t) - 2 * math.cos(3 * t) - math.cos(4 * t))))
    scratch(heart, 0.010)
    m = [(-0.115, 0.50), (-0.112, 0.60), (-0.083, 0.55), (-0.054, 0.60), (-0.050, 0.50)]
    scratch(m)
    scratch([(-0.018, 0.55), (0.024, 0.55)], 0.006)
    scratch([(0.003, 0.572), (0.003, 0.528)], 0.006)
    scratch([(0.055, 0.50), (0.056, 0.60), (0.095, 0.595), (0.103, 0.572), (0.092, 0.55), (0.057, 0.547)])
    for k in range(5):
        x = -0.16 + 0.08 * k
        put(root, rod((x, y + 0.01, 0.30 - 0.02 * (k % 2)), (x + 0.02, y + 0.012, 0.275), 0.004, (0.45, 0.40, 0.36), seg=5))


def carnival():
    """A fire bowl that went to the ball: half mask, feathers, paper streamers."""
    fire_bowl()
    rng = random.Random(8)
    face = empty()
    face.rotation_euler = (0, 0, FRONT)
    violet = (0.30, 0.05, 0.36)
    for side in (-1, 1):
        put(face, orb(0.088, (side * 0.072, -0.225, 0.43), violet, PAINT, (1.12, 0.24, 0.82), seed=2),
            orb(0.050, (side * 0.150, -0.215, 0.485), violet, PAINT, (1.0, 0.26, 0.8)),
            orb(0.040, (side * 0.074, -0.243, 0.428), EYE, DULL, (1.15, 0.2, 0.62)),
            dress(ring((side * 0.074, -0.247, 0.428), 0.045, 0.0075, GOLD_, stretch=0.62), PAINT, GOLD_))
        for k in range(4):
            a = 0.5 + 0.28 * k
            tip = (side * (0.17 + 0.17 * math.cos(a)), -0.19, 0.49 + 0.24 * math.sin(a))
            feather = orb(0.085, ((side * 0.16 + tip[0]) / 2 + side * 0.02, -0.195 + 0.012 * k, (0.49 + tip[2]) / 2), (TEAL, RED, GOLD_, TEAL)[k], FABRIC, (0.34, 0.16, 1.6))
            feather.rotation_euler = (0, side * (math.pi / 2 - a), 0)
            put(face, feather)
    put(face, orb(0.018, (0, -0.25, 0.47), (0.85, 0.2, 0.15), PAINT))
    for k, color in enumerate((RED, TEAL, GOLD_, CREAM, violet)):
        a = -2.05 + 0.80 * k
        streamer(0.215 * math.cos(a), 0.215 * math.sin(a), 0.49, 2.6, 0.035, 0.44, color, k)
        n = 30
        ribbon_([((0.16 * math.cos(a) + (0.30 * i / n) * math.cos(a) + 0.04 * math.sin(i * 0.8), 0.16 * math.sin(a) + (0.30 * i / n) * math.sin(a),
                   0.012 + 0.018 * (1 + math.sin(i * 0.8 + k))), (math.sin(a) * 0.8, -math.cos(a) * 0.8, 0.3)) for i in range(n + 1)], 0.035, color)
    scatter(rng, 90, 0.52, (RED, TEAL, GOLD_, CREAM, violet))


# ---------------------------------------------------------------- spring
def pot(x, y, r, high, color, seed, lean=(0, 0, 0)):
    """A clay pot whose upper half has burst."""
    n, bm, lines = 28, bmesh.new(), []
    outline = [(0.55, 0), (0.62, 0.08), (0.95, 0.42), (1.0, 0.68), (0.86, 1.0)]
    for k, (k_r, k_z) in enumerate(outline):
        jag = 0.55 * high if k == 4 else 0
        lines.append([bm.verts.new((r * k_r * math.cos(2 * math.pi * i / n), r * k_r * math.sin(2 * math.pi * i / n),
                                    high * k_z + jag * mnoise.noise(Vector((i * 0.8, seed * 1.7, 0))))) for i in range(n)])
    for a, b in zip(lines, lines[1:]):
        for i in range(n):
            bm.faces.new((a[i], a[(i + 1) % n], b[(i + 1) % n], b[i]))
    dress(_finish(bm, "pot", CLAYPOT, (x, y, 0), lean, None, True), CLAYPOT, color, seed)


def powder(x, y, r, color, high=0.4):
    orb(r, (x, y, 0), color, DULL, (1.15, 1.0, high), seed=int(x * 90), lumps=0.03)


POWDERS = ((0.80, 0.05, 0.32), (0.86, 0.52, 0.04), (0.10, 0.42, 0.13), (0.06, 0.22, 0.66))


def holi():
    ground()
    rng = random.Random(12)
    clay = (0.42, 0.20, 0.11)
    for k, (x, y, r) in enumerate(((-0.30, 0.14, 0.40), (0.02, 0.24, 0.40), (-0.10, -0.16, 0.44), (0.26, 0.02, 0.36))):
        for _ in range(130):
            a, d = rng.uniform(0, 6.3), r * rng.random() ** 0.8
            orb(rng.uniform(0.006, 0.028) * (1.2 - d / r), (x + d * math.cos(a), y + d * math.sin(a), 0.0), hue(rng, POWDERS[k], 0.8, 1.15), DULL,
                (1.5, 1.3, 0.28))
        powder(x, y, r * 0.42, POWDERS[k])
    for x, y, r, seed in ((-0.32, 0.17, 0.10, 1), (0.03, 0.29, 0.095, 4), (-0.12, -0.14, 0.11, 7)):
        pot(x, y, r, 0.12, clay, seed)
        orb(r * 0.88, (x, y, 0.07), POWDERS[(0, 1, 2)[seed // 3]], DULL, (1, 1, 0.55), lumps=0.02)
        for _ in range(6):
            a, d = rng.uniform(0, 6.3), r + rng.uniform(0.03, 0.12)
            block((rng.uniform(0.03, 0.07), rng.uniform(0.025, 0.05), 0.012), (x + d * math.cos(a), y + d * math.sin(a), 0.018), hue(rng, clay), rng.randrange(999),
                  r=0.004, rough=0.003, rot=(rng.uniform(-0.4, 0.4), rng.uniform(-0.4, 0.4), a))
    # Somebody walked off through it, along the wall towards the viewer.
    way = Vector((0.62, -0.62, 0)).normalized()
    side = Vector((-way.y, way.x, 0))
    for k in range(7):
        at = Vector((0.10, -0.08, 0.002)) + way * (0.115 * k) + side * (0.048 if k % 2 else -0.048)
        fade = 1 - 0.10 * k
        color = tuple(a * fade + b * (1 - fade) for a, b in zip(POWDERS[(0, 3)[k % 2]], FLAG))
        for off, long_, wide in ((0.02, 0.040, 0.024), (-0.035, 0.019, 0.018)):
            o = orb(1, at + way * off, color, DULL, (long_, wide, 0.005))
            o.rotation_euler = (0, 0, math.atan2(way.y, way.x))


def ramadan():
    """A lantern of brass and coloured glass, lit, beside a plate of dates and a cup."""
    ground()
    x, y = -0.13, 0.10
    n = 6
    glass = ((0.90, 0.18, 0.06), (0.95, 0.62, 0.10), (0.08, 0.50, 0.38))
    at = lambda k, r, z: Vector((x + r * math.cos(k * 2 * math.pi / n + 0.26), y + r * math.sin(k * 2 * math.pi / n + 0.26), z))
    dress(cone(0.165, 0.145, 0.05, (x, y, 0), BRASS, seg=6, rot=(0, 0, 0.26)), PAINT, BRASS)
    for k in range(n):
        for z0, r0, z1, r1 in ((0.05, 0.115, 0.36, 0.155), (0.36, 0.155, 0.47, 0.075)):
            a, b, c, d_ = at(k, r0, z0), at(k + 1, r0, z0), at(k + 1, r1, z1), at(k, r1, z1)
            dress(rod(a, d_, 0.011, BRASS, seg=8), PAINT, BRASS)
            dress(rod(d_, c, 0.011, BRASS, seg=8), PAINT, BRASS)
            middle, up = (a + b + c + d_) / 4, (c + d_ - a - b) / 2
            across = (b + c - a - d_) / 2
            # Each face is a diamond of one colour among four corners of another.
            tone, other = glass[k % 3], glass[(k + 1) % 3]
            for color, shape in ((tone, (middle - up * 0.40, middle + across * 0.36, middle + up * 0.40, middle - across * 0.36)),):
                bm = bmesh.new()
                out_ = (middle - Vector((x, y, middle.z))).normalized() * 0.006
                bm.faces.new([bm.verts.new(p + out_) for p in shape])
                _finish(bm, "pane", mat(color, emit=1.0), (0, 0, 0), (0, 0, 0), None, False)
            bm = bmesh.new()
            bm.faces.new([bm.verts.new(p) for p in (a, b, c, d_)])
            _finish(bm, "pane", mat(tuple(v * 0.8 for v in other), emit=0.7), (0, 0, 0), (0, 0, 0), None, False)
    loft([(0.47, x, y, 0.078, 0.078), (0.50, x, y, 0.082, 0.082), (0.55, x, y, 0.055, 0.055), (0.585, x, y, 0.018, 0.018), (0.60, x, y, 0.010, 0.010)], BRASS, PAINT)
    dress(ring((x, y, 0.632), 0.032, 0.008, BRASS, rot=(math.pi / 2, 0, FRONT)), PAINT, BRASS)
    px, py = 0.21, -0.14
    z = dish(px, py, 0, 0.165, (0.10, 0.27, 0.36), CREAM)
    rng = random.Random(4)
    for k in range(17):
        a, d = k * 2.4, 0.105 * math.sqrt((k % 12 + 0.4) / 12)
        o = orb(0.027, (px + d * math.cos(a), py + d * math.sin(a), z + 0.016 + (0.036 if k >= 12 else 0)), hue(rng, (0.16, 0.065, 0.03), 0.8, 1.5), FOOD, (1.55, 0.9, 0.85), seed=k)
        o.rotation_euler = (0, 0, rng.uniform(0, 3.1))
    dress(cone(0.035, 0.050, 0.075, (0.36, 0.10, 0), CREAM, seg=22), PAINT, CREAM)
    dress(cone(0.042, 0.042, 0.004, (0.36, 0.10, 0.073), (0.30, 0.13, 0.04)), FOOD, (0.30, 0.13, 0.04))


def stool(x, y, turn, back=True):
    root = empty((x, y, 0))
    root.rotation_euler = (0, 0, turn)
    for sx in (-1, 1):
        for sy in (-1, 1):
            put(root, rod((sx * 0.065, sy * 0.065, 0), (sx * 0.058, sy * 0.058, 0.17), 0.011, WOODEN))
        if back:
            put(root, rod((sx * 0.060, 0.066, 0.17), (sx * 0.064, 0.085, 0.37), 0.011, WOODEN))
    plank((0.165, 0.165, 0.022), (0, 0, 0.18), (0.33, 0.19, 0.09), 9, parent=root)
    if back:
        for z in (0.27, 0.345):
            plank((0.145, 0.016, 0.040), (0, 0.082, z), (0.33, 0.19, 0.09), 11, parent=root)
    return root


def passover():
    """A table laid for four. Hat, bag and shawl keep three chairs; the fourth is pulled out, free."""
    ground()
    # Two chairs at the back, one at the left, the free one in front.
    hat = stool(-0.17, 0.33, 0.0)
    bag = stool(0.17, 0.33, 0.0)
    shawl = stool(-0.44, 0.02, math.pi / 2)
    stool(0.16, -0.47, math.pi + 0.45)
    put(hat, orb(0.050, (0, 0, 0.215), (0.12, 0.13, 0.17), FABRIC, (1, 1, 0.9)), dress(cone(0.082, 0.078, 0.010, (0, 0, 0.192), GROUT), FABRIC, (0.12, 0.13, 0.17)))
    put(bag, slab((0.10, 0.06, 0.085), (0, 0, 0.235), (0.30, 0.12, 0.05), FABRIC, r=0.018))
    put(shawl, slab((0.155, 0.035, 0.13), (0, 0.084, 0.315), (0.15, 0.27, 0.24), FABRIC, r=0.014))
    linen = (0.70, 0.67, 0.60)
    for sx in (-1, 1):
        for sy in (-1, 1):
            rod((sx * 0.25, sy * 0.15, 0), (sx * 0.25, sy * 0.15, 0.27), 0.018, WOODEN)
    slab((0.62, 0.42, 0.03), (0, 0, 0.285), linen, FABRIC, r=0.012, chip=0.0)
    for size, loc in (((0.625, 0.012, 0.10), (0, -0.208, 0.245)), ((0.012, 0.425, 0.10), (0.308, 0, 0.245))):
        slab(size, loc, linen, FABRIC, 3, r=0.005, chip=0.0)
        slab((size[0] * 1.004, size[1] * 1.1, 0.012), (loc[0], loc[1], 0.212), (0.13, 0.22, 0.42), FABRIC, 4, r=0.004, chip=0.0)
    for x, y in ((-0.16, 0.12), (0.16, 0.12), (-0.21, -0.07), (0.16, -0.12)):
        z = dish(x, y, 0.30, 0.066, (0.62, 0.62, 0.60), (0.13, 0.22, 0.42))
        slab((0.050, 0.032, 0.012), (x, y, z + 0.004), (0.13, 0.22, 0.42), FABRIC, r=0.005, rot=(0, 0, 0.4))
        cx, cy = x + 0.085, y + 0.03
        dress(cone(0.018, 0.024, 0.045, (cx, cy, 0.30), GOLD_), PAINT, (0.45, 0.47, 0.50))
    # Flowers in the middle, a jug of water and a bowl of soup.
    dress(cone(0.026, 0.020, 0.06, (0.0, 0.03, 0.30), TEAL), PAINT, TEAL)
    rng = random.Random(6)
    for k in range(11):
        a, d = k * 2.4, 0.05 * math.sqrt(k / 11)
        orb(0.017, (d * math.cos(a), 0.03 + d * math.sin(a), 0.395 + rng.uniform(-0.02, 0.02)), ((0.80, 0.66, 0.20), (0.78, 0.74, 0.66))[k % 2], LEAF)
        rod((0, 0.03, 0.35), (d * math.cos(a), 0.03 + d * math.sin(a), 0.385), 0.004, LEAFY, seg=5)
    loft([(0.30, -0.02, -0.11, 0.030, 0.030), (0.34, -0.02, -0.11, 0.055, 0.055), (0.352, -0.02, -0.11, 0.056, 0.056)], (0.55, 0.33, 0.16), CLAYPOT, dent=0.001)
    dress(cone(0.048, 0.048, 0.003, (-0.02, -0.11, 0.354), GOLD_), FOOD, (0.62, 0.42, 0.13))


def egg(x, y, z, r, color, band, seed, lean):
    root = empty((x, y, z))
    root.rotation_euler = lean
    rows = []
    for k in range(13):
        t = -1 + 2 * k / 12
        rows.append((r * 1.32 * t, 0, 0, *(r * math.sqrt(max(0.004, 1 - t * t)) * (1 - 0.13 * t),) * 2))
    put(root, loft(rows, color, PAINT, seg=24, dent=0.0, seed=seed, sub=0))
    for t in (-0.22, 0.30):
        wide = r * math.sqrt(1 - t * t) * (1 - 0.13 * t)
        put(root, dress(ring((0, 0, r * 1.32 * t), wide, r * 0.075, band, rot=(0, 0, 0)), PAINT, band))
    for k in range(9):
        a = k * 2 * math.pi / 9
        put(root, orb(r * 0.11, (r * math.cos(a) * 0.985, r * math.sin(a) * 0.985, r * 0.05), band, PAINT))


def easter():
    ground()
    rng = random.Random(9)
    shrooms(3, ((-0.27, 0.20, 0.30, 0.135), (0.10, 0.31, 0.22, 0.105), (-0.36, -0.06, 0.15, 0.075), (0.32, 0.12, 0.13, 0.065)))
    straw_ = ((0.36, 0.27, 0.11), (0.48, 0.37, 0.17), (0.25, 0.19, 0.08))
    for k in range(190):
        a, z = rng.uniform(0, 6.3), rng.uniform(0.012, 0.085)
        d, t = 0.215 + rng.uniform(-0.05, 0.05), a + math.pi / 2 + rng.uniform(-0.4, 0.4)
        at, u = Vector((d * math.cos(a), d * math.sin(a), z)), Vector((math.cos(t), math.sin(t), rng.uniform(-0.15, 0.15))) * 0.085
        dress(rod(at - u, at + u, 0.0065, straw_[k % 3], seg=5), FABRIC, straw_[k % 3])
    orb(0.19, (0, 0, 0), (0.17, 0.12, 0.05), FABRIC, (1, 1, 0.25))
    for k, (x, y, z, color, band) in enumerate(((-0.09, 0.05, 0.085, (0.10, 0.34, 0.52), CREAM), (0.07, 0.08, 0.085, (0.70, 0.13, 0.10), GOLD_),
                                                (0.10, -0.06, 0.085, (0.74, 0.55, 0.12), RED), (-0.05, -0.09, 0.085, (0.20, 0.42, 0.13), CREAM),
                                                (0.015, 0.0, 0.155, (0.58, 0.28, 0.52), CREAM))):
        egg(x, y, z, 0.062, color, band, k, (rng.uniform(-0.9, 0.9), rng.uniform(-0.9, 0.9), rng.uniform(0, 3)))
    blades(rng, 22, 0.34, 0.08, 0.15, 0.024, ((0.09, 0.115, 0.04), (0.145, 0.17, 0.055)))


def lotus(x, y, r, color, z=0.02):
    for layer, (n, out_, up, long_) in enumerate(((10, 0.72, 0.42, 0.62), (8, 0.46, 0.80, 0.55), (6, 0.24, 1.15, 0.46))):
        for k in range(n):
            a = 2 * math.pi * (k + layer * 0.5) / n
            tone = tuple(min(1.0, c * (0.8 + 0.18 * layer)) for c in color)
            o = orb(r, (x + r * out_ * math.cos(a), y + r * out_ * math.sin(a), z + r * (0.16 + 0.22 * layer)), tone, LEAF, (long_, 0.30, 0.075))
            o.rotation_mode = "ZYX"
            o.rotation_euler = (0, -up, a)
    ball(r * 0.23, (x, y, z + r * 0.42), (1.0, 0.72, 0.28), emit=0.9)
    flame(x, y, z + r * 0.85, r * 0.17)


def vesak():
    """Paper flowers with candles afloat on a puddle."""
    ground()
    for x, y, r in ((0, 0, 0.44), (0.24, 0.12, 0.27), (-0.26, -0.08, 0.27), (-0.05, 0.26, 0.22), (0.10, -0.27, 0.22)):
        ball(r, (x, y, -0.004), (0.035, 0.085, 0.115), scale=(1, 1, 0.025), rough=0.12)
    rng = random.Random(3)
    for x, y, r in ((0.02, 0.27, 0.075), (-0.36, 0.05, 0.065), (0.38, 0.17, 0.07), (0.24, -0.25, 0.06)):
        orb(r, (x, y, 0.012), hue(rng, (0.07, 0.19, 0.07)), LEAF, (1, 1, 0.09))
    lotus(-0.16, 0.10, 0.155, (0.80, 0.33, 0.42))
    lotus(0.19, 0.05, 0.135, (0.82, 0.76, 0.66))
    lotus(-0.02, -0.21, 0.120, (0.86, 0.52, 0.22))
    for k in range(9):
        a = k * 0.7 + 0.3
        block((0.07, 0.05, 0.035), (0.52 * math.cos(a), 0.45 * math.sin(a), 0.01), hue(rng, STONE, 0.8, 1.2), k, r=0.012, rough=0.008, rot=(0, 0, a))


def eidaladha():
    ground()
    gift(-0.17, 0.12, 0, (0.27, 0.27, 0.23), (0.06, 0.40, 0.36), (0.80, 0.72, 0.58), 0.18)
    x, y = 0.17, -0.14
    silver = (0.42, 0.43, 0.45)
    dress(cone(0.09, 0.07, 0.05, (x, y, 0), silver), PAINT, silver)
    z = dish(x, y, 0.05, 0.225, silver, (0.62, 0.62, 0.62))
    rng = random.Random(8)
    kinds = ((0.62, 0.34, 0.10), (0.78, 0.68, 0.50), (0.26, 0.36, 0.11), (0.72, 0.30, 0.28))
    for ring_, (n, d) in enumerate(((13, 0.165), (8, 0.10), (3, 0.035))):
        for k in range(n):
            a = 2 * math.pi * k / n + ring_
            px, py, color = x + d * math.cos(a), y + d * math.sin(a), hue(rng, kinds[(k + ring_) % 4], 0.9, 1.1)
            if (k + ring_) % 2:
                slab((0.050, 0.036, 0.030), (px, py, z + 0.014), color, FOOD, k, (0, 0, a), r=0.007, chip=0.0)
            else:
                orb(0.026, (px, py, z + 0.016), color, FOOD, (1, 1, 0.85), seed=k)
            orb(0.008, (px, py, z + 0.038), (0.24, 0.40, 0.10), FOOD)
    for k in range(6):
        a = k * 1.05
        orb(0.026, (x + 0.06 * math.cos(a), y + 0.06 * math.sin(a), z + 0.052), kinds[k % 4], FOOD, seed=k)
    orb(0.028, (x, y, z + 0.085), kinds[1], FOOD)


# ---------------------------------------------------------------- summer and autumn
STRIPES = ((0.62, 0.035, 0.035), (0.80, 0.27, 0.03), (0.82, 0.62, 0.05), (0.05, 0.32, 0.09), (0.03, 0.12, 0.50), (0.26, 0.035, 0.34))


def pride(along):
    """The dungeon's banner in six colours: the same pole and tears, no armchair."""
    root = facing(along)
    rod((-0.19, -0.135, 0.80), (0.19, -0.135, 0.80), 0.012, (0.25, 0.17, 0.09), parent=root)
    for x in (-0.195, 0.195):
        ball(0.02, (x, -0.135, 0.80), (0.45, 0.33, 0.13), parent=root, metal=0.4)
    n, rows = 16, 24

    def point(i, j):
        x = -0.155 + 0.31 * i / n
        foot = 0.27 + 0.10 * abs(x) / 0.155 + 0.05 * mnoise.noise(Vector((x * 26, 3.3, 0)))
        # Stripes stay level; only the last one is torn.
        z = 0.80 - 0.43 * j / 20 if j <= 20 else 0.37 + (min(foot, 0.35) - 0.37) * (j - 20) / 4
        return (x, -0.144 - 0.014 * (j / rows) * math.sin(x * 34 + 1), z)
    for s, color in enumerate(STRIPES):
        bm = bmesh.new()
        grid = [[bm.verts.new(point(i, j)) for i in range(n + 1)] for j in range(s * 4, s * 4 + 5)]
        for j in range(4):
            for i in range(n):
                bm.faces.new((grid[j][i], grid[j + 1][i], grid[j + 1][i + 1], grid[j][i + 1]))
        o = _finish(bm, "cloth", WOOD_MAT, (0, 0, 0), (0, 0, 0), root, True)
        o.color = (*color, 1)
        o["off"] = (3.0, 1.0, 9.0)


def midautumn():
    """A paper rabbit with a light in it hangs over a plate of mooncakes."""
    ground()
    rod((-0.29, -0.11, 0), (-0.26, -0.08, 0.72), 0.017, WOODEN)
    plank((0.20, 0.16, 0.05), (-0.29, -0.11, 0.025), WOODEN, 3, (0, 0, 0.7))
    rod((-0.26, -0.08, 0.71), (0.05, 0.23, 0.90), 0.014, WOODEN, r2=0.009)
    rod((0.03, 0.21, 0.885), (0.03, 0.21, 0.60), 0.004, GROUT, seg=5)
    paper, warm, pink = (0.95, 0.66, 0.36), 0.28, (0.95, 0.30, 0.24)
    root = empty((0.03, 0.21, 0.50))
    root.rotation_euler = (0, 0, FRONT + math.pi)
    ball(0.115, (0.03, 0, 0.02), paper, scale=(1.25, 0.88, 0.95), parent=root, emit=warm)
    ball(0.075, (-0.125, 0, 0.085), paper, scale=(1.05, 0.95, 0.95), parent=root, emit=warm)
    ball(0.035, (0.175, 0, 0.045), (1.0, 0.92, 0.75), parent=root, emit=warm)
    for side in (-1, 1):
        o = ball(0.080, (-0.095 + side * 0.028, side * 0.032, 0.200), paper, scale=(0.34, 0.24, 1.0), parent=root, emit=warm)
        o.rotation_euler = (side * 0.16, 0.30 + side * 0.22, 0)
        ball(0.010, (-0.175, side * 0.038, 0.105), (0.25, 0.03, 0.02), parent=root)
        for x in (-0.06, 0.11):
            ball(0.032, (x, side * 0.055, -0.080), paper, scale=(1.3, 0.8, 0.7), parent=root, emit=warm)
    ball(0.011, (-0.205, 0, 0.082), pink, parent=root, emit=0.5)
    # The ribs of split bamboo under the paper.
    for x, r in ((-0.04, 0.096), (0.03, 0.111), (0.10, 0.092)):
        ring((x, 0, 0.02), r, 0.0035, (0.62, 0.30, 0.10), rot=(0, math.pi / 2, 0), parent=root, stretch=0.92)
    x, y = 0.08, 0.02
    z = dish(x, y, 0, 0.215, (0.62, 0.64, 0.62), (0.07, 0.18, 0.42))
    crust = (0.56, 0.27, 0.08)
    for k, (dx, dy, dz) in enumerate(((-0.10, 0.02, 0), (0.03, 0.10, 0), (0.09, -0.04, 0), (-0.02, -0.10, 0), (0.0, 0.0, 0.056))):
        cx, cy = x + dx, y + dy
        for i in range(10):
            a = 2 * math.pi * i / 10
            orb(0.020, (cx + 0.047 * math.cos(a), cy + 0.047 * math.sin(a), z + dz + 0.024), crust, FOOD, (1, 1, 1.15))
        dress(cone(0.054, 0.050, 0.046, (cx, cy, z + dz), crust), FOOD, hue(random.Random(k), crust, 0.95, 1.15))
        for i in range(6):
            a = 2 * math.pi * i / 6
            orb(0.011, (cx + 0.022 * math.cos(a), cy + 0.022 * math.sin(a), z + dz + 0.047), (0.70, 0.39, 0.14), FOOD, (1, 1, 0.45))


def roshhashanah():
    ground()
    slab((0.62, 0.44, 0.012), (0, 0, 0.004), (0.50, 0.46, 0.38), FABRIC, r=0.004, chip=0.0)
    for y in (-0.18, 0.18):
        slab((0.622, 0.022, 0.013), (0, y, 0.005), (0.10, 0.20, 0.38), FABRIC, r=0.003, chip=0.0)
    x, y = -0.12, 0.05
    loft([(0.012, x, y, 0.085, 0.085), (0.03, x, y, 0.10, 0.10), (0.08, x, y, 0.165, 0.165), (0.125, x, y, 0.19, 0.19), (0.135, x, y, 0.186, 0.186)],
         (0.36, 0.20, 0.09), PAINT, dent=0.001)
    rng = random.Random(2)
    for k, (dx, dy, dz) in enumerate(((-0.10, 0, 0.15), (-0.03, 0.10, 0.15), (0.09, 0.06, 0.15), (0.09, -0.06, 0.15), (-0.02, -0.10, 0.15), (0, 0, 0.225))):
        color = (0.56, 0.045, 0.03) if k % 3 else (0.42, 0.44, 0.08)
        orb(0.064, (x + dx, y + dy, dz), hue(rng, color, 0.9, 1.15), FOOD, (1.05, 1.05, 0.93), seed=k, lumps=0.004)
        rod((x + dx, y + dy, dz + 0.05), (x + dx + 0.012, y + dy, dz + 0.085), 0.005, WOODEN, seg=6)
        if k in (1, 5):
            orb(0.026, (x + dx + 0.03, y + dy, dz + 0.075), LEAFY, LEAF, (1.2, 0.6, 0.2))
    x, y = 0.18, -0.08
    honey = (0.86, 0.40, 0.03)
    loft([(0.012, x, y, 0.068, 0.068), (0.03, x, y, 0.082, 0.082), (0.13, x, y, 0.082, 0.082), (0.155, x, y, 0.060, 0.060), (0.17, x, y, 0.060, 0.060)],
         honey, FOOD, dent=0.0)
    ball(0.074, (x, y, 0.085), honey, scale=(1.08, 1.08, 0.72), emit=0.22, rough=0.15)
    dress(ring((x, y, 0.170), 0.060, 0.010, CREAM, rot=(0, 0, 0)), PAINT, (0.62, 0.60, 0.55))
    # The dipper stands in it.
    rod((x, y, 0.13), (x + 0.055, y - 0.03, 0.30), 0.008, (0.45, 0.28, 0.13))
    for k in range(3):
        dress(ring((x + 0.004 * k, y - 0.002 * k, 0.168 + 0.013 * k), 0.022, 0.006, honey, rot=(0.15, 0.3, 0)), FOOD, honey)
    orb(0.030, (x - 0.02, y - 0.11, 0.012), honey, FOOD, (1.3, 0.9, 0.18))


def pumpkin(x, y, r, color, seed, lean=0.0):
    root = empty((x, y, 0))
    root.rotation_euler = (lean, lean * 0.6, seed)
    for k in range(10):
        a = 2 * math.pi * k / 10
        put(root, orb(r * 0.56, (r * 0.47 * math.cos(a), r * 0.47 * math.sin(a), r * 0.70), hue(random.Random(seed * 10 + k), color, 0.93, 1.08), FOOD, (0.95, 0.95, 1.28), seed=k))
    put(root, dress(rod((0, 0, r * 1.28), (r * 0.12, r * 0.10, r * 1.75), r * 0.13, LEAFY, r2=r * 0.08), BARK, (0.23, 0.24, 0.09)))


def sheaf(x, y, high, lean, seed):
    rng = random.Random(seed)
    straw_ = ((0.52, 0.37, 0.13), (0.64, 0.47, 0.18), (0.42, 0.29, 0.10))
    for k in range(44):
        a, d = k * 2.4, 0.075 * math.sqrt(k / 44)
        waist = Vector((x + lean[0] * 0.5 + d * 0.45 * math.cos(a), y + lean[1] * 0.5 + d * 0.45 * math.sin(a), high * 0.5))
        foot = Vector((x + d * 1.5 * math.cos(a), y + d * 1.5 * math.sin(a), 0))
        top = Vector((x + lean[0] + d * 2.1 * math.cos(a), y + lean[1] + d * 2.1 * math.sin(a), high * rng.uniform(0.86, 1.0)))
        color = straw_[k % 3]
        for p, q in ((foot, waist), (waist, top)):
            dress(rod(p, q, 0.006, color, seg=5), FABRIC, color)
        o = orb(0.018, top, hue(rng, (0.66, 0.44, 0.13)), FABRIC, (0.75, 0.75, 2.2), seed=k)
    dress(ring((x + lean[0] * 0.5, y + lean[1] * 0.5, high * 0.5), 0.048, 0.013, RED, rot=(0, 0, 0)), FABRIC, (0.48, 0.10, 0.05))


def harvest():
    ground()
    sheaf(-0.27, 0.22, 0.62, (-0.02, 0.03), 2)
    sheaf(0.02, 0.33, 0.56, (0.04, 0.02), 5)
    orange = (0.74, 0.25, 0.03)
    pumpkin(-0.12, -0.02, 0.185, orange, 1)
    pumpkin(0.21, 0.06, 0.145, (0.66, 0.36, 0.06), 2, 0.12)
    pumpkin(0.10, -0.25, 0.115, orange, 3, -0.10)
    pumpkin(-0.33, -0.16, 0.090, (0.25, 0.30, 0.11), 4)
    for x, y in ((0.31, -0.15), (-0.12, -0.32)):
        orb(0.042, (x, y, 0.036), (0.52, 0.06, 0.035), FOOD, (1.05, 1.05, 0.92))
        rod((x, y, 0.07), (x + 0.01, y, 0.095), 0.004, WOODEN, seg=5)


def halloween(shut):
    """A turnip on a stump of wood, hollowed out, with a face; now and then it blinks."""
    ground()
    loft([(0, 0, 0, 0.175, 0.175), (0.05, 0, 0, 0.150, 0.150), (0.17, 0, 0, 0.145, 0.145)], (0.17, 0.10, 0.055), BARK, dent=0.02, seg=24)
    dress(cone(0.140, 0.140, 0.006, (0, 0, 0.168), WOODEN, seg=26), WOOD_MAT, (0.36, 0.22, 0.11))
    z = 0.365
    skin, purple = (0.60, 0.53, 0.38), (0.34, 0.10, 0.24)
    loft([(z - 0.185, 0, 0, 0.012, 0.012), (z - 0.14, 0, 0, 0.055, 0.055), (z - 0.09, 0, 0, 0.125, 0.125), (z - 0.02, 0, 0, 0.170, 0.170), (z + 0.04, 0, 0, 0.176, 0.176)],
         skin, FOOD, dent=0.006, seed=4)
    loft([(z + 0.03, 0, 0, 0.177, 0.177), (z + 0.085, 0, 0, 0.160, 0.160), (z + 0.135, 0, 0, 0.105, 0.105), (z + 0.15, 0, 0, 0.035, 0.035)], purple, FOOD, dent=0.006, seed=4)
    for k in range(5):
        a = k * 1.3
        dress(rod((0.015 * math.cos(a), 0.015 * math.sin(a), z + 0.14), (0.07 * math.cos(a), 0.07 * math.sin(a), z + 0.24 + 0.02 * (k % 2)), 0.012, LEAFY, r2=0.006), LEAF, (0.17, 0.25, 0.07))
    face = empty((0, 0, z))
    face.rotation_euler = (0, 0, FRONT)
    glow = (1.0, 0.55, 0.12)

    def cut(corners, lit=True):
        """A hole in the skin with the light behind it; x and height, wrapped round the turnip."""
        for grow, color, out_, emit in ((1.35, (0.10, 0.05, 0.03), 0.004, 0), (1.0, glow, 0.009, 1.0)):
            if not lit and emit:
                continue
            mx, mh = (sum(c[i] for c in corners) / len(corners) for i in (0, 1))
            bm = bmesh.new()
            points = []
            for (ax, ah), (bx, bh) in zip(corners, corners[1:] + corners[:1]):
                for i in range(4):
                    points.append((ax + (bx - ax) * i / 4, ah + (bh - ah) * i / 4))
            verts = []
            for px, ph in points:
                px, ph = mx + (px - mx) * grow, mh + (ph - mh) * grow
                r = 0.179 - max(0.0, -0.01 - ph) * 0.62 + out_
                verts.append(bm.verts.new((r * math.sin(px / 0.17), -r * math.cos(px / 0.17), ph)))
            hub = bm.verts.new((Vector([sum(v.co[i] for v in verts) / len(verts) for i in range(3)])))
            hub.co.y -= 0.012
            for a, b in zip(verts, verts[1:] + verts[:1]):
                bm.faces.new((a, b, hub))
            put(face, _finish(bm, "cut", mat(color, emit=emit), (0, 0, 0), (0, 0, 0), None, False))
    for side in (-1, 1):
        if shut:
            cut([(side * 0.028, 0.030), (side * 0.095, 0.036), (side * 0.095, 0.044), (side * 0.028, 0.038)], False)
        else:
            cut([(side * 0.026, 0.020), (side * 0.100, 0.022), (side * 0.080, 0.078)])
    cut([(-0.100, -0.030), (-0.060, -0.052), (-0.035, -0.035), (0.0, -0.058), (0.035, -0.035), (0.060, -0.052), (0.100, -0.030), (0.055, -0.092), (-0.055, -0.092)])


def diya(x, y, turn, s=1.0):
    clay = (0.46, 0.19, 0.09)
    root = empty((x, y, 0))
    root.rotation_euler = (0, 0, turn)
    put(root, loft([(0, 0, 0, 0.022 * s, 0.022 * s), (0.014 * s, 0.004, 0, 0.040 * s, 0.036 * s), (0.030 * s, 0.010 * s, 0, 0.054 * s, 0.042 * s)], clay, CLAYPOT, seg=18, dent=0.001),
        orb(0.036 * s, (0.006 * s, 0, 0.030 * s), (0.70, 0.40, 0.10), FOOD, (1, 0.85, 0.12)))
    c, s_ = math.cos(turn), math.sin(turn)
    flame(x + 0.040 * s * c, y + 0.040 * s * s_, 0.062 * s, 0.019 * s)


def diwali():
    """A flower of coloured powder on the floor, with two rings of clay lamps."""
    ground()
    colors = ((0.76, 0.10, 0.28), (0.84, 0.48, 0.05), (0.70, 0.66, 0.56), (0.05, 0.33, 0.40), (0.42, 0.10, 0.42))

    def petals(n, inner, outer, wide, color, phase, z):
        shapes = []
        for k in range(n):
            a = 2 * math.pi * (k + phase) / n
            u, v = Vector((math.cos(a), math.sin(a), 0)), Vector((-math.sin(a), math.cos(a), 0))
            last = None
            for i in range(11):
                t = i / 10
                half = v * wide * math.sin(math.pi * t ** 0.8) * 0.5 + v * 1e-4
                at = u * (inner + (outer - inner) * t) + Vector((0, 0, z))
                if last:
                    shapes.append((last[0] - last[1], last[0] + last[1], at + half, at - half))
                last = (at, half)
        quads(shapes, color, DULL)
    petals(12, 0.20, 0.43, 0.125, colors[3], 0.5, 0.003)
    petals(12, 0.22, 0.40, 0.085, colors[2], 0.5, 0.004)
    petals(12, 0.14, 0.36, 0.105, colors[0], 0.0, 0.005)
    petals(12, 0.17, 0.32, 0.055, colors[1], 0.0, 0.006)
    petals(8, 0.02, 0.19, 0.095, colors[4], 0.0, 0.007)
    petals(8, 0.04, 0.16, 0.050, colors[2], 0.0, 0.008)
    dress(cone(0.045, 0.045, 0.002, (0, 0, 0.008), colors[1]), DULL, colors[1])
    for k in range(12):
        a = 2 * math.pi * k / 12
        diya(0.50 * math.cos(a), 0.50 * math.sin(a), a)
    for k in range(4):
        a = 2 * math.pi * (k + 0.5) / 4
        diya(0.12 * math.cos(a), 0.12 * math.sin(a), a, 0.85)


def hanukkah(step):
    """A plate of jam doughnuts and a wooden top, which spins when somebody comes."""
    ground()
    x, y = -0.13, 0.08
    z = dish(x, y, 0, 0.225, (0.10, 0.22, 0.46), (0.66, 0.66, 0.62))
    dough = (0.60, 0.32, 0.11)
    places = [(0.125 * math.cos(k * 1.047), 0.125 * math.sin(k * 1.047), 0.034) for k in range(6)]
    places += [(0, 0, 0.034), (0.055, 0.035, 0.100), (-0.055, 0.03, 0.100), (0.0, -0.062, 0.100)]
    for k, (dx, dy, dz) in enumerate(places):
        orb(0.060, (x + dx, y + dy, z + dz), hue(random.Random(k), dough, 0.92, 1.12), FOOD, (1, 1, 0.68), seed=k)
        dress(ring((x + dx, y + dy, z + dz), 0.058, 0.005, (0.76, 0.52, 0.27), rot=(0, 0, 0)), FOOD, (0.78, 0.55, 0.30))
        orb(0.048, (x + dx, y + dy, z + dz + 0.016), (0.80, 0.77, 0.72), DULL, (1, 1, 0.58), seed=k, lumps=0.01)
        orb(0.017, (x + dx, y + dy, z + dz + 0.043), (0.58, 0.03, 0.04), FOOD, (1, 1, 0.7))
    top = empty((0.24, -0.16, 0))
    top.rotation_euler = (0.10, 0.12, 0)
    spin = empty((0, 0, 0), top)
    spin.rotation_euler = (0, 0, 0.5 + step * math.pi / 4)
    s, wood = 0.064, (0.50, 0.31, 0.14)
    put(spin, dress(cone(0.004, s * 1.30, 0.075, (0, 0, 0), wood, seg=4, rot=(0, 0, math.pi / 4)), PAINT, wood),
        slab((s * 1.9, s * 1.9, 0.115), (0, 0, 0.130), wood, PAINT, r=0.010, chip=0.0),
        dress(rod((0, 0, 0.185), (0, 0, 0.285), 0.017, wood, seg=12), PAINT, wood))
    # Each side has a painted square, two of each colour: no letters.
    for k in range(4):
        a = k * math.pi / 2
        o = slab((s * 1.35, 0.008, 0.080), (s * math.sin(a), -s * math.cos(a), 0.130), ((0.05, 0.20, 0.52), (0.74, 0.70, 0.60))[k % 2], PAINT, r=0.004, chip=0.0, rot=(0, 0, a))
        put(spin, o)


def christmas():
    """A fir that leans, with a few baubles, and one present."""
    ground()
    rng = random.Random(7)
    dress(cone(0.095, 0.115, 0.12, (-0.05, 0.05, 0), RED), CLAYPOT, (0.40, 0.17, 0.09))
    bend = lambda z: Vector((-0.05 + 0.02 * math.sin(z * 5) + 0.42 * max(0.0, z - 0.40) ** 1.3, 0.05 + 0.24 * z * z, z))
    trunk([bend(0.08), bend(0.3), bend(0.6), bend(0.9)], 0.028)
    groups = [[] for _ in PINE]
    greens = [tuple(c * 1.5 for c in tone) for tone in PINE]
    for tier in range(5):
        z, r = 0.19 + 0.150 * tier, 0.285 - 0.051 * tier
        at = bend(z)
        dress(cone(r * 0.80, r * 0.15, 0.17, at, greens[0], seg=18), LEAF, greens[0])
        for _ in range(int(620 * r) + 50):
            a, t = rng.uniform(0, 6.3), rng.random() ** 0.7
            # Thin and gappy on one side: nobody else wanted it.
            d = r * (0.25 + 0.80 * t) * (1 + 0.13 * math.sin(a * 5 + tier)) * (0.80 if 0.2 < a < 1.3 and tier == 2 else 1)
            p = at + Vector((d * math.cos(a), d * math.sin(a), 0.165 * (1 - t) - 0.015))
            way_ = Vector((math.cos(a), math.sin(a), -0.55)).normalized()
            side = way_.cross(Vector((0, 0, 1))).normalized() * 0.013
            tone = 0.40 + 0.30 * -math.cos(a) + 0.35 * (t - 0.5) + rng.uniform(-0.2, 0.2)
            groups[min(3, max(0, int(tone * 4)))].append((p - way_ * 0.03, p - side, p + way_ * 0.045, p + side))
        for k in range(5 - tier // 2):
            a = -math.pi / 4 + (k - 2) * 0.62 + tier * 0.4
            color = (RED, GOLD_, (0.50, 0.52, 0.55))[(k + tier) % 3]
            orb(0.024, at + Vector((r * 1.02 * math.cos(a), r * 1.02 * math.sin(a), 0.004)), color, PAINT)
    for shapes, color in zip(groups, greens):
        quads(shapes, color, LEAF)
    # Its top droops under one bauble too many.
    tip = bend(0.79) + Vector((0, 0, 0.13))
    end = tip + Vector((0.11, 0.05, 0.05))
    dress(rod(tip, end, 0.014, greens[1], r2=0.006), LEAF, greens[1])
    rod(end, end - Vector((0, 0, 0.05)), 0.003, GROUT, seg=5)
    orb(0.038, end - Vector((0, 0, 0.085)), RED, PAINT)
    gift(0.24, -0.17, 0, (0.18, 0.18, 0.15), (0.55, 0.05, 0.05), (0.72, 0.68, 0.58), 0.35)


# Pages by manifest entry: the frames of each occasion.
OCCASIONS = {
    "newyear": [("newyear", newyear), ("rocket", rocket)],
    "lunarnewyear": [("lunarnewyear", lunarnewyear)],
    "valentine": [("valentinex", lambda: valentine("x")), ("valentiney", lambda: valentine("y"))],
    "carnival": [("carnival", carnival)],
    "holi": [("holi", holi)],
    "ramadan": [("ramadan", ramadan)],
    "passover": [("passover", passover)],
    "easter": [("easter", easter)],
    "vesak": [("vesak", vesak)],
    "eidaladha": [("eidaladha", eidaladha)],
    "pride": [("pridex", lambda: pride("x")), ("pridey", lambda: pride("y"))],
    "midautumn": [("midautumn", midautumn)],
    "roshhashanah": [("roshhashanah", roshhashanah)],
    "harvest": [("harvest", harvest)],
    "halloween": [("halloween0", lambda: halloween(False)), ("halloween1", lambda: halloween(True))],
    "diwali": [("diwali", diwali)],
    "hanukkah": [(f"hanukkah{i}", lambda i=i: hanukkah(i)) for i in range(4)],
    "christmas": [("christmas", christmas)],
}


def render_entry(entry, out, only):
    pictures(OCCASIONS[entry["id"].removeprefix("fest-")], out, only, 96)
