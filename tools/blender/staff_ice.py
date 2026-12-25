"""The Hog's things (docs/specs/story.md), in the frozen wood, dark iron and snow of the winter fair:
the scoreboard, the flag and the line of the old race, and the first prize he never had. Yellow silk
marks what belongs together. Done, they are free of snow and their metal is bright."""

SILK, SILK_EDGE = (0.84, 0.49, 0.04), (0.88, 0.78, 0.56)
FAIR_BLUE, FAIR_WHITE, CHALK = (0.045, 0.13, 0.40), (0.74, 0.78, 0.84), (0.80, 0.80, 0.76)
SATIN = tinted("satin", 40, None, 0.90, 1.12, 1.3, 0.45, 0.35, 0.4, (1.0, 0.97, 0.85))
HEAP = (0.50, 0.57, 0.68)  # as the drifts (landmarks.py): pale fiends must stand out


def heap(x, y, r, high, seed, wide=1.15):
    return grounded(orb(r, (x, y, 0), HEAP, SNOW, (wide, 1.0, high / r), seed, 0.05))


def numeral(k, at, size, color, thick=0.02):
    """A 1 or a 2 of slats, facing -y."""
    x, y, z = at
    strokes = {1: [((-0.16, 0.30), (0.04, 0.48)), ((0.04, 0.50), (0.04, -0.46)), ((-0.18, -0.46), (0.26, -0.46))],
               2: [((-0.24, 0.26), (-0.10, 0.45)), ((-0.12, 0.46), (0.12, 0.46)), ((0.12, 0.45), (0.24, 0.24)), ((0.24, 0.26), (-0.24, -0.44)), ((-0.26, -0.46), (0.28, -0.46))]}[k]
    for (a, b), (c, d) in strokes:
        dress(rod((x + a * size, y, z + b * size), (x + c * size, y, z + d * size), 0.085 * size, color, seg=8), DULL, color).scale = (1, thick / 0.02, 1)


def spade(at, tip, done):
    """A snow shovel from its blade to its grip."""
    a, b = Vector(at), Vector(tip)
    dress(rod(a, b, 0.018, OAK, seg=10), WOOD_MAT, OAK)
    way = (b - a).normalized()
    blade = brass(box((0.19, 0.022, 0.22), a - way * 0.07, DULL_BRASS, bevel=0.008), done)
    blade.rotation_euler = way.to_track_quat("Z", "Y").to_euler()
    grounded(blade)
    dress(rod(b - Vector((0.06, 0, 0)), b + Vector((0.06, 0, 0)), 0.018, OLD_OAK, seg=8), WOOD_MAT, OLD_OAK)


