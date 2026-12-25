"""What the Lantern King left on his way down (docs/specs/story.md): three of the town's street lamps, each
with a page of his diary tied to it, weathered as the place they stand in; the ladder for the one in the
garden; and his own desk with a card on it, blank or signed by everybody. His cloth is midnight blue
with gold. A lamp that has been lit burns and its page hangs open."""

NIGHT, GOLD_ = (0.050, 0.075, 0.27), (0.80, 0.52, 0.14)
IRON_OLD, IRON_CLEAN = (0.075, 0.070, 0.072), (0.17, 0.15, 0.13)
LAMP_FLAME, DEAD_GLASS = (1.0, 0.62, 0.20), (0.085, 0.10, 0.12)
# As ten different hands would sign it.
INKS = ((0.05, 0.16, 0.55), (0.02, 0.36, 0.33), (0.42, 0.08, 0.40), (0.62, 0.30, 0.02), (0.08, 0.32, 0.08), (0.22, 0.10, 0.52),
        (0.05, 0.36, 0.60), (0.36, 0.20, 0.06), (0.52, 0.10, 0.26), (0.06, 0.06, 0.08))


def diary(at, lit, wide=0.24, high=0.32):
    """A page tied to the post: rolled up, or open with some lines on it. It faces the camera."""
    x, y, z = at
    toward = Vector((SQ2 / 2, -SQ2 / 2, 0))
    base = Vector(at)
    if lit:
        page = sheet(lambda u, v: base + RIGHT * ((u - 0.5) * wide) + toward * (0.012 * math.sin(math.pi * u) + 0.03 * v * v) + UPWARD * (0.5 * high - v * high), 10, 14, lambda u, v: PAPER, PARCHMENT, 0.008, still=True)
        dress(page, PARCHMENT, PAPER)
        for k in range(6):
            long = (0.17, 0.19, 0.15, 0.18, 0.16, 0.08)[k]
            at_ = base + toward * (0.022 + 0.03 * (0.2 + 0.13 * k) ** 2) + UPWARD * (0.5 * high - 0.065 - 0.041 * k) - RIGHT * (0.5 * (0.19 - long))
            box((long, 0.006, 0.013), at_, INK, rot=(0, 0, math.pi / 4))
    else:
        a, b = (base + RIGHT * (k * 0.5 * wide) + toward * 0.045 for k in (-1, 1))
        dress(rod(a, b, 0.042, PAPER, seg=16), PARCHMENT, tuple(0.92 * c for c in PAPER))
        for p, q in ((a, a - RIGHT * 0.004), (b, b + RIGHT * 0.004)):
            dress(rod(p, q, 0.024, INK, seg=12), PARCHMENT, tuple(0.45 * c for c in PAPER))
    knot = base + UPWARD * (0.5 * high + 0.01 if lit else 0) + toward * (0.03 if lit else 0.088)
    dress(orb(0.030, knot, NIGHT, FIBRE), FIBRE, NIGHT)
    for k in (-1, 1):  # a bow: a loop and a short end on each side
        loop = [knot + RIGHT * (k * 0.075 * math.sin(math.pi * t / 8)) + UPWARD * (0.034 * math.sin(2 * math.pi * t / 8)) + toward * 0.012 for t in range(9)]
        pipe(curve(loop, 24), 0.013, NIGHT, FIBRE, seg=7)
        pipe(curve([knot + toward * 0.014, knot + RIGHT * (0.022 * k) - UPWARD * 0.035 + toward * 0.018, knot + RIGHT * (0.040 * k) - UPWARD * 0.075 + toward * 0.014], 12), 0.011, NIGHT, FIBRE, seg=7)


