"""The Sealed Doors and what works them and the cages (docs/specs/quests.md), in the look of cage.py:
the crypt's own old stone, rusted wrought iron, oak, and brass for what is to be touched. A pointed arch
that stands free in the room, its two leaves shut before the dark or swung out before a warm light, a
pillar with a lock, a winch, and the key. Part of quests.py, which includes it after cage.py."""

OAK_OLD, OAK_WORN = (0.115, 0.062, 0.030), (0.31, 0.175, 0.082)
# The bars of the gate and the wheel's spokes: paler than the cage's, or they are lost at the game's size.
PALE_IRON = tuple(2.1 * c for c in RUSTED)
KEY_BRASS = (0.275, 0.142, 0.026)
DARKNESS = (0.006, 0.005, 0.007)
INNER, SPRING, OFF, THICK_ = 0.365, 0.60, 0.12, 0.175  # half the opening, where it begins to bend, how far its two circles are apart, its ring
BEND = INNER + OFF


def _daylight():
    """What is behind the open door: warm, brightest low in the middle."""
    n = Nodes("daylight")
    at = n.new("ShaderNodeSeparateXYZ")
    n.put(at.inputs[0], n.new("ShaderNodeNewGeometry").outputs["Position"])
    far = n.new("ShaderNodeVectorMath", operation="LENGTH")
    n.put(far.inputs[0], n.vector("MULTIPLY", n.vector("SUBTRACT", n.new("ShaderNodeNewGeometry").outputs["Position"], (0.0, 0.05, 0.34)), (1.5, 0.0, 0.85)))
    deep = n.ramp(far.outputs["Value"], 0.05, 0.62, 1.0, 0.0)
    beams = n.ramp(n.noise(5, 2, (1.0, 1.0, 0.45)), 0.3, 0.7, 0.92, 1.06)
    color = n.mix(deep, (0.36, 0.085, 0.008, 1), (1.0, 0.70, 0.30, 1))
    n.put(n.out.inputs["Base Color"], (0, 0, 0, 1))
    n.put(n.out.inputs["Emission Color"], color)
    n.put(n.out.inputs["Emission Strength"], n.math("MULTIPLY", beams, n.ramp(far.outputs["Value"], 0.0, 0.70, 0.80, 0.42)))
    return n.material


DAYLIGHT = _daylight()


def crown_at(x, wide=0.0):
    """How high the opening is, `wide` further out than its edge."""
    r = BEND + wide
    return SPRING + math.sqrt(max(0.0, r * r - (abs(x) + OFF) ** 2))


def iron(points, r, seed=1, color=RUSTED):
    return pipe(points, r, color, RUST, seg=8, seed=seed)


def strap(size, loc, rot=(0, 0, 0)):
    return dress(box(size, loc, STRAP, bevel=0.004, rot=rot), RUST, STRAP)


def leaf(side, turn):
    """One of the two leaves, hung at the arch's side and turned by so many degrees towards the viewer."""
    before, rng = len(objs), random.Random(30 + side)
    x = lambda t: side * mix(INNER - 0.018, 0.014, t)  # from the hinge to where the leaves meet
    low = 0.085
    for k in range(5):
        t = k / 4
        top_ = crown_at(x(t)) - (0.045 if k else 0.10)
        r = 0.0185 if k in (0, 4) else 0.0150
        wave, late = rng.uniform(0.001, 0.004), rng.uniform(0, 6)
        iron([(x(t) + wave * math.sin(late + 7 * i / 12), 0, mix(low, top_, i / 12)) for i in range(13)], r, k, PALE_IRON)
    iron([(x(t), 0, crown_at(x(t)) - 0.045) for t in (i / 16 for i in range(17))], 0.0165, 9, PALE_IRON)
    for z in (low + 0.045, 0.335, SPRING - 0.01):
        a, b = x(-0.02), x(1.0)
        strap((abs(a - b) + 0.02, 0.016, 0.036), ((a + b) / 2, -0.018, z))
        for k in range(5):
            rivet((x(k / 4), -0.028, z), 0.0125)
    # Thorns between the bars, as on the cage, and a ring in each upper field.
    for k in range(4):
        t = (k + 0.5) / 4
        iron([(x(t), -0.012, SPRING - 0.01), (x(t), -0.018, SPRING + 0.05), (x(t), -0.012, SPRING + 0.105)], lambda u: 0.0115 * (1 - u) + 0.002, k, PALE_IRON)
        dress(ring((x(t), -0.004, 0.46), 0.030, 0.0075, STRAP), RUST, STRAP)
    # A plate of sheet iron at the foot, where feet have kicked it.
    strap((abs(x(0) - x(1)), 0.008, 0.10), ((x(0) + x(1)) / 2, 0.004, low + 0.05))
    if turn:
        root = empty((side * (INNER - 0.005), 0, 0))
        bpy.context.view_layer.update()
        for o in objs[before:-1]:
            o.parent = root
            o.matrix_parent_inverse = root.matrix_world.inverted()
        root.location.y -= 0.115
        root.rotation_euler = (0, 0, math.radians(side * turn))


