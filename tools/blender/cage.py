"""The cage of Free the Fifty (docs/specs/quests.md), shut with a beggar in it and open: an old crypt
cage on a round base of the crypt's own stones, rusted wrought iron that comes together in a pointed
crown, a chain and a padlock at its door. The beggar is sculpted with the heroes' body (sculpt.py): an old
man on straw, bald with grey hair and a long beard, in patched sackcloth, who holds on to a bar and
holds out his bowl. Part of quests.py, which includes it last: the scripts of the heroes and of the
other things use some names for different things."""
include("redress.py")
include("regalia.py")
include("villagers.py")

FLOOR = 0.125  # the base's top
CAGE_R, SHOULDER, CROWN = 0.355, 0.92, 1.205
BARS = 10
BRIGHT_AS = 1.75  # of the picture: the game shows it in the dark (as `bright` of the heroes)
FRONT_ANGLE = 315  # the side towards the viewer, where the door is
STEP = 360 / BARS
BASE_STONE, FLOOR_STONE = (0.150, 0.118, 0.086), (0.095, 0.074, 0.054)
RUSTED, STRAP = (0.070, 0.056, 0.050), (0.058, 0.047, 0.043)
OLD_BRASS = (0.20, 0.105, 0.022)
STRAW = (0.17, 0.112, 0.045)
SACK, CLOAK, PATCH_RED, PATCH_BLUE, PATCH_PALE = (0.36, 0.26, 0.145), (0.36, 0.275, 0.175), (0.30, 0.050, 0.028), (0.075, 0.125, 0.19), (0.40, 0.31, 0.18)
OLD_SKIN, ASH_HAIR = (0.60, 0.345, 0.22), (0.62, 0.59, 0.53)


def _rust():
    """Black iron that has rusted: orange in the hollows and in patches, bare and bright at the edges."""
    n = Nodes("rust")
    point = n.new("ShaderNodeNewGeometry").outputs["Pointiness"]
    fine = n.noise(70, 4)
    patches = n.ramp(n.math("ADD", n.noise(9, 5), n.math("MULTIPLY", fine, 0.35)), 0.60, 0.82, 0.0, 0.9)
    orange = n.mix(n.noise(26, 3), (0.085, 0.022, 0.007, 1), (0.30, 0.095, 0.022, 1))
    color = n.mix(patches, n.vector("SCALE", n.color(), n.ramp(fine, 0.3, 0.7, 0.7, 1.3)), orange)
    color = n.mix(n.ramp(point, 0.53, 0.66, 0.0, 0.45), color, (0.40, 0.32, 0.25, 1))
    color = n.mix(n.ramp(point, 0.36, 0.47, 0.75, 0.0), color, (0.045, 0.022, 0.012, 1))
    n.put(n.out.inputs["Base Color"], color)
    n.put(n.out.inputs["Metallic"], n.math("SUBTRACT", 0.65, n.math("MULTIPLY", patches, 0.65)))
    n.put(n.out.inputs["Roughness"], n.math("ADD", 0.45, n.math("MULTIPLY", patches, 0.45)))
    relief = n.new("ShaderNodeBump")
    relief.inputs["Strength"].default_value = 0.6
    relief.inputs["Distance"].default_value = 0.006
    n.put(relief.inputs["Height"], fine)
    n.put(n.out.inputs["Normal"], relief.outputs[0])
    return n.material


RUST = _rust()


def polar(r, degrees, z):
    a = math.radians(degrees)
    return Vector((r * math.cos(a), r * math.sin(a), z))


# ---------------------------------------------------------------- stone and iron
def base(rng):
    """Two courses of the crypt's stone, a few of them broken, and a floor of flags."""
    n = 11
    for k in range(n):
        a = 360 * (k + 0.5) / n
        wide = 2 * math.pi * 0.415 / n
        gone = k == 8
        block((0.17, wide - 0.010, 0.125), polar(0.375, a, 0.066 - 0.016 * gone), hue(rng, BASE_STONE, 0.78, 1.2), 500 + k, r=0.016, rough=0.010,
              chip=0.055 if gone or k % 4 == 1 else 0.022, step=0.022, rot=(0.02 * gone, 0.03 * gone, math.radians(a)), crack=0.55 * (k % 3 == 0), moss=0.16 if k % 4 == 2 else 0.0)
    cone(0.33, 0.33, 0.10, (0, 0, 0), GROUT, seg=36)
    for i in range(-2, 3):
        for j in range(-2, 3):
            at = Vector((0.155 * i + 0.07 * (j % 2), 0.155 * j, 0.092))
            if at.to_2d().length < 0.29:
                block((0.148, 0.148, 0.05), at, hue(rng, FLOOR_STONE, 0.8, 1.15), 540 + 5 * i + j, r=0.012, chip=0.02, step=0.03, crack=0.5 * ((i + j) % 2 == 0))


