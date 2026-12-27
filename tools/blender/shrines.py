"""The five shrines (docs/specs/shrines.md): one round plinth with a rune ring, and on it a figure
with an outline of its own: a hare with tall ears, a lantern on a crooked post, a crown of black
rock round a burning heart, a low broad tortoise, a stone hand that holds up a crystal. Three pictures each:
`shrineHare` waits, `shrineHareGlow` is only its light (the game adds and pulses it), and
`shrineHareSpent` has been used: grey, dark, and changed in shape. Their light keeps clear of the red
of the warnings and the green of healing."""
include("redress.py")
include("regalia.py")

CARVED = painted("carved", 20, None, 0.72, 1.25, 1.9, 0.38, 0.12, 0.45, (0.92, 0.95, 1.0))
FORGED = painted("forged", 26, None, 0.7, 1.3, 1.9, 0.4, 0.5, 0.5, (1.0, 0.95, 0.85))
PLINTH = (0.30, 0.285, 0.28)
ASHEN = (0.17, 0.165, 0.165)
# The light of each, as SHRINE_COLORS in apps/game/src/shrineText.ts has it, here in linear colour.
LIGHTS = {"Hare": (0.20, 0.62, 1.0), "Lantern": (1.0, 0.56, 0.12), "Ember": (1.0, 0.27, 0.03),
          "Tortoise": (0.78, 0.70, 0.56), "Knack": (0.42, 0.16, 1.0)}
BASE = 0.125  # the plinth's top


class Kind:
    """The colours of one shrine, waiting or spent."""

    def __init__(self, name, spent):
        self.spent, self.light = spent, LIGHTS[name]

    def stone(self, color):
        if not self.spent:
            return color
        grey = sum(color) / 3
        return tuple(0.5 * (0.3 * c + 0.7 * grey) + 0.03 for c in color)

    def lit(self, o, strength=1.6):
        """Gives a part the shrine's light, or leaves it dead."""
        o.data.materials.clear()
        o.data.materials.append(mat((0.05, 0.048, 0.05)) if self.spent else mat(self.light, emit=strength))
        return o


def carved(parts, color, voxel=0.011, smooth=5, rough=0.006, seed=1, turn=0.0):
    """Melts parts into one piece, as if cut from one stone, and turns it on the plinth."""
    bpy.context.view_layer.update()
    graph = bpy.context.evaluated_depsgraph_get()
    bm = bmesh.new()
    for o in parts:
        mesh = bpy.data.meshes.new_from_object(o.evaluated_get(graph))
        mesh.transform(o.matrix_world)
        bm.from_mesh(mesh)
        o.hide_render = True
    o = _finish(bm, "carved", CARVED, (0, 0, 0), (0, 0, turn), None, True)
    m = o.modifiers.new("r", "REMESH")
    m.mode, m.voxel_size = "VOXEL", voxel
    m = o.modifiers.new("s", "SMOOTH")
    m.factor, m.iterations = 0.5, smooth
    bpy.context.view_layer.update()
    mesh = bpy.data.meshes.new_from_object(o.evaluated_get(bpy.context.evaluated_depsgraph_get()))
    o.modifiers.clear()
    o.data = mesh
    for v in mesh.vertices:
        at = v.co + Vector((seed * 3.1,) * 3)
        v.co += v.normal * (mnoise.noise(at * 9) * rough + mnoise.noise(at * 30) * rough * 0.5)
    for p in mesh.polygons:
        p.use_smooth = True
    return dress(o, CARVED, color, seed)


def egg(at, r, scale=(1, 1, 1), rot=(0, 0, 0)):
    o = ball(r, at, (1, 1, 1), scale=scale)
    o.rotation_euler = rot
    return o


