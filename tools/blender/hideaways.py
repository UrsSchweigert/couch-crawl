"""The things of the floors' secrets (docs/specs/secrets.md), once for each of the three places, in
its stone, wood and metal: four counting stones set into the floor, a lamp on a pillar (cold, lit, and
burning with witchfire), a chest, a patch of paler masonry that hides it, what is left of that, and a
marked barrel, whole and broken. Each bears a sign in violet slime: a bell, a ladle, a tusk or a
lantern, for the four bosses. The slime is a skin of its own that lies on the stones, sinks into their
joints and has worn off here and there."""
from mathutils.bvhtree import BVHTree

include("surface.py")
include("icehouse.py")
include("shrines.py")

SLIME = painted("slime", 9, None, 0.82, 1.2, 1.35, 0.5, 0.85, 0.0)
SLIME_COLOR, SOAKED = (0.36, 0.085, 0.80), (0.16, 0.05, 0.30)
WITCH, FLAME = (0.46, 0.16, 1.0), (1.0, 0.60, 0.20)
COLD_GLASS = (0.10, 0.125, 0.16)
IVORY = (0.86, 0.76, 0.52)
RIGHT, BACK = Vector((SQ2 / 2, SQ2 / 2, 0)), Vector((-SQ2 / 2, SQ2 / 2, 0))  # on the floor, as seen
UPWARD = Vector((0, 0, 1))


class Look:
    """What a place is made of (the floors' colours are in stone.py)."""

    def __init__(self, name, sign, stone, pale, metal, earth):
        self.name, self.sign, self.stone, self.pale, self.metal, self.earth = name, sign, stone, pale, metal, earth


LOOKS = {
    "secrets-crypt": Look("Crypt", "bell", (0.37, 0.275, 0.175), (0.66, 0.53, 0.36), (0.15, 0.092, 0.038), (0.05, 0.036, 0.022)),
    "secrets-moss": Look("Moss", "ladle", (0.25, 0.225, 0.155), (0.56, 0.40, 0.28), (0.10, 0.17, 0.12), (0.035, 0.035, 0.016)),
    "secrets-ice": Look("Ice", "tusk", (0.17, 0.25, 0.34), (0.50, 0.62, 0.74), (0.085, 0.10, 0.15), (0.03, 0.045, 0.075)),
}


# ---------------------------------------------------------------- signs: strokes of (points, width at the start, at the end)
def arc(x, y, r, a, b, n=18, stretch=1.0):
    return [(x + r * math.cos(math.radians(a + (b - a) * i / n)), y + stretch * r * math.sin(math.radians(a + (b - a) * i / n))) for i in range(n + 1)]


def bent(points, n=24):
    return [(p.x, p.y) for p in curve([(x, y, 0) for x, y in points], n)]


SIGNS = {
    # A bell with an eye in it and horns at its hem.
    "bell": [(bent([(-0.33, -0.22), (-0.21, -0.09), (-0.19, 0.12), (0.0, 0.29), (0.19, 0.12), (0.21, -0.09), (0.33, -0.22)]), 0.040, 0.040),
             (bent([(-0.40, -0.13), (-0.33, -0.23), (0.0, -0.20), (0.33, -0.23), (0.40, -0.13)]), 0.020, 0.036),
             (arc(0, 0.365, 0.055, 0, 360), 0.022, 0.022), (arc(0, 0.03, 0.062, 0, 360), 0.022, 0.022), ([(0, -0.13), (0, -0.20)], 0.022, 0.040)],
    # A ladle with a hooked handle, and three bubbles over it.
    "ladle": [(arc(-0.11, -0.12, 0.175, 0, 360, 28), 0.040, 0.040), (bent([(0.03, 0.00), (0.17, 0.16), (0.27, 0.31), (0.36, 0.30), (0.355, 0.21)]), 0.040, 0.022),
              (bent([(-0.20, -0.13), (-0.11, -0.18), (-0.02, -0.13)]), 0.020, 0.020),
              (arc(-0.20, 0.17, 0.034, 0, 360), 0.020, 0.020), ([(-0.07, 0.25), (-0.07, 0.255)], 0.038, 0.038), ([(-0.24, 0.32), (-0.24, 0.325)], 0.026, 0.026)],
    # Two tusks that cross, thick at the root, with a band round each.
    "tusk": [(bent([(-0.33, 0.27), (-0.29, 0.00), (-0.12, -0.20), (0.17, -0.27)]), 0.076, 0.012),
             (bent([(0.33, 0.27), (0.29, 0.06), (0.18, -0.07), (0.05, -0.13)]), 0.066, 0.012),
             ([(-0.42, 0.13), (-0.22, 0.17)], 0.020, 0.020), ([(0.41, 0.14), (0.23, 0.17)], 0.020, 0.020),
             ([(0.0, 0.18), (0.0, 0.02)], 0.032, 0.010), ([(-0.05, 0.12), (0.05, 0.12)], 0.016, 0.016)],
    # A lantern with a flame like a drop and three rays.
    "lantern": [([(-0.17, 0.17), (-0.24, -0.20), (0.24, -0.20), (0.17, 0.17), (-0.17, 0.17)], 0.034, 0.034),
                (arc(0, 0.18, 0.115, 0, 180), 0.026, 0.026), ([(-0.17, -0.29), (0.17, -0.29)], 0.030, 0.030),
                (bent([(0.0, 0.10), (-0.065, -0.03), (0.0, -0.11), (0.065, -0.03), (0.0, 0.10)]), 0.026, 0.026),
                ([(0.0, 0.36), (0.0, 0.40)], 0.026, 0.012), ([(-0.25, 0.27), (-0.31, 0.33)], 0.024, 0.010), ([(0.25, 0.27), (0.31, 0.33)], 0.024, 0.010)],
}


