"""Mother Morel's things (docs/specs/story.md), in the mossy wood, clay and green copper of the town's
kitchen garden: a trough of salt and the sack it goes into, an onion as large as a barrel with the
winch that pulls it out, and a pot of soup with a table to taste it at. Ochre cloth marks what belongs
together. Done, the copper is polished and the plates are clean."""

SALT, SACKING = (0.80, 0.78, 0.72), (0.50, 0.37, 0.20)
ONION, ONION_PALE, LEEK = (0.62, 0.30, 0.06), (0.84, 0.70, 0.42), (0.13, 0.30, 0.08)
SKINNED = tinted("onion-skin", 60, (1, 1, 0.15), 0.85, 1.18, 1.3, 0.5, 0.28, 0.45, (1.0, 0.95, 0.80))
SACK = painted("sacking", 80, None, 0.82, 1.14, 1.4, 0.45, 0.0, 0.3, (1.0, 0.95, 0.85))
CLODS = painted("clods", 26, None, 0.7, 1.25, 1.3, 0.75, 0.0, 0.25, (0.9, 0.8, 0.7))
SOUP = (0.52, 0.40, 0.08)
GRAINS = painted("grains", 90, None, 0.86, 1.10, 1.2, 0.7, 0.15, 0.25, (0.95, 0.97, 1.0))


def greenery(rng, places):
    """Small moss cushions and grass where wood meets earth."""
    settle(LOOK, rng, places, 0.05)


# ---------------------------------------------------------------- floor 4: the salt sack
def salt(done):
    foot(0.70, [(0.50, 0.20), (-0.50, -0.14), (-0.10, 0.44)], 21)
    rng = random.Random(4)
    # The trough: her salt, for ten.
    x, y, wide, deep, high = -0.10, 0.14, 0.78, 0.40, 0.34
    for side in (-1, 1):
        for k in range(2):
            timber((wide, 0.045, 0.155), (x, y + side * deep / 2, 0.10 + 0.16 * k), 600 + k + side)
            timber((0.045, deep - 0.03, 0.155), (x + side * (wide / 2 - 0.05), y, 0.10 + 0.16 * k), 610 + k + side)
        for end in (-1, 1):
            timber((0.075, 0.075, high + 0.07), (x + end * (wide / 2 - 0.03), y + side * (deep / 2 + 0.01), (high + 0.07) / 2), 620 + side + 3 * end, OLD_OAK)
            brass(box((0.085, 0.085, 0.03), (x + end * (wide / 2 - 0.03), y + side * (deep / 2 + 0.01), high), DULL_BRASS, bevel=0.006), done)
    box((wide - 0.08, deep - 0.04, 0.05), (x, y, 0.05), (0.05, 0.04, 0.02))
    top = 0.14 if done else 0.33
    heap = orb(0.30, (x, y, top - 0.02), SALT, GRAINS, (1.16, 0.58, 0.16 if done else 0.62), 5, 0.05)
    for k in range(5):
        orb(rng.uniform(0.09, 0.14), (x + rng.uniform(-0.24, 0.24), y + rng.uniform(-0.07, 0.07), top), SALT, GRAINS, (1.2, 0.9, 0.5), k, 0.04)
    # Its scoop.
    a, b = ((x + 0.12, y - 0.04, top + 0.08), (x + 0.30, y - 0.16, top + 0.42)) if not done else ((0.02, -0.33, 0.045), (0.02 - 0.34, -0.40, 0.055))
    dress(rod(a, b, 0.020, OAK, seg=10), WOOD_MAT, OAK)
    orb(0.085, a, OLD_OAK, WOOD_MAT, (1.0, 0.8, 0.6), 3)
    # The sack.
    sx, sy = 0.33, -0.22
    if done:
        rows = [(0.0, 0.19), (0.05, 0.245), (0.20, 0.262), (0.38, 0.235), (0.50, 0.165), (0.565, 0.075), (0.60, 0.066), (0.66, 0.125), (0.70, 0.135)]
        loft([(z, sx + 0.012 * math.sin(9 * z), sy, w, 0.88 * w) for z, w in rows], SACKING, SACK, seg=30, dent=0.035, seed=8)
        dress(ring((sx, sy, 0.585), 0.074, 0.020, INDIGO, rot=(0, 0, 0)), FIBRE, INDIGO)
        rag((sx + 0.02, sy - 0.085, 0.585), INDIGO, 3, 0.17)
    else:
        # Empty: it lies in folds round a hoop that holds its mouth open.
        rows = [(0.0, 0.25), (0.03, 0.27), (0.07, 0.235), (0.10, 0.255), (0.14, 0.215), (0.17, 0.225), (0.21, 0.20)]
        loft([(z, sx + 0.025 * math.sin(40 * z), sy + 0.02 * math.cos(33 * z), w, 0.86 * w) for z, w in rows], SACKING, SACK, seg=30, dent=0.06, seed=9, caps=False)
        cone(0.19, 0.19, 0.01, (sx, sy, 0.13), (0.045, 0.03, 0.016), seg=24)
        dress(ring((sx, sy, 0.215), 0.202, 0.019, OAK, rot=(0, 0, 0)), WOOD_MAT, OAK)
        rag((sx + 0.05, sy - 0.215, 0.215), INDIGO, 3, 0.13)
    for _ in range(26 if done else 14):  # grains beside it
        orb(rng.uniform(0.007, 0.015), (0.12 + rng.uniform(-0.28, 0.40), -0.16 + rng.uniform(-0.22, 0.12), 0.006), SALT, GRAINS)
    greenery(rng, [(-0.45, 0.32), (0.24, 0.30), (-0.42, -0.12)])