def bent_bar(points, thick, seed=1, flat=1.0):
    return pipe(points, thick, RUSTED, RUST, seg=8, flat=flat, seed=seed)


def rivet(at, r=0.0135):
    dress(ball(r, at, STRAP), RUST, STRAP)


def hoop(r, z, tall, thick, start=0.0, end=360.0):
    """A flat band of iron round the bars, whole or a part of it."""
    whole = end - start >= 360
    n = max(6, int((end - start) / 5))
    bm = bmesh.new()
    rows = []
    for i in range(n if whole else n + 1):
        a = start + (end - start) * i / n
        rows.append([bm.verts.new(polar(r + dr, a, z + dz)) for dr, dz in ((0, -tall / 2), (thick, -tall / 2 + 0.003), (thick, tall / 2 - 0.003), (0, tall / 2))])
    for i in range(n):
        p, q = rows[i], rows[(i + 1) % len(rows)]
        for j in range(4):
            bm.faces.new((p[j], q[j], q[(j + 1) % 4], p[(j + 1) % 4]))
    if not whole:
        bm.faces.new(rows[0])
        bm.faces.new(rows[-1][::-1])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return dress(_finish(bm, "hoop", RUST, (0, 0, 0), (0, 0, 0), None, False), RUST, STRAP)


def upright(a, low, high, rng, thick=0.0145):
    """A bar beaten by hand: never quite straight, with a collar."""
    wave, late = rng.uniform(0.002, 0.005), rng.uniform(0, 6.28)
    line = [polar(CAGE_R + wave * math.sin(late + 9 * t), a + 60 * wave * math.sin(late * 2 + 7 * t), low + (high - low) * t) for t in (i / 14 for i in range(15))]
    bent_bar(line, thick, rng.randrange(99))


def crown(rng):
    """The bars go on over the shoulder and meet in a point, like a vault."""
    for k in range(BARS):
        a = FRONT_ANGLE + (k + 0.5) * STEP
        line = curve([polar(r, a, z) for r, z in ((CAGE_R, SHOULDER - 0.02), (CAGE_R + 0.010, SHOULDER + 0.045), (CAGE_R * 0.86, SHOULDER + 0.135),
                                                  (CAGE_R * 0.50, SHOULDER + 0.205), (CAGE_R * 0.20, SHOULDER + 0.255), (0.030, CROWN))], 22)
        bent_bar(line, lambda t: 0.0135 - 0.003 * t, k)
        # A thorn on the shoulder, bent outwards.
        foot = polar(CAGE_R + 0.012, a, SHOULDER)
        bent_bar(curve([foot, polar(CAGE_R + 0.040, a, SHOULDER + 0.012), polar(CAGE_R + 0.056, a, SHOULDER + 0.062)], 8), lambda t: 0.0115 * (1 - t) + 0.002, k)
    dress(cone(0.046, 0.034, 0.036, (0, 0, CROWN - 0.022), STRAP, seg=14), RUST, STRAP)
    dress(cone(0.034, 0.012, 0.050, (0, 0, CROWN + 0.014), STRAP, seg=14), RUST, STRAP)
    dress(ring((0, 0, CROWN + 0.092), 0.034, 0.0105, STRAP, rot=(math.pi / 2, 0, math.pi / 4)), RUST, STRAP)


def door_leaf(root, rng):
    """Two bars, a frame and a cross strap, built in its place in the ring."""
    before = len(objs)
    lo, hi = FRONT_ANGLE - 1.44 * STEP, FRONT_ANGLE + 1.44 * STEP
    for a in (FRONT_ANGLE - STEP / 2, FRONT_ANGLE + STEP / 2):
        upright(a, FLOOR + 0.05, SHOULDER - 0.055, rng, 0.0115)
    for a in (lo, hi):
        upright(a, FLOOR + 0.045, SHOULDER - 0.05, rng, 0.0105)
    for z in (FLOOR + 0.055, 0.335, SHOULDER - 0.06):
        hoop(CAGE_R - 0.004, z, 0.030, 0.020, lo, hi)
        for a in (lo, FRONT_ANGLE - STEP / 2, FRONT_ANGLE + STEP / 2, hi):
            rivet(polar(CAGE_R + 0.017, a, z))
    if root:
        for o in objs[before:]:
            o.parent = root
            o.matrix_parent_inverse = root.matrix_world.inverted()