def spatter(rng, count, near, far):
    """Drops that fell beside the sign."""
    made = []
    for _ in range(count):
        a, d = rng.uniform(0, 6.3), rng.uniform(near, far)
        x, y = d * math.cos(a), d * math.sin(a)
        made.append(([(x, y), (x + 0.004, y)], *(rng.uniform(0.010, 0.030),) * 2))
    return made


def runs(rng, strokes, count, long_):
    """Slime that ran down from the sign on something upright."""
    made = []
    for _ in range(count):
        points, wide, _ = rng.choice(strokes[:4])
        x, y = rng.choice(points)
        made.append(([(x, y), (x + rng.uniform(-0.01, 0.01), y - rng.uniform(0.4, 1.0) * long_)], 0.6 * wide, 0.021))
        made.append(([made[-1][0][1], made[-1][0][1]], 0.027, 0.027))
    return made


def slime(strokes, on, middle, right, up, into, size=1.0, tall=1.0, seed=1, thick=0.017, step=0.0085, wear=0.5, far=0.5):
    """Paints strokes on what stands there: seen along `into`, a grid is dropped on the surfaces and
    raised where there is slime; beside a stroke it dips below them, so its edge is a clean waterline."""
    bpy.context.view_layer.update()
    graph = bpy.context.evaluated_depsgraph_get()
    bm = bmesh.new()
    for o in on:
        mesh = bpy.data.meshes.new_from_object(o.evaluated_get(graph))
        mesh.transform(o.matrix_world)
        bm.from_mesh(mesh)
    tree = BVHTree.FromBMesh(bm)
    bm.free()
    middle, right, up, into = (Vector(v) for v in (middle, right, up, into))
    lines = []
    for points, a, b in strokes:
        n = max(1, len(points) - 1)
        for i in range(n):
            p, q = points[i], points[min(i + 1, len(points) - 1)]
            lines.append((Vector((p[0] * size, p[1] * size * tall)), Vector((q[0] * size, q[1] * size * tall)),
                          (a + (b - a) * i / n) * size, (a + (b - a) * (i + 1) / n) * size))
    reach = [max(max(abs(p[k]), abs(q[k])) for p, q, *_ in lines) + 0.07 for k in (0, 1)]
    counts = [int(2 * r / step) + 1 for r in reach]
    salt = Vector((seed * 7.7, seed * 3.1, seed * 1.3))
    made = []
    for grow, high, color in ((0.007, 0.003, SOAKED), (0.0, thick, SLIME_COLOR)):
        bm, grid = bmesh.new(), {}
        for i in range(counts[0]):
            for j in range(counts[1]):
                at = Vector((-reach[0] + i * step, -reach[1] + j * step))
                place = middle + right * at.x + up * at.y
                rough = 0.010 * mnoise.noise(place * 15 + salt) + 0.005 * mnoise.noise(place * 44 + salt)
                deep = -1.0
                for p, q, a, b in lines:
                    along = q - p
                    t = min(1.0, max(0.0, (at - p).dot(along) / along.length_squared)) if along.length_squared else 0.0
                    deep = max(deep, a + (b - a) * t - (at - p - along * t).length)
                worn = max(0.0, mnoise.noise(place * 5.5 - salt) - (1 - wear) + 0.10) * 0.16
                deep += grow + rough - worn
                if deep < -0.022:
                    continue
                hit, normal, _, distance = tree.ray_cast(place - into * far, into, 2 * far)
                if hit is None:
                    continue
                lift = high * min(1.0, (deep / 0.026)) ** 0.6 if deep > 0 else 0.45 * deep
                grid[i, j] = bm.verts.new(hit - into * lift), distance
        for i, j in list(grid):
            corners = [grid.get(k) for k in ((i, j), (i + 1, j), (i + 1, j + 1), (i, j + 1))]
            # Not across a joint: there the slime is broken.
            if all(corners) and max(c[1] for c in corners) - min(c[1] for c in corners) < 0.022:
                bm.faces.new([c[0] for c in corners])
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        o = _finish(bm, "slime", SLIME, (0, 0, 0), (0, 0, 0), None, True)
        # A skin has no inside to tell which way is out.
        if o.data.polygons and sum((p.normal.dot(into) for p in o.data.polygons)) > 0:
            o.data.flip_normals()
        made.append(dress(o, SLIME, color, seed))
    return made