def plinth(kind, wide=0.30, rune=1.1):
    """Two steps with a ring of runes between them; the same under every shrine."""
    ground()
    rng = random.Random(9)
    low, top = kind.stone(PLINTH), kind.stone(tuple(1.25 * c for c in PLINTH))
    n = 10
    for k in range(n):
        a = 2 * math.pi * (k + 0.5) / n
        gone = kind.spent and k in (1, 6)
        block((0.62 * wide, 0.36 * wide, 0.06), ((wide - 0.012) * math.cos(a), (wide - 0.012) * math.sin(a), 0.026 if gone else 0.03),
              hue(rng, low), 200 + k, r=0.012, chip=0.03 if gone else 0.012, rot=(0.12 if gone else 0, 0, a + math.pi / 2), crack=1.0)
    cone(wide * 0.93, wide * 0.93, 0.055, (0, 0, 0), low, seg=36)
    kind.lit(ring((0, 0, 0.066), wide * 0.87, 0.011, low, rot=(0, 0, 0)), rune)
    dress(loft([(0.05, 0, 0, wide * 0.80, wide * 0.80), (0.075, 0, 0, wide * 0.80, wide * 0.80), (BASE - 0.012, 0, 0, wide * 0.77, wide * 0.77),
                (BASE, 0, 0, wide * 0.73, wide * 0.73)], top, CARVED, seg=36, sub=1), CARVED, top, 4)


def spiral(at, r, turns, normal, thick, start=0.0):
    """A coil lying on a surface whose way out is `normal`."""
    turn = Vector(normal).normalized().to_track_quat("Z", "Y")
    line = []
    for i in range(40):
        t = i / 39
        a = start + 2 * math.pi * turns * t
        line.append(Vector(at) + turn @ Vector((r * t * math.cos(a), r * t * math.sin(a), 0.035 * r * (1 - t))))
    return pipe(line, lambda t: thick * (0.5 + 0.7 * t), (1, 1, 1), CARVED, seg=6)


# ---------------------------------------------------------------- the five
def hare(kind):
    """Sitting up, listening, ears high: the tallest and thinnest of them."""
    plinth(kind, 0.27)
    color = kind.stone((0.40, 0.45, 0.52))
    z = BASE
    parts = [egg((0, 0.045, z + 0.115), 0.125, (0.98, 1.1, 0.95)), egg((0, -0.01, z + 0.225), 0.098, (0.92, 0.95, 1.3)),
             egg((0, -0.045, z + 0.315), 0.066, (0.95, 0.95, 1.1)), egg((0, -0.065, z + 0.415), 0.072, (0.86, 1.12, 0.95)),
             egg((0, -0.130, z + 0.395), 0.040, (0.95, 1.1, 0.8)), egg((0, 0.175, z + 0.07), 0.045)]
    for k in (-1, 1):
        parts += [egg((0.075 * k, 0.045, z + 0.085), 0.088, (0.62, 1.05, 0.95)), egg((0.082 * k, -0.075, z + 0.022), 0.034, (0.9, 2.1, 0.7)),
                  rod((0.045 * k, -0.075, z + 0.25), (0.045 * k, -0.115, z + 0.02), 0.030, (1, 1, 1), r2=0.024),
                  egg((0.045 * k, -0.128, z + 0.02), 0.028, (0.9, 1.4, 0.7)), egg((0.036 * k, -0.115, z + 0.385), 0.032)]
        if not (kind.spent and k == 1):
            parts.append(egg((0.050 * k, -0.025, z + 0.585), 0.145, (0.25, 0.18, 1.0), (0.16, 0.17 * k, 0.0)))
        else:
            parts.append(egg((0.036, -0.035, z + 0.485), 0.05, (0.68, 0.5, 1.0), (0.16, 0.17, 0)))
    carved(parts, color, 0.0095, 4, 0.004, 3)
    for k in (-1, 1):
        kind.lit(egg((0.058 * k, -0.105, z + 0.425), 0.0165, (0.8, 1, 1.15)), 2.6)
        kind.lit(spiral((0.128 * k, 0.04, z + 0.10), 0.055, 1.8, (k, -0.25, 0.25), 0.0075), 1.5)
        if not (kind.spent and k == 1):
            kind.lit(egg((0.052 * k, -0.050, z + 0.585), 0.108, (0.13, 0.10, 1.0), (0.16, 0.17 * k, 0.0)), 1.1)
    kind.lit(spiral((0, -0.105, z + 0.235), 0.042, 1.5, (0, -1, 0.12), 0.007, 1.0), 1.5)
    if kind.spent:  # the ear lies where it fell
        carved([egg((0.12, -0.16, z + 0.02), 0.115, (0.27, 0.2, 1.0), (math.pi / 2, 0, 0.9))], color, 0.009, 3, 0.004, 5)


