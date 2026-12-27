"""The Icehouse: three props, a white-blue lantern and the frost vent; Frostling, Rime Spitter
and Snowroller, re-dressed from the crypt's fiends; and the last boss, the Hoarfrost Hog."""
include("redress.py")
include("regalia.py")

SNOW = painted("snow", 9, None, 0.85, 1.15, 1.25, 0.75, 0.2, 0.8, RIM)
ICE = painted("ice", 6, None, 0.6, 1.35, 2.0, 0.6, 0.8, 0.9, RIM)
FUR = painted("fur", 34, (1, 0.35, 1), 0.7, 1.3, 1.6, 0.5, 0.0, 0.85, RIM)
PLUME = painted("plume", 26, None, 0.75, 1.25, 1.4, 0.55, 0.15, 0.8, RIM)
BEAK = painted("beak", 30, None, 0.85, 1.15, 1.5, 0.5, 0.35, 0.4)
FROST, FROST_DARK, WHITE = (0.25, 0.55, 0.82), (0.07, 0.22, 0.52), (0.76, 0.86, 0.95)
ICICLE = (0.45, 0.85, 1.0)
PLUMAGE, SCALP, RUFF, KERATIN, SHANK = (0.022, 0.045, 0.19), (0.17, 0.15, 0.30), (0.50, 0.62, 0.76), (0.045, 0.045, 0.070), (0.36, 0.34, 0.38)


def icicle(a, b, r, color=ICICLE, glow=0.22, tip=0.004):
    return rod(a, b, r, color, seg=6, r2=tip, emit=glow, rough=0.2)


# ---------------------------------------------------------------- Frostling
def frostling(root):
    eyes_in((0.66, 0.04, 1.0))
    made = len(objs)
    n = mudling(root)
    recolor(objs[made:], [(TEAL, FROST), (TEAL_DARK, FROST_DARK), (SLATE, None), ((0.30, 0.40, 0.04), None),
                          ((0.55, 0.62, 0.08), None)])
    b = n["body"]
    put(b, orb(0.30, (0, 0.06, 0.34), WHITE, SNOW, (1.08, 1.0, 0.72), 3, 0.05))
    for base, tip, r in (((0.0, -0.02, 0.50), (0.0, -0.10, 0.80), 0.065), ((0.13, 0.03, 0.47), (0.25, 0.0, 0.70), 0.05),
                         ((-0.13, 0.03, 0.47), (-0.27, 0.02, 0.68), 0.05), ((0.0, 0.18, 0.46), (0.02, 0.36, 0.66), 0.05)):
        put(b, icicle(base, tip, r))
    for k in (-1, 1):
        put(b, spike((k * 0.27, -0.05, 0.34), (k * 0.50, -0.02, 0.48), 0.085, FROST, CLAY, tip=0.008, seg=10))
    for x, long in ((-0.19, 0.10), (-0.075, 0.06), (0.06, 0.075), (0.18, 0.12)):  # frozen to its brow
        put(b, icicle((x, -0.345, 0.355 + abs(x) * 0.4), (x * 1.03, -0.365, 0.355 + abs(x) * 0.4 - long), 0.020))
    return n


# ---------------------------------------------------------------- Rime Spitter
def quill(a, b, wide, out, color, seed=1, frozen=0.0, material=None):
    """One torn feather from `a` to `b`, flat across `out`; `frozen` adds a spine of ice at its tip."""
    a, b, out = Vector(a), Vector(b), Vector(out)
    rng = random.Random(seed)
    along = (b - a).normalized()
    side = along.cross(out).normalized()
    flat = side.cross(along).normalized()
    bm = bmesh.new()
    rows = []
    for t, w in ((0, 0.45), (0.2, 0.9), (0.4, 1.0), (0.55, 0.95), (0.62, 0.70), (0.78, 0.78), (0.84, 0.48), (1, 0.03)):
        mid = a.lerp(b, t) + flat * (0.10 * math.sin(math.pi * t) * wide)
        l, r_ = (w * wide * 0.5 * rng.uniform(0.72, 1.1) for _ in range(2))
        rows.append([bm.verts.new(p) for p in (mid - side * l, mid + flat * wide * 0.13 * w, mid + side * r_, mid - flat * wide * 0.10 * w)])
    for p, q in zip(rows, rows[1:]):
        for i in range(4):
            bm.faces.new((p[i], p[(i + 1) % 4], q[(i + 1) % 4], q[i]))
    bm.faces.new(rows[0][::-1])
    bm.faces.new(rows[-1])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    made = [made_of(bm, material or PLUME, color, seed, smooth=False)]
    if frozen:
        made.append(icicle(a.lerp(b, 0.72) + flat * wide * 0.08, b + along * frozen, wide * 0.20))
    return made