# ---------------------------------------------------------------- how a place settles on things
def tufts(rng, places, high=0.10):
    grass([(x + rng.uniform(-0.03, 0.03), y + rng.uniform(-0.03, 0.03), high * rng.uniform(0.5, 1.3), rng.random()) for x, y in places for _ in range(7)], rng=rng)


def settle(look, rng, places, size=0.07, z=0.0):
    """Dust and grit, moss and grass, or snow at these places of the floor."""
    for x, y in places:
        if look.name == "Ice":
            snow_at(x, y, size * rng.uniform(0.7, 1.25), rng.randrange(999), z)
        elif look.name == "Moss":
            for _ in range(5):
                orb(size * rng.uniform(0.2, 0.5), (x + rng.uniform(-size, size), y + rng.uniform(-size, size), z), hue(rng, (0.10, 0.135, 0.035), 0.7, 1.4),
                    DULL, (1.3, 1.3, 0.6), rng.randrange(99), 0.02)
        else:
            for _ in range(3):
                block((rng.uniform(0.02, 0.05),) * 3, (x + rng.uniform(-size, size), y + rng.uniform(-size, size), z + 0.008), hue(rng, look.stone, 0.7, 1.2),
                      rng.randrange(9999), r=0.01, rot=(rng.random(), rng.random(), rng.random()))
    if look.name == "Moss" and z < 0.05:
        tufts(rng, places)


def contact(look, reach, strength=0.95, seed=3):
    """The floor is darker and dirtier close to a thing, without an edge."""
    stain(look.earth, reach, strength, seed)


# ---------------------------------------------------------------- counting stones
def clipped(poly, at, normal):
    """The part of a polygon on the side of a line that `normal` points to."""
    out = []
    for p, q in zip(poly, poly[1:] + poly[:1]):
        a, b = (p - at).dot(normal), (q - at).dot(normal)
        if a >= 0:
            out.append(p)
        if a * b < 0:
            out.append(p.lerp(q, a / (a - b)))
    return out


def paver(poly, top, color, seed, tilt=(0, 0)):
    """A worn stone with this outline, set into the floor."""
    bm = bmesh.new()
    rings = [[bm.verts.new((p.x, p.y, z + (tilt[0] * p.x + tilt[1] * p.y if z == top else 0))) for p in poly] for z in (-0.004, top)]
    bm.faces.new(rings[0][::-1])
    bm.faces.new(rings[1])
    for i in range(len(poly)):
        k = (i + 1) % len(poly)
        bm.faces.new((rings[0][i], rings[0][k], rings[1][k], rings[1][i]))
    return carved([_finish(bm, "paver", STONE_MAT, (0, 0, 0), (0, 0, 0), None, False)], color, 0.012, 4, 0.006, seed)


ORDER = ("bell", "ladle", "tusk", "lantern")


