"""The Mossworks: three props, a teal glow-lamp, the bog trap and its slow patch; Bramblet,
Bogbelly and Stumphorn, re-dressed from the crypt's fiends; and the boss, Mother Morel."""
include("surface.py")
include("redress.py")

BARK_ = painted("bark2", 17, (1, 1, 0.3), 0.55, 1.4, 1.8, 0.45, 0.0, 0.8, RIM)
SKIN = painted("skin", 19, None, 0.65, 1.3, 1.6, 0.5, 0.35, 0.8, RIM)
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
        put(b, spike(at - out_ * 0.02, at + out_ * rng.uniform(0.13, 0.20), 0.038, jit(rng, THORN, 0.75, 1.05), HORN, tip=0.003))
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
    put(b, orb(0.34, (0, 0.04, 0.17), TOAD, SKIN, (1.18, 1.05, 0.82), 3, 0.025),
        orb(0.27, (0, -0.135, 0.13), BELLY, FLESH, (1.05, 0.78, 0.80), 4))
    sac = n["sac"] = empty((0, -0.27, 0.27), b)
    put(sac, orb(0.135, (0, 0, 0), BELLY, FLESH, (1.3, 0.75, 0.85), 6))
    head = n["head"] = empty((0, 0.01, 0.60), b)
    put(head, orb(0.235, (0, -0.10, -0.20), TOAD, SKIN, (1.42, 1.05, 0.66), 5, 0.012))
    for x in (-0.175, 0.175):
        put(head, orb(0.105, (x, -0.135, -0.055), TOAD, SKIN, seed=int(x * 100) + 40),
            orb(0.075, (x * 1.02, -0.205, -0.045), (0.02, 0.015, 0.02), DULL, (1, 0.7, 1)),
            ball(0.058, (x * 1.03, -0.235, -0.045), AMBER, scale=(1, 0.6, 0.95), emit=1.7),
            slab((0.018, 0.02, 0.085), (x * 1.04, -0.272, -0.045), BLACK, DULL, 2, r=0.008))
    mouth = n["mouth"] = empty((0, -0.335, -0.235), head)
    put(mouth, slab((0.40, 0.07, 0.045), (0, 0, 0), BLACK, DULL, 3, r=0.02),
        slab((0.20, 0.07, 0.04), (0, -0.01, -0.035), (0.55, 0.14, 0.30), FLESH, 4, r=0.018))
    n["cap"] = empty((0, 0, 0), head)
    rng = random.Random(31)
    for at, size in (((0.20, 0.20, 0.39), 0.075), ((-0.16, 0.27, 0.36), 0.06), ((0.0, 0.14, 0.47), 0.085),
                     ((-0.30, 0.08, 0.29), 0.065), ((0.33, 0.04, 0.24), 0.05), ((0.08, 0.37, 0.27), 0.055),
                     ((-0.12, 0.02, 0.45), 0.045)):
        put(b, orb(size, at, jit(rng, (0.36, 0.05, 0.50), 0.85, 1.2), CAP, (1, 1, 0.8)))
    for s, k in (("l", 1), ("r", -1)):
        leg = n["leg." + s] = empty((k * 0.11, 0, 0.10), root)
        put(leg, orb(0.155, (k * 0.26, 0.10, 0.04), TOAD_DARK, SKIN, (0.85, 1.25, 0.9), 8),
            slab((0.17, 0.30, 0.055), (k * 0.30, -0.08, -0.07), TOAD_DARK, SKIN, 9 + k, (0, 0, k * 0.45), r=0.025))
        for x in (-0.055, 0.0, 0.055):
            put(leg, orb(0.032, (k * 0.36 + x, -0.22, -0.07), BELLY, FLESH))
        arm = n["arm." + s] = empty((k * 0.16, -0.01, 0.30), b)
        put(arm, spike((k * 0.10, -0.12, -0.04), (k * 0.17, -0.26, -0.28), 0.075, TOAD, SKIN, tip=0.05),
            slab((0.14, 0.14, 0.05), (k * 0.18, -0.30, -0.295), TOAD_DARK, SKIN, 14 + k, r=0.025))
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


