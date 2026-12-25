"""The things of the King's Staff (docs/specs/story.md), in the look of the place they stand in. For Old
Clapper in the Crypt: a duty roster; the big rope of a bell and a rack of little bells; a holder with
wool in it and a very large sock on its needles. Each still to be done and done. The two things of a
pair are of one make: the same posts, the same colour, and a cord or a strand of wool on the floor
from one to the other (`staffCord`, `staffYarn`: a piece of 40 units, laid end to end). What is done is
tidy, and brass that was dull shines.

The other bosses' are in staff_moss.py and staff_ice.py, the King's in staff_king.py; `theme` gives the
builders here the wood, metal and cloth of their place. A page for each floor (`STAFF_THINGS`)."""
include("mossworks.py")
include("hideaways.py")

LOOK = LOOKS["secrets-crypt"]
OAK, OLD_OAK = (0.30, 0.155, 0.065), (0.20, 0.105, 0.045)
DULL_BRASS, BRIGHT_BRASS = (0.20, 0.145, 0.065), (0.86, 0.56, 0.13)
HEMP, INDIGO, CREAM = (0.52, 0.38, 0.20), (0.075, 0.115, 0.34), (0.74, 0.65, 0.48)
PAPER, INK = (0.80, 0.70, 0.50), (0.055, 0.035, 0.03)
PARCHMENT = painted("parchment", 30, None, 0.86, 1.10, 1.3, 0.6)
FIBRE = painted("fibre", 70, None, 0.8, 1.15, 1.6, 0.4)
KNIT = tinted("knit", 70, None, 0.86, 1.14, 1.9, 0.30, 0.0, 0.25, (1.0, 0.95, 0.85))


# Look, wood, old wood, dull and bright metal, and the cloth that marks what belongs together.
THEMES = {"crypt": (LOOK, OAK, OLD_OAK, DULL_BRASS, BRIGHT_BRASS, INDIGO),
          "moss": (LOOKS["secrets-moss"], (0.215, 0.150, 0.085), (0.135, 0.110, 0.062), (0.115, 0.175, 0.120), (0.80, 0.41, 0.17), (0.66, 0.36, 0.05)),
          "ice": (LOOKS["secrets-ice"], (0.235, 0.170, 0.150), (0.145, 0.115, 0.115), (0.105, 0.120, 0.170), (0.86, 0.60, 0.17), (0.78, 0.47, 0.05))}


def theme(name):
    global LOOK, OAK, OLD_OAK, DULL_BRASS, BRIGHT_BRASS, INDIGO
    LOOK, OAK, OLD_OAK, DULL_BRASS, BRIGHT_BRASS, INDIGO = THEMES[name]


def grounded(o):
    """Cuts off what is under the floor; nothing else would hide it."""
    bpy.context.view_layer.update()
    bm = bmesh.new()
    bm.from_mesh(o.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh())
    back = o.matrix_world.inverted()
    bmesh.ops.bisect_plane(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:], plane_co=back @ Vector((0, 0, 0.001)),
                           plane_no=o.matrix_world.to_3x3().transposed() @ Vector((0, 0, 1)), clear_inner=True)
    o.modifiers.clear()
    bm.to_mesh(o.data)
    bm.free()
    return o


def timber(size, loc, seed, color=None, rot=(0, 0, 0)):
    return block(size, loc, hue(random.Random(seed), color or OAK, 0.85, 1.15), seed, r=0.012, rough=0.005, chip=0.012, material=WOOD_MAT, rot=rot)


def brass(o, bright):
    return dress(o, FORGED, BRIGHT_BRASS if bright else DULL_BRASS)


def stand(half, high, seed, bright, beam=0.10):
    """Two posts on feet with a beam along x: what every thing of the staff hangs on."""
    for side in (-1, 1):
        x = side * half
        timber((0.10, 0.44, 0.07), (x, 0, 0.035), seed + side, OLD_OAK)
        timber((0.085, 0.085, high), (x, 0, 0.05 + high / 2), seed + 3 + side)
        for y in (-1, 1):  # struts
            timber((0.05, 0.05, 0.22), (x, 0.105 * y, 0.145), seed + 7 + side * 2 + y, OLD_OAK, (0.75 * y, 0, 0))
        brass(box((0.105, 0.105, 0.035), (x, 0, high - 0.10), DULL_BRASS, bevel=0.006), bright)
    timber((2 * half + 0.24, 0.095, beam), (0, 0, high + 0.05), seed + 20)
    for side in (-1, 1):
        brass(box((0.03, 0.115, beam + 0.02), (side * (half + 0.105), 0, high + 0.05), DULL_BRASS, bevel=0.006), bright)