def seal(at, rot=(0, 0, 0), half=0):
    """A round plate of brass over the gap, with a keyhole for each of the two locks."""
    root = empty(at)
    root.rotation_euler = rot
    made = [dress(cone(0.098, 0.098, 0.022, (0, 0.011, 0), OLD_BRASS, seg=40, rot=(math.pi / 2, 0, 0)), FORGED_BRASS, OLD_BRASS),
            dress(ring((0, -0.012, 0), 0.088, 0.0105, KEY_BRASS), FORGED_BRASS, KEY_BRASS)]
    for k in (-1, 1):
        made += [cone(0.0125, 0.0125, 0.004, (0.036 * k, -0.0115, 0.010), DARKNESS, seg=14, rot=(math.pi / 2, 0, 0)), rod((0.036 * k, -0.0125, 0.006), (0.036 * k, -0.0125, -0.026), 0.0065, DARKNESS, r2=0.0105)]
    for k in range(8):
        a = math.pi * (k + 0.5) / 4
        made.append(dress(ball(0.0075, (0.068 * math.cos(a), -0.013, 0.068 * math.sin(a)), KEY_BRASS), FORGED_BRASS, KEY_BRASS))
    put(root, *made)


def arch(shut):
    """Free in the room, along x."""
    rng = random.Random(21)
    ground()
    # Threshold: worn flags on a wider step.
    for k, (x, wide) in enumerate(((-0.42, 0.34), (-0.085, 0.31), (0.245, 0.33), (0.51, 0.18))):
        block((wide - 0.010, 0.44 + rng.uniform(-0.02, 0.02), 0.075), (x, -0.005, 0.034), hue(rng, FLOOR_STONE, 1.05, 1.5), 700 + k, r=0.016, rough=0.010, chip=0.035, step=0.022, crack=0.6 * (k == 1), moss=0.12 * (k % 3 == 0))
    mid = INNER + THICK_ / 2
    for side in (-1, 1):
        block((0.245, 0.33, 0.085), (side * (mid + 0.006), 0, 0.108), hue(rng, BASE_STONE, 0.9, 1.1), 710 + side, r=0.018, chip=0.04, step=0.022, moss=0.20)
        z = 0.152
        for i, high in enumerate((0.165, 0.135, 0.115)):
            wide = THICK_ + (0.018 if i % 2 else 0.0)
            block((wide, 0.245 - 0.012 * (i % 2), high - 0.008), (side * mid, 0, z + high / 2), hue(rng, BASE_STONE, 0.85, 1.35), 720 + 3 * i + side, r=0.016, rough=0.010,
                  chip=0.05 if (i + side) % 3 == 0 else 0.022, step=0.022, crack=0.6 * (i == 1), moss=0.14 * (i == 0))
            z += high
        block((0.230, 0.300, 0.050), (side * mid, 0, SPRING - 0.010), hue(rng, BASE_STONE, 1.2, 1.4), 740 + side, r=0.014, chip=0.03, step=0.022)
        n, last = 5, math.acos(OFF / (BEND + THICK_ / 2)) - 0.10
        for i in range(n):
            a = last * (i + 0.5) / n
            r = BEND + THICK_ / 2 + rng.uniform(-0.005, 0.008)
            block((THICK_ + rng.uniform(-0.010, 0.012), 0.235 + rng.uniform(-0.010, 0.012), r * last / n - 0.008), (side * (r * math.cos(a) - OFF), 0, SPRING + 0.018 + r * math.sin(a)), hue(rng, BASE_STONE, 0.85, 1.35),
                  750 + 2 * i + (side > 0), r=0.015, rough=0.010, chip=0.05 if i == 2 else 0.022, step=0.022, rot=(0, -side * a, 0), crack=0.6 * ((i + side) % 3 == 0), moss=0.15 * (i == 4))
    # The keystone, with somebody who has been watching the door.
    top_ = crown_at(0, THICK_ / 2)
    block((0.150, 0.290, 0.235), (0, 0, top_ + 0.012), hue(rng, BASE_STONE, 1.2, 1.3), 780, r=0.018, chip=0.025, step=0.022)
    old_skull(Vector((0, -0.145, top_ - 0.050)), 0.0, 1.10)
    back = DAYLIGHT if not shut else mat(DARKNESS)
    bm = bmesh.new()
    outline = [(-INNER, 0.07)] + [(x, crown_at(x)) for x in (INNER * math.sin(math.pi / 2 * i / 20) for i in range(-20, 21))] + [(INNER, 0.07)]
    bm.faces.new([bm.verts.new((x * 1.02, 0.075, z + 0.004)) for x, z in outline])
    _finish(bm, "behind", back, (0, 0, 0), (0, 0, 0), None, False)
    for side in (-1, 1):  # hinges in the stone, and a ring for the chain
        for z in (0.20, SPRING - 0.075):
            strap((0.085, 0.020, 0.030), (side * (INNER + 0.022), -0.125, z))
            rivet((side * (INNER + 0.048), -0.137, z), 0.011)
        dress(ring((side * (mid + 0.010), -0.140, 0.445), 0.030, 0.0095, STRAP), RUST, STRAP)
    if shut:
        for side in (-1, 1):
            leaf(side, 0)
            for low, high in ((0.375, 0.030), (0.410, 0.085)):
                links_along(sag((side * (mid - 0.002), -0.145, 0.425), (side * 0.070, -0.060, low - 0.005 + high * 0.3), 0.40 + high, 24), 7, 0.060)
        seal(Vector((0, -0.062, 0.395)))
    else:
        leaf(-1, 82)
        leaf(1, 158)
        for side, long_ in ((-1, 0.24), (1, 0.17)):
            links_along([(side * (mid + 0.010) + 0.004 * math.sin(i), -0.152, 0.425 - long_ * i / 10) for i in range(11)], 7, 0.060)
        links_along(curve([(0.10, -0.150, 0.082), (0.16, -0.185, 0.082), (0.24, -0.150, 0.082), (0.30, -0.175, 0.082)], 20), 8, 0.060)
        seal(Vector((-0.09, -0.155, 0.092)), (-1.45, 0.1, 0.5))
    stubs(rng, Vector((0.545, -0.175, 0.070)))