def lantern(kind):
    """A big lantern on a crooked post; used, it lies open at the foot of it."""
    plinth(kind, 0.27)
    wood, iron = kind.stone((0.23, 0.13, 0.065)), kind.stone((0.42, 0.29, 0.10))
    z = BASE
    line = curve([(0.10, 0.10, z - 0.02), (0.125, 0.125, z + 0.20), (0.085, 0.085, z + 0.42), (0.115, 0.115, z + 0.60), (0.045, 0.045, z + 0.715),
                  (-0.06, -0.06, z + 0.665)], 40)
    pipe(line, lambda t: 0.036 * (1 - 0.55 * t) + 0.006 * math.sin(t * 34), wood, CARVED, seg=10)
    for at, long_ in ((line[14], (0.05, 0.085, 0.05)), (line[25], (0.085, -0.03, 0.045))):  # twigs cut off long ago
        dress(rod(at, at + Vector(long_), 0.018, wood, r2=0.011), CARVED, wood)
    for i in (6, 20, 33):
        dress(ring(line[i], 0.034 * (1 - 0.5 * i / 40) + 0.004, 0.008, iron, rot=(0, 0, 0)), FORGED, iron)
    for k in range(4):  # roots that hold the stone
        a = 0.8 + k * math.pi / 2
        pipe(curve([(0.105, 0.105, z + 0.05), (0.105 + 0.05 * math.cos(a), 0.105 + 0.05 * math.sin(a), z + 0.012),
                    (0.105 + 0.10 * math.cos(a), 0.105 + 0.10 * math.sin(a), z - 0.01)], 10), lambda t: 0.024 * (1 - 0.6 * t), wood, CARVED)
    r = 0.115
    if not kind.spent:
        x = y = -0.065
        top = z + 0.545
        made = lantern_cage((x, y, top), r, iron, FORGED, kind.light, 1.7, 6)
        chain([(x, y, z + 0.665), (x, y, top + 0.03)], iron, FORGED, 0.05, 0.032, 0.007)
        for k in range(6):  # panes between the bars, so that it is a body of light and not a ball
            a = 2 * math.pi * (k + 0.5) / 6
            o = box((0.012, 0.80 * r, 1.12 * r), (x + 0.70 * r * math.cos(a), y + 0.70 * r * math.sin(a), top - 1.36 * r), kind.light, rot=(0, 0, a))
            kind.lit(o, 1.05)
    else:
        lying = empty((-0.05, -0.085, z + 0.105))
        lying.rotation_euler = (1.35, 0.25, 0.9)
        for o in lantern_cage((0, 0, 1.35 * r), r, iron, FORGED, (0.05, 0.048, 0.05), 0, 6):
            o.parent = lying
        rng = random.Random(5)
        for k in range(6):  # glass
            box((0.035, 0.022, 0.005), (rng.uniform(-0.17, 0.0), rng.uniform(-0.2, -0.1), z + 0.004), (0.22, 0.23, 0.25),
                rot=(0, 0, rng.uniform(0, 3)))
    # Candles somebody left.
    for x, y, h in ((0.14, -0.06, 0.075), (0.175, -0.015, 0.045), (-0.02, 0.17, 0.06)):
        cone(0.021, 0.018, h * (0.45 if kind.spent else 1), (x, y, z - 0.005), kind.stone((0.62, 0.54, 0.38)), seg=12)
        if not kind.spent:
            kind.lit(egg((x, y, z + h + 0.012), 0.012, (0.8, 0.8, 1.6)), 2.4)