# ---------------------------------------------------------------- floor 5: the great onion
def bulb(at, r, tall, lean=(0, 0, 0), seed=1):
    """An onion with the ribs of its skin; `at` is the middle of its foot."""
    hook = empty(at)
    hook.rotation_euler = lean

    def shape(v):  # from the neck down to the roots
        return [(0.0, 0.15), (0.08, 0.17), (0.20, 0.36), (0.36, 0.80), (0.55, 1.0), (0.74, 0.90), (0.90, 0.55), (0.98, 0.22), (1.0, 0.08)]

    rows = shape(0)

    def wide(v):
        for (a, p), (b, q) in zip(rows, rows[1:]):
            if v <= b:
                return mix(p, q, ease((v - a) / (b - a)))
        return rows[-1][1]

    def at_(u, v):
        a = 2 * math.pi * u
        k = r * wide(v) * (1 + 0.018 * math.cos(16 * a) * math.sin(math.pi * v))
        return (k * math.cos(a), k * math.sin(a), tall * (1 - v))

    def tint(u, v):
        vein = 0.5 + 0.5 * math.cos(2 * math.pi * 32 * u + 0.6 * math.sin(9 * v))
        low = max(0.0, (v - 0.66) / 0.34)
        return tuple(mix(mix(c, 0.62 * c, 0.65 * vein), p, 0.75 * low) for c, p in zip(ONION, ONION_PALE))

    skin = sheet(at_, 128, 44, tint, SKINNED, 0.008, closed=True, still=True, seed=seed)
    skin.parent = hook
    return hook


def leaf(points, wide, color, seed):
    pipe(curve(points, 24), lambda t: wide * (1 - 0.86 * t**1.6), hue(random.Random(seed), color, 0.8, 1.25), LEAF, seg=9, flat=0.55, seed=seed)


