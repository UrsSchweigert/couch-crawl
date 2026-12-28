"""The small things of the fight and the floor that move by themselves, on the page `smalls`: each is built
about the ground point and turned, placed and coloured by the game (apps/game/src/smalls.ts).
"""
include("icehouse.py")
include("mossworks.py")
include("bell.py")

BLACK_IRON = (0.060, 0.056, 0.070)
JOBS = []


def way_to(a, up):
    """`a` and `up` in degrees: round, and above the floor."""
    a, up = math.radians(a), math.radians(up)
    return Vector((math.cos(a) * math.cos(up), math.sin(a) * math.cos(up), math.sin(up)))


# ---------------------------------------------------------------- burrs and the dark lamp
def burr(seed):
    """A seed head in stout hooked thorns; nothing one wants on a sleeve. Seen as small as it is built, so
    most of it is its body: rust against the dark at the foot of the thorns."""
    orb(0.060, (0, 0, 0), (0.090, 0.028, 0.009), BURR_SKIN, seed=seed, lumps=0.010)
    n = 26
    for i in range(n):
        z = 1 - 2 * (i + 0.5) / n
        a, r = i * 2.39996 + seed, math.sqrt(1 - z * z)
        out = Vector((r * math.cos(a), r * math.sin(a), z))
        aside = out.cross(Vector((0.3, 0.2, 1))).normalized()
        orb(0.022, out * 0.046, (0.030, 0.011, 0.007), BURR_SKIN, seed=i)
        points = curve([out * 0.046, out * 0.078, out * 0.106 + aside * 0.003, out * 0.110 + aside * 0.014], 9)
        pipe(points, lambda t: 0.0165 * (1 - 0.90 * t), (0.140, 0.046, 0.014), BURR_SKIN, seg=7, seed=i)


BURR_SKIN = painted("burr-skin", 30, None, 0.7, 1.3, 1.5, 0.4, 0.15)


PALE_IRON = (0.185, 0.165, 0.160)


def dead_lamp():
    """A miner's lamp gone out: a black body between pale worn rims and bars, a hole in the glass. Black against
    light floors, pale against dark ones. Hangs from the end of its chain, which is the ground point."""
    chain([(0, 0, 0.0), (0, 0, -0.075)], (0.12, 0.11, 0.12), WROUGHT, 0.052, 0.034, 0.0085)
    top = -0.105
    lantern_cage((0, 0, top), 0.092, (0.022, 0.020, 0.028), WROUGHT, (0.008, 0.007, 0.012), 0.0, 6)
    dress(cone(0.074, 0.074, 0.105, (0, 0, top - 0.120), (0.012, 0.011, 0.018), seg=12), ICE, (0.012, 0.011, 0.018))
    dress(cone(0.112, 0.024, 0.062, (0, 0, top - 0.018), (0.009, 0.008, 0.012), seg=12), BURR_SKIN, (0.012, 0.010, 0.014))
    for z, r in ((top - 0.050, 0.100), (top - 0.190, 0.100)):
        ring = [Vector((r * math.cos(k * math.tau / 20), r * math.sin(k * math.tau / 20), z)) for k in range(20)]
        pipe(ring, 0.0095, PALE_IRON, WROUGHT, seg=7, closed=True)
    for k in range(6):
        x, y = 0.100 * math.cos(k * math.tau / 6 + 0.26), 0.100 * math.sin(k * math.tau / 6 + 0.26)
        pipe([Vector((x, y, top - 0.050)), Vector((x, y, top - 0.190))], 0.0065, PALE_IRON, WROUGHT, seg=6)


def lamp_hook():
    """The iron arm it hangs from on a hero: from the shoulder, the ground point, out to the right and
    bent down to a hook."""
    points = curve([Vector((0, 0, 0)), RIGHT * 0.10 + Vector((0, 0, 0.065)), RIGHT * 0.20 + Vector((0, 0, 0.055)), RIGHT * 0.225 + Vector((0, 0, 0.0))], 14)
    pipe(points, lambda t: 0.0165 - 0.006 * t, (0.060, 0.050, 0.050), WROUGHT, seg=8)


JOBS += [*[(f"burr{k}", lambda k=k: burr(3 + 4 * k)) for k in range(3)], ("deadLamp", dead_lamp), ("lampHook", lamp_hook)]


# ---------------------------------------------------------------- the Ranger
NET_WIDE = 1.2  # radius of the net in here: the game makes it as wide as it holds
HEMP, HEMP_DARK = (0.165, 0.102, 0.050), (0.060, 0.036, 0.020)


def net():
    """Lies flat; its rim is the edge of what it holds. Knots where the ropes cross, iron hooks through the
    rim with their points in the floor."""
    rng = random.Random(7)
    step = NET_WIDE / 4
    lie = lambda x, y: 0.012 + 0.010 * mnoise.noise(Vector((x * 5, y * 5, 2)))
    for k in range(-3, 4):
        off = k * step + rng.uniform(-0.01, 0.01)
        half = math.sqrt(NET_WIDE ** 2 - off * off)
        for flip in (0, 1):
            points = []
            for i in range(25):
                s = -half + 2 * half * i / 24
                w = off + 0.016 * mnoise.noise(Vector((s * 2.3, k * 3.1, flip * 9 + 1))) * (1 - abs(s) / half)
                x, y = (w, s) if flip else (s, w)
                points.append((x, y, lie(x, y) + 0.008 * flip))
            rope(points, 0.0135, HEMP, WOVEN_ROPE, turns=26, seed=k + 9 * flip)
    for i in range(-3, 4):
        for j in range(-3, 4):
            if math.hypot(i, j) * step < NET_WIDE - 0.06:
                orb(0.028, (i * step, j * step, 0.020), HEMP_DARK, WOVEN_ROPE, (1, 1, 0.6), i * 7 + j, 0.006)
    rope([(NET_WIDE * math.cos(a), NET_WIDE * math.sin(a), 0.020) for a in (2 * math.pi * i / 96 for i in range(97))],
         0.024, HEMP, WOVEN_ROPE, turns=60, seed=2)
    for i in range(10):
        a = 2 * math.pi * i / 10
        out, side = Vector((math.cos(a), math.sin(a), 0)), Vector((-math.sin(a), math.cos(a), 0))
        up = Vector((0, 0, 1))
        at = out * NET_WIDE
        dress(ring(at + up * 0.030, 0.036, 0.011, BLACK_IRON, rot=(math.pi / 2, 0, a)), WROUGHT, BLACK_IRON)
        shank = curve([at - out * 0.02 + up * 0.05, at + out * 0.05 + up * 0.105, at + out * 0.115 + side * 0.01 + up * 0.075, at + out * 0.125 + side * 0.02 - up * 0.01], 12)
        pipe(shank, lambda t: 0.019 - 0.012 * t, (0.17, 0.165, 0.20), WROUGHT, seg=7, seed=i)
        spike(at + out * 0.10 + up * 0.09, at + out * 0.058 + side * 0.03 + up * 0.045, 0.011, (0.30, 0.29, 0.33), WROUGHT, i, tip=0.002, seg=5)


WOVEN_ROPE = painted("hemp", 60, None, 0.75, 1.25, 1.6, 0.40, 0.0, 0.25, (1.0, 0.95, 0.85))
JOBS += [("net", net)]


def render_entry(entry, out, only):
    scene.render.use_persistent_data = False
    pictures(JOBS, out, only, entry["samples"])