def padlock(at, turn, open_=False, tilt=0.0):
    """Broad and round below, of brass gone dark: the one thing that shines, for it is what to do."""
    root = empty(at)
    root.rotation_euler = (tilt, 0, turn)
    outline = [(-0.046, 0.040), (0.046, 0.040), (0.050, 0.010), (0.038, -0.030), (0.0, -0.058), (-0.038, -0.030), (-0.050, 0.010)]
    body = []
    for grow, thick, color in ((1.0, 0.030, OLD_BRASS), (0.76, 0.038, tuple(0.55 * c for c in OLD_BRASS))):
        bm = bmesh.new()
        faces = [[bm.verts.new((x * grow, y, z * grow)) for x, z in outline] for y in (-thick / 2, thick / 2)]
        bm.faces.new(faces[0])
        bm.faces.new(faces[1][::-1])
        for i in range(len(outline)):
            j = (i + 1) % len(outline)
            bm.faces.new((faces[0][j], faces[0][i], faces[1][i], faces[1][j]))
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        bmesh.ops.bevel(bm, geom=bm.edges[:], offset=0.004, segments=2, affect="EDGES")
        body.append(dress(_finish(bm, "lock", FORGED_BRASS, (0, 0, 0), (0, 0, 0), None, False), FORGED_BRASS, color))
    body.append(dress(cone(0.021, 0.021, 0.006, (0, -0.017, -0.002), RUSTED, seg=16, rot=(math.pi / 2, 0, 0)), RUST, RUSTED))
    body.append(ball(0.0095, (0, -0.0255, 0.002), (0.01, 0.008, 0.007)))
    body.append(rod((0, -0.026, 0), (0, -0.026, -0.019), 0.0048, (0.01, 0.008, 0.007), r2=0.008))
    up = 0.040
    line = [(-0.032, 0, 0.035), (-0.032, 0, 0.055 + up * 0.4), (-0.020, 0, 0.080 + up * 0.4), (0, 0, 0.090 + up * 0.4), (0.020, 0, 0.080 + up * 0.4), (0.032, 0, 0.055 + up * 0.4),
            (0.032, 0, 0.066 if open_ else 0.035)]
    if open_:  # swung aside
        line = [(x * 0.9 - 0.003, 0.55 * (x + 0.032), z + 0.012) for x, _, z in line]
    body.append(pipe(curve(line, 24), 0.0095, RUSTED, RUST, seg=8))
    put(root, *body)


FORGED_BRASS = painted("oldbrass", 24, None, 0.6, 1.3, 2.1, 0.3, 0.45, 0.0, (1.0, 0.9, 0.65))
RUSTY_CHAIN = (0.11, 0.080, 0.062)


def links_along(points, seed=1, long=0.052):
    chain(points, RUSTY_CHAIN, RUST, long, long * 0.68, long * 0.145, seed)


def straw(rng, count, reach):
    """Stalks on the floor of the cage; some stick out between the bars."""
    groups = [[], [], []]
    for _ in range(count):
        a, d_ = rng.uniform(0, 360), reach * math.sqrt(rng.random())
        at, turn, half = polar(d_, a, FLOOR + rng.uniform(0.0, 0.022)), rng.uniform(0, 6.28), rng.uniform(0.03, 0.085)
        way = Vector((math.cos(turn), math.sin(turn), rng.uniform(-0.12, 0.16))) * half
        if (at + way).to_2d().length > 0.44 or (at - way).to_2d().length > 0.44:
            continue
        side = Vector((-math.sin(turn), math.cos(turn), 0)) * 0.0042
        lift = Vector((0, 0, 0.004))
        groups[rng.randrange(3)].append((at - way - side, at + way - side, at + way + side + lift, at - way + side + lift))
    for shapes, k in zip(groups, (0.6, 1.0, 1.35)):
        bm = bmesh.new()
        for corners in shapes:
            bm.faces.new([bm.verts.new(c) for c in corners])
        o = _finish(bm, "straw", DULL, (0, 0, 0), (0, 0, 0), None, False)
        o.modifiers.new("t", "SOLIDIFY").thickness = 0.004
        dress(o, DULL, tuple(c * k for c in STRAW))