def flags(rng):
    """Outlines of the flagstones that bear a sign: of all sizes and corners, with their joints, as far
    as the paving still holds. Its edge is ragged, and a piece or two further out has come loose."""
    seeds = []
    while len(seeds) < 26:  # none too close to another
        at = Vector((rng.uniform(-0.95, 0.95), rng.uniform(-0.95, 0.95)))
        if all((at - other).length > 0.27 for other in seeds):
            seeds.append(at)
        elif rng.random() < 0.002:
            break
    square = [Vector(c) for c in ((-1.1, -1.1), (1.1, -1.1), (1.1, 1.1), (-1.1, 1.1))]
    made = []
    for own in seeds:
        poly = square
        for other in seeds:
            if other is not own:
                way = (own - other).normalized()
                poly = clipped(poly, (own + other) / 2 + way * rng.uniform(0.006, 0.016), way)
        if len(poly) < 3:
            continue
        reach = max(p.length for p in poly)
        if reach < 0.62 or own.length < 0.44 or own.length < 0.58 and rng.random() < 0.35:
            # What reaches too far out has broken off there.
            made.append((own, [p * min(1.0, rng.uniform(0.48, 0.74) / max(p.length, 1e-6)) for p in poly]))
    return made


def stone(look, k):
    """The k-th of the counting stones: old flags in the floor, a sign, and k studs that tell the order."""
    rng = random.Random(100 * k)
    contact(look, 0.78, 0.85, k)
    stones, joints = [], []
    laid = flags(rng)
    while not 6 <= len(laid) <= 8:
        laid = flags(rng)
    for i, (own, poly) in enumerate(laid):
        out = own.length / 0.6
        # Flush with the floor, and sunk where it ends.
        top = 0.015 - 0.005 * out + rng.uniform(-0.002, 0.002)
        stones.append(paver(poly, max(0.008, top), hue(rng, look.stone, 0.5, 0.86), 40 * k + i, (rng.uniform(-0.004, 0.004), rng.uniform(-0.004, 0.004))))
        joints += [(p.x, p.y) for p in poly if p.length > 0.30] + [(q.x, q.y) for q in (p.lerp(r, 0.5) for p, r in zip(poly, poly[1:] + poly[:1])) if q.length > 0.40]
    # Not seen: it only holds the slime where a joint or a missing flag shows the dungeon's floor.
    bed = cone(0.50, 0.50, 0.003, (0, 0, -0.0005), tuple(1.6 * c for c in look.earth), seg=9)
    strokes = SIGNS[ORDER[k - 1]]
    slime([*strokes, *spatter(rng, 11, 0.30, 0.56)], [*stones, bed], BACK * 0.095, RIGHT, BACK, -UPWARD, 0.98, 1.08, k, wear=0.50)
    bed.hide_render = True
    for i in range(k):  # studs of bone, so that they can be counted from afar
        at = RIGHT * (i - (k - 1) / 2) * 0.165 - BACK * (0.395 + 0.012 * (i % 2))
        orb(0.070, (at.x, at.y, 0.008), tuple(0.22 * c for c in look.stone), DULL, (1.22, 1.22, 0.2), i)
        o = orb(0.061, (at.x, at.y, 0.018), IVORY, CARVED, (1, 1, 0.52), i, 0.02)
        o["stud"] = 1
    clear_ = lambda p: all((Vector(p) - (RIGHT * (i - (k - 1) / 2) * 0.165 - BACK * 0.395).to_2d()).length > 0.19 for i in range(k))
    joints = [p for p in joints if clear_(p)]
    rng.shuffle(joints)
    settle(look, rng, joints[:15], 0.042, -0.006)
    for x, y in joints[15:45]:  # dirt runs in along the joints
        orb(rng.uniform(0.018, 0.045), (x, y, 0.001), hue(rng, look.earth, 0.8, 2.2), DULL, (1.5, 1.1, 0.22), rng.randrange(99), 0.03)