# ---------------------------------------------------------------- floor 7: the scoreboard
def scoreboard(done):
    """First the goose, second the Hog, and a stroke for each year; or a corner of it that looks out of the snow."""
    foot(0.74, [(0.54, -0.18), (-0.56, -0.10)], 31)
    half, high = 0.44, 1.02
    root = empty((0, 0.05, 0) if done else (0.02, 0.06, -0.34))
    root.rotation_euler = (0, 0, 0) if done else (0.10, -0.13, 0)
    start = len(objs)
    stand(half, high, 800, done, 0.09)
    for k in range(5):
        timber((2 * half - 0.07, 0.035, 0.132), (0, 0.012, 0.335 + 0.137 * k), 830 + k, tuple(0.60 * c for c in (0.20, 0.17, 0.19)))
    if done:
        y = -0.018
        numeral(1, (-0.31, y, 0.80), 0.20, BRIGHT_BRASS)
        numeral(2, (-0.31, y, 0.53), 0.20, CHALK)
        # The goose, and she knows it.
        for r, at, scale in ((0.070, (0.00, 0.765), (1.45, 0.25, 0.85)), (0.034, (0.125, 0.895), (1.15, 0.4, 0.95)), (0.045, (-0.095, 0.80), (1.1, 0.3, 0.5))):
            orb(r, (at[0], y, at[1]), CHALK, DULL, scale)
        dress(rod((0.065, y, 0.78), (0.115, y, 0.885), 0.020, CHALK, seg=8), DULL, CHALK)
        dress(rod((0.150, y - 0.004, 0.893), (0.205, y - 0.004, 0.885), 0.016, SILK, seg=8, r2=0.004), DULL, SILK)
        # The Hog, twice as large, on the line below.
        for r, at, scale in ((0.082, (-0.01, 0.525), (1.55, 0.25, 0.85)), (0.052, (0.125, 0.520), (1.1, 0.4, 0.95)), (0.024, (0.185, 0.505), (1.0, 0.5, 0.9)), (0.024, (0.105, 0.580), (0.7, 0.4, 1.1))):
            orb(r, (at[0], y, at[1]), CHALK, DULL, scale)
        for x in (-0.085, -0.045, 0.045, 0.080):
            dress(rod((x, y, 0.49), (x, y, 0.435), 0.013, CHALK, seg=6), DULL, CHALK)
        for i in range(11):  # eleven years
            x = -0.32 + 0.050 * i + 0.022 * (i // 5)
            box((0.010, 0.010, 0.075), (x, y, 0.335), CHALK, rot=(0, 0.10 * math.sin(3 * i), 0))
        rag((0.36, -0.04, 0.99), INDIGO, 8, 0.20)
    else:
        numeral(1, (-0.31, -0.018, 0.80), 0.20, tuple(0.6 * c for c in CHALK))
        rag((0.30, -0.06, 1.06), INDIGO, 8, 0.16)
    for o in objs[start:]:
        if o.parent is None and o is not root:
            o.parent = root
    if not done:
        for o in objs[start:]:
            if o.data:
                grounded(o)
    if done:
        for x, y, r, h in ((0.56, 0.12, 0.17, 0.20), (-0.56, 0.06, 0.16, 0.15), (-0.24, -0.34, 0.12, 0.07), (0.34, -0.36, 0.11, 0.06)):
            heap(x, y, r, h, int(100 * r))
        spade((0.60, -0.10, 0.12), (0.52, 0.02, 0.86), True)
        snow_at(-0.10, 0.05, 0.075, 3, high + 0.09)
        snow_at(0.16, 0.05, 0.055, 4, high + 0.09)
        return
    for x, y, r, h in ((0.0, -0.12, 0.40, 0.46), (-0.34, 0.0, 0.29, 0.52), (0.34, -0.04, 0.27, 0.34), (0.02, 0.26, 0.38, 0.50), (-0.18, -0.36, 0.22, 0.20), (0.26, -0.34, 0.20, 0.15)):
        heap(x, y, r, h, int(100 * r + 10 * x))
    snow_at(-0.24, -0.045, 0.10, 5, 0.735)
    snow_at(0.04, -0.045, 0.08, 6, 0.70)
    spade((0.46, -0.30, 0.17), (0.56, -0.38, 0.86), False)


# ---------------------------------------------------------------- floor 8: the old race
def checker(u, v, n, m):
    return FAIR_BLUE if (int(min(u, 0.999) * n) + int(min(v, 0.999) * m)) % 2 else FAIR_WHITE


def start_flag(done):
    """The starter's flag in its foot: rolled up and snowed on, or let fly."""
    foot(0.62, [(0.36, -0.26), (-0.40, -0.20), (-0.05, 0.36)], 32)
    for k in range(2):  # a cross to stand in, with a stone on each arm
        timber((0.72, 0.10, 0.07), (0, 0, 0.035 + 0.05 * k), 850 + k, OLD_OAK, (0, 0, math.pi / 2 * k))
    for k in range(4):
        a = math.pi / 2 * k
        block((0.13, 0.13, 0.10), (0.27 * math.cos(a), 0.27 * math.sin(a), 0.15), hue(random.Random(k), LOOK.stone, 0.9, 1.3), 855 + k, r=0.025, chip=0.02, rot=(0, 0, a + 0.3))
    top = 1.42
    dress(rod((0, 0, 0.06), (0, 0, top), 0.030, OAK, seg=12, r2=0.024), WOOD_MAT, OAK)
    brass(ring((0, 0, 0.16), 0.045, 0.020, DULL_BRASS, rot=(0, 0, 0)), done)
    brass(orb(0.050, (0, 0, top + 0.03), DULL_BRASS, FORGED), done)
    if done:
        way = Vector((0.86, 0.50, 0)).normalized()
        out = Vector((way.y, -way.x, 0))

        def cloth(u, v):
            wave = 0.060 * math.sin(2 * math.pi * 1.25 * u + 0.6 + 0.8 * v) * u**0.6
            p = way * (0.03 + 0.66 * u) + out * wave
            return (p.x, p.y, top - 0.03 - 0.47 * v - 0.05 * u + 0.02 * math.sin(5 * u))
        sheet(cloth, 48, 32, lambda u, v: checker(u, v, 6, 4), SATIN, 0.010, still=True)
        rag((0.0, -0.030, top - 0.60), INDIGO, 9, 0.22)
        snow_at(0.27, -0.02, 0.06, 5, 0.19)
        return

    def furled(u, v):
        a = 2 * math.pi * u
        r = (0.040 + 0.058 * math.sin(math.pi * min(1, 0.18 + 0.82 * v)) ** 0.7) * (1 + 0.16 * math.cos(5 * a + 7 * v))
        return (r * math.cos(a) + 0.018 * v, r * math.sin(a) - 0.012, top - 0.06 - 0.66 * v)
    sheet(furled, 60, 40, lambda u, v: checker((u + 0.55 * v) % 1.0, v, 6, 8), SATIN, 0.010, closed=True, still=True)
    for z in (top - 0.26, top - 0.52):
        dress(ring((0.008, -0.010, z), 0.102, 0.018, INDIGO, rot=(0.1, 0, 0)), FIBRE, INDIGO)
    rag((0.01, -0.115, top - 0.27), INDIGO, 9, 0.20)
    snow_at(0, 0, 0.075, 2, top + 0.055)
    for x, y, r, h in ((0.28, 0.0, 0.17, 0.25), (0.0, -0.28, 0.17, 0.25), (-0.28, 0.0, 0.17, 0.25), (-0.18, -0.24, 0.12, 0.08)):
        heap(x, y, r, h + 0.03, int(100 * r + 9 * x))
    for k in range(3):
        icicle((0.02 * k - 0.02, -0.03, top - 0.72), (0.02 * k - 0.02, -0.03, top - 0.80 - 0.03 * k), 0.010, glow=0.1)


def start_line(done):
    """Two posts with a tape between them over a board in the snow; done, the tape has been run through."""
    foot(0.74, [(0.10, -0.30)], 33)
    # Across the way of the race, which goes along x: the tape runs along y.
    half, high = 0.44, 0.70
    for side in (-1, 1):
        y = side * half
        timber((0.30, 0.10, 0.06), (0, y, 0.03), 870 + side, OLD_OAK)
        timber((0.085, 0.085, high), (0, y, 0.05 + high / 2), 873 + side)
        brass(box((0.105, 0.105, 0.035), (0, y, high - 0.04), DULL_BRASS, bevel=0.006), done)
        brass(orb(0.055, (0, y, high + 0.09), DULL_BRASS, FORGED), done)
        if not done:
            snow_at(0, y, 0.070, 8 + side, high + 0.12)
    for k in range(8):  # the line itself: painted boards
        color = FAIR_WHITE if k % 2 else FAIR_BLUE
        block((0.17, 0.098, 0.022), (0, -0.35 + 0.10 * k, 0.012), color, 880 + k, r=0.006, material=DULL)
    wide = 0.105
    if not done:
        def tape(u, v):
            y = -half + 2 * half * v
            return (-0.05 - 0.01 * math.sin(5 * v), y, high - 0.10 - 0.045 * 4 * v * (1 - v) + wide * (0.5 - u))
        sheet(tape, 6, 40, lambda u, v: SILK if 0.16 < u < 0.84 else SILK_EDGE, SATIN, 0.008, still=True)
        for side in (-1, 1):
            rag((-0.055, side * half, high - 0.10), INDIGO, 10 + side, 0.15)
        for x, y, r, h in ((0.04, -0.20, 0.11, 0.06), (-0.10, 0.28, 0.13, 0.10), (0.15, 0.12, 0.11, 0.07), (0.05, 0.50, 0.12, 0.12), (0.02, -0.52, 0.12, 0.11)):
            heap(x, y, r, h, int(100 * r + 9 * y))
        return
    for side in (-1, 1):  # torn in the middle
        def end(u, v, side=side):
            y = side * (half - 0.02 - 0.30 * ease(v))
            turn = ease(min(1, 3 * v))  # upright at the post, seen from its flat side where it hangs and lies
            across = wide * (0.5 - u)
            return (-0.05 + 0.25 * v**1.6 + across * turn * 0.85, y + 0.02 * math.sin(6 * v) + across * turn * 0.5,
                    max(0.030, (high - 0.10) * (1 - ease(min(1, 1.25 * v)))) + across * (1 - turn))
        sheet(end, 6, 30, lambda u, v: SILK if 0.16 < u < 0.84 else SILK_EDGE, SATIN, 0.008, still=True)
    for k, (x, y) in enumerate(((0.26, -0.12), (0.34, 0.13), (-0.26, 0.08), (-0.34, -0.14))):
        hoof(x, y, k)
    for y in (-0.55, 0.55):
        heap(0.06, y, 0.11, 0.09, int(50 + 20 * y))


def hoof(x, y, seed):
    """Two toes pressed into the snow."""
    for side in (-1, 1):
        orb(0.030, (x, y + 0.026 * side, 0.004), (0.055, 0.075, 0.13), DULL, (1.5, 0.72, 0.16), seed)


def track():
    """The lane of the race: a yellow rope along it and prints that went this way more than once."""
    strand(FAIR_WHITE, 0.020, True, 0.045, 5)
    for k, (x, y) in enumerate(((-0.34, 0.20), (-0.10, -0.19), (0.13, 0.21), (0.37, -0.20))):
        hoof(x, y, k)


# ---------------------------------------------------------------- floor 9: the first prize
def podium(done):
    timber((0.62, 0.42, 0.05), (0, 0.06, 0.315), 900)
    for side in (-1, 1):
        for k in range(2):
            timber((0.58, 0.035, 0.135), (0, 0.06 + side * 0.18, 0.075 + 0.14 * k), 903 + k + side, tuple(0.8 * c for c in OAK))
            timber((0.035, 0.34, 0.135), (side * 0.28, 0.06, 0.075 + 0.14 * k), 909 + k + side, tuple(0.8 * c for c in OAK))
    for x in (-1, 1):
        brass(box((0.05, 0.05, 0.05), (x * 0.285, -0.13, 0.30), DULL_BRASS, bevel=0.008), done)
    numeral(1, (0, -0.145, 0.165), 0.24, BRIGHT_BRASS if done else tuple(0.55 * c for c in CHALK))


def tail(points, wide, seed):
    line = curve(points, 30)

    def cloth(u, v):
        i = min(int(v * 30), 30)
        p = line[i]
        return (p.x + (u - 0.5) * wide, p.y - 0.012 * math.sin(7 * v + 3 * u), p.z)
    sheet(cloth, 8, 30, lambda u, v: SILK if 0.14 < u < 0.86 else SILK_EDGE, SATIN, 0.008, still=True, seed=seed, gone=lambda u, v: v > 1 - 0.09 * (1 - abs(2 * u - 1)))


def prize(done):
    """On the winner's step: a bare hoop with the ribbon hanging from it, or the largest bow there is."""
    foot(0.72, [(0.44, -0.26), (-0.46, -0.20), (0.05, 0.42)], 34)
    podium(done)
    dress(rod((0, 0.10, 0.33), (0, 0.10, 0.98), 0.026, OLD_OAK, seg=10), WOOD_MAT, OLD_OAK)
    y, z = 0.02, 0.88
    if not done:
        dress(ring((0, y + 0.03, z), 0.20, 0.022, OAK), WOOD_MAT, OAK)
        for x in (-0.055, 0.055):  # laths across it
            dress(rod((x, y + 0.03, z - 0.18), (x, y + 0.03, z + 0.18), 0.010, OLD_OAK, seg=6), WOOD_MAT, OLD_OAK)
        # The ribbon, laid over the hoop once, down over the step and away.
        tail([(-0.10, y - 0.02, z + 0.20), (-0.11, y - 0.05, z - 0.06), (-0.06, y - 0.08, 0.52), (-0.10, y - 0.09, 0.40)], 0.105, 3)
        strip([(0.10, y + 0.02, z + 0.21), (0.13, y - 0.05, z - 0.10), (0.16, y - 0.13, 0.48), (0.20, -0.21, 0.30), (0.30, -0.20, 0.07), (0.44, -0.05, 0.022), (0.56, 0, 0.018)], 0.105)
        snow_at(-0.16, 0.12, 0.09, 4, 0.33)
        snow_at(0.02, y + 0.03, 0.045, 7, z + 0.215)
        return
    n = 22
    for ring_, (r, wide, color) in enumerate(((0.285, 0.090, SILK), (0.200, 0.075, FAIR_WHITE))):  # pleats, twice round
        def cloth(u, v, r=r, ring_=ring_):
            a = 2 * math.pi * u
            fold = math.cos(n * a + ring_ * math.pi)
            d = r * (0.42 + 0.58 * v)
            return (d * math.cos(a), y - 0.03 - 0.035 * ring_ - 0.022 * fold * (0.3 + 0.7 * v) + 0.03 * v, z + d * math.sin(a))
        sheet(cloth, n * 8, 8, lambda u, v, color=color: SILK_EDGE if v > 0.86 else color, SATIN, 0.007, closed=True, still=True, seed=ring_)
    brass(cone(0.120, 0.108, 0.028, (0, y - 0.065, z), BRIGHT_BRASS, seg=36, rot=(math.pi / 2, 0, 0)), True)
    numeral(1, (0, y - 0.100, z), 0.16, (0.13, 0.07, 0.02))
    for x, lean in ((-0.09, -0.12), (0.09, 0.12)):
        tail([(x, y - 0.03, z - 0.20), (x + 0.5 * lean, y - 0.06, z - 0.36), (x + 0.8 * lean, y - 0.09, z - 0.48), (x + lean, y - 0.13, 0.352)], 0.125, 5)


def strip(points, wide):
    """Ribbon along a line: across it is along y where it lies, along x where it hangs."""
    line = curve(points, 60)
    frames = []
    for i, p in enumerate(line):
        way = (line[min(i + 1, 60)] - line[max(i - 1, 0)]).normalized()
        flat = Vector((0, 1, 0)) if abs(way.x) > 0.75 else Vector((1, 0, 0))
        frames.append(flat)
    smooth = [sum((frames[min(max(i + d, 0), 60)] for d in range(-7, 8)), Vector()).normalized() for i in range(61)]

    def cloth(u, v):
        i = min(int(round(v * 60)), 60)
        return line[i] + smooth[i] * ((u - 0.5) * wide)
    sheet(cloth, 8, 60, lambda u, v: SILK if 0.14 < u < 0.86 else SILK_EDGE, SATIN, 0.007, still=True)


def spool(done):
    """The ribbon on its reel, and later the empty reel."""
    foot(0.68, [(0.42, -0.24), (-0.44, -0.20), (0.0, 0.30)], 35)
    y, z, r = 0.0, 0.42, 0.29
    for side in (-1, 1):  # a trestle on each side
        for lean in (-1, 1):
            timber((0.075, 0.06, 0.52), (0.16 * lean, 0.25 * side, 0.235), 930 + side + 3 * lean, OAK, (0, 0.52 * -lean, 0))
        timber((0.46, 0.05, 0.05), (0, 0.25 * side, 0.12), 940 + side, OLD_OAK)
        dress(cone(r, r, 0.030, (0, y + 0.135 * side + 0.015, z), OAK, seg=40, rot=(math.pi / 2, 0, 0)), WOOD_MAT, OAK)
        dress(ring((0, y + 0.150 * side, z), r - 0.02, 0.018, OLD_OAK), WOOD_MAT, OLD_OAK)
        for k in range(8):
            a = math.pi / 4 * k
            brass(orb(0.016, (0.70 * r * math.cos(a), y + 0.158 * side, z + 0.70 * r * math.sin(a)), DULL_BRASS, FORGED), done)
    dress(rod((0, -0.34, z), (0, 0.34, z), 0.030, OLD_OAK, seg=12), WOOD_MAT, OLD_OAK)
    for side in (-1, 1):
        brass(orb(0.045, (0, 0.345 * side, z), DULL_BRASS, FORGED), done)
    core = 0.075 if done else 0.235
    winding = sheet(lambda u, v: ((core + 0.004 * math.sin(40 * v)) * math.cos(2 * math.pi * u), -0.115 + 0.23 * v, z + (core + 0.004 * math.sin(40 * v)) * math.sin(2 * math.pi * u)),
                    48, 24, (lambda u, v: tuple(0.75 * c for c in OAK)) if done else (lambda u, v: SILK if 0.10 < (v * 2) % 1 < 0.90 else SILK_EDGE), SATIN if not done else None, 0.010, closed=True, still=True)
    if done:
        strip([(0.0, 0, z + 0.080), (-0.085, 0, z), (-0.10, 0, z - 0.10), (-0.13, 0, z - 0.21)], 0.100)
        return
    strip([(0.0, 0, z + core + 0.008), (-0.17, 0, z + 0.165), (-core - 0.010, 0, z), (-0.27, 0, 0.16), (-0.36, 0, 0.05), (-0.46, 0, 0.022), (-0.56, 0, 0.018)], 0.105)
    snow_at(0.06, 0.16, 0.055, 3, z + r - 0.01)
    snow_at(-0.10, -0.14, 0.045, 4, z + r - 0.03)


def ribbon_strip():
    ground()
    sheet(lambda u, v: (-0.52 + 1.04 * v, (u - 0.5) * 0.105 + 0.05 * math.sin(2 * math.pi * (1.04 * v - 0.02)), 0.014 + 0.012 * (1 + math.sin(4 * math.pi * v)) * (1 if 0.1 < v < 0.9 else 0.5)),
          8, 60, lambda u, v: SILK if 0.14 < u < 0.86 else SILK_EDGE, SATIN, 0.007, still=True)