def street_lamp(lit, high=1.10, arm=0.0):
    """The town's lamp: a fluted iron post, two rings, a ladder bar and a lantern with six panes."""
    iron = IRON_CLEAN if lit else IRON_OLD
    metal = BRIGHT_BRASS if lit else DULL_BRASS
    loft([(0.0, 0, 0, 0.155, 0.155), (0.06, 0, 0, 0.150, 0.150), (0.09, 0, 0, 0.105, 0.105), (0.20, 0, 0, 0.072, 0.072), (0.24, 0, 0, 0.050, 0.050)], iron, FORGED, seg=16, dent=0.003, sub=0)
    dress(rod((0, 0, 0.20), (0, 0, high), 0.042, iron, seg=10, r2=0.030), FORGED, iron)
    for z in (0.25, high - 0.12):
        dress(ring((0, 0, z), 0.052, 0.020, metal, rot=(0, 0, 0)), FORGED, metal)
    # The bar that a ladder leans on.
    a, b = -RIGHT * 0.19 + UPWARD * (high - 0.06), RIGHT * 0.19 + UPWARD * (high - 0.06)
    dress(rod(a, b, 0.016, iron, seg=8), FORGED, iron)
    for p in (a, b):
        dress(orb(0.026, p, metal, FORGED), FORGED, metal)
    r = 0.145
    top = high + 2.2 * r
    lantern_cage((0, 0, top), r, iron, FORGED, LAMP_FLAME if lit else DEAD_GLASS, 2.6 if lit else 0.0, 6)
    for k in range(6):
        a = 2 * math.pi * (k + 0.5) / 6
        pane = box((0.008, 0.80 * r, 1.12 * r), (0.72 * r * math.cos(a), 0.72 * r * math.sin(a), top - 1.36 * r), LAMP_FLAME if lit else DEAD_GLASS, rot=(0, 0, a))
        if lit:
            pane.data.materials[0] = mat((1.0, 0.60, 0.19), emit=1.25)
        else:
            dress(pane, painted_glass(), DEAD_GLASS, k)
    return top


# ---------------------------------------------------------------- floor 1: his first lamp
def cellar_lamp(lit):
    foot(0.52, [(0.34, -0.16), (-0.36, -0.10), (0.02, 0.32), (-0.14, -0.34)], 41)
    rng = random.Random(41)
    for k in range(4):  # flags of the street it was dug out with
        a = math.pi / 2 * k + 0.4
        block((0.26, 0.22, 0.05), (0.20 * math.cos(a), 0.20 * math.sin(a), 0.015), hue(rng, LOOK.stone, 0.9, 1.3), 960 + k, r=0.015, chip=0.03, rot=(0, 0, a), crack=0.8)
    top = street_lamp(lit)
    diary((0.035, -0.035, 0.62), lit)
    if not lit:  # a web from the bar to the lantern
        for k in range(5):
            a = RIGHT * (0.05 + 0.028 * k) + UPWARD * 1.045
            b = RIGHT * 0.115 + UPWARD * (1.06 + 0.045 * k)
            pipe([a, a.lerp(b, 0.5) - UPWARD * 0.012, b], 0.0032, (0.42, 0.40, 0.38), FIBRE, seg=4)
    for x, y, h in ((0.17, -0.20, 0.05), (0.10, -0.27, 0.03)):  # ends of candles
        cone(0.026, 0.022, h, (x, y, 0.035), (0.62, 0.54, 0.38), seg=12)


# ---------------------------------------------------------------- floor 4: the garden lamp and its ladder
def garden_lamp(lit):
    foot(0.56, [(0.34, -0.20), (-0.38, -0.12), (0.06, 0.36), (-0.12, -0.38)], 42)
    rng = random.Random(42)
    for k in range(7):  # a round bed about it
        a = 2 * math.pi * k / 7
        block((0.17, 0.09, 0.10), (0.25 * math.cos(a), 0.25 * math.sin(a), 0.04), hue(rng, LOOK.stone, 0.85, 1.25), 970 + k, r=0.025, chip=0.02, moss=0.25, rot=(0, 0, a + math.pi / 2))
    top = street_lamp(lit)
    # A bean has climbed it.
    line = [(0.062 * math.cos(t), 0.062 * math.sin(t), 0.10 + 0.047 * t) for t in (0.35 * i for i in range(56 if not lit else 40))]
    pipe(line, 0.010, (0.10, 0.20, 0.06), LEAF, seg=6)
    for i, p in enumerate(line[4::3]):
        a = 0.35 * (4 + 3 * i) + 0.5
        orb(0.046, (p[0] + 0.050 * math.cos(a), p[1] + 0.050 * math.sin(a), p[2]), jit(rng, (0.09, 0.24, 0.08), 0.8, 1.4), LEAF, (1.2, 1.2, 0.45), i)
        if i % 3 == 1:
            orb(0.022, (p[0] + 0.095 * math.cos(a), p[1] + 0.095 * math.sin(a), p[2] + 0.02), (0.80, 0.72, 0.54), LEAF)
    if not lit:
        for k in range(5):  # moss on its roof
            a = 1.26 * k
            orb(0.040, (0.085 * math.cos(a), 0.085 * math.sin(a), top - 0.050), hue(rng, (0.10, 0.135, 0.035), 0.8, 1.4), DULL, (1.3, 1.3, 0.6), k, 0.02)
        rope(curve([(0.05, -0.03, 0.32), (0.22, -0.08, 0.12), (0.40, -0.02, 0.030), (0.56, 0, 0.024)], 24), 0.020, (0.30, 0.36, 0.13), FIBRE, 6)
    diary((0.05, -0.05, 0.62), lit)