def onion(done):
    foot(0.78, [(0.56, 0.10), (-0.56, -0.05), (0.05, 0.52), (-0.36, 0.40)], 22)
    rng = random.Random(12)
    earth = tuple(1.6 * c for c in MUD_DARK)
    if not done:
        for k in range(17):  # the earth it has pushed up
            a, d = k * 0.74, rng.uniform(0.32, 0.46)
            grounded(orb(rng.uniform(0.10, 0.17), (d * math.cos(a), d * math.sin(a), 0.01), hue(rng, earth, 0.8, 1.3), CLODS, (1.2, 1.1, 0.62), k, 0.06))
        bulb((0, 0, -0.30), 0.36, 0.80, (0.03, 0.06, 0), 2)
        z = 0.47
        for k, (x, y, high) in enumerate(((-0.30, 0.10, 1.02), (0.18, 0.22, 1.10), (-0.05, -0.20, 0.98), (0.30, -0.05, 0.80), (-0.22, -0.18, 0.72), (0.04, 0.10, 1.22))):
            leaf([(0.12 * x, 0.12 * y, z - 0.05), (0.35 * x, 0.35 * y, z + 0.22), (0.8 * x, 0.8 * y, 0.85 * high), (1.5 * x, 1.5 * y, high)], 0.045, LEEK, 30 + k)
        # The rope is tied round its neck and goes off to whoever pulls.
        for k in range(3):
            dress(ring((0, 0, z - 0.005 + 0.030 * k), 0.082, 0.020, HEMP, rot=(0, 0, 0)), FIBRE, HEMP)
        rag((0.02, -0.10, z + 0.02), INDIGO, 4, 0.14)
        rope(curve([(0.09, -0.01, z + 0.02), (0.26, -0.03, 0.34), (0.40, -0.02, 0.14), (0.50, 0, 0.045), (0.56, 0, 0.03)], 40), 0.030, HEMP, FIBRE, 7)
    else:
        for k in range(15):  # the hole it left, straight as she runs
            a, d = k * 0.84, rng.uniform(0.27, 0.36)
            grounded(orb(rng.uniform(0.09, 0.14), (-0.24 + d * math.cos(a), 0.18 + 0.8 * d * math.sin(a), 0.0), hue(rng, earth, 0.8, 1.3), CLODS, (1.2, 1.1, 0.55), k, 0.06))
        cone(0.24, 0.24, 0.012, (-0.24, 0.18, 0.012), (0.012, 0.008, 0.004), seg=24)
        bulb((0.12, -0.16, 0.045), 0.40, 0.90, (0.10, 0.16, 0), 2)
        nx, ny, nz = 0.12 + 0.14, -0.16 - 0.09, 0.93
        for k, (x, y, high) in enumerate(((-0.34, 0.06, 0.62), (0.26, 0.12, 0.70), (-0.10, -0.22, 0.58), (0.24, -0.16, 0.52), (0.02, 0.24, 0.80))):
            leaf([(nx - 0.01, ny, nz - 0.06), (nx + 0.35 * x, ny + 0.35 * y, nz + 0.17), (nx + 0.9 * x, ny + 0.9 * y, nz + 0.08), (nx + 1.25 * x, ny + 1.25 * y, high)], 0.042, LEEK, 30 + k)
        for k in range(14):  # its beard
            a = 2.4 * k
            pipe(curve([(0.12 + 0.05 * math.cos(a), -0.16 + 0.05 * math.sin(a), 0.07), (0.12 + 0.18 * math.cos(a), -0.16 + 0.17 * math.sin(a), 0.035),
                        (0.12 + 0.31 * math.cos(a + 0.3), -0.16 + 0.29 * math.sin(a + 0.3), 0.012)], 12), 0.008, ONION_PALE, FIBRE, seg=5)
        rag((nx + 0.01, ny - 0.085, nz - 0.03), INDIGO, 4, 0.17)
        dress(ring((nx, ny, nz - 0.03), 0.078, 0.020, INDIGO, rot=(0.10, 0.16, 0)), FIBRE, INDIGO)