def lock():
    """A pillar to the chest; the mark over it is drawn by the game."""
    rng = random.Random(41)
    ground()
    block((0.42, 0.42, 0.075), (0, 0, 0.036), hue(rng, BASE_STONE, 0.9, 1.0), 800, r=0.018, chip=0.05, step=0.022, moss=0.18, crack=0.5)
    block((0.335, 0.335, 0.065), (0, 0, 0.104), hue(rng, BASE_STONE, 1.1, 1.2), 801, r=0.016, chip=0.03, step=0.022)
    block((0.250, 0.250, 0.250), (0, 0, 0.258), hue(rng, BASE_STONE, 1.0, 1.1), 802, r=0.020, chip=0.04, step=0.022, moss=0.06)
    block((0.246, 0.246, 0.210), (0, 0, 0.490), hue(rng, BASE_STONE, 1.25, 1.35), 803, r=0.020, chip=0.05, step=0.022, crack=0.6)
    block((0.330, 0.330, 0.070), (0, 0, 0.632), hue(rng, BASE_STONE, 1.2, 1.3), 804, r=0.016, chip=0.04, step=0.022)
    for z in (0.190, 0.560):  # iron bands
        for x, y, turn in ((0, -1, 0), (1, 0, math.pi / 2), (0, 1, 0), (-1, 0, math.pi / 2)):
            strap((0.288, 0.014, 0.036), (x * 0.131, y * 0.131, z), (0, 0, turn))
            for k in (-1, 1):
                rivet((x * 0.140 + k * 0.095 * abs(y), y * 0.140 + k * 0.095 * abs(x), z), 0.0125)
    # The lock, on both sides that can be seen.
    for x, y, turn in ((0, -1, 0), (1, 0, math.pi / 2)):
        root = empty((x * 0.134, y * 0.134, 0.375))
        root.rotation_euler = (0, 0, turn)
        outline = ((-0.070, 0.085), (-0.040, 0.112), (0.040, 0.112), (0.070, 0.085), (0.076, -0.040), (0.0, -0.118), (-0.076, -0.040))
        for grow, deep, color in ((1.0, 0.024, OLD_BRASS), (0.78, 0.034, KEY_BRASS)):
            bm = bmesh.new()
            faces = [[bm.verts.new((u * grow, v, w * grow)) for u, w in outline] for v in (-deep / 2 - 0.004, 0.0)]
            bm.faces.new(faces[0])
            bm.faces.new(faces[1][::-1])
            for i in range(len(outline)):
                j = (i + 1) % len(outline)
                bm.faces.new((faces[0][j], faces[0][i], faces[1][i], faces[1][j]))
            bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
            bmesh.ops.bevel(bm, geom=bm.edges[:], offset=0.004, segments=2, affect="EDGES")
            put(root, dress(_finish(bm, "plate", FORGED_BRASS, (0, 0, 0), (0, 0, 0), None, False), FORGED_BRASS, color))
        put(root, cone(0.024, 0.024, 0.006, (0, -0.019, 0.022), DARKNESS, seg=20, rot=(math.pi / 2, 0, 0)), rod((0, -0.022, 0.016), (0, -0.022, -0.050), 0.011, DARKNESS, r2=0.019))
    # A shallow brass dish on top, for whoever left something for the lock.
    dress(cone(0.105, 0.118, 0.018, (0, 0, 0.664), OLD_BRASS, seg=36), FORGED_BRASS, tuple(0.35 * c for c in OLD_BRASS))
    dress(ring((0, 0, 0.682), 0.110, 0.0095, KEY_BRASS, rot=(0, 0, 0)), FORGED_BRASS, KEY_BRASS)
    chain_ = [polar(0.215 + 0.012 * math.sin(3 * t), math.degrees(t), 0.150 + 0.010 * math.sin(5 * t)) for t in (mix(-2.5, 1.0, i / 30) for i in range(31))]
    links_along(chain_, 4, 0.056)
    stubs(rng, Vector((0.165, -0.165, 0.072)))