def old_skull(at, turn, size=1.0):
    root = empty(at)
    root.rotation_euler, root.scale = (0.12, 0.10, turn), (size,) * 3
    old = (0.23, 0.18, 0.115)
    put(root, orb(0.062, (0, 0, 0.066), old, HORN, (0.93, 1.12, 0.95), 4, 0.03), orb(0.034, (0, -0.045, 0.026), old, HORN, (1.0, 0.8, 0.85), 5),
        *(ball(0.0185, (x, -0.057, 0.060), (0.018, 0.012, 0.010)) for x in (-0.024, 0.024)), ball(0.009, (0, -0.069, 0.040), (0.03, 0.02, 0.015), scale=(0.8, 1, 1.4)),
        *(rod((x, -0.072, 0.022), (x, -0.072, 0.010), 0.0022, (0.05, 0.03, 0.02), seg=5) for x in (-0.012, -0.004, 0.004, 0.012)))


def stubs(rng, at):
    """Candles burnt down long ago, their wax run over the stone."""
    for k, (x, y, r, h) in enumerate(((0, 0, 0.026, 0.085), (0.048, 0.022, 0.021, 0.050), (0.012, -0.044, 0.018, 0.030))):
        wax = hue(rng, (0.33, 0.25, 0.145), 0.85, 1.1)
        loft([(0, 0, 0, r * 1.9, r * 1.8), (0.006, 0, 0, r * 1.25, r * 1.2), (h * 0.6, 0, 0, r, r), (h, 0, 0, r * 0.95, r * 0.95), (h - 0.006, 0, 0, r * 0.55, r * 0.55)], wax, HORN, dent=0.012, seed=k).location = at + Vector((x, y, 0))
        rod(at + Vector((x, y, h - 0.008)), at + Vector((x + 0.004, y, h + 0.014)), 0.0030, (0.02, 0.015, 0.01), seg=5)


def wooden_bowl(size=1.0):
    """About the origin, its foot at 0."""
    wood = (0.27, 0.135, 0.055)
    rows = [(0.0, 0.034), (0.004, 0.040), (0.018, 0.062), (0.040, 0.079), (0.055, 0.083), (0.058, 0.079), (0.054, 0.074), (0.038, 0.068), (0.018, 0.045), (0.012, 0.0005)]
    bm, seg = bmesh.new(), 28
    rings = [[bm.verts.new((size * r * math.cos(2 * math.pi * i / seg), size * r * math.sin(2 * math.pi * i / seg), size * (z + 0.003 * math.sin(i * 0.9) * (r > 0.07))))
              for i in range(seg)] for z, r in rows]
    for c, d_ in zip(rings, rings[1:]):
        for i in range(seg):
            bm.faces.new((c[i], c[(i + 1) % seg], d_[(i + 1) % seg], d_[i]))
    bm.faces.new(rings[0][::-1])
    return dress(_finish(bm, "bowl", WOOD_MAT, (0, 0, 0), (0, 0, 0), None, True), WOOD_MAT, wood)


# ---------------------------------------------------------------- the beggar
SIZE = 0.55 * 1.03


def seated(b, bar):
    """On the floor with his knees drawn up, the right hand at a bar, the left with the bowl."""
    q = still(b)
    q.update(root=(0.0, 0.10, -0.775), pelvis=(-0.10, 0.0, 0.0), spine=(0.28, 0.0, 0.0), chest=(0.30, 0.03, 0.04), head=(-0.52, 0.10, 0.08))
    q["leg.l"] = ((0.150, -0.31, Z_ANKLE), 0.0, 0.30, 0.0)
    q["leg.r"] = ((0.120, -0.22, Z_ANKLE), 0.0, 0.42, 0.0)
    q["arm.r"] = (lambda grip, carried: bar, (-0.8, 0.2, -0.7), (0.0, 0.0, 1.0))
    q["arm.l"] = (way(0.36, -0.55, -0.80), way(-0.18, -0.95, 0.12), None)
    return q