# ---------------------------------------------------------------- the lamp
def lamp(look, light, strength):
    ground()
    rng = random.Random(7)
    contact(look, 0.42, 0.9)
    turn = (0, 0, math.pi / 4)  # one face to the viewer
    block((0.44, 0.44, 0.09), (0, 0, 0.035), hue(rng, look.stone), 61, r=0.02, chip=0.03, rot=turn, crack=1.0)
    shaft = block((0.31, 0.31, 0.36), (0, 0, 0.25), hue(rng, tuple(1.15 * c for c in look.stone)), 62, r=0.022, chip=0.028, rot=turn, crack=0.8)
    top = block((0.37, 0.37, 0.065), (0, 0, 0.455), hue(rng, tuple(1.3 * c for c in look.stone)), 63, r=0.018, chip=0.02, rot=turn)
    toward = Vector((SQ2 / 2, -SQ2 / 2, 0))
    r, z = 0.138, 0.860
    lantern_cage((0, 0, z), r, look.metal, FORGED, light, strength, 6)
    for k in range(6):
        a = 2 * math.pi * (k + 0.5) / 6
        o = box((0.010, 0.80 * r, 1.12 * r), (0.70 * r * math.cos(a), 0.70 * r * math.sin(a), z - 1.36 * r), light, rot=(0, 0, a))
        if strength:
            o.data.materials[0] = mat(light, emit=0.62 * strength)
        else:
            dress(o, painted_glass(), light, k)
    dress(cone(0.13, 0.10, 0.035, (0, 0, 0.485), look.metal, seg=6), FORGED, look.metal)
    strokes = SIGNS[look.sign]
    slime([*strokes, *runs(rng, strokes, 4, 0.30)], [shaft], toward * 0.16 + Vector((0, 0, 0.268)), RIGHT, UPWARD, -toward, 0.345, 1.0, 5, 0.011, 0.005, 0.35)
    places = [(0.29 * math.cos(t), 0.29 * math.sin(t)) for t in (0.2, 1.4, 2.3, 3.4, 4.4, 5.6)]
    settle(look, rng, places, 0.06)
    if look.name == "Ice":
        snow_at(0, 0, 0.085, 5, z - 0.03)
        settle(look, rng, [(0.13, 0.05), (-0.12, -0.10), (0.02, 0.15)], 0.055, 0.49)
        for k in range(5):
            at = toward * 0.185 + RIGHT * (-0.14 + 0.07 * k)
            icicle((at.x, at.y, 0.435), (at.x, at.y, 0.435 - rng.uniform(0.04, 0.10)), 0.013, glow=0.1)
    elif look.name == "Moss":
        settle(look, rng, [(0.14, 0.02), (-0.13, -0.09), (0.0, 0.15), (-0.02, -0.17)], 0.05, 0.485)
    else:  # wax of candles that did not help
        for x, y, h in ((0.15, -0.03, 0.05), (-0.04, -0.16, 0.035)):
            cone(0.024, 0.020, h, (x, y, 0.485), (0.62, 0.54, 0.38), seg=12)


def painted_glass():
    if not painted_glass.made:
        painted_glass.made.append(painted("glass", 12, None, 0.7, 1.5, 1.2, 0.7, 0.9, 0.25, (0.7, 0.85, 1.0)))
    return painted_glass.made[0]


painted_glass.made = []


# ---------------------------------------------------------------- the hollow wall and the chest behind it
def pale_wall(look):
    """Lies on two cells of a wall along y, seen from +x: newer, paler bricks with a hollow worn by shoulders."""
    ground()
    rng = random.Random(31)
    bricks = []
    for i in range(4):  # the top of the old wall goes on over them
        z0, z1 = COURSES[i], COURSES[i + 1]
        # Toothed: every other course reaches further into the old wall.
        s, end = (-0.50, 0.47) if i % 2 else (-0.40, 0.40)
        s, end = s + rng.uniform(-0.03, 0.03), end + rng.uniform(-0.03, 0.03)
        while s < end - 0.06:
            wide = min(rng.uniform(0.17, 0.27), end - s)
            wide = end - s if end - s - wide < 0.08 else wide
            middle, high = s + wide / 2, (z0 + z1) / 2
            worn = 0.040 * math.exp(-((middle / 0.20) ** 2 + ((high - 0.38) / 0.18) ** 2))
            out = 0.134 + rng.uniform(-0.008, 0.010) - worn
            bricks.append(run_box("y", s, s + wide, 0.03, out, z0 + 0.004, z1, hue(rng, look.pale, 0.84, 1.14), rng.randrange(1 << 30), gap=0.018,
                                  crack=1.0 if rng.random() < 0.4 else 0.0, chip=0.03, rot=(0, rng.uniform(-0.03, 0.03), rng.uniform(-0.03, 0.03))))
            s += wide
    box((0.06, 0.72, 0.60), (0.066, 0, 0.31), look.earth)
    strokes = SIGNS[look.sign]
    slime([*strokes, *runs(rng, strokes, 6, 0.34), *spatter(rng, 6, 0.3, 0.5)], bricks, (0.13, 0, 0.375), (0, 1, 0), UPWARD, (-1, 0, 0), 0.62, 1.0, 9, 0.013, 0.007, 0.45)
    # What has trickled out of it.
    for k in range(9):
        y = rng.uniform(-0.38, 0.38)
        orb(rng.uniform(0.03, 0.075), (0.19 + rng.uniform(-0.03, 0.06), y, 0.0), hue(rng, look.pale, 0.75, 1.0), DULL, (1.1, 1.5, 0.45), k, 0.03)
    for k in range(8):
        size = rng.uniform(0.025, 0.06)
        block((size, size * 1.3, size), (0.24 + rng.uniform(-0.05, 0.12), rng.uniform(-0.42, 0.42), size / 2), hue(rng, look.pale), rng.randrange(9999), r=0.01,
              rot=(rng.random(), rng.random(), rng.random()))
    settle(look, rng, [(0.22, -0.40), (0.20, 0.38), (0.30, 0.12)], 0.06)