def foot(reach, places, seed=1):
    ground()
    stain((0.030, 0.019, 0.011) if LOOK.name == "Crypt" else LOOK.earth, reach, 0.70, seed)  # more would show as a grey patch where it is dark
    settle(LOOK, random.Random(seed), places, 0.05)


def rag(at, color, seed=1, long=0.13):
    """A strip of cloth tied round something: a knot and two ends."""
    x, y, z = at
    orb(0.026, (x, y - 0.012, z), color, FIBRE, (1.2, 0.8, 1), seed)
    for k in (-1, 1):
        sheet(lambda u, v: (x + k * (0.012 + 0.05 * v) + (u - 0.5) * 0.045, y - 0.02 - 0.015 * math.sin(3 * v + k), z - v * long * (1.0 if k > 0 else 0.75)),
              3, 6, lambda u, v: tuple(c * (1.1 - 0.3 * v) for c in color), still=True, thick=0.006)


# ---------------------------------------------------------------- floor 1
def roster(read):
    """A board under a little roof. Its sheet is rolled up and tied, or hangs open with a seal on it."""
    foot(0.62, [(0.42, -0.24), (-0.45, -0.16), (0.10, -0.26)], 5)
    half, high = 0.37, 0.92
    stand(half, high, 300, read)
    for k in range(5):  # boards
        timber((2 * half - 0.07, 0.035, 0.112), (0, 0.012, 0.31 + 0.117 * k), 330 + k, tuple(0.85 * c for c in OAK))
    for side in (-1, 1):  # a roof, so that it stays dry
        for k in range(2):
            timber((2 * half + 0.20, 0.105, 0.03), (0, side * (0.050 + 0.080 * k), high + 0.160 - 0.052 * k), 340 + 2 * k + side, OLD_OAK, (-0.58 * side, 0, 0))
    timber((2 * half + 0.22, 0.05, 0.045), (0, 0, high + 0.190), 350)
    y, wide, top = -0.030, 0.58, 0.80
    low = 0.22 if read else 0.50
    paper = sheet(lambda u, v: ((u - 0.5) * wide, y - 0.012 - 0.010 * math.sin(math.pi * u) - (0.02 * v * v if read else 0), top + (low - top) * v), 10, 16,
                  lambda u, v: PAPER, PARCHMENT, 0.008, still=True)
    dress(paper, PARCHMENT, PAPER)
    for x in (-0.26, 0.26):
        brass(orb(0.020, (x, y - 0.026, top - 0.02), DULL_BRASS, FORGED), read)
    ink = lambda x, z, w, h=0.017, c=INK: box((w, 0.006, h), (x, y - 0.031, z), c)
    ink(0, top - 0.065, 0.30, 0.028)  # what it is
    rows = (0.655, 0.53, 0.405) if read else (0.655,)
    for i, z in enumerate(rows):  # when, and what: ring
        little = loft([(z - 0.032, -0.18, y - 0.030, 0.036, 0.008), (z - 0.012, -0.18, y - 0.030, 0.024, 0.008), (z + 0.026, -0.18, y - 0.030, 0.015, 0.008)], INK, DULL, sub=0, dent=0)
        dress(little, DULL, INK)
        ink(0.02, z + 0.014, 0.25)
        ink(-0.02, z - 0.018, 0.17)
    if read:
        # The afternoons have been crossed out.
        for z, lean in ((0.545, 0.06), (0.518, -0.04)):
            box((0.50, 0.007, 0.018), (-0.01, y - 0.040, z), INDIGO, rot=(0, lean, 0))
        seal = cone(0.056, 0.050, 0.022, (0.14, y - 0.030, 0.300), BRIGHT_BRASS, seg=18, rot=(math.pi / 2, 0, 0))
        brass(seal, True)
        for k in (-1, 1):
            box((0.026, 0.006, 0.10), (0.14 + 0.022 * k, y - 0.030, 0.240), INDIGO, rot=(0, 0.22 * -k, 0))
        ink(-0.12, 0.300, 0.17, 0.014)
        ink(-0.09, 0.275, 0.10, 0.010)
    else:
        z = low - 0.028
        dress(rod((-0.5 * wide - 0.01, y - 0.055, z), (0.5 * wide + 0.01, y - 0.055, z), 0.047, PAPER, seg=18), PARCHMENT, tuple(0.92 * c for c in PAPER))
        for side in (-1, 1):
            dress(rod((side * 0.302, y - 0.055, z), (side * 0.307, y - 0.055, z), 0.026, INK, seg=12), PARCHMENT, tuple(0.45 * c for c in PAPER))
        for x in (-0.012, 0.012):
            dress(ring((x, y - 0.055, z), 0.048, 0.008, INDIGO, rot=(0, math.pi / 2, 0)), FIBRE, INDIGO)
        rag((0, y - 0.100, z), INDIGO, 3, 0.12)
    # A shelf with a candle for whoever has the early turn.
    timber((0.24, 0.12, 0.03), (-0.20, -0.08, 0.205), 360)
    cone(0.026, 0.022, 0.075, (-0.24, -0.10, 0.22), (0.62, 0.54, 0.38), seg=12)
    if read:
        egg((-0.24, -0.10, 0.325), 0.017, (0.8, 0.8, 1.9)).data.materials[0] = mat(FLAME, emit=2.2)