def ember(kind):
    """A crown of black rock round a burning heart; used, it is broken and full of ash."""
    plinth(kind, 0.29)
    rock = kind.stone((0.105, 0.085, 0.085))
    z = BASE
    rng = random.Random(21)
    shards = ((0, 0.46), (1, 0.33), (2, 0.52), (3, 0.40), (4, 0.24), (5, 0.21), (6, 0.27))
    for k, high in shards:
        a = math.radians(45 + 360 * k / 7)  # the tall ones stand behind
        if kind.spent and k in (0, 3):
            high *= 0.42
        foot = Vector((0.125 * math.cos(a), 0.125 * math.sin(a), z - 0.02))
        tip = Vector((0.215 * math.cos(a + 0.12), 0.215 * math.sin(a + 0.12), z + high))
        elbow = foot.lerp(tip, 0.55) + Vector((0.03 * math.cos(a), 0.03 * math.sin(a), 0))
        bm = bmesh.new()
        rings = []
        for at, r in ((foot, 0.072), (elbow, 0.055), (tip, 0.016 if not (kind.spent and k in (0, 3)) else 0.042)):
            rings.append([bm.verts.new(at + Vector((r * math.cos(b + k), r * math.sin(b + k) * 0.8, rng.uniform(-0.012, 0.012))))
                          for b in (2 * math.pi * i / 5 for i in range(5))])
        for lo, hi in zip(rings, rings[1:]):
            for i in range(5):
                bm.faces.new((lo[i], lo[(i + 1) % 5], hi[(i + 1) % 5], hi[i]))
        bm.faces.new(rings[-1])
        o = made_of(bm, CARVED, hue(rng, rock, 0.85, 1.25), k, smooth=False)
        bevel = o.modifiers.new("b", "BEVEL")
        bevel.width, bevel.segments = 0.006, 2
        # A vein of fire up the inside and the outside of each.
        for side in (-1, 1):
            out = Vector((math.cos(a), math.sin(a), 0)) * side
            wiggle = Vector((-math.sin(a), math.cos(a), 0))
            points = [foot.lerp(elbow, 0.35) + out * 0.052, elbow + out * 0.045 + wiggle * 0.014, elbow.lerp(tip, 0.55) + out * 0.031 - wiggle * 0.008]
            kind.lit(pipe(curve(points, 10), lambda t: 0.0085 * (1 - 0.75 * t), (1, 1, 1), CARVED, seg=6), 1.7)
    if kind.spent:
        dress(orb(0.12, (0, 0, z - 0.01), (0.24, 0.23, 0.225), DULL, (1.05, 1.05, 0.5), 5, 0.05), DULL, (0.24, 0.23, 0.225))
        for k, (x, y, turn) in enumerate(((0.17, -0.20, 0.5), (-0.22, -0.10, 2.0))):  # what broke off
            slab((0.12, 0.05, 0.045), (x, y, 0.09), rock, CARVED, 30 + k, (0.2, 0.15, turn), 0.012, 0.03)
        return
    kind.lit(orb(0.098, (0, 0, z + 0.095), (1, 1, 1), DULL, (1, 1, 1.1), 7, 0.05), 1.5)
    for k in range(13):  # its crust, with the fire between the pieces
        a, up = k * 2.4, math.asin(0.95 - 1.45 * k / 13)
        way = Vector((math.cos(a) * math.cos(up), math.sin(a) * math.cos(up), math.sin(up)))
        o = slab((0.058, 0.058, 0.022), Vector((0, 0, z + 0.095)) + way * 0.104, rock, CARVED, 50 + k, way.to_track_quat("Z", "Y").to_euler(), 0.008)
    for k in range(9):
        a = k * 2.4
        o = orb(0.022, (0.165 * math.cos(a), 0.165 * math.sin(a), z + 0.008), rock, CARVED, seed=k, lumps=0.2)
        if k % 2:
            kind.lit(o, 1.3)