def rubble_of(look):
    """The same bricks on the floor, low enough to walk over."""
    ground()
    rng = random.Random(33)
    contact(look, 0.80, 0.8)
    bricks = []
    for k in range(24):
        x, y = rng.gauss(0.10, 0.20), rng.uniform(-0.52, 0.52)
        size = (rng.uniform(0.09, 0.15), rng.uniform(0.10, 0.22), rng.uniform(0.06, 0.10))
        # Some still stand where the wall goes on.
        edge = abs(y) > 0.40 and abs(x) < 0.12
        bricks.append(block(size, (x, y, size[2] / 2 + (0.06 if edge else 0)), hue(rng, look.pale, 0.75, 1.1), rng.randrange(1 << 30), r=0.015, chip=0.04,
                            rot=(rng.uniform(-0.25, 0.25), rng.uniform(-0.25, 0.25), rng.uniform(-0.8, 0.8))))
    for k in range(16):
        size = rng.uniform(0.02, 0.05)
        block((size,) * 3, (rng.gauss(0.12, 0.26), rng.uniform(-0.55, 0.55), size / 2), hue(rng, look.pale), rng.randrange(9999), r=0.008, rot=(rng.random(), rng.random(), 0))
    slime(spatter(rng, 16, 0.02, 0.42), bricks, (0.08, 0, 0.1), RIGHT, BACK, -UPWARD, 1.0, 1.2, 12, 0.012, wear=0.4)