def rimespitter(root):
    """A starved vulture on the joints of the Puffcap: a high hunched back, the bare head thrust forward
    over a frozen ruff, a hooked beak, wings in rags."""
    n = {}
    rng = random.Random(27)
    b = n["body"] = empty((0, 0, 0.10), root)
    put(b, loft([(0.06, 0, 0.07, 0.09, 0.09), (0.16, 0, 0.06, 0.17, 0.18), (0.32, 0, 0.06, 0.205, 0.22), (0.48, 0, 0.06, 0.23, 0.22),
                 (0.62, 0, 0.07, 0.20, 0.17), (0.72, 0, 0.07, 0.10, 0.09)], PLUMAGE, GRIM, seed=4, dent=0.03))
    for row, (z, r, count) in enumerate(((0.42, 0.205, 7), (0.30, 0.20, 6))):  # breast feathers
        for i in range(count):
            a = math.radians(-90 + (i - (count - 1) / 2) * 24)
            way_ = Vector((math.cos(a), math.sin(a), 0))
            at = Vector((0, 0.05, z)) + way_ * r
            put(b, *quill(at, at + way_ * 0.05 + Vector((0, 0, -rng.uniform(0.14, 0.22))), 0.10, way_, jit(rng, PLUMAGE, 0.8, 1.7), i + row * 9))
    for i in range(13):  # the ruff
        a = math.radians(-90 + (i - 6) * 25)
        way_ = Vector((math.cos(a), 0.8 * math.sin(a), 0.42 * math.sin(a) + 0.05))
        at = Vector((0, -0.09, 0.545)) + way_ * 0.09
        put(b, *quill(at, at + way_ * rng.uniform(0.15, 0.23) + Vector((0, -0.02, -0.05)), 0.105, (0, -0.8, 0.6), jit(rng, RUFF, 0.7, 1.05), 40 + i))
    for row, (z, y, count) in enumerate(((0.73, 0.09, 5), (0.63, 0.17, 5), (0.52, 0.21, 6), (0.40, 0.22, 6), (0.28, 0.20, 5))):  # the back, in tatters
        for i in range(count):
            a = math.radians(90 + (i - (count - 1) / 2) * 34)
            way_ = Vector((math.cos(a), math.sin(a), 0))
            at = Vector((0, 0.05, z)) + way_ * y * 0.92
            put(b, *quill(at, at + way_ * 0.085 + Vector((0, 0, -rng.uniform(0.15, 0.24))), 0.125, way_, jit(rng, PLUMAGE, 0.7, 1.6), 120 + i + row * 9))
    for i in range(5):  # tail
        x = (i - 2) * 0.05
        put(b, *quill((x, 0.20, 0.24), (x * 2.4, 0.345, 0.04 - 0.02 * (i % 2)), 0.09, (0, 0.5, 1), jit(rng, PLUMAGE, 0.7, 1.4), 60 + i))
    for at, lean, long in (((0.05, 0.10, 0.70), (0.25, 0.1, 1), 0.15), ((-0.07, 0.12, 0.68), (-0.45, 0.1, 1), 0.13), ((0.0, 0.20, 0.60), (0.0, 0.7, 1), 0.12)):
        put(b, icicle(at, Vector(at) + Vector(lean).normalized() * long, 0.040))  # rime on its back
    head = n["head"] = empty((0, 0.01, 0.60), b)
    put(head, spike((0, -0.03, -0.09), (0, -0.20, 0.0), 0.095, SCALP, GNARLED, tip=0.078, seg=12),
        orb(0.142, (0, -0.255, 0.055), SCALP, GNARLED, (0.94, 1.18, 0.84), 6, 0.03))
    scowl(head, (0, -0.385, 0.090), 0.125, 0.070, (0.10, 0.085, 0.19), GNARLED, 0.050, 0.12, 8)
    for k in (-1, 1):
        eye(head, (k * 0.075, -0.383, 0.070), 0.040, (0.20, 0.90, 1.0), 2.4)
    mouth = n["mouth"] = empty((0, -0.37, 0.02), head)
    put(mouth, spike((0, 0.03, 0.01), (0, -0.16, 0.0), 0.068, KERATIN, BEAK, tip=0.045, seg=12),
        spike((0, -0.145, 0.005), (0, -0.220, -0.045), 0.050, KERATIN, BEAK, tip=0.034, seg=12),
        spike((0, -0.210, -0.03), (0, -0.195, -0.165), 0.036, KERATIN, BEAK, tip=0.003, seg=10),
        spike((0, 0.03, -0.05), (0, -0.155, -0.080), 0.045, KERATIN, BEAK, tip=0.010, seg=10))
    for y, long in ((-0.04, 0.05), (-0.10, 0.075)):  # what it spits freezes to its beak
        for k in (-1, 1):
            put(mouth, icicle((k * 0.040, y, -0.025), (k * 0.045, y, -0.045 - long), 0.013))
    for base, tip, r in (((0.0, -0.30, 0.15), (0.0, -0.30, 0.29), 0.036), ((0.045, -0.25, 0.15), (0.11, -0.22, 0.27), 0.034),
                         ((-0.05, -0.25, 0.15), (-0.12, -0.20, 0.25), 0.034), ((0.01, -0.20, 0.14), (0.03, -0.06, 0.23), 0.036),
                         ((0.09, -0.22, 0.11), (0.19, -0.16, 0.18), 0.028), ((-0.09, -0.21, 0.11), (-0.18, -0.14, 0.18), 0.028)):
        put(head, icicle(base, tip, r))
    n["cap"] = empty((0, 0, 0), head)
    for s, k in (("l", 1), ("r", -1)):
        leg = n["leg." + s] = empty((k * 0.11, 0, 0.10), root)
        put(leg, orb(0.075, (0, 0.03, 0.12), PLUMAGE, PLUME, (0.9, 1.0, 1.25), 3),
            spike((0, 0.02, 0.08), (0, 0.0, -0.075), 0.026, SHANK, GNARLED, tip=0.020))
        for x, y in ((-0.075, -0.13), (0.0, -0.16), (0.075, -0.13), (0.0, 0.10)):
            mid = Vector((x, y, -0.072))
            put(leg, spike((0, 0, -0.075), mid, 0.021, SHANK, GNARLED, tip=0.017),
                spike(mid, mid + Vector((x * 0.32, y * 0.28, -0.016)), 0.018, KERATIN, BEAK, tip=0.002))
        arm = n["arm." + s] = empty((k * 0.18, 0.04, 0.55), b)
        wrist = Vector((k * 0.115, 0.0, 0.08))
        put(arm, orb(0.095, (0, 0, 0.0), PLUMAGE, PLUME, seed=4), spike((0, 0, 0), wrist, 0.075, PLUMAGE, PLUME, tip=0.050, seg=12),
            icicle(wrist, wrist + Vector((k * 0.035, 0, 0.10)), 0.032))
        for i in range(7):  # rags from the wrist inwards, the outer ones longest
            t = i / 6
            at = wrist * (1 - 0.95 * t) + Vector((0, 0.012 * (i % 2), 0))
            long = (0.50, 0.43, 0.49, 0.38, 0.42, 0.30, 0.33)[i]
            tip = at + Vector((k * (0.11 - 0.10 * t), 0.03, -1)).normalized() * long
            put(arm, *quill(at, tip, 0.095, (0, -1, 0), jit(rng, PLUMAGE, 0.75, 1.9), 80 + i, 0.05 if i in (0, 2, 4) else 0.0))
        for i in range(5):  # the short ones over them
            at = wrist * (1 - 0.22 * i) + Vector((0, -0.045, 0.01))
            put(arm, *quill(at, at + Vector((k * 0.03, -0.015, -0.19 - 0.03 * (i % 2))), 0.085, (0, -1, 0), jit(rng, PLUMAGE, 1.2, 2.1), 95 + i))
        for i in range(5):  # and those that fold back along the flank
            at = Vector((k * (0.10 - 0.012 * i), 0.01 + 0.038 * i, 0.055 - 0.012 * i))
            put(arm, *quill(at, at + Vector((k * 0.06, 0.05 + 0.025 * i, -0.36 + 0.05 * (i % 2) + 0.03 * i)), 0.095, (k, 0.2, 0), jit(rng, PLUMAGE, 0.8, 1.8), 105 + i))
    puff = n["puff"] = empty((0, -0.4, 0.42), root)
    r = random.Random(8)
    for _ in range(11):
        at = (r.uniform(-0.13, 0.13), r.uniform(-0.12, 0.06), r.uniform(-0.09, 0.14))
        put(puff, ball(r.uniform(0.025, 0.055), at, (0.70, 0.92, 1.0), emit=0.55))
    return n