def beggar(turner):
    b = Build(shoulder=0.176, hip=0.092, chest=(0.140, 0.100), waist=(0.108, 0.082), pelvis=0.135, limb=0.74, neck=0.040, size=0.95)
    f = Figure(b, turner)
    kind_face(f, b, OLD_SKIN, 0.1, 0.90, iris=(0.05, 0.07, 0.08), lip=(0.36, 0.14, 0.10), brow=ASH_HAIR)
    beard_(f, ASH_HAIR, 0.34, 0.072)
    moustache(f, ASH_HAIR, 0.045)
    # Hair only at the sides and the back, thin and long.
    r = np.random.default_rng(5)
    locks = []
    for _ in range(120):
        a = r.uniform(-2.15, 2.15)
        top_ = np.array([0.088 * math.sin(a), 0.020 + 0.106 * math.cos(a), 1.655 + r.uniform(-0.035, 0.03)])
        out, long, late = r.uniform(1.10, 1.45), r.uniform(0.13, 0.26), r.uniform(0, 6.28)
        locks.append(np.array([(top_[0] * mix(1.02, out, t ** 0.7) + 0.007 * math.sin(9 * t + late), 0.02 + (top_[1] - 0.02) * mix(1.02, out, t ** 0.7) + 0.007 * math.cos(8 * t + late), top_[2] - long * t)
                               for t in np.linspace(0, 1, 10)]))
    for i, shade in enumerate((1.0, 0.68, 1.25)):
        f.cords(locks[i::3], lambda t: 0.0105 * (1 - 0.8 * t ** 2), tuple(c * shade for c in ASH_HAIR), LOCKS, "head", seg=5)
    # A shirt whose sleeves end in rags, bare shins and feet, rags round the feet.
    fray = lambda p, amp, freq: amp * np.sin(np.arctan2(p[1], p[0]) * freq) * np.sin(np.arctan2(p[1], p[0]) * freq * 0.37 + 1)

    def shirt(p):
        q = in_arm(p, b)
        turn = np.arctan2(q[1], q[2])
        flare = 0.022 * step(0.10, 0.40, q[0])
        a = arms(p, b) - 0.014 - flare - crease(q[0], turn, 0.009, 60) * (0.4 + bump(q[0] - UPPER_ARM, 0.10))
        end = q[0] - 0.415 - 0.028 * np.sin(turn * 5) - 0.018 * np.sin(turn * 11 + 1)
        return cut(join(torso(p, b) - 0.014, a, 0.03), np.maximum(end, p[2] - 1.445), 0.004)
    f.sculpt(shirt, (0, -0.30, 0.86), (0.60, 0.20, 1.47), SACK, WEAVE, voxel=0.0070)
    f.sculpt(lambda p: np.maximum(arms(p, b), 0.28 - in_arm(p, b)[0]), (0.25, -0.10, 0.78), (0.72, 0.10, 1.30), OLD_SKIN, FLESH, voxel=0.006)
    f.sculpt(lambda p: open_hand(in_arm(p, b), 1.0), (0.46, -0.11, 0.76), (0.78, 0.11, 1.12), OLD_SKIN, FLESH, "hand", voxel=0.0046)
    holding(f, b, OLD_SKIN)
    f.sculpt(lambda p: np.maximum(join(legs(p, b) - 0.018 - crease(p[2], np.arctan2(p[1], p[0] - b.hip), 0.010, 55), ell(p, (0, 0.01, 0.92), (b.pelvis + 0.012, 0.120, 0.10)), 0.04),
                                  0.30 + fray([p[0] - b.hip, p[1]], 0.045, 7) - p[2]), (0, -0.18, 0.20), (0.25, 0.18, 1.03), (0.17, 0.125, 0.085), WEAVE, voxel=0.0075)
    f.sculpt(lambda p: np.maximum(legs(p, b), p[2] - 0.50), (0, -0.15, 0.08), (0.20, 0.14, 0.52), OLD_SKIN, FLESH, voxel=0.0065)
    f.sculpt(lambda p: feet(p, b, 0.92), (0, -0.23, 0), (0.19, 0.13, 0.17), OLD_SKIN, FLESH, voxel=0.006)
    f.sculpt(lambda p: np.maximum(feet(p, b, 1.08) - 0.007 - 0.005 * np.abs(np.sin(p[1] * 95 + p[2] * 60)), np.maximum(p[2] - 0.16, -0.115 - p[1])), (0, -0.23, 0), (0.20, 0.14, 0.17), PATCH_PALE, WEAVE, voxel=0.0058)
    return f