def tortoise(kind):
    """Low and broad under a shell of plates; used, it has drawn in its head and legs."""
    plinth(kind, 0.31, 0.6)
    horn, skin = kind.stone((0.115, 0.072, 0.042)), kind.stone((0.40, 0.37, 0.29))
    z, middle = BASE, Vector((0, 0.035, BASE + (0.055 if kind.spent else 0.08)))
    wide, long_, high = 0.185, 0.205, 0.185
    dome = lambda way, k=1.0: middle + Vector((way.x * wide * k, way.y * long_ * k, way.z * high * k))
    # What shines in the seams: faint and narrow, or the shell is lost in it.
    kind.lit(egg(middle, 0.1, (wide * 9.6, long_ * 9.6, high * 9.6)), 0.42)
    rows = ((90, 1, 0.098, 0), (50, 6, 0.094, 0.0), (14, 11, 0.069, 0.3))
    n = 0
    for up, count, size, shift in rows:
        for k in range(count):
            a, e = 2 * math.pi * (k + shift) / count - math.pi / 2, math.radians(up)
            way = Vector((math.cos(a) * math.cos(e), math.sin(a) * math.cos(e), math.sin(e)))
            out = Vector((way.x / wide, way.y / long_, way.z / high)).normalized()
            turn = out.to_track_quat("Z", "Y")
            n += 1
            tone = hue(random.Random(n), horn, 0.85, 1.25)
            for lift, share in ((0.0, 1.0), (0.012, 0.72), (0.022, 0.42)):  # yearly rings
                o = cone(size * share, size * share * 0.82, 0.016, dome(way, 0.97) + out * lift, tone, seg=6 if up > 20 else 5)
                o.rotation_euler = turn.to_euler()
                bevel = o.modifiers.new("b", "BEVEL")
                bevel.width, bevel.segments = 0.004, 2
                dress(o, CARVED, tuple(c * (1 + 9 * lift) for c in tone), n)
    dress(ring(middle - Vector((0, 0, 0.012)), wide + 0.012, 0.024, horn, rot=(0, 0, 0), stretch=long_ / wide), CARVED, horn, 8)
    if kind.spent:
        carved([egg((0, -0.215, z + 0.05), 0.045, (1.1, 0.7, 0.8))], tuple(0.6 * c for c in skin), 0.009, 3, 0.004, 7)
        for k in range(3):  # leaves have blown against it
            orb(0.03, (0.10 + 0.05 * k, -0.24 + 0.05 * k, 0.09), (0.12, 0.10, 0.07), DULL, (1.3, 0.8, 0.25), k)
        return
    # A long neck and thick legs, clear of the shell: they make the outline.
    parts = [egg((0, -0.235, z + 0.115), 0.052, (0.95, 1.7, 0.95), (-0.55, 0, 0)), egg((0, -0.335, z + 0.190), 0.074, (0.92, 1.15, 0.90)),
             egg((0, -0.398, z + 0.170), 0.046, (1.0, 0.95, 0.75)), egg((0, 0.265, z + 0.045), 0.030, (0.8, 1.9, 0.7))]
    for x, y in ((0.165, -0.150), (-0.165, -0.150), (0.165, 0.185), (-0.165, 0.185)):
        parts += [egg((x, y, z + 0.055), 0.064, (1, 1.05, 1.0)), egg((x * 1.15, y * 1.08, z + 0.012), 0.058, (1.05, 1.15, 0.55))]
    carved(parts, skin, 0.0095, 3, 0.006, 6)
    for k in (-1, 1):
        kind.lit(egg((0.058 * k, -0.372, z + 0.210), 0.014), 1.6)


def finger(points, r):
    made = []
    for a, b, k in zip(points, points[1:], (1.0, 0.92, 0.82)):
        made += [rod(a, b, r * k, (1, 1, 1), r2=r * k * 0.93, seg=12), egg(b, r * k * 0.98)]
    return made