def coffer(look, open_):
    """A chest with its front to +x, where the wall was; open, light of the witchfire comes out."""
    ground()
    contact(look, 0.55, 0.95)
    rng = random.Random(51)
    wood = {"Crypt": (0.30, 0.155, 0.065), "Moss": (0.22, 0.15, 0.07), "Ice": (0.19, 0.155, 0.14)}[look.name]
    deep, long_, high = 0.44, 0.66, 0.27
    trim = tuple(1.5 * c for c in look.metal)
    body = []
    for k in range(3):  # boards along the front, across the side
        z, h = 0.03 + high * (k + 0.5) / 3, high / 3
        for size, loc in (((0.035, long_, h - 0.008), (deep / 2, 0, z)), ((deep, 0.035, h - 0.008), (0, -long_ / 2, z)),
                          ((0.035, long_, h - 0.008), (-deep / 2, 0, z)), ((deep, 0.035, h - 0.008), (0, long_ / 2, z))):
            body.append(block(size, loc, hue(rng, wood, 0.75, 1.2), rng.randrange(9999), r=0.008, rough=0.004, chip=0.008, material=WOOD_MAT))
    box((deep - 0.02, long_ - 0.02, 0.03), (0, 0, 0.05), (0.03, 0.02, 0.02))
    plate = lambda size, loc: dress(box(size, loc, trim, bevel=0.007), FORGED, trim)
    for y in (-long_ / 2 + 0.02, long_ / 2 - 0.02):
        for x in (deep / 2, -deep / 2):
            plate((0.075, 0.075, high + 0.05), (x * 0.965, y, high / 2 + 0.02))
    for y in (-0.17, 0.17):
        plate((0.05, 0.06, high), (deep / 2 + 0.004, y, high / 2 + 0.03))
    # The lid, a half barrel on hinges at the back.
    hinge = empty((-deep / 2, 0, high + 0.035))
    lid, rise = [], 0.17
    boards = 7
    for k in range(boards):
        a, b = math.pi * k / boards, math.pi * (k + 1) / boards
        c = (a + b) / 2
        at = (deep / 2 + 0.01) * math.cos(c), rise * math.sin(c)
        tilt = math.atan2(rise * (math.sin(b) - math.sin(a)), (deep / 2) * (math.cos(b) - math.cos(a)))
        wide = math.hypot(rise * (math.sin(b) - math.sin(a)), deep / 2 * (math.cos(b) - math.cos(a)))
        lid.append(block((wide + 0.012, long_ + 0.02, 0.035), (deep / 2 + at[0], 0, at[1]), hue(rng, wood, 0.85, 1.3), rng.randrange(9999), r=0.008, rough=0.004,
                         chip=0.008, material=WOOD_MAT, rot=(0, -tilt, 0), parent=hinge))
    for y in (-long_ / 2 + 0.03, -0.17, 0.17, long_ / 2 - 0.03):
        points = [(deep / 2 + (deep / 2 + 0.030) * math.cos(t), y, (rise + 0.020) * math.sin(t)) for t in (math.pi * i / 14 for i in range(15))]
        band = pipe([Vector(p) for p in points], 0.021, trim, FORGED, seg=8)
        band.parent = hinge
    for y in (-1, 1):  # its ends
        o = loft([(y * (long_ / 2 - 0.015), 0.0, deep / 2, rise, deep / 2), (y * (long_ / 2), 0.0, deep / 2, rise * 0.98, deep / 2 * 0.98)], tuple(0.7 * c for c in wood), WOOD_MAT, axis="y", sub=0, dent=0)
        o.parent = hinge
    clasp = plate((0.03, 0.12, 0.13), (deep + 0.02, 0, 0.0))
    clasp.parent = hinge
    if open_:
        hinge.rotation_euler = (0, -1.75, 0)
        box((deep - 0.06, long_ - 0.06, 0.02), (0, 0, high - 0.06), WITCH, emit=0.9)
        for k in range(26):  # a heap of coins and stones in that light
            x, y = rng.uniform(-0.17, 0.17), rng.uniform(-0.26, 0.26)
            up_ = high - 0.045 + 0.07 * (1 - (x / 0.2) ** 2) * (1 - (y / 0.3) ** 2)
            if k % 5:
                dress(cone(0.036, 0.036, 0.012, (x, y, up_), BRASS, seg=14, rot=(rng.uniform(-0.6, 0.6), rng.uniform(-0.6, 0.6), 0)), FORGED, (0.80, 0.55, 0.16))
            else:
                ball(0.034, (x, y, up_ + 0.015), (0.62, 0.35, 1.0), emit=0.9)
    strokes = SIGNS[look.sign]
    if open_:
        slime([*strokes, *runs(rng, strokes, 3, 0.2)], body, (deep / 2 + 0.03, 0, 0.17), (0, 1, 0), UPWARD, (-1, 0, 0), 0.31, 1.0, 14, 0.011, 0.005, 0.3)
    else:
        way = Vector((-1, 0, -1.3)).normalized()
        slime([*strokes, *runs(rng, strokes, 5, 0.32)], [*body, *lid], (0.12, 0, high + 0.13), (0, 1, 0), way.cross(Vector((0, 1, 0))) * -1, way, 0.60, 1.0, 14, 0.013, 0.006, 0.35)
    settle(look, rng, [(0.30, -0.30), (0.28, 0.33), (-0.05, -0.42)], 0.065)
    if look.name != "Crypt" and not open_:
        settle(look, rng, [(-0.08, 0.24), (-0.10, -0.24)], 0.075, high + 0.18)


# ---------------------------------------------------------------- the barrels
def marked_barrel(look):
    barrel()
    wood = [o for o in objs if o.type == "MESH" and o.visible_camera]
    rng = random.Random(71)
    contact(look, 0.42, 0.9)
    toward = Vector((SQ2 / 2, -SQ2 / 2, 0))
    strokes = SIGNS[look.sign]
    slime([*strokes, *runs(rng, strokes, 5, 0.34), *spatter(rng, 4, 0.3, 0.42)], wood, toward * 0.3 + Vector((0, 0, 0.345)), RIGHT, UPWARD, -toward, 0.62, 1.0, 16, 0.014, 0.006, 0.35)
    # On the lid too, for whoever comes from behind.
    slime([(arc(0, 0, 0.12, 20, 330), 0.035, 0.030), ([(0.0, 0.0), (0.004, 0.0)], 0.045, 0.045)], wood, (0, 0, 0.66), RIGHT, BACK, -UPWARD, 1.0, 1.1, 17, 0.012, wear=0.3)
    settle(look, rng, [(0.30, -0.16), (-0.25, -0.26), (0.12, 0.33)], 0.06)
    if look.name != "Crypt":
        settle(look, rng, [(-0.10, 0.12), (0.12, 0.10)], 0.06, 0.665)