def onion_rope(done):
    """The winch the onion hangs on: a drum between two posts with a bar to throw one's weight on."""
    foot(0.66, [(0.44, -0.24), (-0.46, -0.22), (0.02, 0.24)], 23)
    half, high = 0.33, 0.66
    stand(half, high, 700, done, 0.085)
    dress(rod((-half - 0.03, 0, 0.44), (half + 0.16, 0, 0.44), 0.050, OLD_OAK, seg=16), WOOD_MAT, OLD_OAK)
    turns, thick = (12, 0.098) if done else (5, 0.066)
    for k in range(turns):
        x = -0.24 + 0.040 * k if done else -0.06 + 0.040 * k
        dress(ring((x, 0, 0.44), thick, 0.022, hue(random.Random(k), HEMP, 0.88, 1.1), rot=(0, math.pi / 2, 0)), FIBRE, hue(random.Random(k), HEMP, 0.88, 1.1))
    for k in range(4):  # spokes to pull at
        a = k * math.pi / 2 + (0.35 if done else 0.1)
        x = half + 0.13
        tip = (x, 0.25 * math.cos(a), 0.44 + 0.25 * math.sin(a))
        dress(rod((x, 0, 0.44), tip, 0.020, OAK, seg=10), WOOD_MAT, OAK)
        brass(orb(0.030, tip, DULL_BRASS, FORGED), done)
    brass(cone(0.062, 0.062, 0.05, (half + 0.105, 0, 0.44), DULL_BRASS, seg=16, rot=(0, math.pi / 2, 0)), done)
    if not done:
        rope(curve([(-0.05, -0.075, 0.44), (-0.16, -0.10, 0.24), (-0.34, -0.06, 0.06), (-0.50, 0, 0.030), (-0.56, 0, 0.030)], 40), 0.030, HEMP, FIBRE, 7)
        rag((-0.10, -0.12, 0.38), INDIGO, 5, 0.14)
    else:
        rag((half, -0.06, 0.60), INDIGO, 5, 0.18)
    greenery(random.Random(3), [(-half, 0.20), (half, -0.20)])