def winch():
    """Two posts of oak on old stone, a drum with a chain on it, and a wheel with grips."""
    rng = random.Random(51)
    ground()
    for k, (x, wide) in enumerate(((-0.205, 0.235), (0.030, 0.225), (0.240, 0.185))):
        block((wide - 0.008, 0.42, 0.080), (x, 0, 0.038), hue(rng, BASE_STONE, 0.85, 1.2), 820 + k, r=0.016, chip=0.045, step=0.022, moss=0.16 * (k != 1), crack=0.5 * (k == 1))
    for x in (-0.225, 0.225):
        for y in (-1, 1):  # legs that lean together
            a, b = Vector((x, y * 0.150, 0.07)), Vector((x, y * 0.018, 0.545))
            o = block((0.062, 0.056, (b - a).length), (a + b) / 2, hue(rng, OAK_OLD, 2.2, 2.8), 830 + y, r=0.010, rough=0.006, chip=0.02, step=0.022, material=WOOD_MAT)
            o.rotation_euler = (b - a).to_track_quat("Z", "Y").to_euler()
            strap((0.074, 0.070, 0.050), a + Vector((0, -y * 0.006, 0.030)))
        o = block((0.080, 0.105, 0.125), (x, 0, 0.520), hue(rng, OAK_OLD, 2.6, 3.0), 834, r=0.012, chip=0.02, step=0.022, material=WOOD_MAT)
        for z in (0.478, 0.562):
            strap((0.088, 0.112, 0.020), (x, 0, z))
    dress(rod((-0.19, 0, 0.52), (0.19, 0, 0.52), 0.070, OAK_WORN, seg=24), WOOD_MAT, OAK_WORN)
    for x in (-0.165, 0.165):
        dress(rod((x - 0.012, 0, 0.52), (x + 0.012, 0, 0.52), 0.112, STRAP, seg=28), RUST, STRAP)
    links_along([(mix(-0.135, 0.135, i / 150), 0.084 * math.sin(2 * math.pi * 5 * i / 150), 0.52 + 0.084 * math.cos(2 * math.pi * 5 * i / 150)) for i in range(151)], 3, 0.062)
    links_along(curve([(0.02, -0.086, 0.52), (0.022, -0.094, 0.34), (0.018, -0.104, 0.15), (0.05, -0.150, 0.092), (0.13, -0.165, 0.090)], 30), 5, 0.062)
    # The wheel is on the side to be seen: spokes that go on as grips of worn wood with brass ends.
    x = -0.335
    iron([(-0.2, 0, 0.52), (x - 0.03, 0, 0.52)], 0.030)
    dress(ring((x, 0, 0.52), 0.185, 0.0215, STRAP, rot=(0, math.pi / 2, 0)), RUST, tuple(3.0 * c for c in RUSTED))
    dress(rod((x - 0.030, 0, 0.52), (x + 0.030, 0, 0.52), 0.047, OLD_BRASS, seg=20), FORGED_BRASS, OLD_BRASS)
    for k in range(6):
        a = k * math.pi / 3 + 0.18
        way_ = Vector((0, math.cos(a), math.sin(a)))
        at = Vector((x, 0, 0.52))
        iron([at + way_ * 0.03, at + way_ * 0.21], 0.0145, k, PALE_IRON)
        dress(rod(at + way_ * 0.200, at + way_ * 0.285, 0.0175, OAK_WORN, r2=0.0215, seg=12), WOOD_MAT, OAK_WORN)
        dress(ball(0.0215, at + way_ * 0.287, KEY_BRASS), FORGED_BRASS, KEY_BRASS)