# ---------------------------------------------------------------- floor 2: the practice bells
def bell(at, r, bright, lean=(0, 0, 0), seed=1):
    """Hangs from `at`; its lip is 1.75 r below."""
    hook = empty(at)
    hook.rotation_euler = lean
    color = BRIGHT_BRASS if bright else DULL_BRASS
    rows = [(-1.75, 1.0), (-1.70, 1.02), (-1.58, 0.90), (-1.35, 0.76), (-0.95, 0.64), (-0.60, 0.57), (-0.38, 0.46), (-0.27, 0.27), (-0.25, 0.10)]
    made = [loft([(z * r, 0, 0, w * r, w * r) for z, w in rows], color, FORGED, seg=30, dent=0.002, seed=seed),
            ring((0, 0, -0.10 * r), 0.16 * r, 0.055 * r, color), orb(0.20 * r, (0, 0, -1.84 * r), OLD_OAK, FORGED)]
    dress(made[1], FORGED, color)
    for z, w in ((-1.52, 0.875), (-0.70, 0.60)):
        band = ring((0, 0, z * r), w * r, 0.028 * r, color, rot=(0, 0, 0))
        made.append(dress(band, FORGED, tuple(0.8 * c for c in color)))
    for o in made:
        o.parent = hook
    return hook


def big_rope(done):
    """The big bell and the rope that rings it: hanging down ready to be pulled, or tied up."""
    foot(0.66, [(0.46, -0.20), (-0.46, -0.24), (0.05, 0.20)], 7)
    half, high = 0.37, 1.02
    stand(half, high, 400, done, 0.12)
    bell((-0.07, 0, high), 0.225, done, (0.20 if done else 0, 0, 0), 4)
    brass(ring((0.245, -0.055, high + 0.05), 0.075, 0.018, DULL_BRASS, rot=(math.pi / 2, 0, 0)), done)
    x, y = 0.245, -0.13
    if not done:
        points = curve([(x, y, high + 0.07), (x + 0.005, y - 0.01, 0.80), (x - 0.01, y - 0.02, 0.50), (x, y - 0.03, 0.20)], 60)
        rope(points, 0.034, HEMP, FIBRE, 7)
        for z in (0.56, 0.44, 0.32):  # knots to hold on to
            orb(0.054, (x - 0.004, y - 0.022, z), HEMP, FIBRE, (1, 1, 0.72), 3, 0.05)
        dress(ring((x - 0.004, y - 0.022, 0.62), 0.040, 0.020, INDIGO, rot=(0, 0, 0)), FIBRE, INDIGO)
        rag((x - 0.004, y - 0.055, 0.62), INDIGO, 4, 0.13)
        coil = [(x + (0.13 - 0.0008 * t) * math.cos(t / 9), y - 0.05 + (0.13 - 0.0008 * t) * math.sin(t / 9), 0.030 + 0.00055 * t) for t in range(110)]
        rope([(x, y - 0.03, 0.22), *coil[::-1]], 0.032, HEMP, FIBRE, 7)
    else:
        # Round a cleat on the post, as somebody who is proud of it would leave it.
        brass(box((0.05, 0.06, 0.20), (half, -0.06, 0.55), DULL_BRASS, bevel=0.012), True)
        rope(curve([(x, y, high + 0.07), (x + 0.05, y, 0.82), (half, -0.10, 0.62)], 30), 0.034, HEMP, FIBRE, 7)
        for k in range(4):
            loop = [(half + (0.062 + 0.012 * k) * math.sin(t), -0.115 - 0.016 * k, 0.45 + (0.17 + 0.012 * k) * math.cos(t)) for t in (2 * math.pi * i / 36 for i in range(37))]
            rope(loop, 0.028, HEMP, FIBRE, 7, 5 + k)
        rag((half, -0.20, 0.60), INDIGO, 4, 0.15)


