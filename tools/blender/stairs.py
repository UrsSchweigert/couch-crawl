"""The stairs between floors: an opening with steps going down, once open and once barred by a
grate, and a flight that rises to an archway. Seen from the one fixed camera, so the way down
runs along sim x, where both treads and the back wall of the shaft show, and the way up rises
towards -y, where every riser shows. Sizes must match apps/game/src/stairs.ts."""

SHAFT = (0.76, 0.52)  # half the opening, along sim x and sim y
STEPS_DOWN, DROP = 9, 0.075
STEPS_UP, RISE = 6, 0.085
UP_HALF, UP_FROM, UP_TREAD = 0.46, -0.66, 0.2


def _shaft():
    """Only what lies in the opening is seen of anything below the floor."""
    x, y = SHAFT
    for size, loc in (((8, 3, 0.02), (0, -y - 1.5, -0.012)), ((8, 3, 0.02), (0, y + 1.5, -0.012)),
                      ((3, 2 * y, 0.02), (x + 1.5, 0, -0.012)), ((3, 2 * y, 0.02), (-x - 1.5, 0, -0.012))):
        box(size, loc, FLAG).is_holdout = True


def _bed(near):
    """Dark mortar under the curb, or the floor would show through its joints."""
    x, y = SHAFT
    side = -1 if near else 1
    box((2 * x + 0.22, 0.10, 0.06), (0, side * (y + 0.06), 0.02), GROUT)
    box((0.10, 2 * y, 0.06), (-side * (x + 0.06), 0, 0.02), GROUT)


def _curb(near):
    """Dressed stones round the opening: the two far sides, or the two that are nearer."""
    _bed(near)
    rng = random.Random(61 + near)
    x, y = SHAFT
    wide, high = 0.13, 0.07
    side = -1 if near else 1
    n = 4
    long = (2 * x + 2 * wide) / n
    for i in range(n):
        block((long - 0.012, wide, high + 0.05), (-x - wide + long * (i + 0.5), side * (y + wide / 2), high / 2 - 0.025),
              hue(rng, DRESSED, 0.95, 1.2), rng.randrange(1 << 30), r=0.022, moss=0.0, crack=float(rng.random() < 0.3))
    for i in range(2):
        block((wide, y - 0.012, high + 0.05), (-side * (x + wide / 2), -y / 2 + y * i, high / 2 - 0.025),
              hue(rng, DRESSED, 0.95, 1.2), rng.randrange(1 << 30), r=0.022)


def _steps_down():
    rng = random.Random(12)
    x, y = SHAFT
    run = 2 * x / STEPS_DOWN
    for i in range(STEPS_DOWN):
        # The deeper, the darker: little light gets down there.
        k = 1.75 * 0.71**i
        top = -DROP * (i + 0.7)
        color = tuple(c * k for c in hue(rng, DRESSED, 0.95, 1.08))
        block((run + 0.03, 2 * y, 0.5), (-x + run * (i + 0.5) + 0.01, 0, top - 0.25), color, 200 + i, r=0.02,
              rough=0.006, chip=0.014)
    # The back wall of the shaft, two courses of it.
    for row in range(3):
        at = -x
        while at < x:
            w = min(rng.uniform(0.22, 0.4), x - at)
            k = (1.0 - 0.28 * row) * (1 - 0.75 * (at + x) / (2 * x))
            block((w - 0.012, 0.1, 0.18), (at + w / 2, y + 0.04, -0.11 - 0.19 * row), tuple(c * k for c in hue(rng, STONE)),
                  rng.randrange(1 << 30), r=0.018)
            at += w


def stairs_down(barred):
    _shaft()
    _steps_down()
    _curb(False)
    _curb(True)
    if not barred:
        return
    iron = (0.10, 0.095, 0.10)
    x, y = SHAFT
    for i in range(9):
        at = -x + 2 * x * (i + 0.5) / 9
        slab((0.042, 2 * y + 0.04, 0.035), (at, 0, 0.012), iron, IRON_MAT, i, r=0.01)
    for at in (-0.25, 0.25):
        slab((2 * x + 0.04, 0.06, 0.04), (0, at, 0.03), iron, IRON_MAT, 40, r=0.012)
        for i in range(9):
            orb(0.022, (-x + 2 * x * (i + 0.5) / 9, at, 0.055), (0.2, 0.17, 0.14), IRON_MAT)


def flight():
    ground()
    rng = random.Random(29)
    w = UP_HALF
    for i in range(STEPS_UP):
        y0, high = UP_FROM + UP_TREAD * i, RISE * (i + 1)
        # Two stones for each step; the joints wander.
        split = rng.uniform(-0.2, 0.2)
        k = 1.05 + 0.07 * i
        for a, b in ((-w, split), (split, w)):
            block((b - a - 0.01, UP_TREAD + 0.03, high), ((a + b) / 2, y0 + UP_TREAD / 2 + 0.01, high / 2),
                  tuple(c * k for c in hue(rng, DRESSED, 0.95, 1.08)), rng.randrange(1 << 30), r=0.022, chip=0.016,
                  crack=float(rng.random() < 0.2))
    # Cheeks on both sides, stepping up with the flight.
    for side in (-1, 1):
        for i in range(3):
            high = RISE * (2 * i + 2) + 0.07
            block((0.13, 0.39, high), (side * (w + 0.065), UP_FROM + 0.2 + 0.4 * i, high / 2), hue(rng, STONE, 0.95, 1.2),
                  rng.randrange(1 << 30), r=0.025, moss=0.1 if i == 0 else 0.0)


def archway():
    """At the head of the flight: two posts, a round arch, and daylight behind it. A sprite of its
    own, because it stands in front of whoever is behind it, while the steps lie under everybody."""
    flight()
    for o in objs:
        o.is_holdout = True
    rng = random.Random(53)
    w, top = UP_HALF, RISE * STEPS_UP
    y = UP_FROM + UP_TREAD * STEPS_UP + 0.09
    spring = top + 0.52
    for side in (-1, 1):
        z = 0.0
        while z < spring - 0.01:
            h = min(0.26, spring - z)
            block((0.2, 0.22, h - 0.01), (side * (w - 0.03), y, z + h / 2), hue(rng, DRESSED, 0.95, 1.15), rng.randrange(1 << 30),
                  r=0.022, crack=float(rng.random() < 0.3))
            z += h
    r_ = w - 0.03
    for i in range(9):
        a = math.pi * (i + 0.5) / 9
        block((0.22, 0.24 if i == 4 else 0.21, 0.145), (r_ * math.cos(a), y, spring + 0.92 * r_ * math.sin(a)),
              hue(rng, DRESSED, 1.0, 1.25), rng.randrange(1 << 30), r=0.02, rot=(0, -a, 0))
    light = (0.75, 0.55, 0.26)
    inner = 2 * r_ - 0.16
    box((inner, 0.02, spring - top + 0.2), (0, y + 0.06, (spring + top) / 2 - 0.1), light, emit=0.6)
    cone(inner / 2, inner / 2, 0.02, (0, y + 0.07, spring), light, seg=32, rot=(math.pi / 2, 0, 0), emit=0.6)


IRON_MAT = painted("grate", 30, None, 0.7, 1.3, 2.2, 0.45, 0.3)


def render_entry(entry, out, only):
    for name, build in (("stairsDown", lambda: stairs_down(False)), ("stairsShut", lambda: stairs_down(True)),
                        ("stairsUp", flight), ("stairsArch", archway)):
        if only and not only.fullmatch(name):
            continue
        clear()
        build()
        colour_shot(os.path.join(out, name + ".png"))
        normal_shot(os.path.join(out, name + "_n.png"))