def pose_rimespitter(n, clip, t):
    pose_puffcap(n, clip, t)
    mouth = n["mouth"]
    mouth.scale = (1 + (mouth.scale.x - 1) * 0.4,) * 3
    for side, k in (("l", 1), ("r", -1)):
        if clip == "walk":  # the wings drag, and lift a little at each step
            n["arm." + side].rotation_euler = (0, -k * (0.02 + 0.12 * abs(math.sin(2 * math.pi * t))), 0)
        elif clip == "attack":  # half spread while it gathers breath
            n["arm." + side].rotation_euler.y *= 0.30
        # Its thighs sink with the body that comes down on them.
        n["leg." + side].scale = (1, 1, 1 - 0.8 * [0.15, 0.45, 0.75, 1.0][round(t * 3)] if clip == "die" else 1)
    if clip == "attack" and n["head"].rotation_euler.x < 0:  # it glowers instead of looking up
        n["head"].rotation_euler.x *= 0.2
    n["puff"].location.y -= 0.12


# ---------------------------------------------------------------- Snowroller
def snowroller(root):
    eyes_in((0.66, 0.04, 1.0))
    made = len(objs)
    n = boulderback(root)
    b = n["body"]
    for o in objs[made:]:
        if o.data and o.parent == b and o.name.startswith(("block", "cone")):
            o.hide_render = True
    recolor(objs[made:], [(INDIGO, FROST), (INDIGO_DARK, FROST_DARK), (PALE, (0.86, 0.78, 0.55))])
    # The snowball on its back; it spins in the charge.
    shell = n["shell"] = empty((0, 0.14, 0.27), b)
    put(shell, orb(0.45, (0, 0, 0), WHITE, SNOW, (1.02, 1.0, 0.95), 4, 0.05))
    for tilt in (0.0, 2.1):
        put(shell, dress(ring((0, 0, 0), 0.445, 0.032, FROST, rot=(tilt, 0.25, 0)), ICE, FROST))
    rng = random.Random(16)
    for i in range(13):
        z = 1 - 2 * (i + 0.5) / 13
        a = i * 2.39996
        way_ = Vector((math.cos(a) * math.sqrt(1 - z * z), math.sin(a) * math.sqrt(1 - z * z), z))
        if i % 2:
            put(shell, orb(rng.uniform(0.09, 0.14), way_ * 0.39, jit(rng, WHITE, 0.85, 1.05), SNOW, seed=i, lumps=0.05))
        else:
            put(shell, icicle(way_ * 0.38, way_ * 0.64, 0.055, tip=0.002))
    return n


def pose_snowroller(n, clip, t):
    pose_boulderback(n, clip, t)
    n["shell"].rotation_euler = (2 * math.pi * t if clip == "charge" else 0, 0, 0)
    if clip == "die":
        k = [0.2, 0.55, 0.85, 1.0][round(t * 3)]
        n["shell"].rotation_euler = (0.5 * k, 0.3 * k, 0)


# ---------------------------------------------------------------- the Hoarfrost Hog
HIDE, HIDE_DARK, TUSK, SNOUT = (0.085, 0.13, 0.36), (0.035, 0.05, 0.17), (0.92, 0.84, 0.62), (0.55, 0.30, 0.55)


BLANKET, BRAID, IRON_H, LEATHER = (0.20, 0.018, 0.075), (0.60, 0.42, 0.12), (0.26, 0.27, 0.34), (0.13, 0.060, 0.032)
TRUNK = [(-0.55, -0.04, 0.22, 0.22), (-0.34, 0.0, 0.46, 0.45), (0.02, 0.06, 0.52, 0.52), (0.40, -0.02, 0.45, 0.42), (0.64, -0.05, 0.20, 0.20)]


def trunk_at(a, y, off=0.0):
    """A place on the hog's body, or `off` before it; `a` in degrees, 90 is the spine."""
    y_ = min(max(y, -0.549), 0.639)
    k = next(i for i in range(len(TRUNK) - 1) if y_ < TRUNK[i + 1][0])
    (y0, *low), (y1, *high) = TRUNK[k], TRUNK[k + 1]
    t = ease((y_ - y0) / (y1 - y0))
    z, rx, rz = (mix(p, q, t) for p, q in zip(low, high))
    return Vector(((rx + off) * math.cos(math.radians(a)), y, z + (rz + off) * math.sin(math.radians(a))))


def fur(tufts, seed=1):
    """Locks of hair as one mesh: (root, way out, way it falls, length, width, colour). Pale at the tip."""
    rng = random.Random(seed)
    bm = bmesh.new()
    colors = []
    steps = 5
    for at, out, fall, long, wide, color in tufts:
        out, fall = out.normalized(), fall.normalized()
        side = fall.cross(out).normalized()
        fall = (fall + side * rng.uniform(-0.22, 0.22)).normalized()
        side = fall.cross(out).normalized()
        rows = []
        for i in range(steps):
            t = i / steps
            mid = at + fall * (long * t) + out * (wide * 0.55 * math.sin(math.pi * (0.25 + 0.75 * t)) - 0.02 * t)
            half = wide * 0.5 * (1 - t**2.2) * (0.75 + 0.6 * t * (1 - t) * 2)
            rows.append([bm.verts.new(p) for p in (mid - side * half, mid + out * half * 0.55, mid + side * half, mid - out * half * 0.3)])
        tip = bm.verts.new(at + fall * long + out * (wide * 0.12))
        for i in range(steps - 1):
            for k in range(4):
                bm.faces.new((rows[i][k], rows[i][(k + 1) % 4], rows[i + 1][(k + 1) % 4], rows[i + 1][k]))
                colors.append((color, i / steps))
        for k in range(4):
            bm.faces.new((rows[-1][k], rows[-1][(k + 1) % 4], tip))
            colors.append((color, 1.0))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    o = made_of(bm, TINTED_FUR, seed=seed)
    tint_faces(o, [tuple(mix(c * 0.8, c * 1.2 + e, t * t) for c, e in zip(color, (0.13, 0.20, 0.25))) for color, t in colors])
    return o