def little_bells(done):
    """Five little ones on a rack of the same make, dull and still, or bright and still swinging."""
    foot(0.66, [(0.45, -0.22), (-0.44, -0.20), (-0.05, 0.22)], 8)
    half, high = 0.42, 0.80
    stand(half, high, 450, done)
    sizes = (0.092, 0.084, 0.076, 0.068, 0.060)
    x = -0.315
    for k, r in enumerate(sizes):
        drop = 0.10 + 0.035 * (k % 2)
        lean = (0.20 * (-1) ** k, 0.12, 0) if done else (0, 0, 0)
        hook = empty((x, -0.015, high))
        hook.rotation_euler = lean
        cord = rod((0, 0, 0.02), (0, 0, -drop), 0.012, INDIGO, seg=8)
        dress(cord, FIBRE, INDIGO)
        hung = bell((0, 0, -drop), r, done, (0, 0, 0), 10 + k)
        # A pull for each, with a bead to take hold of.
        pull = dress(rod((0, 0, -drop - 1.8 * r), (0, 0, -drop - 1.8 * r - 0.13), 0.008, INDIGO, seg=6), FIBRE, INDIGO)
        bead = orb(0.024, (0, 0, -drop - 1.8 * r - 0.14), HEMP, FIBRE)
        for o in (cord, hung, pull, bead):
            o.parent = hook
        dress(ring((x, 0, high + 0.05), 0.062, 0.011, INDIGO, rot=(0, math.pi / 2, 0)), FIBRE, INDIGO)
        x += 0.150 if k < 2 else 0.155
    rag((half, -0.055, high - 0.06), INDIGO, 9, 0.20)


# ---------------------------------------------------------------- floor 3: the great sock
def knitted(path, wide, tint, ribs=22, rows=0.030, flat=0.62):
    """A knitted tube along a line in the plane x and z: `wide(v)` its half width, `tint(v)` its colour."""
    points = curve(path, 90)
    long = [0.0]
    for a, b in zip(points, points[1:]):
        long.append(long[-1] + (b - a).length)
    n = ribs * 6
    bm = bmesh.new()
    rings = []
    for i, p in enumerate(points):
        way = (points[min(i + 1, len(points) - 1)] - points[max(i - 1, 0)]).normalized()
        side, r = Vector((-way.z, 0, way.x)), wide(long[i] / long[-1])
        ring_ = []
        for j in range(n):
            a = 2 * math.pi * j / n
            # Stitches: columns of small arrows.
            column = j / 6
            arrow = abs(2 * (column % 1) - 1)
            stitch = 0.5 + 0.5 * math.cos(2 * math.pi * (long[i] / rows + 0.45 * arrow))
            k = r * (0.965 + 0.05 * (1 - arrow) ** 0.7) + 0.0075 * stitch
            ring_.append(bm.verts.new(p + side * (k * math.cos(a)) + Vector((0, 1, 0)) * (flat * k * math.sin(a))))
        rings.append(ring_)
    colors = []
    for i, (a, b) in enumerate(zip(rings, rings[1:])):
        for j in range(n):
            bm.faces.new((a[j], a[(j + 1) % n], b[(j + 1) % n], b[j]))
            colors.append(tint((long[i] + long[i + 1]) / 2 / long[-1]))
    for cap in (rings[0], rings[-1]):
        bm.faces.new(cap)
        colors.append(tuple(0.3 * c for c in tint(0)))
    o = made_of(bm, KNIT)
    tint_faces(o, colors)
    bm = bmesh.new()
    bm.from_mesh(o.data)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(o.data)
    bm.free()
    return o