def cloak(f):
    """An old blanket about his shoulders, sculpted over the posed body: open in front, down to the
    floor behind, torn at its hem, with holes and sewn-on patches."""
    b, at = f.b, f.at
    place = lambda joint, point: at[joint][1] + at[joint][0] @ (np.array(point, float) - b.rest[joint])
    l, r_ = place("upper.l", b.rest["upper.l"]), place("upper.r", b.rest["upper.r"])
    el, er = place("lower.l", b.rest["lower.l"]), place("lower.r", b.rest["lower.r"])
    neck, mid, hips = place("neck", (0, 0.035, 1.43)), place("spine", (0, 0.03, 1.08)), place("hips", (0, 0.05, 0.93))

    def body(p):
        d = joined(0.10, cap(p, l, r_, 0.066), cap(p, neck, mid, 0.090, 0.112), cap(p, mid, hips, 0.112, 0.170),
                   cap(p, l, l + (el - l) * 0.80, 0.064, 0.074), cap(p, r_, r_ + (er - r_) * 0.80, 0.064, 0.074))
        low = np.clip((0.62 - p[2]) / 0.62, 0, 1)
        x, y = p[0] - hips[0], p[1] - hips[1]
        return join(d, np.maximum(tube(p, (hips[0], hips[1]), 0.175 + 0.11 * low, 0.165 + 0.12 * low), p[2] - 0.55), 0.12), np.arctan2(x, -y)

    def hole(p):
        """Above 0 where the cloth is."""
        gone = -1.0
        for c, size in (((-0.255, 0.05, 0.36), 0.036), ((0.27, 0.10, 0.22), 0.045), ((0.215, -0.09, 0.47), 0.026), ((-0.24, -0.06, 0.16), 0.040)):
            gone = np.maximum(gone, size - np.sqrt((p[0] - c[0]) ** 2 + 0.6 * (p[1] - c[1]) ** 2 + (p[2] - c[2]) ** 2) - 0.008 * np.sin(p[2] * 160 + p[0] * 110))
        return gone

    def field(p, off=0.0):
        d, a = body(p)
        loose = step(0.75, 0.25, p[2])
        d = d - 0.024 - (0.007 + 0.020 * loose) * np.sin(a * 11 + 1.6 * np.sin(a * 3) + 3 * p[2])
        front = (0.080 + 0.17 * step(0.68, 0.20, p[2]) + 0.014 * np.sin(p[2] * 75)) - np.abs(p[0] - 0.012)
        front = np.where(p[1] < mid[1] - 0.02, front, -1)
        hem = 0.022 + 0.045 * np.abs(np.sin(a * 6.5 + 1)) * np.abs(np.sin(a * 17)) - p[2]
        high = -cap(p, neck + np.array([0, 0.0, -0.05]), neck + np.array([0, -0.10, 0.30]), 0.082)
        return np.maximum.reduce([np.abs(d) - 0.0085 - off, front, hem, high, hole(p)]), d

    box_ = ((-0.46, -0.42, 0.0), (0.46, 0.46, 0.90))
    loose = lambda v: rigid(v, "hips")
    made = [f.sculpt(lambda p: field(p)[0], *box_, CLOAK, WEAVE, loose, voxel=0.0068, both=False)]
    # Collar: the edge of the blanket rolled over.
    made.append(f.sculpt(lambda p: np.maximum(np.abs(cap(p, neck + np.array([0, 0.0, 0.0]), neck + np.array([0, -0.015, 0.035]), 0.088, 0.080)) - 0.017 - 0.006 * np.sin(np.arctan2(p[0], p[1]) * 9),
                                              np.maximum(np.abs(p[2] - neck[2] - 0.010 - 0.30 * (p[1] - neck[1])) - 0.036, 0.05 - np.abs(p[0]) + 10 * (p[1] > neck[1]) * -1)),
                         tuple(neck - 0.16), tuple(neck + 0.16), tuple(c * 1.25 for c in CLOAK), WEAVE, loose, voxel=0.006, both=False))
    for (x, y, z), (w, h), turn, color in (((0.21, -0.12, 0.62), (0.060, 0.052), 0.2, PATCH_RED), ((-0.17, -0.14, 0.60), (0.055, 0.050), -0.25, PATCH_BLUE), ((0.25, -0.04, 0.40), (0.066, 0.060), 0.1, PATCH_BLUE),
                                            ((-0.28, -0.03, 0.27), (0.058, 0.064), 0.3, PATCH_RED), ((0.05, 0.24, 0.45), (0.08, 0.07), 0.2, PATCH_PALE)):
        def patch(p, x=x, y=y, z=z, w=w, h=h, turn=turn):
            a = math.atan2(x, -(y - 0.1))
            u, v = (p[0] - x) * math.cos(a) + (p[1] - y) * math.sin(a), p[2] - z
            u, v = u * math.cos(turn) - v * math.sin(turn), u * math.sin(turn) + v * math.cos(turn)
            return np.maximum.reduce([np.abs(field(p)[1] - 0.007) - 0.0085, np.abs(u) - w - 0.005 * np.sin(v * 170), np.abs(v) - h - 0.005 * np.sin(u * 150),
                                      np.sqrt((p[0] - x) ** 2 + (p[1] - y) ** 2) - 0.13])
        try:
            made.append(f.sculpt(patch, (x - 0.15, y - 0.15, z - 0.12), (x + 0.15, y + 0.15, z + 0.12), color, WEAVE, loose, voxel=0.0055, both=False))
        except ValueError:
            print("PATCH off the cloth", (x, y, z))
    # They are made in their place already.
    del f.parts[-len(made):]