def blanket(k):
    """One half of a war blanket, from the spine down one flank: braid, stripes and frozen tatters."""
    torn = rag(50 + k, 9, 0.24)

    def at(u, v):
        y = mix(-0.30, 0.40, u) + 0.03 * v * (u - 0.5)
        v_ = v * torn(u)
        a = 90 - k * 118 * min(v_, 0.80) / 0.80
        p = trunk_at(a, y, 0.045 + 0.022 * folds(u, 6, 2.0 + k) * ease(v_ * 1.5))
        # Below the widest place it hangs straight.
        return p - Vector((0, 0, 0.75 * max(0.0, v_ - 0.80)))

    def tint(u, v):
        if min(u, 1 - u) < 0.035 or v > 0.95 or 0.86 < v < 0.885:
            return BRAID
        if v > 0.90:
            return (0.50, 0.62, 0.75)  # rime in the hem
        if 0.60 < v < 0.625 or 0.72 < v < 0.745 or (0.625 < v < 0.72 and abs((u * 9) % 1.0 - 0.5) < 0.42 - abs(v - 0.6725) * 9 and abs((u * 9) % 1.0 - 0.5) > 0.22 - abs(v - 0.6725) * 9):
            return BRAID
        return tuple(c * (1.25 - 0.45 * v) for c in BLANKET)
    return sheet(at, 110, 90, tint, out=k, move=0.10, ripples=0.3, thick=0.018)