def ladder(done):
    """A double ladder, open and with a line to the lamp; done, it is folded and tied up."""
    foot(0.62, [(0.38, -0.26), (-0.40, -0.22), (0.05, 0.34)], 43)
    high = 1.16
    spread = 0.10 if done else 0.30
    for back in (-1, 1):
        for side in (-1, 1):
            foot_, head = Vector((0.27 * side, spread * back, 0.0)), Vector((0.155 * side, 0.030 * back, high))
            dress(rod(foot_, head, 0.030, OAK, seg=8), WOOD_MAT, hue(random.Random(10 + side + 3 * back), OAK, 0.85, 1.2))
        for k in range(5 if back < 0 else 3):
            t = (0.16 + 0.17 * k) if back < 0 else (0.22 + 0.29 * k)
            w = mix(0.27, 0.155, t)
            y = mix(spread, 0.030, t) * back
            if back < 0:
                timber((2 * w + 0.04, 0.085, 0.028), (0, y, t * high), 980 + k)
            else:
                dress(rod((-w, y, t * high), (w, y, t * high), 0.016, OLD_OAK, seg=8), WOOD_MAT, OLD_OAK)
    timber((0.40, 0.17, 0.04), (0, 0, high + 0.01), 990, OLD_OAK)
    for side in (-1, 1):
        brass(box((0.035, 0.10, 0.07), (0.175 * side, 0, high - 0.05), DULL_BRASS, bevel=0.006), done)
    if done:
        for z in (0.40, 0.44):
            dress(ring((0, 0, z), 0.245, 0.016, (0.30, 0.36, 0.13), rot=(0, 0, 0), stretch=0.48), FIBRE, (0.30, 0.36, 0.13))
        rag((0.05, -0.135, 0.44), INDIGO, 5, 0.18)
    else:
        for side in (-1, 1):  # straps that keep it from sliding apart
            pipe(sag((0.215 * side, -0.165, 0.50), (0.215 * side, 0.165, 0.50), 0.36, 10), 0.008, HEMP, FIBRE, seg=5)
        rag((0.215, -0.20, 0.50), INDIGO, 5, 0.18)
        rope(curve([(-0.20, -0.18, 0.44), (-0.33, -0.16, 0.16), (-0.44, -0.05, 0.030), (-0.56, 0, 0.024)], 24), 0.020, (0.30, 0.36, 0.13), FIBRE, 6)
    settle(LOOK, random.Random(6), [(-0.27, 0.22), (0.30, -0.18)], 0.05)