def wreck(look):
    splinters("barrel")
    wood = [o for o in objs if o.type == "MESH" and o.visible_camera]
    rng = random.Random(73)
    contact(look, 0.60, 0.8)
    floor_ = box((1.4, 1.4, 0.01), (0, 0, -0.006), look.earth)
    floor_.hide_render = True
    puddle_ = [(arc(0.02, -0.02, 0.10, 0, 300), 0.055, 0.04), ([(-0.05, 0.0), (0.12, 0.05)], 0.07, 0.05), *spatter(rng, 14, 0.12, 0.42)]
    slime(puddle_, [*wood, floor_], (0, 0, 0.05), RIGHT, BACK, -UPWARD, 1.0, 1.2, 18, 0.014, wear=0.35)


THINGS = {**{f"Stone{k}": (lambda look, k=k: stone(look, k)) for k in range(1, 5)},
          "LampCold": lambda look: lamp(look, COLD_GLASS, 0), "LampLit": lambda look: lamp(look, FLAME, 1.7), "LampWitch": lambda look: lamp(look, WITCH, 1.7),
          "Wall": pale_wall, "Rubble": rubble_of, "Chest": lambda look: coffer(look, False), "ChestOpen": lambda look: coffer(look, True),
          "Barrel": marked_barrel, "BarrelBroken": wreck}


def shape_light(look):
    """Light from the upper left and a rim from behind, by which the game shows the form of what
    stands in the dark. The sign shows in it too, the floor does not."""
    tint = {"Crypt": (1.0, 0.80, 0.60), "Moss": (0.80, 1.0, 0.80), "Ice": (0.75, 0.88, 1.0)}[look.name]
    for place, strength in (((-0.2, -2.6, 2.6), 1.5), ((-1.6, 1.0, 1.2), 3.6), ((2.6, 1.6, 1.0), 2.4)):
        light = bpy.data.lights.new("shape", "SUN")
        light.energy, light.color, light.angle = strength, tint, 0.25
        o = bpy.data.objects.new("shape", light)
        o.rotation_euler = (-Vector(place)).to_track_quat("-Z", "Y").to_euler()
        scene.collection.objects.link(o)
        SUNS.append(o)
    for o in objs:
        if o.name.startswith("stain"):
            o.hide_render = True
        elif o.type == "MESH" and o.data.materials and o.data.materials[0] == SLIME and Vector(o.color[:3]).length > 0.4:
            o.data.materials[0] = mat(WITCH, emit=0.45)


SUNS = []


def shine_only():
    """Only the slime gives light, and falls on the stones round it."""
    for o in objs:
        if o.type != "MESH" or not o.data.materials:
            continue
        if o.data.materials[0] == SLIME and Vector(o.color[:3]).length > 0.4:
            o.data.materials[0] = mat(WITCH, emit=1.0)
        elif o.get("stud"):
            o.data.materials.clear()
            o.data.materials.append(mat((0.55, 0.40, 0.85), emit=0.5))


def render_entry(entry, out, only):
    scene.render.use_persistent_data = False
    look = LOOKS[entry["id"]]
    for thing, build in THINGS.items():
        frame = f"secret{look.name}{thing}"
        more = "Glow" if thing.startswith("Stone") else "Shape" if thing in ("LampCold", "Chest") else None
        shots = [n for n in (frame, *([frame + more] if more else [])) if not only or only.fullmatch(n)]
        if not shots:
            continue
        clear()
        build(look)
        for shot_ in shots:
            path = os.path.join(out, shot_)
            if shot_ != frame:
                shine_only() if more == "Glow" else shape_light(look)
                set_world((0, 0, 0), 0.0)
                colour_shot(path + ".png", entry["samples"] * 2)
                set_world((1, 1, 1), 1.0)
                while SUNS:
                    bpy.data.objects.remove(SUNS.pop(), do_unlink=True)
            else:
                colour_shot(path + ".png", entry["samples"])
            normal_shot(path + "_n.png", 12)