def hog(root):
    n = {}
    b = n["body"] = empty((0, 0, 0.55), root)
    put(b, loft([(-0.55, 0, -0.04, 0.22, 0.22), (-0.34, 0, 0.0, 0.46, 0.45), (0.02, 0, 0.06, 0.52, 0.52),
                 (0.40, 0, -0.02, 0.45, 0.42), (0.64, 0, -0.05, 0.20, 0.20)], HIDE_DARK, FUR, axis="y", seg=34, seed=5, dent=0.03))
    # The coat, lock over lock from the rump to the neck.
    rng = random.Random(3)
    tufts = []
    for row in range(15):
        y = 0.60 - row * 0.078
        for i in range(36):
            a = -200 + (i + 0.5 * (row % 2)) * 360 / 36 + rng.uniform(-4, 4)
            up = math.sin(math.radians(a))
            if -0.27 < y < 0.36 and up > -0.15:
                continue  # under the blanket
            p, q = trunk_at(a, y, -0.02), trunk_at(a, y, 0.10)
            color = jit(rng, HIDE if rng.random() < 0.8 else (0.16, 0.26, 0.50), 0.8, 1.25)
            tufts.append((p, q - p, Vector((0, 0.75, -0.55 if up > -0.2 else -1.0)) + (q - p) * 2, rng.uniform(0.17, 0.25), rng.uniform(0.060, 0.085), color))
    for i in range(26):  # over the end of the trunk
        a, d_ = i * 2.39996, 0.035 * math.sqrt(i + 0.5)
        tufts.append((Vector((d_ * math.cos(a), 0.62, -0.05 + d_ * math.sin(a))), Vector((0, 1, 0)), Vector((0.3 * math.cos(a), 0.45, -1)), 0.19, 0.075, jit(rng, HIDE, 0.8, 1.2)))
    for k in range(50):  # shaggy skirts along the flanks
        side = -1 if k % 2 else 1
        y = -0.44 + 0.039 * (k // 2) + rng.uniform(-0.02, 0.02)
        tufts.append((Vector((side * 0.41, y, -0.15 if -0.32 < y < 0.42 else -0.02)), Vector((side, 0, 0.1)), Vector((side * 0.12, 0.22, -1)), rng.uniform(0.22, 0.31), rng.uniform(0.065, 0.09),
                      jit(rng, HIDE if k % 5 else (0.35, 0.55, 0.80), 0.85, 1.15)))
    put(b, fur(tufts, 4))
    # A torn war blanket, girths and rings, all from a hunt that went wrong.
    cloths = n["cloths"] = [blanket(1), blanket(-1)]
    put(b, *cloths)
    for y in (-0.21, 0.30):
        put(b, pipe([trunk_at(a, y, 0.075) for a in range(0, 360, 10)], 0.034, LEATHER, DULL, closed=True, flat=0.4),
            studs([(trunk_at(a, y, 0.090), trunk_at(a, y, 1.0) - trunk_at(a, y)) for a in (-30, -10, 10, 30, 150, 170, 190, 210)], 0.018, BRAID, HOG_METAL))
        for a in (20, 160):
            put(b, pipe([trunk_at(a - 5, y - 0.035, 0.10), trunk_at(a + 5, y - 0.035, 0.10), trunk_at(a + 5, y + 0.035, 0.10), trunk_at(a - 5, y + 0.035, 0.10)], 0.012, BRAID, HOG_METAL, closed=True, seg=6))
    # Icicles that grew on the hem.
    for k in (-1, 1):
        for i in range(8):
            u = -0.26 + 0.088 * i + rng.uniform(-0.02, 0.02)
            p = trunk_at(90 - k * 118, u, 0.05) + Vector((0, 0, -0.08))
            put(b, icicle(p, p - Vector((-k * 0.01, 0, rng.uniform(0.10, 0.20))), 0.022))
    # A mantle of hoarfrost over the shoulders, with a crest of ice down the spine.
    put(b, orb(0.44, (0, -0.02, 0.33), WHITE, SNOW, (0.90, 0.98, 0.82), 6, 0.11),
        orb(0.30, (0, 0.36, 0.23), WHITE, SNOW, (0.95, 0.95, 0.80), 7, 0.09))
    for y, z, long, r in ((-0.36, 0.40, 0.32, 0.075), (-0.17, 0.53, 0.45, 0.095), (0.05, 0.57, 0.42, 0.09),
                          (0.26, 0.48, 0.34, 0.08), (0.45, 0.33, 0.25, 0.06)):
        put(b, icicle((0, y, z - 0.08), (0, y + long * 0.45, z + long * 0.85), r))
        for k in (-1, 1):
            put(b, icicle((k * 0.20, y + 0.05, z - 0.14), (k * (0.22 + long * 0.55), y + 0.05 + long * 0.35, z - 0.14 + long * 0.55), r * 0.65),
                icicle((k * 0.09, y + 0.09, z - 0.10), (k * (0.10 + long * 0.22), y + 0.09 + long * 0.35, z - 0.08 + long * 0.45), r * 0.42))
    # The stump of a harpoon with a rag of its flag.
    foot, top = Vector((-0.17, 0.30, 0.30)), Vector((-0.29, 0.43, 0.70))
    put(b, pipe([foot, top], 0.020, (0.24, 0.13, 0.06), DULL, seg=8), pipe([top - (top - foot) * 0.13, top - (top - foot) * 0.06], 0.030, IRON_H, HOG_METAL),
        *[spike(top, top + Vector(d), 0.012, (0.42, 0.27, 0.13), DULL) for d in ((-0.02, 0.0, 0.05), (0.012, 0.012, 0.035))])
    torn = rag(9, 4, 0.4)
    flag = n["flag"] = empty(top - (top - foot) * 0.10, b)
    flag_cloth = sheet(lambda u, v: Vector((-0.02 * v, 0.025 * folds(u, 2, 1.0) * v + 0.30 * v * torn(u) * 0.75, -0.17 * u - 0.16 * v * v * torn(u))) + (foot - top) * (0.10 * u), 22, 24,
                       lambda u, v: BRAID if u < 0.08 or v > 0.92 else BLANKET, move=0.12, ripples=0.6)
    put(flag, flag_cloth)
    cloths.append(flag_cloth)
    # The tail, with a tuft.
    put(b, pipe(curve([(0, 0.62, 0.02), (0.04, 0.73, 0.10), (-0.02, 0.80, 0.16), (0.02, 0.84, 0.10)], 16), lambda t: 0.050 - 0.022 * t, HIDE, FUR),
        fur([(Vector((0.02, 0.83, 0.11)), Vector((math.cos(q), 0.4, math.sin(q))), Vector((0.35 * math.cos(q), 0.5, -0.8 + 0.3 * math.sin(q))), 0.17, 0.07, HIDE) for q in (0, 1.2, 2.4, 3.6, 4.8)], 6))
    # The collar he broke loose from, and its chains.
    ring_at = [Vector((0.415 * math.cos(math.radians(a)), -0.43 + 0.10 * math.sin(math.radians(a)), 0.0 + 0.405 * math.sin(math.radians(a)))) for a in range(0, 360, 10)]
    put(b, pipe(ring_at, 0.048, IRON_H, HOG_METAL, closed=True, flat=0.75, seg=10),
        *[spike(p + (p - Vector((0, -0.43, 0))).normalized() * 0.03, p + (p - Vector((0, -0.43, 0))).normalized() * 0.145, 0.034, IRON_H, HOG_METAL, tip=0.004)
          for p in ring_at[1::5]])
    for name, k, long in (("chain.l", 1, 0.44), ("chain.r", -1, 0.36)):
        joint = n[name] = empty((k * 0.475, -0.50, -0.10), b)
        put(joint, dress(ring((0, 0, 0), 0.050, 0.015, IRON_H, rot=(math.pi / 2, 0, 0.3 * k)), HOG_METAL, IRON_H),
            chain([(0, 0, -0.03), (k * 0.03, 0.015, -long)], IRON_H, HOG_METAL, long=0.112, wide=0.078, wire=0.0165),
            icicle((k * 0.02, 0.0, -long * 0.55), (k * 0.02, 0.0, -long * 0.55 - 0.11), 0.018))
    head = n["head"] = empty((0, -0.52, 0.04), b)
    put(head, orb(0.34, (0, -0.10, 0.0), HIDE_DARK, FUR, (1.0, 0.96, 0.92), 9, 0.02),
        slab((0.46, 0.15, 0.10), (0, -0.335, 0.165), WHITE, SNOW, 4, (0.35, 0, 0), r=0.045, chip=0.05),
        loft([(-0.58, 0, -0.10, 0.15, 0.13), (-0.53, 0, -0.097, 0.158, 0.14), (-0.50, 0, -0.093, 0.172, 0.153), (-0.46, 0, -0.088, 0.170, 0.152), (-0.43, 0, -0.084, 0.188, 0.168),
              (-0.38, 0, -0.078, 0.188, 0.168), (-0.26, 0, -0.06, 0.21, 0.19)], SNOUT, SKINLIKE, axis="y", seed=2),
        orb(0.17, (0, -0.575, -0.10), SNOUT, SKINLIKE, (1.0, 0.45, 0.88), 3),
        pipe([(0.150 * math.cos(q), -0.625 - 0.012 * abs(math.sin(q)), -0.10 + 0.132 * math.sin(q)) for q in (i * math.pi / 14 for i in range(28))], 0.018, tuple(c * 1.2 for c in SNOUT), SKINLIKE, closed=True),
        slab((0.30, 0.30, 0.12), (0, -0.36, -0.26), HIDE_DARK, FUR, 5, r=0.05),
        # The ring through his snout.
        pipe([(0.062 * math.cos(q), -0.668 - 0.018 * math.sin(q), -0.165 + 0.062 * math.sin(q)) for q in (math.radians(d) for d in range(-205, 26, 10))], 0.0145, BRAID, HOG_METAL))
    mane = []
    for ring_, (y, r, long) in enumerate(((0.06, 0.33, 0.25), (-0.06, 0.34, 0.24), (-0.17, 0.32, 0.20), (-0.27, 0.275, 0.15))):
        for i in range(27):
            a = math.radians((i + 0.5 * (ring_ % 2)) * 360 / 27 + rng.uniform(-5, 5))
            way = Vector((math.cos(a), -0.10, 0.95 * math.sin(a)))
            if ring_ == 3 and -2.6 < a - 2 * math.pi < -0.5:
                continue
            if ring_ >= 2 and abs(way.x) < 0.75 and way.z > 0 and ring_ == 3:
                continue
            mane.append((Vector((way.x * (r - 0.02), y - 0.10 + 0.08, way.z * (r - 0.02) * 0.95)), way, Vector((way.x * 0.45, 0.85, way.z * 0.30 - 0.35)), long * rng.uniform(0.85, 1.15),
                         rng.uniform(0.060, 0.080), jit(rng, HIDE if rng.random() < 0.8 else (0.18, 0.30, 0.55), 0.85, 1.25)))
    put(head, fur(mane, 8))
    for k in (-1, 1):
        # Tusks, ringed with age and shod in iron, and a second, smaller pair.
        line = curve([(k * 0.17, -0.36, -0.23), (k * 0.31, -0.48, -0.235), (k * 0.415, -0.55, -0.14), (k * 0.445, -0.57, 0.01), (k * 0.415, -0.56, 0.16)], 26)
        put(head, pipe(line, lambda t: 0.080 * (1 - t) ** 0.75 + 0.003 + 0.0035 * math.sin(t * 70) * (1 - t), TUSK, HORN, seg=14),
            pipe(line[8:11], 0.079, IRON_H, HOG_METAL, seg=14), pipe(line[13:15], 0.062, BRAID, HOG_METAL, seg=14),
            pipe(curve([(k * 0.15, -0.46, -0.19), (k * 0.215, -0.55, -0.17), (k * 0.225, -0.58, -0.06)], 10), lambda t: 0.036 * (1 - t) + 0.003, TUSK, HORN),
            orb(0.045, (k * 0.065, -0.655, -0.085), BLACK, DULL, (0.8, 0.5, 1.1)),
            orb(0.075, (k * 0.165, -0.375, 0.065), BLACK, DULL, (1, 0.6, 0.85)),
            ball(0.050, (k * 0.165, -0.41, 0.065), (0.30, 0.95, 1.0), scale=(1, 0.6, 0.8), emit=2.3),
            slab((0.17, 0.07, 0.045), (k * 0.165, -0.405, 0.125), HIDE_DARK, FUR, 6, (0, k * -0.35, 0), r=0.018),
            # Ears like leaves, one with a notch and an earring.
            sheet(lambda u, v, k=k: Vector((k * (0.22 + 0.24 * v), -0.05 + 0.06 * v, 0.20 + 0.30 * v)) + Vector((k * 0.75, 0.0, -0.6)) * ((u - 0.5) * 0.24 * math.sin(math.pi * min(1, 0.22 + 0.78 * v)) ** 0.8)
                  + Vector((0, 0.10, 0)) * ((2 * u - 1) ** 2 * math.sin(math.pi * v) - 0.4), 16, 18,
                  lambda u, v: tuple(c * 0.9 for c in SNOUT) if abs(u - 0.5) < 0.30 and v < 0.85 else HIDE, TINTED_FUR, thick=0.035, still=True,
                  gone=(lambda u, v: u > 0.80 and 0.50 < v < 0.64) if k > 0 else None))
        put(head, *[icicle((k * x, -0.40 + d, -0.30), (k * x * 1.06, -0.42 + d, -0.30 - long), r) for x, d, long, r in ((0.10, 0, 0.18, 0.035), (0.04, -0.05, 0.12, 0.026), (0.14, 0.09, 0.11, 0.024))])
        for i in range(4):
            put(head, pipe(curve([(k * 0.13, -0.50, -0.04 - 0.022 * i), (k * 0.22, -0.54, -0.01 - 0.035 * i), (k * 0.27, -0.55, -0.03 - 0.055 * i)], 6), 0.0055, WHITE, SNOW, seg=5))
    put(head, dress(ring((-0.405, -0.02, 0.33), 0.040, 0.011, BRAID, rot=(math.pi / 2, 0, 0.5)), HOG_METAL, BRAID))
    for part, y in (("front", -0.30), ("back", 0.40)):
        for s, k in (("l", 1), ("r", -1)):
            leg = n[part + "." + s] = empty((k * 0.33, y, 0.42), root)
            put(leg, spike((0, 0, 0.12), (k * 0.02, 0, -0.24), 0.16, HIDE_DARK, FUR, tip=0.095, seg=14))
            # Cloven hooves under feathers of hair and snow.
            for d in (-1, 1):
                put(leg, loft([(-0.415, k * 0.02 + d * 0.062, -0.055, 0.060, 0.120), (-0.37, k * 0.02 + d * 0.060, -0.050, 0.058, 0.112), (-0.27, k * 0.02 + d * 0.050, -0.020, 0.050, 0.085)],
                              (0.045, 0.045, 0.085), HOOF, seg=16, seed=20 + k))
            locks = []
            for ring_, (z, r, long) in enumerate(((0.02, 0.150, 0.17), (-0.08, 0.135, 0.16), (-0.17, 0.125, 0.14))):
                for i in range(13):
                    a = (i + 0.5 * (ring_ % 2)) * 2 * math.pi / 13
                    way = Vector((math.cos(a), math.sin(a), 0.1))
                    locks.append((Vector((k * 0.02 + r * 0.9 * way.x, r * 0.9 * way.y, z)), way, Vector((way.x * 0.35, way.y * 0.35 + 0.1, -1)), long, 0.062, jit(rng, HIDE, 0.85, 1.25)))
            put(leg, fur(locks, 30 + k), orb(0.118, (k * 0.02, -0.015, -0.285), WHITE, SNOW, (1.08, 1.12, 0.36), seed=k + 3, lumps=0.08))
    # An iron on one foreleg, with the end of its chain.
    leg = n["front.l"]
    put(leg, pipe([(0.02, 0, -0.165), (0.02, 0, -0.225)], 0.142, IRON_H, HOG_METAL, seg=20),
        chain(curve([(0.15, 0.02, -0.20), (0.21, 0.07, -0.33), (0.20, 0.17, -0.395), (0.26, 0.27, -0.395)], 14), IRON_H, HOG_METAL, long=0.100, wide=0.070, wire=0.0150))
    return n


HOG_METAL = painted("hog-metal", 26, None, 0.7, 1.3, 1.8, 0.4, 0.45, 0.5, RIM)
HOOF = painted("hoof", 22, (1, 1, 0.3), 0.7, 1.3, 1.7, 0.45, 0.35, 0.6, RIM)


def rattle(n, w, back=0.0, lift=0.0, still=1.0):
    """Blanket, flag and chains of the hog, after his joints are set."""
    *halves, flag = n["cloths"]
    sway(halves, w=w, ripple=still, y=0.5 * back, flare=lift + 0.15 * back)
    sway([flag], w=w, ripple=1.4 * still, y=0.6 * back, x=0.3 * still * math.sin(w))
    tilt = n["body"].rotation_euler
    for name, late in (("chain.l", 0.0), ("chain.r", 1.2)):
        n[name].rotation_euler = (-0.85 * tilt[0] + 0.55 * back + 0.14 * still * math.sin(w - late), -0.85 * tilt[1] + 0.08 * still * math.cos(w - late), 0)


def pose_hog(n, clip, t):
    b, head = n["body"], n["head"]
    w = 2 * math.pi * t
    s, c = math.sin(w), math.cos(w)
    b.location, b.scale, b.rotation_euler = (0, 0, 0.55), (1, 1, 1), (0, 0, 0)
    head.location, head.rotation_euler = (0, -0.52, 0.04), (0, 0, 0)
    legs = [(n[f"{part}.{side}"], part, k, y, phase) for part, side, k, y, phase in
            (("front", "l", 1, -0.30, 0), ("front", "r", -1, -0.30, math.pi),
             ("back", "l", 1, 0.40, math.pi), ("back", "r", -1, 0.40, 0))]
    for leg, part, k, y, _ in legs:
        leg.location, leg.rotation_euler = (k * 0.33, y, 0.42), (0, 0, 0)
    back, lift, still = 0.0, 0.0, 1.0
    if clip == "walk":
        b.location.z = 0.55 + 0.035 * abs(s)
        b.rotation_euler = (0.035 * math.sin(2 * w), 0.06 * s, 0.03 * c)
        head.rotation_euler = (0.09 * math.sin(2 * w + 1), 0, -0.07 * c)
        for leg, part, k, y, phase in legs:
            leg.rotation_euler.x = 0.42 * math.cos(w + phase)
            leg.location.z = 0.42 + max(0, math.sin(w + phase)) * 0.11
    elif clip == "attack":
        # 0 to 2 rears up, 3 stamps down, 4 and 5 settles
        up, down = [(0.45, 0), (0.8, 0), (1, 0), (0, 1), (0, 0.55), (0, 0.15)][round(t * 5)]
        w, back, lift = 0.0, 0.2 * up, 0.5 * down
        b.rotation_euler = (-0.36 * up + 0.08 * down, 0, 0)
        b.location.z = 0.55 + 0.08 * up - 0.11 * down
        b.scale = (1 + 0.08 * down, 1 + 0.05 * down, 1 - 0.08 * down)
        head.rotation_euler = (-0.15 * up + 0.30 * down, 0, 0)
        for leg, part, k, y, _ in legs:
            if part == "front":
                leg.location = (k * (0.33 + 0.06 * down), y - 0.05 * up, 0.42 + 0.26 * up)
                leg.rotation_euler.x = -0.75 * up
            else:
                leg.rotation_euler.x = 0.20 * up
    elif clip == "charge":
        back = 1.0
        b.location = (0, -0.03, 0.52 + 0.09 * abs(s))
        b.rotation_euler = (0.14 + 0.10 * c, 0, 0)
        head.rotation_euler = (0.32, 0, 0)
        for leg, part, k, y, _ in legs:
            leg.rotation_euler.x = (0.85 if part == "front" else -0.85) * c + (0.12 if k > 0 else -0.12)
            leg.location.z = 0.42 + max(0, s if part == "front" else -s) * 0.17
    elif clip == "die":
        k = [0.2, 0.55, 0.85, 1.0][round(t * 3)]
        w, still = 0.0, 1 - k
        b.location.z = 0.55 - 0.26 * k
        b.scale = (1 + 0.06 * k, 1 + 0.03 * k, 1 - 0.22 * k)
        b.rotation_euler = (0, 0.30 * k, 0)
        head.rotation_euler = (0.45 * k, 0, 0.35 * k)
        head.location.z = 0.04 - 0.05 * k
        for leg, part, sign, y, _ in legs:
            leg.location = (sign * (0.33 + 0.18 * k), y + (-0.1 if part == "front" else 0.1) * k, 0.42 - 0.22 * k)
            leg.rotation_euler.y = -sign * 1.0 * k
    rattle(n, w, back, lift, still)


SKINLIKE = painted("snoutskin", 22, None, 0.75, 1.2, 1.5, 0.5, 0.3, 0.7, RIM)


# ---------------------------------------------------------------- props
def ice_shard(a, b, r, seed, color=(0.34, 0.64, 0.86)):
    o = rod(a, b, r, color, seg=6, r2=r * 0.12)
    return dress(o, ICE, color, seed)


def snow_at(x, y, r, seed, z=0.0):
    orb(r, (x, y, z), (0.74, 0.82, 0.92), SNOW, (1.15, 1.05, 0.42), seed, 0.05)


def ice_block():
    """Cut blocks of ice, stacked."""
    ground()
    rng = random.Random(5)
    for size, loc, turn in (((0.40, 0.36, 0.30), (-0.06, 0.04, 0.15), 0.25), ((0.26, 0.26, 0.23), (0.24, -0.18, 0.115), -0.4),
                            ((0.30, 0.28, 0.24), (-0.04, 0.05, 0.42), -0.2)):
        block(size, loc, hue(rng, (0.30, 0.60, 0.84), 0.9, 1.15), rng.randrange(99999), r=0.035, rough=0.008, chip=0.022,
              material=ICE, rot=(0, 0, turn))
    snow_at(-0.05, 0.05, 0.13, 3, 0.55)
    for x, y, r in ((-0.28, -0.16, 0.10), (0.10, -0.33, 0.07), (0.30, 0.10, 0.09)):
        snow_at(x, y, r, int(r * 100))


def frozen_crate():
    """A dull crate caught in ice: no brass and no light wood, so it does not look breakable."""
    ground()
    rng = random.Random(9)
    for k in range(4):
        w = 0.11
        at = -0.22 + w * (k + 0.5)
        for size, loc in (((w - 0.01, 0.03, 0.40), (at, -0.21, 0.20)), ((0.03, w - 0.01, 0.40), (0.21, at, 0.20))):
            _planks(None, size, loc, hue(rng, (0.10, 0.085, 0.09), 0.8, 1.2), 100 + k + int(loc[0] * 50))
    box((0.40, 0.40, 0.38), (0, 0, 0.19), (0.04, 0.035, 0.045))
    for z in (0.06, 0.34):
        _planks(None, (0.46, 0.035, 0.055), (0, -0.228, z), (0.13, 0.11, 0.12), 121)
        _planks(None, (0.035, 0.46, 0.055), (0.228, 0, z), (0.13, 0.11, 0.12), 122)
    snow_at(0, 0, 0.23, 7, 0.42)
    # The ice that holds it.
    for a, b, r in (((-0.27, -0.20, 0), (-0.30, -0.24, 0.36), 0.13), ((0.24, -0.24, 0), (0.30, -0.30, 0.24), 0.12),
                    ((0.28, 0.20, 0), (0.36, 0.24, 0.46), 0.13), ((-0.05, -0.27, 0), (-0.02, -0.33, 0.19), 0.09),
                    ((-0.20, 0.22, 0), (-0.28, 0.30, 0.56), 0.14)):
        ice_shard(a, b, r, int(r * 1000))
    for x in (-0.14, -0.03, 0.10):
        icicle((x, -0.25, 0.38), (x, -0.255, 0.38 - rng.uniform(0.09, 0.19)), 0.022, glow=0.1)
    for x, y, r in ((-0.20, -0.30, 0.09), (0.30, 0.02, 0.10)):
        snow_at(x, y, r, int(r * 200))


def icicle_pillar():
    ground()
    rng = random.Random(21)
    for x, y, high, r in ((0.0, 0.02, 1.05, 0.16), (-0.17, -0.04, 0.66, 0.11), (0.16, -0.10, 0.48, 0.095),
                          (0.10, 0.16, 0.78, 0.10), (-0.10, 0.17, 0.40, 0.09), (-0.04, -0.19, 0.28, 0.08)):
        ice_shard((x, y, 0), (x * 1.25 + rng.uniform(-0.03, 0.03), y * 1.25, high), r, rng.randrange(999),
                  hue(rng, (0.30, 0.62, 0.86), 0.9, 1.15))
    for k in range(7):
        a = k * 0.9 + 0.3
        snow_at(0.26 * math.cos(a), 0.26 * math.sin(a), rng.uniform(0.07, 0.12), k)


def lantern():
    """A white-blue lantern hung from an iron crook: the Icehouse's light."""
    ground()
    iron = (0.05, 0.055, 0.085)
    block((0.30, 0.30, 0.09), (0, 0, 0.045), (0.16, 0.19, 0.25), 6, r=0.025)
    snow_at(0.07, 0.06, 0.10, 2, 0.085)
    rod((0.06, 0.02, 0.08), (0.06, 0.02, 0.96), 0.028, iron, metal=0.5, rough=0.5)
    rod((0.06, 0.02, 0.96), (-0.09, -0.07, 0.98), 0.022, iron, metal=0.5, rough=0.5)
    rod((-0.09, -0.07, 0.98), (-0.09, -0.07, 0.88), 0.012, iron, metal=0.5, rough=0.5)
    x, y = -0.09, -0.07
    ball(0.105, (x, y, 0.72), (0.70, 0.88, 1.0), scale=(1, 1, 1.15), emit=1.2)
    for z, r1, r2 in ((0.82, 0.135, 0.02), (0.575, 0.11, 0.075)):
        cone(r1, r2, 0.07, (x, y, z), iron, metal=0.5, rough=0.5)
    for k in range(4):
        a = k * math.pi / 2 + 0.4
        rod((x + 0.10 * math.cos(a), y + 0.10 * math.sin(a), 0.62), (x + 0.10 * math.cos(a), y + 0.10 * math.sin(a), 0.84),
            0.011, iron, metal=0.5, rough=0.5)


def frost_vent(up):
    """An iron grate of one tile rimed over; sprung, it blows a fan of frost."""
    rng = random.Random(23)
    iron = (0.075, 0.09, 0.14)
    box((0.94, 0.94, 0.02), (0, 0, -0.016), (0.008, 0.012, 0.025))
    for k in range(4):
        a = k * math.pi / 2
        box((0.94, 0.09, 0.035), (math.sin(a) * 0.43, math.cos(a) * 0.43, 0.0), iron, bevel=0.008, rot=(0, 0, -a),
            metal=0.4, rough=0.5)
    for k in range(5):
        box((0.80, 0.065, 0.02), (0, -0.28 + 0.14 * k, 0.0), iron, bevel=0.006, metal=0.4, rough=0.5)
    for _ in range(16):
        a, d = rng.uniform(0, 6.3), rng.uniform(0.33, 0.45)
        snow_at(d * math.cos(a), d * math.sin(a), rng.uniform(0.025, 0.06), rng.randrange(99), 0.015)
    if up:
        for k in range(17):
            a, d = k * 2.39996, 0.30 * math.sqrt((k + 0.5) / 17)
            at = Vector((d * math.cos(a), d * math.sin(a), 0.01))
            high = 0.55 - 0.9 * d + rng.uniform(-0.05, 0.08)
            icicle(at, at * 1.7 + Vector((0, 0, high)), 0.05, (0.66, 0.90, 1.0), 0.55)
        for _ in range(26):
            a, d = rng.uniform(0, 6.3), rng.uniform(0.05, 0.42)
            ball(rng.uniform(0.02, 0.05), (d * math.cos(a), d * math.sin(a), rng.uniform(0.15, 0.62)), (0.80, 0.94, 1.0), emit=0.6)


FIGURES = {"frostling": (frostling, pose_mudling), "rimespitter": (rimespitter, pose_rimespitter),
           "snowroller": (snowroller, pose_snowroller), "hog": (hog, pose_hog)}


def render_entry(entry, out, only):
    if entry["id"] in FIGURES:
        figure(entry, out, only, *FIGURES[entry["id"]])
        return
    pictures([("iceBlock", ice_block), ("frozenCrate", frozen_crate), ("iciclePillar", icicle_pillar),
              ("lanternIce", lantern), ("trapFrostArmed", lambda: frost_vent(False)),
              ("trapFrostUp", lambda: frost_vent(True))], out, only)