def morel(root):
    n = {}
    b = n["body"] = empty((0, 0, 0.06), root)
    put(b, loft([(0.02, 0, 0, 0.62, 0.58), (0.12, 0, 0, 0.55, 0.52), (0.40, 0, 0, 0.40, 0.37),
                 (0.68, 0, 0, 0.27, 0.25), (0.86, 0, 0, 0.30, 0.26)], GOWN, CLOTH, seg=36, seed=6, dent=0.035))
    put(b, loft([(0.12, 0, 0, 0.565, 0.535), (0.19, 0, 0, 0.525, 0.50)], FACE, FLESH, caps=False))
    put(b, loft([(0.20, 0, -0.20, 0.30, 0.22), (0.46, 0, -0.20, 0.215, 0.20), (0.66, 0, -0.17, 0.165, 0.11)], FACE, CLOTH, seed=9))
    put(b, loft([(0.72, 0, 0, 0.40, 0.34), (0.85, 0, 0.0, 0.38, 0.31), (1.00, 0, 0, 0.20, 0.17)], SHAWL, CLOTH, seed=7, dent=0.03),
        orb(0.055, (0, -0.335, 0.80), AMBER, HORN))
    head = n["head"] = empty((0, -0.03, 1.08), b)
    put(head, orb(0.235, (0, -0.02, 0.01), FACE, FLESH, (1.05, 0.95, 0.95)))
    for k in (-1, 1):
        put(head, orb(0.066, (k * 0.092, -0.21, 0.035), BLACK, DULL, (1, 0.5, 0.85)),
            ball(0.045, (k * 0.092, -0.243, 0.035), (0.65, 1.0, 0.25), scale=(1, 0.6, 0.75), emit=1.9),
            dress(ring((k * 0.096, -0.262, 0.035), 0.078, 0.012, BLACK), DULL, (0.20, 0.13, 0.05)),
            orb(0.05, (k * 0.16, -0.185, -0.055), (0.80, 0.30, 0.55), FLESH, (1, 0.5, 0.7)))
    put(head, orb(0.038, (0, -0.255, -0.035), FACE, FLESH),
        slab((0.13, 0.03, 0.022), (0, -0.228, -0.10), (0.20, 0.03, 0.08), DULL, 2, r=0.01))
    # The cap: a tall honeycomb of ridges round dark pits.
    cap = n["cap"] = empty((0, 0.03, 0.17), head)
    put(cap, loft([(0.00, 0, 0, 0.30, 0.29), (0.10, 0, 0.01, 0.43, 0.41), (0.32, 0, 0.03, 0.42, 0.40),
                   (0.52, 0.02, 0.05, 0.31, 0.29), (0.68, 0.05, 0.08, 0.16, 0.15), (0.73, 0.07, 0.09, 0.05, 0.05)],
                  MOREL, CAP, seg=36, seed=5, dent=0.02))
    rows = [(0.09, 0.42, 0.01, 0.0, 10), (0.23, 0.435, 0.02, 0.0, 10), (0.38, 0.405, 0.035, 0.01, 9),
            (0.52, 0.31, 0.05, 0.02, 8), (0.64, 0.205, 0.07, 0.04, 5)]
    rng = random.Random(61)
    for i, (z, r, cv, cu, count) in enumerate(rows):
        for k in range(count):
            a = 2 * math.pi * (k + 0.5 * (i % 2)) / count + rng.uniform(-0.06, 0.06)
            at = Vector((cu + r * math.cos(a), cv + r * 0.96 * math.sin(a), z + rng.uniform(-0.02, 0.02)))
            turn = Vector((math.cos(a), math.sin(a), 0.1 + 0.25 * i)).to_track_quat("Z", "Y").to_euler()
            size = 0.135 - 0.012 * i + rng.uniform(-0.012, 0.012)
            put(cap, slab((size, size * 1.15, 0.035), at, PIT, DULL, k, turn, r=0.016, chip=0.02))
            rim_ = dress(ring(at, size * 0.62, 0.022, MOREL, rot=turn, stretch=1.15), CAP, (0.92, 0.62, 0.30))
            put(cap, rim_)
    for s, k in (("l", 1), ("r", -1)):
        arm = n["arm." + s] = empty((k * 0.32, -0.02, 0.82), b)
        put(arm, spike((0, 0, 0), (k * 0.19, -0.10, -0.24), 0.11, GOWN, CLOTH, tip=0.085), orb(0.11, (0, 0, 0), SHAWL, CLOTH),
            orb(0.085, (k * 0.22, -0.12, -0.28), FACE, FLESH))
    # A gnarled root for a walking stick.
    stick = n["arm.r"]
    put(stick, spike((-0.24, -0.16, -0.72), (-0.22, -0.14, -0.20), 0.035, (0.30, 0.17, 0.10), BARK_, tip=0.05),
        spike((-0.22, -0.14, -0.20), (-0.27, -0.12, 0.22), 0.05, (0.30, 0.17, 0.10), BARK_, tip=0.06),
        dress(ring((-0.33, -0.12, 0.25), 0.075, 0.035, MOREL), BARK_, (0.30, 0.17, 0.10)),
        ball(0.05, (-0.33, -0.12, 0.25), (0.65, 1.0, 0.25), emit=1.6))
    rng = random.Random(70)
    for s, k in (("l", 1), ("r", -1)):
        leg = n["leg." + s] = empty((k * 0.28, -0.30, 0.10), root)
        for i in range(3):
            a = -math.pi / 2 + k * 0.45 + (i - 1) * 0.5
            tip = Vector((math.cos(a) * 0.36, math.sin(a) * 0.36, -0.08))
            put(leg, spike((0, 0.10, 0.02), tip, 0.085, (0.55, 0.38, 0.30), BARK_, tip=0.02))
    for at, size in (((0.52, 0.22, 0.14), 0.10), ((-0.50, 0.26, 0.12), 0.12), ((0.18, 0.50, 0.14), 0.085)):
        put(b, spike((at[0] * 0.9, at[1] * 0.9, 0.04), (at[0], at[1], at[2] + 0.06), 0.035, FACE, FLESH, tip=0.03),
            orb(size, (at[0], at[1], at[2] + 0.08), (0.55, 0.08, 0.55), CAP, (1, 1, 0.6)))
    return n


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
        b.location.z = 0.06 + 0.04 * up - 0.05 * down
        b.scale = (1 - 0.05 * up + 0.14 * down, 1 - 0.05 * up + 0.14 * down, 1 + 0.08 * up - 0.14 * down)
        b.rotation_euler = (0.22 * down - 0.10 * up, 0, 0)
        head.rotation_euler = (-0.25 * up + 0.2 * down, 0, 0)
        cap.scale = (1 + 0.18 * up - 0.05 * down, 1 + 0.18 * up - 0.05 * down, 1 - 0.04 * up - 0.12 * down)
        for side, k in (("l", 1), ("r", -1)):
            n["arm." + side].rotation_euler = (-0.5 * down, -k * (1.7 * up + 0.3 * down), 0)
    elif clip == "charge":
        # bent forward, cap first, the roots flying
        b.rotation_euler = (0.55 + 0.05 * s, 0.05 * c, 0)
        b.location = (0, 0.10, 0.10 + 0.05 * abs(s))
        head.rotation_euler = (-0.12, 0, 0)
        for side, k in (("l", 1), ("r", -1)):
            n["arm." + side].rotation_euler = (0.9, -k * 0.5, 0)
            n["leg." + side].location = (k * 0.28, -0.26 - k * 0.20 * c, 0.10 + max(0, k * s) * 0.14)
    elif clip == "die":
        # wilts: sinks into the gown and the cap slumps over
        k = [0.2, 0.5, 0.8, 1.0][round(t * 3)]
        b.scale = (1 + 0.20 * k, 1 + 0.20 * k, 1 - 0.55 * k)
        b.location.z = 0.06 - 0.03 * k
        head.rotation_euler = (0.55 * k, 0.45 * k, 0)
        cap.scale = (1 + 0.08 * k, 1 + 0.08 * k, 1 - 0.30 * k)
        for side, sign in (("l", 1), ("r", -1)):
            n["arm." + side].rotation_euler = (0, -sign * 0.8 * k, 0)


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