def wound(at, r, color, seed=1):
    """A ball of wool."""
    orb(0.93 * r, at, tuple(0.7 * c for c in color), FIBRE, seed=seed)
    rng = random.Random(seed)
    for k in range(5):
        turn = Euler((rng.uniform(0, 3), rng.uniform(0, 3), rng.uniform(0, 3))).to_matrix()
        for i in range(-2, 3):
            h = 0.17 * i * r
            s_ = math.sqrt(r * r - h * h)
            pipe([Vector(at) + turn @ Vector((s_ * math.cos(t), s_ * math.sin(t), h)) for t in (2 * math.pi * q / 24 for q in range(24))], 0.105 * r,
                 hue(rng, color, 0.9, 1.1), FIBRE, seg=5, closed=True, seed=seed + k)


STRIPES = (INDIGO, CREAM)


def sock(done):
    """As long as a hero is high. It hangs from its beam: half of it still on the needles, or whole."""
    foot(0.68, [(0.47, -0.22), (-0.47, -0.22), (0.10, 0.22)], 11)
    half, high = 0.44, 1.10
    stand(half, high, 500, done)
    top, x = high - 0.045, -0.13
    whole = [(x, 0, top), (x - 0.005, 0, 0.86), (x, 0, 0.62), (x + 0.03, 0, 0.42), (x + 0.15, 0, 0.29), (x + 0.32, 0, 0.255), (x + 0.45, 0, 0.255)]
    for k in (-1, 1):  # loops round the beam
        dress(ring((x + 0.12 * k, 0, high + 0.045), 0.074, 0.016, CREAM, rot=(0, math.pi / 2, 0)), FIBRE, CREAM)

    def stripes(v):
        return CREAM if v < 0.13 or v > 0.88 else STRIPES[int(v * 13) % 2]

    if done:
        knitted(whole, lambda v: 0.168 + 0.018 * max(0.0, 1 - v / 0.10) + 0.012 * math.exp(-((v - 0.62) / 0.12) ** 2) - (0 if v < 0.86 else 0.155 * ((v - 0.86) / 0.14) ** 2.2), stripes)
        orb(0.105, (x + 0.02, -0.035, 0.315), CREAM, KNIT, (1, 0.8, 0.9), 3).hide_render = True
        bell((x - 0.10, -0.135, top - 0.10), 0.052, True, (0, 0, 0), 31)
        rag((x - 0.10, -0.125, top - 0.10), INDIGO, 6, 0.08)
        # The needles rest in what is left of the wool.
        wound((0.30, -0.17, 0.075), 0.075, CREAM, 8)
        for a, b in (((0.27, -0.17, 0.08), (0.46, -0.24, 0.46)), ((0.33, -0.17, 0.08), (0.20, -0.25, 0.45))):
            dress(rod(a, b, 0.014, IVORY, seg=8), CARVED, IVORY)
            orb(0.026, b, BRIGHT_BRASS, FORGED)
        return
    cut = 0.56
    knitted([(x, 0, top), (x - 0.004, 0, 0.88), (x, 0, 0.72), (x + 0.004, 0, cut)], lambda v: 0.168 + 0.018 * max(0.0, 1 - v / 0.20), lambda v: stripes(v * 0.46))
    # Two long needles through the open edge, and the strand that goes on down.
    for a, b in (((x - 0.33, -0.10, cut + 0.12), (x + 0.29, -0.115, cut - 0.07)), ((x + 0.36, -0.125, cut + 0.13), (x - 0.26, -0.140, cut - 0.08))):
        dress(rod(a, b, 0.017, IVORY, seg=10, r2=0.008), CARVED, IVORY)
        orb(0.034, a, DULL_BRASS, FORGED)
    for k in range(9):  # stitches on them
        t = -1 + k / 4
        o = ring((x + 0.150 * t, -0.112 + 0.02 * abs(t), cut + 0.012), 0.024, 0.010, CREAM, rot=(0, math.pi / 2, 0))
        dress(o, FIBRE, STRIPES[0])
    pipe(curve([(x + 0.15, -0.12, cut), (x + 0.22, -0.16, 0.30), (x + 0.20, -0.20, 0.06), (x + 0.34, -0.12, 0.016), (0.44, -0.02, 0.014), (0.52, 0, 0.014)], 50), 0.0125, INDIGO, FIBRE)