def knack(kind):
    """A stone hand out of the plinth holds up a crystal that floats over it; used, the crystal lies in
    pieces and most fingers are broken."""
    plinth(kind, 0.27)
    stone = kind.stone((0.40, 0.355, 0.46))
    z = BASE
    parts = [loft([(z - 0.02, 0, 0, 0.092, 0.080), (z + 0.03, 0, 0, 0.074, 0.062), (z + 0.10, 0, 0, 0.062, 0.050), (z + 0.15, 0, 0, 0.074, 0.056),
                   (z + 0.20, 0, 0, 0.098, 0.074), (z + 0.235, 0, 0, 0.092, 0.070)], (1, 1, 1), CARVED, seg=24)]
    # Fingers like the claws of a setting, bent back and then up.
    for k, (degrees, long_) in enumerate(((150, 0.95), (112, 1.05), (72, 1.08), (32, 0.98), (-65, 0.85))):
        a = math.radians(degrees)
        way, out = Vector((math.cos(a), math.sin(a), 0)), []
        for far, up in ((0.062, 0.205), (0.128, 0.262), (0.150, 0.262 + 0.085 * long_), (0.118, 0.262 + 0.160 * long_)):
            out.append(way * far + Vector((0, 0, z + up)))
        if kind.spent and k == 0:
            out = out[:3]
        elif kind.spent and k in (1, 2, 3):  # broken off, each at another place
            out = [out[0], out[0].lerp(out[1], 0.7)] if k == 2 else [*out[:2], out[1].lerp(out[2], 0.55 if k == 1 else 0.9)]
        parts += finger(out, 0.030 if k < 4 else 0.033)
    carved(parts, stone, 0.0095, 3, 0.004, 9)
    dress(ring((0, 0, z + 0.075), 0.072, 0.014, stone, rot=(0, 0, 0), stretch=0.84), FORGED, kind.stone((0.50, 0.36, 0.12)))

    def crystal(foot, tip, r, seed):
        """Six sides and two points; its faces differ, so that it reads as cut and not as a lamp."""
        foot, tip = Vector(foot), Vector(tip)
        waist = foot.lerp(tip, 0.42)
        for end in (tip, foot):
            o = rod(waist, end, r, (1, 1, 1), r2=0.002, seg=6)
            o.data.materials.clear()
            for i in range(3):
                shade_ = tuple(min(1, c * (0.7 + 0.3 * i) + 0.10 * i) for c in kind.light)
                o.data.materials.append(mat((0.07 + 0.03 * i,) * 2 + (0.09 + 0.04 * i,)) if kind.spent else mat(shade_, emit=0.7 + 0.35 * i))
            for i, p in enumerate(o.data.polygons):
                p.material_index = (i + seed) % 3
                p.use_smooth = False

    if kind.spent:
        for k, (x, y, turn, long_) in enumerate(((0.03, -0.165, 0.3, 0.13), (-0.13, -0.10, 1.9, 0.09), (0.165, -0.05, 2.4, 0.08))):
            crystal((x, y, z + 0.022), (x + long_ * math.cos(turn), y + long_ * math.sin(turn), z + 0.03), 0.034, k)
        carved(finger([Vector((-0.20, -0.17, 0.085)), Vector((-0.13, -0.20, 0.085)), Vector((-0.08, -0.18, 0.085))], 0.027), stone, 0.0095, 3, 0.004, 4)
        return
    crystal((0, 0, z + 0.265), (0, 0, z + 0.585), 0.083, 0)
    for k in range(3):
        a = 2.1 * k + 0.4
        x, y, up = 0.155 * math.cos(a), 0.155 * math.sin(a), z + 0.50 + 0.035 * k
        crystal((x, y, up - 0.03), (x, y, up + 0.04), 0.018, k)


SHRINES_OF = {"Hare": (hare, 0.0), "Lantern": (lantern, 0.0), "Ember": (ember, 0.0), "Tortoise": (tortoise, -0.12), "Knack": (knack, 0.0)}


def render_entry(entry, out, only):
    scene.render.use_persistent_data = False
    for name, (build, turn) in SHRINES_OF.items():
        for spent in (False, True):
            frame = f"shrine{name}{'Spent' if spent else ''}"
            shots = [n for n in (frame,) + (() if spent else (frame + "Glow",)) if not only or only.fullmatch(n)]
            if not shots:
                continue
            clear()
            build(Kind(name, spent))
            root = empty()
            root.rotation_euler = (0, 0, turn)
            for o in objs:
                if o is not root and not o.parent:
                    o.parent = root
            for shot_ in shots:
                path = os.path.join(out, shot_)
                if shot_.endswith("Glow"):
                    # By no light but its own, which also falls on the stone round it.
                    set_world((0, 0, 0), 0.0)
                    colour_shot(path + ".png", entry["samples"] * 2)
                    set_world((1, 1, 1), 1.0)
                else:
                    colour_shot(path + ".png", entry["samples"])
                normal_shot(path + "_n.png", 12)