def prisoner():
    turner = empty(polar(0.02, FRONT_ANGLE + 180, FLOOR + 0.012))
    turner.rotation_euler = (0, 0, math.radians(45))
    turner.scale = (SIZE,) * 3
    f = beggar(turner)
    bpy.context.view_layer.update()
    bar_ = turner.matrix_world.inverted() @ polar(CAGE_R, FRONT_ANGLE - STEP / 2, 0.49)
    f.apply(f.solve(seated(f.b, tuple(bar_))))
    print("HAND misses the bar by", (Vector(f.grip(f.at, "r")) - bar_).length * SIZE)
    cloak(f)
    palm = f.grip(f.at, "l", (0.02, 0, 0))
    bowl = wooden_bowl(1.35)
    bowl.parent = turner
    bowl.location = Vector(palm) + Vector((0.0, -0.045, 0.012))
    bowl.rotation_euler = (0.16, -0.06, 0)


# ---------------------------------------------------------------- the two pictures
def cage(shut):
    rng = random.Random(12)
    ground()
    contact_dirt()
    base(rng)
    hoop(CAGE_R - 0.018, FLOOR + 0.012, 0.030, 0.040)
    hoop(CAGE_R - 0.005, SHOULDER - 0.012, 0.042, 0.022)
    for k in range(BARS):
        a = FRONT_ANGLE + (k + 0.5) * STEP
        rivet(polar(CAGE_R + 0.019, a, SHOULDER - 0.012), 0.015)
        if min(k, BARS - 1 - k) >= 1:
            upright(a, FLOOR, SHOULDER, rng, 0.0185 if min(k, BARS - 1 - k) == 1 else 0.0145)
    back = (FRONT_ANGLE + 1.5 * STEP, FRONT_ANGLE + 360 - 1.5 * STEP)
    hoop(CAGE_R - 0.004, 0.335, 0.028, 0.018, *back)
    for k in range(1, BARS - 1):
        rivet(polar(CAGE_R + 0.015, FRONT_ANGLE + (k + 0.5) * STEP, 0.335))
    crown(rng)
    straw(random.Random(3), 150, 0.33)
    old_skull(polar(0.462, FRONT_ANGLE - 60, 0.0), math.radians(20), 0.95)
    stubs(rng, polar(0.385, FRONT_ANGLE + 66, 0.122))
    # What it once hung by: a chain from the crown down to a ring in the base.
    top_, low = Vector((0.0, 0.0, CROWN + 0.085)), polar(0.405, FRONT_ANGLE - 100, 0.135)
    links_along(curve([top_, polar(0.13, FRONT_ANGLE - 100, CROWN + 0.02), polar(0.33, FRONT_ANGLE - 100, SHOULDER + 0.12), polar(CAGE_R + 0.045, FRONT_ANGLE - 100, SHOULDER - 0.05),
                       polar(CAGE_R + 0.050, FRONT_ANGLE - 98, 0.45), low], 60), 2, 0.056)
    dress(ring(low, 0.028, 0.008, STRAP, rot=(0.5, 0.3, 0)), RUST, STRAP)
    post = FRONT_ANGLE - 1.5 * STEP
    if shut:
        door_leaf(None, rng)
        prisoner()
        # Twice round the post and the edge of the door.
        for k in range(2):
            loop = [polar(CAGE_R + 0.030 * math.cos(t), post + 2.6 + 7.2 * math.sin(t), 0.455 + 0.030 * k + 0.012 * math.sin(t + k)) for t in (2 * math.pi * i / 20 for i in range(21))]
            links_along(loop, 5 + k, 0.044)
        padlock(polar(CAGE_R + 0.050, post + 5, 0.375), math.radians(FRONT_ANGLE - 270 - 18))
        return
    hinge = polar(CAGE_R, FRONT_ANGLE + 1.47 * STEP, 0)
    root = empty(hinge)
    bpy.context.view_layer.update()
    door_leaf(root, rng)
    root.rotation_euler = (0, 0, math.radians(112))
    links_along(curve([polar(CAGE_R + 0.028, post, 0.47), polar(CAGE_R + 0.036, post + 1, 0.40), polar(CAGE_R + 0.034, post - 1, 0.24)], 20), 5, 0.044)
    loop = [polar(CAGE_R + 0.028 * math.cos(t), post + 5 * math.sin(t), 0.475) for t in (2 * math.pi * i / 16 for i in range(17))]
    links_along(loop, 6, 0.044)
    padlock(polar(0.40, FRONT_ANGLE - 14, 0.150), math.radians(30), True, -1.35)
    # He left in a hurry.
    bowl = wooden_bowl(1.35 * SIZE)
    bowl.location, bowl.rotation_euler = polar(0.13, FRONT_ANGLE + 30, FLOOR + 0.045), (1.05, 0.25, 0.4)
    blanket(random.Random(8))