# ---------------------------------------------------------------- floor 6: the soup
def pot(done):
    foot(0.76, [(0.52, 0.16), (-0.54, 0.08), (-0.10, 0.52)], 24)
    rng = random.Random(8)
    for k in range(9):  # hearth
        a = 2 * math.pi * k / 9
        block((0.19, 0.13, 0.12), (0.41 * math.cos(a), 0.41 * math.sin(a), 0.05), hue(rng, LOOK.stone, 0.8, 1.2), 720 + k, r=0.03, chip=0.02, moss=0.2 if k % 3 else 0.0, rot=(0, 0, a + math.pi / 2))
    for k in range(5):
        a = 1.26 * k + 0.2
        dress(rod((0.30 * math.cos(a), 0.30 * math.sin(a), 0.045), (0.02 * math.cos(a), 0.02 * math.sin(a), 0.13), 0.036, (0.075, 0.045, 0.025), seg=9), WOOD_MAT, (0.075, 0.045, 0.025))
    if not done:
        for k in range(12):
            a, d = 2.4 * k, 0.30 * math.sqrt((k + 0.5) / 12)
            ball(rng.uniform(0.022, 0.042), (d * math.cos(a), d * math.sin(a), 0.06), (1.0, 0.36, 0.05), emit=1.6)
        for k in range(5):
            a = 1.26 * k - 0.6
            egg((0.27 * math.cos(a), 0.27 * math.sin(a), 0.16), 0.035, (0.75, 0.75, 1.8)).data.materials[0] = mat(FLAME, emit=1.8)
    metal = BRIGHT_BRASS if done else DULL_BRASS
    base = 0.16
    wall = [(0.0, 0.20), (0.05, 0.315), (0.17, 0.395), (0.32, 0.405), (0.45, 0.365), (0.52, 0.350), (0.55, 0.385), (0.575, 0.385)]
    loft([(base + z, 0, 0, w, w) for z, w in wall], metal, FORGED, seg=40, dent=0.006, seed=3)
    for k in range(3):
        a = 2 * math.pi * k / 3 + 0.5
        dress(rod((0.25 * math.cos(a), 0.25 * math.sin(a), base + 0.06), (0.33 * math.cos(a), 0.33 * math.sin(a), 0.0), 0.036, metal, seg=10), FORGED, metal)
    rim = base + 0.578
    dress(ring((0, 0, rim), 0.372, 0.026, metal, rot=(0, 0, 0)), FORGED, tuple(1.15 * c for c in metal))
    for side in (-1, 1):  # handles
        dress(ring((side * 0.405, 0, base + 0.42), 0.070, 0.018, metal, rot=(0, math.pi / 2, 0)), FORGED, metal)
    # What one looks into: dark and clean, or full to the brim.
    if done:
        cone(0.345, 0.345, 0.004, (0, 0, rim + 0.002), (0.055, 0.026, 0.010), seg=40)
        cross = ((-0.30, -0.12, rim + 0.045), (0.46, 0.10, rim + 0.085))  # the spoon rests across it
    else:
        cone(0.348, 0.348, 0.006, (0, 0, rim + 0.004), SOUP, seg=40)
        for k in range(17):
            a, d = 2.4 * k, 0.30 * math.sqrt((k + 0.4) / 17)
            color = ((0.74, 0.32, 0.04), (0.84, 0.74, 0.46), (0.20, 0.38, 0.10))[k % 3]
            orb(rng.uniform(0.026, 0.044), (d * math.cos(a), d * math.sin(a), rim + 0.012), color, LEAF, (1.2, 0.9, 0.55), k)
        cross = ((0.02, 0.05, rim), (0.24, 0.12, rim + 0.62))
    a, b = (Vector(p) for p in cross)
    dress(rod(a, b, 0.024, OAK, seg=10, r2=0.030), WOOD_MAT, OAK)
    if done:
        orb(0.090, a, OAK, WOOD_MAT, (1.25, 0.95, 0.35))
        # The lid leans on it, a cloth hangs over the rim.
        at, way = Vector((0.18, -0.47, 0.30)), Vector((0.317, -0.869, 0.38))
        dress(cone(0.30, 0.27, 0.030, at, metal, seg=36, rot=(1.18, 0, 0.35)), FORGED, metal)
        dress(cone(0.17, 0.12, 0.035, at + way * 0.028, metal, seg=36, rot=(1.18, 0, 0.35)), FORGED, tuple(0.85 * c for c in metal))
        dress(rod(at + way * 0.05, at + way * 0.115, 0.020, metal, seg=10), FORGED, metal)
        dress(rod(at + way * 0.115 - Vector((0.085, 0.03, 0)), at + way * 0.115 + Vector((0.085, 0.03, 0)), 0.024, OAK, seg=10), WOOD_MAT, OAK)
    else:
        orb(0.042, b, OAK, WOOD_MAT)
    rag((-0.10, -0.40, rim - 0.02), INDIGO, 6, 0.20)


def dish(x, y, z, r, color, seed=1):
    return loft([(z, x, y, 0.45 * r, 0.45 * r), (z + 0.006, x, y, 0.62 * r, 0.62 * r), (z + 0.020, x, y, r, r), (z + 0.026, x, y, 0.98 * r, 0.98 * r)], color, CARVED, seg=28, dent=0.002, seed=seed)