# ---------------------------------------------------------------- floor 7: the lamp in the snow
def snow_lamp(lit):
    foot(0.62, [(0.40, -0.18), (-0.44, -0.12)], 44)
    top = street_lamp(lit)
    if lit:
        for k in range(9):  # it has melted a ring about itself
            a = 2 * math.pi * k / 9
            heap(0.40 * math.cos(a), 0.40 * math.sin(a), 0.15, 0.10 + 0.03 * (k % 3), 60 + k)
        diary((0.035, -0.035, 0.62), True)
        return
    for x, y, r, h in ((0.0, 0.03, 0.30, 0.74), (-0.22, 0.10, 0.27, 0.52), (0.20, 0.14, 0.26, 0.46), (-0.04, -0.24, 0.28, 0.36), (0.30, -0.14, 0.22, 0.24), (-0.36, -0.12, 0.20, 0.18), (0.02, 0.36, 0.26, 0.34)):
        heap(x, y, r, h, int(100 * r + 13 * x))
    snow_at(0, 0, 0.150, 9, top - 0.045)
    for side in (-1, 1):
        at = RIGHT * (0.13 * side) + UPWARD * 1.055
        snow_at(at.x, at.y, 0.045, 11 + side, at.z)
    for k in range(5):
        a = 1.1 * k - 1.9
        icicle((0.150 * math.cos(a), 0.150 * math.sin(a), top - 0.10), (0.150 * math.cos(a), 0.150 * math.sin(a), top - 0.17 - 0.025 * (k % 3)), 0.012, glow=0.12)
    diary((0.115, -0.115, 0.74), False)


# ---------------------------------------------------------------- floor 9: the card
def scribble(at, right, up, long, color, seed):
    """A name nobody could read."""
    rng = random.Random(seed)
    at = Vector(at)
    points = [at + right * (long * i / 9) + up * (rng.uniform(0.25, 1.0) * 0.040 * (-1) ** i * (1.4 if i == 0 else 1)) for i in range(10)]
    pipe(curve(points, 60), 0.0062, color, DULL, seg=6)
    if seed % 3 == 0:  # with a flourish
        pipe([at - up * 0.034 + right * (0.02 + long * t) for t in (0, 0.5, 0.95)], 0.0048, color, DULL, seg=5)