def wool(done):
    """Who holds the wool stands here: a skein between two pegs over a basket full of balls. Done, all
    of it is in the sock."""
    foot(0.66, [(0.46, -0.24), (-0.46, -0.10), (-0.10, 0.24)], 13)
    half = 0.32
    timber((2 * half + 0.24, 0.11, 0.07), (0, 0.17, 0.035), 560, OLD_OAK)
    for side in (-1, 1):
        x = side * half
        timber((0.11, 0.34, 0.06), (x, 0.17, 0.03), 562 + side, OLD_OAK)
        timber((0.075, 0.075, 0.66), (x, 0.17, 0.38), 565 + side)
        brass(box((0.092, 0.092, 0.035), (x, 0.17, 0.66), DULL_BRASS, bevel=0.006), done)
        dress(rod((x, 0.19, 0.60), (x + 0.02 * side, -0.02, 0.625), 0.024, OLD_OAK, seg=10), WOOD_MAT, OLD_OAK)  # the pegs
    if not done:
        rng = random.Random(5)
        for k in range(15):
            y, drop = 0.115 - 0.0085 * k + rng.uniform(-0.003, 0.003), rng.uniform(0.07, 0.115)
            color = STRIPES[k // 5 % 2]
            up = [(-half + 2 * half * t, y, 0.635 + 0.005 * math.sin(9 * t) - 0.35 * drop * 4 * t * (1 - t)) for t in (i / 12 for i in range(13))]
            down = [(half - 2 * half * t, y - 0.004, 0.575 - drop * 4 * t * (1 - t)) for t in (i / 12 for i in range(13))]
            left, right_ = (-half - 0.040, y, 0.605), (half + 0.040, y, 0.605)
            pipe(curve([left, *up[1:-1:2], right_, *down[1:-1:2], left], 60), 0.0125, hue(rng, color, 0.85, 1.15), FIBRE, seg=6)
    # The basket.
    cx, cy, r, high = 0.02, -0.13, 0.215, 0.19
    straw = (0.40, 0.255, 0.105)
    dress(loft([(0.0, cx, cy, 0.80 * r, 0.80 * r), (0.02, cx, cy, 0.86 * r, 0.86 * r), (high, cx, cy, 0.97 * r, 0.97 * r)], OLD_OAK, DULL, sub=0, dent=0), DULL, tuple(0.35 * c for c in straw))
    rows = 8
    for i in range(rows):
        z = 0.02 + (high - 0.02) * i / (rows - 1)
        rr = r * (0.88 + 0.12 * i / (rows - 1))
        n = 22
        line = [(cx + (rr + 0.009 * (-1) ** (j + i)) * math.cos(math.pi * j / n), cy + (rr + 0.009 * (-1) ** (j + i)) * math.sin(math.pi * j / n), z) for j in range(2 * n)]
        pipe(line, 0.0155, hue(random.Random(i), straw, 0.85, 1.15), FIBRE, seg=6, closed=True)
    for t in (0.0, 1.0):
        dress(ring((cx, cy, high + 0.015), r * 1.02, 0.021, straw, rot=(0, 0, 0)), FIBRE, tuple(1.15 * c for c in straw))
    rag((cx - 0.05, cy - r - 0.02, high - 0.01), INDIGO, 5, 0.12)
    if done:
        for k in range(3):  # ends that were left over
            a = 2.1 * k
            pipe(curve([(cx + 0.05 * math.cos(a), cy + 0.05 * math.sin(a), high + 0.010), (cx + 0.12 * math.cos(a + 1), cy + 0.12 * math.sin(a + 1), high + 0.022),
                        (cx + 0.10 * math.cos(a + 2.2), cy + 0.10 * math.sin(a + 2.2), high + 0.012)], 16), 0.011, STRIPES[k % 2], FIBRE)
        return
    for k, (x, y, z, s_) in enumerate(((-0.09, 0.05, 0.21, 0.098), (0.09, 0.07, 0.215, 0.092), (0.02, -0.085, 0.235, 0.105), (0.0, 0.02, 0.315, 0.090))):
        wound((cx + x, cy + y, z), s_, STRIPES[k % 2], 20 + k)
    wound((-0.33, -0.20, 0.072), 0.072, INDIGO, 28)
    pipe(curve([(-0.36, -0.16, 0.05), (-0.42, -0.10, 0.014), (-0.46, -0.03, 0.014), (-0.52, 0, 0.014)], 20), 0.0125, INDIGO, FIBRE)


# ---------------------------------------------------------------- between the two of a pair
def strand(color, r, rope_, deep, seed):
    """Along x from edge to edge of a square of 1, so that pieces join."""
    ground()
    points = [(-0.52 + 1.04 * i / 60, deep * math.sin(2 * math.pi * (-0.52 + 1.04 * i / 60)), 0.75 * r) for i in range(61)]
    if rope_:
        rope(points, r, color, FIBRE, 6, seed)
        for x in (-0.25, 0.25):  # rags of the bells' colour
            y = deep * math.sin(2 * math.pi * x)
            dress(ring((x, y, r), 1.05 * r, 0.42 * r, INDIGO, rot=(0, math.pi / 2, 0)), FIBRE, INDIGO)
            for k in (-1, 1):
                box((0.028, 0.085, 0.006), (x + 0.018, y + 0.055 * k, 0.006), INDIGO, rot=(0, 0, 0.35 * k))
    else:
        pipe(points, r, color, FIBRE, seed=seed)


include("staff_moss.py")
include("staff_ice.py")
include("staff_king.py")

# By page: the place whose look they have, and what is on it. One page for each floor.
STAFF_THINGS = {
    "staff1": ("crypt", {"Roster": lambda: roster(False), "RosterDone": lambda: roster(True),
                         "Lamp": lambda: cellar_lamp(False), "LampDone": lambda: cellar_lamp(True)}),
    "staff2": ("crypt", {"Rope": lambda: big_rope(False), "RopeDone": lambda: big_rope(True), "Bells": lambda: little_bells(False),
                         "BellsDone": lambda: little_bells(True), "Cord": lambda: strand(HEMP, 0.022, True, 0.05, 1)}),
    "staff3": ("crypt", {"Sock": lambda: sock(False), "SockDone": lambda: sock(True), "Wool": lambda: wool(False), "WoolDone": lambda: wool(True),
                         "Yarn": lambda: strand(INDIGO, 0.014, False, 0.075, 2)}),
    "staff4": ("moss", {"Salt": lambda: salt(False), "SaltDone": lambda: salt(True), "GardenLamp": lambda: garden_lamp(False),
                        "GardenLampDone": lambda: garden_lamp(True), "Ladder": lambda: ladder(False), "LadderDone": lambda: ladder(True),
                        "Twine": lambda: strand((0.30, 0.36, 0.13), 0.020, True, 0.05, 3)}),
    "staff5": ("moss", {"Onion": lambda: onion(False), "OnionDone": lambda: onion(True), "Winch": lambda: onion_rope(False),
                        "WinchDone": lambda: onion_rope(True), "Hawser": lambda: strand(HEMP, 0.030, True, 0.045, 4)}),
    "staff6": ("moss", {"Pot": lambda: pot(False), "PotDone": lambda: pot(True), "Table": lambda: tasting(False),
                        "TableDone": lambda: tasting(True), "Runner": lambda: runner()}),
    "staff7": ("ice", {"Board": lambda: scoreboard(False), "BoardDone": lambda: scoreboard(True),
                       "SnowLamp": lambda: snow_lamp(False), "SnowLampDone": lambda: snow_lamp(True)}),
    "staff8": ("ice", {"Flag": lambda: start_flag(False), "FlagDone": lambda: start_flag(True), "Line": lambda: start_line(False),
                       "LineDone": lambda: start_line(True), "Track": lambda: track()}),
    "staff9": ("ice", {"Bow": lambda: prize(False), "BowDone": lambda: prize(True), "Spool": lambda: spool(False), "SpoolDone": lambda: spool(True),
                       "Ribbon": lambda: ribbon_strip(), "Card": lambda: card(False), "CardDone": lambda: card(True)}),
}


def render_entry(entry, out, only):
    scene.render.use_persistent_data = False
    place, things = STAFF_THINGS[entry["id"]]
    theme(place)
    pictures([("staff" + name, build) for name, build in things.items()], out, only, entry["samples"])