def tasting(done):
    """A small table laid to taste at: a bowl and a spoon; later ten plates, washed and stacked."""
    foot(0.70, [(0.46, -0.24), (-0.50, -0.20), (0.0, 0.34)], 25)
    clay, glazed = (0.42, 0.26, 0.14), (0.80, 0.74, 0.60)
    wide, deep, high = 0.76, 0.50, 0.44
    for x in (-1, 1):
        for y in (-1, 1):
            timber((0.07, 0.07, high), (x * (wide / 2 - 0.06), y * (deep / 2 - 0.06), high / 2), 740 + x + 3 * y, OLD_OAK)
    for k in range(4):
        timber((wide, deep / 4 - 0.006, 0.045), (0, -deep / 2 + deep / 4 * (k + 0.5), high + 0.02), 750 + k)
    top = high + 0.045
    # Its cloth, which goes on over the floor to the pot.
    checks = lambda u, v, n, m: tuple((1.0 if (int(u * n) + int(v * m)) % 2 else 0.0) * a + (0.0 if (int(u * n) + int(v * m)) % 2 else 1.0) * b for a, b in zip(INDIGO, CREAM))
    sheet(lambda u, v: (-0.41 + 0.40 * v + (0.0 if v > 0.02 else 0), -0.16 + 0.32 * u, top + 0.006), 18, 24, lambda u, v: checks(u, v, 5, 6), None, 0.006, still=True)
    if not done:
        sheet(lambda u, v: (-0.41 - 0.15 * v, -0.16 + 0.32 * u, mix(top + 0.006, 0.012, ease(v))), 18, 16, lambda u, v: checks(u, v, 5, 7), None, 0.006, still=True)
    else:
        sheet(lambda u, v: (-0.415 - 0.012 * math.sin(9 * u), -0.16 + 0.32 * u, top + 0.006 - 0.24 * v), 18, 10, lambda u, v: checks(u, v, 5, 4), None, 0.006, still=True)
    if done:
        for k in range(10):
            dish(0.13 + 0.006 * math.sin(2.1 * k), -0.02 + 0.006 * math.cos(1.7 * k), top + 0.004 + 0.033 * k, 0.175, hue(random.Random(k), glazed, 0.93, 1.08), k)
        rag((-0.20, -0.02, top + 0.05), INDIGO, 7, 0.06)
        for k in range(3):  # spoons side by side
            y = -0.10 + 0.07 * k
            brass(rod((-0.30, y, top + 0.018), (-0.10, y + 0.01, top + 0.020), 0.010, BRIGHT_BRASS, seg=8), True)
            brass(orb(0.028, (-0.32, y, top + 0.020), BRIGHT_BRASS, FORGED, (1.3, 0.85, 0.4)), True)
        return
    loft([(top, 0.06, -0.06, 0.08, 0.08), (top + 0.03, 0.06, -0.06, 0.13, 0.13), (top + 0.10, 0.06, -0.06, 0.175, 0.175), (top + 0.115, 0.06, -0.06, 0.170, 0.170)], clay, CARVED, seg=30, dent=0.004)
    cone(0.152, 0.152, 0.006, (0.06, -0.06, top + 0.113), SOUP, seg=30)
    for k in range(5):
        orb(0.022, (0.06 + 0.09 * math.cos(1.9 * k), -0.06 + 0.09 * math.sin(1.9 * k), top + 0.120), ((0.74, 0.32, 0.04), (0.84, 0.74, 0.46))[k % 2], LEAF, (1.2, 1, 0.5), k)
    dress(rod((0.12, -0.05, top + 0.12), (0.30, 0.02, top + 0.29), 0.013, OAK, seg=8), WOOD_MAT, OAK)
    # A loaf, cut.
    orb(0.10, (0.27, 0.13, top + 0.055), (0.42, 0.21, 0.06), LEAF, (1.35, 0.8, 0.75), 4, 0.02)
    for k in range(3):
        box((0.012, 0.10, 0.006), (0.22 + 0.05 * k, 0.12, top + 0.128), (0.72, 0.52, 0.26), rot=(0, 0, 0.4))


def runner():
    """The end of the table cloth, on the floor from the table to the pot."""
    ground()
    sheet(lambda u, v: (-0.51 + 1.02 * v, -0.15 + 0.30 * u + 0.018 * math.sin(2 * math.pi * v), 0.010 + 0.008 * (1 + math.sin(4 * math.pi * v + 3 * u))), 20, 48,
          lambda u, v: INDIGO if (int(u * 5) + int(v * 16)) % 2 else CREAM, None, 0.008, still=True)