def contact_dirt():
    stain((0.05, 0.036, 0.022), 0.48, 0.9, 3)


def blanket(rng):
    """The blanket, left on the straw."""
    bm, n = bmesh.new(), 34
    rows = []
    for j in range(n + 1):
        row = []
        for i in range(n + 1):
            u, v = i / n - 0.5, j / n - 0.5
            edge = max(abs(u), abs(v)) * 2
            at = Vector((0.36 * u * (1 - 0.25 * v), 0.27 * v, 0))
            high = 0.050 * (1 - edge ** 3) * (0.55 + 0.9 * abs(mnoise.noise(Vector((u * 5, v * 2.2, 3))))) + 0.020 * abs(math.sin(u * 17 + 3 * v + 2 * math.sin(v * 5)))
            row.append(bm.verts.new(at * (1 + 0.10 * mnoise.noise(Vector((u * 9, v * 9, 1)))) + Vector((0, 0, high))))
        rows.append(row)
    for j in range(n):
        for i in range(n):
            bm.faces.new((rows[j][i], rows[j][i + 1], rows[j + 1][i + 1], rows[j + 1][i]))
    o = _finish(bm, "rag", CARVED_CLOTH, polar(0.10, FRONT_ANGLE + 190, FLOOR + 0.012), (0, 0, 0.9), None, True)
    m = o.modifiers.new("s", "SUBSURF")
    m.levels = m.render_levels = 1
    o.modifiers.new("t", "SOLIDIFY").thickness = 0.010
    dress(o, CARVED_CLOTH, tuple(0.7 * c for c in CLOAK))


CARVED_CLOTH = painted("blanket", 55, None, 0.8, 1.15, 1.4, 0.45)


def lit_pictures(jobs, out, only):
    """Single pictures in the heroes' light, made brighter for the dark."""
    for name, build in jobs:
        if only and not only.fullmatch(name):
            continue
        clear()
        lamps = studio()
        try:
            build()
            scene.view_settings.exposure = math.log2(BRIGHT_AS)
            colour_shot(os.path.join(out, name + ".png"), 256)
            scene.view_settings.exposure = 0
            normal_shot(os.path.join(out, name + "_n.png"), 24)
        finally:
            scene.view_settings.exposure = 0
            strike(lamps)


def render_cages(out, only):
    lit_pictures([("questCage", lambda: cage(True)), ("questCageOpen", lambda: cage(False))], out, only)