def card(done):
    """The watchman's desk. On it stands a card as large as a window: with an empty inside, or signed."""
    foot(0.82, [(0.60, -0.20), (-0.60, -0.16), (0.10, 0.44)], 45)
    wide, deep, high = 0.92, 0.50, 0.50
    for x in (-1, 1):
        for y in (-1, 1):
            timber((0.075, 0.075, high), (x * (wide / 2 - 0.07), y * (deep / 2 - 0.06), high / 2), 1000 + x + 3 * y, OLD_OAK)
        timber((0.05, deep - 0.12, 0.06), (x * (wide / 2 - 0.07), 0, 0.12), 1010 + x, OLD_OAK)
    for k in range(4):
        timber((wide, deep / 4 - 0.004, 0.045), (0, -deep / 2 + deep / 4 * (k + 0.5), high + 0.02), 1020 + k)
    for x in (-0.20, 0.20):  # two drawers
        timber((0.36, 0.03, 0.13), (x, -deep / 2 + 0.05, high - 0.075), 1030 + int(10 * x), tuple(0.85 * c for c in OAK))
        brass(orb(0.024, (x, -deep / 2 + 0.025, high - 0.075), DULL_BRASS, FORGED), done)
    top = high + 0.045
    # A runner of his cloth, with a gold edge.
    sheet(lambda u, v: (-0.17 + 0.34 * u, mix(0.22, -0.27, min(1, v / 0.66)), top + 0.006 if v < 0.66 else top + 0.006 - 0.62 * (v - 0.66)), 18, 30,
          lambda u, v: GOLD_ if u < 0.09 or u > 0.91 or v > 0.94 else NIGHT, None, 0.006, still=True)
    # The card: two leaves that stand open towards the viewer.
    fold = Vector((0.0, 0.17, top + 0.008))
    tall, broad = 0.60, 0.42
    white = (0.86, 0.80, 0.66)
    for side in (-1, 1):
        right = Vector((side * 0.955, -0.297, 0)).normalized()
        out = Vector((right.y * side, -right.x * side, 0))
        if out.y > 0:
            out = -out
        spot = lambda u, v, off=0.0: fold + right * (broad * u) + UPWARD * (tall * v) + out * off
        leaf_ = sheet(lambda u, v: spot(u, 1 - v), 10, 14, lambda u, v: white, PARCHMENT, 0.014, still=True)
        dress(leaf_, PARCHMENT, white)
        edge = [spot(0.05, 0.05, 0.010), spot(0.95, 0.05, 0.010), spot(0.95, 0.95, 0.010), spot(0.05, 0.95, 0.010)]
        for a, b in zip(edge, edge[1:] + edge[:1]):  # a gold border
            brass(rod(a, b, 0.0062, GOLD_, seg=6), True)
        across = right * side  # reads from left to right on both leaves
        if side < 0:  # a lantern, drawn by somebody who has seen one
            middle = spot(0.5, 0.56, 0.012)
            for a, b in (((-0.075, -0.12), (0.075, -0.12)), ((0.075, -0.12), (0.060, 0.07)), ((0.060, 0.07), (-0.060, 0.07)), ((-0.060, 0.07), (-0.075, -0.12)), ((-0.075, 0.07), (0.0, 0.13)), ((0.0, 0.13), (0.075, 0.07))):
                dress(rod(middle + across * a[0] + UPWARD * a[1], middle + across * b[0] + UPWARD * b[1], 0.0085, INK, seg=6), DULL, INK)
            o = egg(middle - UPWARD * 0.03, 0.034, (0.9, 0.35, 1.5))
            o.data.materials[0] = mat((1.0, 0.60, 0.12), emit=0.9 if done else 0.25)
            for k in range(5):  # rays
                a = math.pi * (0.15 + 0.175 * k)
                way = across * math.cos(a) + UPWARD * math.sin(a)
                brass(rod(middle + way * 0.155, middle + way * 0.19, 0.007, GOLD_, seg=6), True)
            if done:
                for k in range(2):
                    scribble(spot(0.86, 0.23 - 0.10 * k, 0.012), across, UPWARD, 0.27, INKS[8 + k], 70 + k)
        elif done:
            for k in range(8):
                u, v = 0.12 + 0.44 * (k % 2), 0.86 - 0.205 * (k // 2) - 0.045 * (k % 2)
                scribble(spot(u, v, 0.012), across, UPWARD, 0.155, INKS[k], 60 + k)
        else:  # lines that wait for names
            for k in range(4):
                box((0.30, 0.004, 0.006), spot(0.5, 0.80 - 0.19 * k, 0.010), (0.42, 0.36, 0.27), rot=(0, 0, math.atan2(across.y, across.x)))
    # Ink and a quill, a candle, and his cup.
    loft([(top, -0.33, -0.10, 0.052, 0.052), (top + 0.05, -0.33, -0.10, 0.048, 0.048), (top + 0.068, -0.33, -0.10, 0.028, 0.028)], (0.045, 0.06, 0.10), CARVED, seg=16)
    a, b = ((-0.33, -0.10, top + 0.06), (-0.40, -0.05, top + 0.37)) if not done else ((-0.12, -0.18, top + 0.020), (-0.36, -0.24, top + 0.030))
    pipe(curve([a, tuple((p + q) / 2 + 0.012 for p, q in zip(a, b)), b], 16), lambda t: 0.006 + 0.026 * math.sin(math.pi * max(0.0, (t - 0.25) / 0.75)) ** 0.8, (0.78, 0.80, 0.84), FIBRE, seg=8, flat=0.25)
    cone(0.062, 0.050, 0.014, (0.37, -0.12, top), BRIGHT_BRASS if done else DULL_BRASS, seg=20)
    cone(0.030, 0.027, 0.13, (0.37, -0.12, top + 0.012), (0.66, 0.58, 0.42), seg=14)
    if done:
        egg((0.37, -0.12, top + 0.185), 0.024, (0.8, 0.8, 1.9)).data.materials[0] = mat(FLAME, emit=2.4)
        seal = spot_seal = Vector((0.13, -0.19, top + 0.012))
        brass(cone(0.050, 0.044, 0.014, seal, BRIGHT_BRASS, seg=18), True)
    else:
        dress(rod((0.37, -0.12, top + 0.14), (0.372, -0.12, top + 0.165), 0.005, INK, seg=6), DULL, INK)
    for x, y, r in ((-0.52, 0.20, 0.12), (0.54, 0.16, 0.13), (0.50, -0.30, 0.09), (-0.44, -0.34, 0.08)):
        heap(x, y, r, 0.7 * r, int(100 * r + 9 * x))