def key():
    """On the floor, large enough to be seen from afar: a bow of three rings, a collar, a cut bit."""
    ground()
    z, along, across = 0.045, Vector((SQ2 / 2, -SQ2 / 2, 0)), Vector((SQ2 / 2, SQ2 / 2, 0))
    at = lambda u, v=0.0, up=0.0: along * u + across * v + Vector((0, 0, z + up))
    brass = lambda o, c=KEY_BRASS: dress(o, FORGED_BRASS, c)
    for u, v in ((-0.375, 0.0), (-0.275, 0.092), (-0.275, -0.092)):
        brass(ring(at(u, v), 0.066, 0.0235, KEY_BRASS, rot=(0, 0, 0)))
    brass(ball(0.034, at(-0.300), KEY_BRASS, scale=(1, 1, 0.8)))
    brass(rod(at(-0.225), at(0.350), 0.0275, KEY_BRASS, seg=16, r2=0.0245))
    for u, r in ((-0.190, 0.043), (-0.155, 0.036), (0.120, 0.034)):
        brass(rod(at(u - 0.011), at(u + 0.011), r, OLD_BRASS, seg=20), OLD_BRASS)
    brass(ball(0.030, at(0.355), KEY_BRASS))
    for u, long_, wide in ((0.205, 0.150, 0.046), (0.262, 0.105, 0.034), (0.315, 0.165, 0.040)):
        o = box((wide, long_, 0.034), at(u, -long_ / 2), KEY_BRASS, bevel=0.006, rot=(0, 0, -math.pi / 4))
        brass(o)
    brass(box((0.150, 0.040, 0.034), at(0.258, -0.045), KEY_BRASS, bevel=0.006, rot=(0, 0, -math.pi / 4)))


def render_gates(out, only):
    lit_pictures([("questArch", lambda: arch(True)), ("questArchOpen", lambda: arch(False)), ("questWinch", winch), ("questLock", lock), ("questKey", key)], out, only)
