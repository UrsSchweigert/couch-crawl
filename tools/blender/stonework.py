"""Stone, wood and props of the crypt, as builders on top of study/gen.py (spike_tiles.py runs both
in one namespace). Lengths are in floor tiles: a tile is 1, a wall cell 0.5.

Walls run along `s`, show their face towards `t` and rise along `z`. A run along sim x has
s = +X, t = -Y; a run along sim y has s = -Y, t = +X.
"""
from mathutils import noise as mnoise

CELL = 0.5
OVERLAP = 0.012  # pieces reach a pixel or two into their neighbour, so that no seam shows
STONE = (0.30, 0.275, 0.26)
DRESSED = (0.37, 0.335, 0.30)
FLAG = (0.27, 0.255, 0.25)
GROUT = (0.045, 0.04, 0.04)
WOOD, IRON, BONE = (0.30, 0.165, 0.075), (0.11, 0.105, 0.11), (0.68, 0.61, 0.47)


# ---------------------------------------------------------------- materials
class Nodes:
    """A material and short names for the nodes it is made of."""

    def __init__(self, name):
        self.material = bpy.data.materials.new(name)
        self.material.use_nodes = True
        self.tree = self.material.node_tree
        self.out = self.tree.nodes["Principled BSDF"]
        self.out.inputs["Roughness"].default_value = 0.9
        # Every stone has its own piece of the noise, whichever tile it is rendered for.
        self.at = self.vector("ADD", self.new("ShaderNodeTexCoord").outputs["Object"],
                              self.new("ShaderNodeAttribute", attribute_type="OBJECT",
                                       attribute_name="off").outputs["Vector"])

    def new(self, kind, **values):
        node = self.tree.nodes.new(kind)
        for key, value in values.items():
            setattr(node, key, value)
        return node

    def put(self, socket, value):
        if isinstance(value, bpy.types.NodeSocket):
            self.tree.links.new(value, socket)
        else:
            socket.default_value = value

    def math(self, op, a, b):
        node = self.new("ShaderNodeMath", operation=op)
        self.put(node.inputs[0], a)
        self.put(node.inputs[1], b)
        return node.outputs[0]

    def vector(self, op, a, b):
        node = self.new("ShaderNodeVectorMath", operation=op)
        self.put(node.inputs[0], a)
        self.put(node.inputs["Scale"] if op == "SCALE" else node.inputs[1], b)
        return node.outputs[0]

    def ramp(self, value, a, b, lo, hi):
        node = self.new("ShaderNodeMapRange", interpolation_type="SMOOTHSTEP")
        for key, x in (("Value", value), ("From Min", a), ("From Max", b), ("To Min", lo), ("To Max", hi)):
            self.put(node.inputs[key], x)
        return node.outputs["Result"]

    def prop(self, key):
        return self.new("ShaderNodeAttribute", attribute_type="OBJECT", attribute_name=key).outputs["Fac"]

    def color(self):
        return self.new("ShaderNodeObjectInfo").outputs["Color"]

    def noise(self, scale, detail=4.0, stretch=None):
        node = self.new("ShaderNodeTexNoise")
        self.put(node.inputs["Vector"], self.vector("MULTIPLY", self.at, stretch) if stretch else self.at)
        node.inputs["Scale"].default_value = scale
        node.inputs["Detail"].default_value = detail
        return node.outputs[0]

    def mix(self, factor, a, b):
        node = self.new("ShaderNodeMix", data_type="RGBA")
        self.put(node.inputs[0], factor)
        self.put(node.inputs[6], a)
        self.put(node.inputs[7], b)
        return node.outputs[2]


def _stone_material():
    n = Nodes("stone")
    geom = n.new("ShaderNodeNewGeometry")
    k = n.math("MULTIPLY", n.ramp(n.noise(4.5), 0.3, 0.7, 0.68, 1.22), n.ramp(n.noise(38, 2), 0.3, 0.7, 0.86, 1.12))
    # Worn, lighter edges and dirt in the hollows.
    k = n.math("MULTIPLY", k, n.ramp(geom.outputs["Pointiness"], 0.42, 0.60, 0.55, 1.5))
    wobble = n.new("ShaderNodeTexNoise")
    n.put(wobble.inputs["Vector"], n.at)
    wobble.inputs["Scale"].default_value = 9
    cells = n.new("ShaderNodeTexVoronoi", feature="DISTANCE_TO_EDGE")
    n.put(cells.inputs["Vector"], n.vector("ADD", n.at, n.vector("SCALE", wobble.outputs["Color"], 0.16)))
    cells.inputs["Scale"].default_value = 3.2
    line = n.ramp(cells.outputs["Distance"], 0.012, 0.045, 0.75, 0.0)
    k = n.math("MULTIPLY", k, n.math("SUBTRACT", 1.0, n.math("MULTIPLY", line, n.prop("crack"))))
    up = n.new("ShaderNodeSeparateXYZ")
    n.put(up.inputs[0], geom.outputs["Normal"])
    grow = n.math("ADD", n.noise(7, 5), n.math("MULTIPLY", up.outputs[2], 0.10))
    grow = n.math("ADD", grow, n.prop("moss"))
    green = n.mix(n.noise(30, 2), (0.055, 0.075, 0.022, 1), (0.17, 0.20, 0.06, 1))
    n.put(n.out.inputs["Base Color"],
          n.mix(n.ramp(grow, 0.70, 0.84, 0.0, 0.9), n.vector("SCALE", n.color(), k), green))
    return n.material


def _wood_material():
    n = Nodes("wood")
    k = n.math("MULTIPLY", n.ramp(n.noise(9, 5, (4.5, 4.5, 0.45)), 0.3, 0.7, 0.5, 1.35),
               n.ramp(n.noise(3), 0.3, 0.7, 0.8, 1.15))
    edge = n.new("ShaderNodeNewGeometry").outputs["Pointiness"]
    k = n.math("MULTIPLY", k, n.ramp(edge, 0.42, 0.6, 0.6, 1.4))
    n.put(n.out.inputs["Base Color"], n.vector("SCALE", n.color(), k))
    return n.material


def _stain_material():
    """See-through patches on the floor: soft towards the rim, broken up by noise."""
    n = Nodes("stain")
    far = n.new("ShaderNodeVectorMath", operation="LENGTH")
    n.put(far.inputs[0], n.new("ShaderNodeTexCoord").outputs["Object"])
    edge = n.math("SUBTRACT", n.math("ADD", 0.62, n.math("MULTIPLY", n.noise(5, 6), 0.75)),
                  n.math("DIVIDE", far.outputs["Value"], n.prop("reach")))
    n.put(n.out.inputs["Alpha"], n.math("MULTIPLY", n.ramp(edge, 0.0, 0.30, 0.0, 1.0), n.prop("strength")))
    n.put(n.out.inputs["Base Color"], n.vector("SCALE", n.color(), n.ramp(n.noise(16, 4), 0.3, 0.7, 0.6, 1.35)))
    return n.material


STONE_MAT, WOOD_MAT, STAIN_MAT = _stone_material(), _wood_material(), _stain_material()


# ---------------------------------------------------------------- blocks
def _ticks(half, r, step):
    inner = half - r
    n = max(1, round(2 * inner / step))
    return [-half, -half + 0.4 * r] + [-inner + 2 * inner * i / n for i in range(n + 1)] + [half - 0.4 * r, half]


def block(size, loc, color, seed, r=0.018, rough=0.008, chip=0.012, step=0.035, moss=0.0, crack=0.0,
          material=None, parent=None, rot=(0, 0, 0), cuts=(), hidden=False):
    """A hewn box: rounded, dented and chipped at the edges. The same seed gives the same block.
    `cuts` are (axis, where, side) planes in the block's space; side 1 keeps what lies above."""
    rng = random.Random(seed)
    off = Vector((rng.uniform(-50, 50), rng.uniform(-50, 50), rng.uniform(-50, 50)))
    half = [v / 2 for v in size]
    r = min(r, min(half) * 0.9)
    ticks = [_ticks(h, r, step) for h in half]
    top = [len(x) - 1 for x in ticks]
    bm = bmesh.new()
    made = {}

    def vert(i, j, k):
        if (i, j, k) not in made:
            p = Vector((ticks[0][i], ticks[1][j], ticks[2][k]))
            q = Vector([min(max(p[a], r - half[a]), half[a] - r) for a in range(3)])
            n = (p - q).normalized()
            p = q + n * r
            at_edge = 1 - max(abs(c) for c in n)
            dent = mnoise.noise(p * 7 + off) * rough + mnoise.noise(p * 23 + off) * rough * 0.4
            dent -= max(0.0, mnoise.noise(p * 10 - off) + 0.05) * chip * min(1, at_edge * 6)
            made[i, j, k] = bm.verts.new(p + n * dent)
        return made[i, j, k]

    for a in range(3):
        u, v = (a + 1) % 3, (a + 2) % 3
        for side in (0, top[a]):
            for i in range(top[u]):
                for j in range(top[v]):
                    ring_ = []
                    for du, dv in ((0, 0), (1, 0), (1, 1), (0, 1)):
                        key = [0, 0, 0]
                        key[a], key[u], key[v] = side, i + du, j + dv
                        ring_.append(vert(*key))
                    bm.faces.new(ring_ if side else ring_[::-1])
    for axis, where, side in cuts:
        normal, co = [0, 0, 0], [0, 0, 0]
        normal[axis], co[axis] = -side, where
        bmesh.ops.bisect_plane(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:], plane_co=co,
                               plane_no=normal, clear_outer=True)
    if not bm.faces:
        bm.free()
        return None
    o = _finish(bm, "block", material or STONE_MAT, loc, rot, parent, True)
    o.color = (*color, 1)
    o["off"], o["moss"], o["crack"] = off[:], float(moss), float(crack)
    o.visible_camera = not hidden
    return o


def ground():
    """Unseen floor that darkens the foot of whatever stands on it."""
    box((4, 4, 0.02), (0, 0, -0.012), FLAG).visible_camera = False


def hue(rng, c, lo=0.8, hi=1.2):
    k, warm = rng.uniform(lo, hi), rng.uniform(-0.05, 0.05)
    return (c[0] * k * (1 + warm), c[1] * k, c[2] * k * (1 - warm))


# ---------------------------------------------------------------- walls
THICK = 0.2
COURSES = (0.0, 0.19, 0.35, 0.54, 0.69, 0.86)
TOP = 0.93
PHASES = 8  # cells after which the masonry of a run repeats
RUN = PHASES * CELL


def run_box(along, s0, s1, t0, t1, z0, z1, color, seed, window=None, hidden=False, gap=0.014, **kw):
    """A block given by its extent in the wall's own directions, cut to a window along s."""
    s, t, z = (s0 + s1) / 2, (t0 + t1) / 2, (z0 + z1) / 2
    ds, dt, dz = s1 - s0 - gap, t1 - t0, z1 - z0 - gap
    size, loc = ((ds, dt, dz), (s, -t, z)) if along == "x" else ((dt, ds, dz), (t, -s, z))
    cuts = []
    if window:
        axis, sign = (0, 1) if along == "x" else (1, -1)
        cuts = [(axis, (window[0] - s) * sign, sign), (axis, (window[1] - s) * sign, -sign)]
    return block(size, loc, color, seed, cuts=cuts, hidden=hidden, **kw)


def _courses(along):
    """The stones of a whole run, course by course, as (from, to, seed)."""
    rng = random.Random(41 if along == "x" else 97)
    rows = []
    for i in range(len(COURSES)):
        cap = i == len(COURSES) - 1
        widths = []
        while sum(widths) < RUN - 0.2:
            widths.append(rng.uniform(0.38, 0.66) if cap else rng.uniform(0.22, 0.50))
        k = RUN / sum(widths)
        at = rng.uniform(0, 0.4)
        stones = []
        for w in widths:
            stones.append((at, at + w * k, rng.randrange(1 << 30)))
            at += w * k
        rows.append(stones)
    return rows


def wall_run(along, phase, look):
    """One cell of a long wall. Look 1 has the same joints but other, more ruined stones."""
    lo, hi = phase * CELL, (phase + 1) * CELL
    seen = (lo - OVERLAP, hi + OVERLAP)
    before, after = (lo - 0.5, seen[0]), (seen[1], hi + 0.5)
    ground()
    parts = []
    for i, stones in enumerate(_courses(along)):
        cap = i == len(COURSES) - 1
        z0, z1 = COURSES[i], TOP if cap else COURSES[i + 1]
        for s0, s1, seed in stones:
            for shift in (-RUN, 0, RUN):
                a, b = s0 + shift, s1 + shift
                if b < before[0] or a > after[1]:
                    continue
                # Stones across the end of a run meet either look of the next one.
                joint = any(a < edge < b for edge in (0, RUN))
                rng = random.Random(seed + (0 if joint else 7919 * look))
                out = (0.115 if cap else THICK / 2) + rng.uniform(-0.007, 0.012)
                if look and not cap and not joint and rng.random() < 0.08:
                    out = 0.082  # a stone that has sunk in
                damp = 0.1 if i == 0 else 0.0
                kw = dict(moss=0.2 + damp if rng.random() < (0.35 if look else 0.12) + damp else 0.0,
                          crack=1.0 if rng.random() < (0.45 if look else 0.15) else 0.0)
                args = (along, a, b, -THICK / 2, out, z0, z1 + (rng.uniform(-0.012, 0.012) if cap else 0),
                        hue(rng, STONE), rng.randrange(1 << 30))
                for part in (seen, before, after):
                    if b > part[0] and a < part[1]:
                        parts.append(run_box(*args, window=part, hidden=part is not seen, **kw))
    for part in (seen, before, after):
        size, at = part[1] - part[0], (part[0] + part[1]) / 2
        along_x = along == "x"
        core = box((size, 0.15, 0.88) if along_x else (0.15, size, 0.88), (at, 0, 0.44) if along_x else (0, -at, 0.44),
                   GROUT)
        core.visible_camera = part is seen
        parts.append(core)
    middle = (lo + hi) / 2
    for o in parts:
        if o:
            o.location += Vector((-middle, 0, 0)) if along == "x" else Vector((0, middle, 0))


ARMS = (("x", 1), ("x", -1), ("y", 1), ("y", -1))


def _beyond(mask):
    """Unseen wall where a piece goes on, so that its corners are as dark as they should be."""
    for bit, (along, sign) in enumerate(ARMS):
        if mask & (1 << bit):
            at = sign * (CELL / 2 + 0.3)
            x = along == "x"
            box((0.6, THICK, TOP) if x else (THICK, 0.6, TOP), (at, 0, TOP / 2) if x else (0, -at, TOP / 2),
                STONE).visible_camera = False


def _post_cap(s, along="x", wide=0.29):
    run_box(along, s - wide / 2, s + wide / 2, -wide / 2, wide / 2, TOP - 0.02, TOP + 0.055, DRESSED, 77, r=0.02)


def wall_joint(mask):
    """Corners, junctions and ends: dressed stones laid crosswise from course to course."""
    rng = random.Random(300 + mask)
    ground()
    _beyond(mask)
    end = 0.118
    reach = {"x": (-CELL / 2 if mask & 2 else -end, CELL / 2 if mask & 1 else end),
             "y": (-CELL / 2 if mask & 8 else -end, CELL / 2 if mask & 4 else end)}
    has = {"x": mask & 3, "y": mask & 12}
    for i in range(len(COURSES)):
        cap = i == len(COURSES) - 1
        z0, z1 = COURSES[i], TOP if cap else COURSES[i + 1]
        t = 0.115 + (0.008 if cap else rng.uniform(-0.004, 0.006))
        first, second = ("x", "y") if i % 2 == 0 else ("y", "x")
        if not has[first]:
            first, second = second, first
        lo, hi = reach[first]
        joints = [lo, hi]
        if not has[second] and i % 2 and not cap:
            joints.insert(1, 0.03 if hi > end else -0.03)
        for a, b in zip(joints, joints[1:]):
            run_box(first, a, b, -t, t, z0, z1, hue(rng, DRESSED, 0.85, 1.12), rng.randrange(1 << 30),
                    moss=0.2 if rng.random() < (0.5 if i == 0 else 0.15) else 0.0, crack=float(rng.random() < 0.25))
        if not has[second]:
            continue
        lo, hi = reach[second]
        for a, b in ((lo, -t), (t, hi)):
            if b - a > 0.06:
                run_box(second, a, b, -t + 0.006, t - 0.006, z0, z1, hue(rng, STONE), rng.randrange(1 << 30))
    _post_cap(0)


def jamb(along, door_side):
    """The wall cell beside a door: ends in a dressed post at the door's edge."""
    rng = random.Random(500 + door_side + (10 if along == "y" else 0))
    ground()
    _beyond(1 << ((0 if along == "x" else 2) + (1 if door_side > 0 else 0)))
    edge = 0.25 * door_side
    for i in range(len(COURSES)):
        cap = i == len(COURSES) - 1
        z0, z1 = COURSES[i], TOP if cap else COURSES[i + 1]
        split = edge - door_side * (0.30 if i % 2 else 0.20)
        t = 0.128 + rng.uniform(-0.003, 0.004)
        for a, b, wide, color in ((edge, split, t, DRESSED), (split, -edge, THICK / 2 + 0.004, STONE)):
            run_box(along, min(a, b), max(a, b), -wide, wide, z0, z1, hue(rng, color, 0.88, 1.12),
                    rng.randrange(1 << 30), moss=0.2 if i == 0 else 0.0)
    _post_cap(edge - door_side * 0.125, along)


def pillar():
    rng = random.Random(9)
    ground()
    block((0.44, 0.44, 0.10), (0, 0, 0.05), hue(rng, DRESSED), 1, r=0.02, moss=0.2)
    block((0.37, 0.37, 0.07), (0, 0, 0.13), hue(rng, DRESSED), 2, r=0.025, moss=0.1)
    z = 0.165
    for i, h in enumerate((0.21, 0.17, 0.24)):
        # A drum: a box with nothing but rounding, around a plain cylinder.
        d = 0.285 - 0.008 * i
        color = hue(rng, STONE, 0.9, 1.15)
        column = cone(d / 2, d / 2, h - 0.01, (0, 0, z + 0.005), color, seg=40)
        column.data.materials.clear()
        column.data.materials.append(STONE_MAT)
        column.color = (*color, 1)
        column["off"], column["moss"], column["crack"] = (i * 7.0, 3.0, 1.0), 0.06, 1.0 if i != 1 else 0.0
        cone(d / 2 - 0.012, d / 2 - 0.012, h, (0, 0, z), GROUT, seg=40)
        z += h
    block((0.34, 0.34, 0.07), (0, 0, z + 0.035), hue(rng, DRESSED), 11, r=0.03)
    block((0.42, 0.42, 0.08), (0, 0, z + 0.11), hue(rng, DRESSED), 12, r=0.02, crack=1.0)


# ---------------------------------------------------------------- floor
PATCH = 5  # tiles after which the floor repeats, each way


def _flags():
    """Flagstones of one patch, as (column, row, wide, high, seed) in half tiles; they lie across
    the edges of tiles and of the patch."""
    rng = random.Random(23)
    n = PATCH * 2
    taken, stones = set(), []
    order = [(i, j) for i in range(n) for j in range(n)]
    rng.shuffle(order)
    shapes = [(2, 2), (2, 1), (1, 2), (2, 1), (1, 2), (3, 2), (2, 3), (1, 1)]
    for i, j in order:
        if (i, j) in taken:
            continue
        for w, h in rng.sample(shapes, len(shapes)) + [(1, 1)]:
            cells = {((i + a) % n, (j + b) % n) for a in range(w) for b in range(h)}
            if not cells & taken:
                break
        taken |= cells
        stones.append((i, j, w, h, rng.randrange(1 << 30)))
    return stones


def flagstone(i, j, w, h, seed):
    rng = random.Random(seed)
    middle = Vector(((i + w / 2) * CELL, -(j + h / 2) * CELL, -0.05 - rng.uniform(0, 0.014)))
    o = block((w * CELL - 0.016, h * CELL - 0.016, 0.10), middle, hue(rng, FLAG, 0.8, 1.16), seed, r=0.022,
              rough=0.010, chip=0.02, step=0.04, rot=(rng.uniform(-0.012, 0.012), rng.uniform(-0.012, 0.012), 0),
              moss=rng.choice([0.0, 0.0, 0.0, 0.05]), crack=0.6 if rng.random() < 0.2 else 0.0)
    # Joints wander: every point is moved by a noise of its place that repeats with the patch.
    for v in o.data.vertices:
        a, b = ((middle[k] + v.co[k]) / PATCH * 2 * math.pi for k in (0, 1))
        p = Vector((math.cos(a) * 2.2 + math.cos(b) * 0.9, math.sin(a) * 2.2 + 5, math.sin(b) * 2.2 + math.cos(b)))
        v.co.x += 0.09 * mnoise.noise(p * 1.3)
        v.co.y += 0.09 * mnoise.noise(p * 1.3 + Vector((31, 7, 3)))
    return o


def floor_tile(u, v):
    """Tile (u, v) of the patch with what lies around it; pack_spike.py cuts out the diamond."""
    n = PATCH * 2
    box((3, 3, 0.06), (0, 0, -0.06), (0.11, 0.095, 0.08))
    cx, cy = u + 0.5, v + 0.5
    for i, j, w, h, seed in _flags():
        for a in (i - n, i, i + n):
            for b in (j - n, j, j + n):
                if a * CELL > cx + 1 or (a + w) * CELL < cx - 1 or b * CELL > cy + 1 or (b + h) * CELL < cy - 1:
                    continue
                flagstone(i, j, w, h, seed).location += Vector(((a - i) * CELL - cx, cy - (b - j) * CELL, 0))


# ---------------------------------------------------------------- small parts
def ring(loc, radius, thick, color, rot=(math.pi / 2, 0, 0), parent=None, stretch=1.0):
    bm = bmesh.new()
    n, k = 20, 8
    rows = []
    for i in range(n):
        a = 2 * math.pi * i / n
        row = []
        for j in range(k):
            b = 2 * math.pi * j / k
            d = radius + thick * math.cos(b)
            row.append(bm.verts.new((d * math.cos(a), d * math.sin(a) * stretch, thick * math.sin(b))))
        rows.append(row)
    for i in range(n):
        for j in range(k):
            after = rows[(i + 1) % n]
            bm.faces.new((rows[i][j], after[j], after[(j + 1) % k], rows[i][(j + 1) % k]))
    return _finish(bm, "ring", mat(color, metal=0.4, rough=0.5), loc, rot, parent, True)


def rod(a, b, r, color, parent=None, seg=8, r2=None, **mk):
    a, b = Vector(a), Vector(b)
    o = cone(r, r if r2 is None else r2, (b - a).length, a, color, seg=seg, parent=parent, **mk)
    o.rotation_euler = (b - a).to_track_quat("Z", "Y").to_euler()
    return o


# ---------------------------------------------------------------- doors
def door(angle):
    """The leaf alone, hinged at the origin and turned from sim +x towards +y."""
    rng = random.Random(5)
    root = empty()
    root.rotation_euler = (0, 0, -math.radians(angle))
    high, x = 0.82, 0.012
    for w in (0.19, 0.22, 0.17, 0.21, 0.185):
        top = high + rng.uniform(-0.012, 0.008)
        block((w - 0.008, 0.055, top - 0.02), (x + w / 2, 0, top / 2 + 0.01), hue(rng, WOOD, 0.8, 1.2),
              rng.randrange(1 << 30), r=0.01, rough=0.005, chip=0.01, step=0.05, material=WOOD_MAT, parent=root)
        x += w
    for z in (0.15, 0.68):
        box((0.93, 0.08, 0.06), (0.475, 0, z), IRON, bevel=0.008, parent=root, metal=0.5, rough=0.55)
        for k in range(6):
            for y in (-0.042, 0.042):
                ball(0.015, (0.07 + 0.162 * k, y, z), (0.2, 0.19, 0.19), parent=root, metal=0.5, rough=0.5)
    for y in (-0.036, 0.036):
        box((0.10, 0.02, 0.15), (0.86, y, 0.42), IRON, bevel=0.006, parent=root, metal=0.5, rough=0.5)
        ring((0.86, y * 1.5, 0.40), 0.045, 0.011, (0.32, 0.27, 0.19), parent=root)


# ---------------------------------------------------------------- fire and wall pieces
def fire_bowl():
    ground()
    iron = dict(metal=0.5, rough=0.5)
    for k in range(3):
        a = 2 * math.pi * k / 3 + 0.5
        c, s = math.cos(a), math.sin(a)
        rod((0.20 * c, 0.20 * s, 0), (0.07 * c, 0.07 * s, 0.26), 0.018, IRON, **iron)
        rod((0.07 * c, 0.07 * s, 0.26), (0.17 * c, 0.17 * s, 0.45), 0.018, IRON, **iron)
        ball(0.028, (0.20 * c, 0.20 * s, 0.02), IRON, **iron)
    ring((0, 0, 0.27), 0.075, 0.016, (0.2, 0.17, 0.13), rot=(0, 0, 0))
    cone(0.10, 0.205, 0.13, (0, 0, 0.36), (0.13, 0.115, 0.11), seg=20, metal=0.4, rough=0.6)
    ring((0, 0, 0.49), 0.20, 0.02, (0.24, 0.19, 0.14), rot=(0, 0, 0))
    rng = random.Random(4)
    for _ in range(22):
        a, d, hot = rng.uniform(0, 6.3), 0.16 * math.sqrt(rng.random()), rng.random()
        glows = hot > 0.35
        ball(rng.uniform(0.03, 0.05), (d * math.cos(a), d * math.sin(a), 0.50 + 0.04 * (1 - d / 0.16)),
             (1.0, 0.30 + 0.3 * hot, 0.05) if glows else (0.09, 0.05, 0.04), emit=0.9 * hot if glows else 0)


def facing(along):
    """An empty whose -Y looks out of the wall's visible face."""
    root = empty()
    root.rotation_euler = (0, 0, 0 if along == "x" else math.pi / 2)
    return root


def torch(along):
    root = facing(along)
    iron = dict(parent=root, metal=0.5, rough=0.5)
    box((0.075, 0.025, 0.20), (0, -0.118, 0.47), IRON, bevel=0.008, **iron)
    rod((0, -0.12, 0.41), (0, -0.20, 0.45), 0.013, IRON, **iron)
    rod((0, -0.165, 0.38), (0, -0.215, 0.60), 0.022, WOOD, parent=root, r2=0.03)
    ring((0, -0.20, 0.53), 0.034, 0.011, (0.24, 0.19, 0.14), rot=(0.22, 0, 0), parent=root)
    cone(0.032, 0.048, 0.07, (0, -0.215, 0.58), (0.13, 0.08, 0.06), seg=10, parent=root)
    ball(0.042, (0, -0.225, 0.655), (1.0, 0.5, 0.1), parent=root, emit=0.8)


def banner(along):
    """Torn cloth with a gold armchair, the sign of the dungeon's host."""
    root = facing(along)
    rod((-0.19, -0.135, 0.80), (0.19, -0.135, 0.80), 0.012, (0.25, 0.17, 0.09), parent=root)
    for x in (-0.195, 0.195):
        ball(0.02, (x, -0.135, 0.80), (0.45, 0.33, 0.13), parent=root, metal=0.4)
    bm = bmesh.new()
    n, rows = 16, 20
    grid = []
    for j in range(rows + 1):
        line = []
        for i in range(n + 1):
            x = -0.155 + 0.31 * i / n
            foot = 0.27 + 0.10 * abs(x) / 0.155 + 0.05 * mnoise.noise(Vector((x * 26, 3.3, 0)))
            y = -0.144 - 0.014 * (j / rows) * math.sin(x * 34 + 1)
            line.append(bm.verts.new((x, y, 0.80 + (foot - 0.80) * j / rows)))
        grid.append(line)
    for j in range(rows):
        for i in range(n):
            bm.faces.new((grid[j][i], grid[j + 1][i], grid[j + 1][i + 1], grid[j][i + 1]))
    o = _finish(bm, "cloth", WOOD_MAT, (0, 0, 0), (0, 0, 0), root, True)
    o.color = (0.36, 0.05, 0.045, 1)
    o["off"] = (3.0, 1.0, 9.0)
    for wide, high, x, z in ((0.13, 0.05, 0, 0.555), (0.09, 0.075, 0, 0.61), (0.035, 0.085, -0.065, 0.575),
                             (0.035, 0.085, 0.065, 0.575), (0.02, 0.03, -0.055, 0.525), (0.02, 0.03, 0.055, 0.525)):
        box((wide, 0.012, high), (x, -0.162, z), (0.62, 0.43, 0.13), bevel=0.004, parent=root)


def chains(along):
    root = facing(along)
    for x, links in ((-0.08, 7), (0.09, 5)):
        ring((x, -0.12, 0.72), 0.026, 0.009, IRON, parent=root)
        for k in range(links):
            ring((x, -0.128, 0.685 - 0.042 * k), 0.017, 0.007, (0.21, 0.19, 0.18), parent=root, stretch=1.6,
                 rot=(math.pi / 2, 0, 0.5 if k % 2 else -0.9))
        ring((x, -0.135, 0.655 - 0.042 * links), 0.036, 0.011, (0.24, 0.17, 0.12), parent=root)


def cobweb():
    """Between two walls that meet at the back, as seen from the room."""
    web = (0.62, 0.62, 0.64)
    rng = random.Random(2)
    corner = Vector((0.115, -0.115, 0.90))
    ways = ((0.33, 0, 0), (0.25, 0, -0.17), (0.13, 0, -0.30), (0, 0, -0.40), (0, -0.13, -0.29), (0, -0.25, -0.17),
            (0, -0.33, 0))
    ends = []
    for k, way in enumerate(ways):
        # Pulled out of the corner in the middle, so that it hangs across it.
        pull = Vector((0.05, -0.05, 0)) * (1 - abs(k - 3) / 3)
        ends.append(corner + Vector(way) * rng.uniform(0.85, 1.0) + pull)
        rod(corner, ends[k], 0.0035, web, seg=5)
    for f in (0.3, 0.5, 0.72, 0.93):
        points = [corner + (e - corner) * (f + rng.uniform(-0.03, 0.03)) for e in ends]
        for a, b in zip(points, points[1:]):
            sag = (a + b) / 2 + (corner - (a + b) / 2) * 0.10
            rod(a, sag, 0.0028, web, seg=5)
            rod(sag, b, 0.0028, web, seg=5)


# ---------------------------------------------------------------- props
def _planks(parent, size, loc, color, seed, **kw):
    block(size, loc, color, seed, r=0.007, rough=0.003, chip=0.005, step=0.06, material=WOOD_MAT, parent=parent, **kw)


# Things to break: 0.65 wide as in the simulation, of lighter wood and brass than the decoration.
CRATE_WOOD, BRASS = (0.42, 0.25, 0.115), (0.66, 0.46, 0.17)


def barrel():
    ground()
    root = empty()
    root.rotation_euler = (0, 0, 0.3)
    n = 15
    for k in range(n):
        a = 2 * math.pi * k / n
        color = hue(random.Random(k), CRATE_WOOD, 0.75, 1.2)
        for z, h, d, lean in ((0.13, 0.27, 0.272, 0.15), (0.345, 0.19, 0.292, 0.0), (0.56, 0.27, 0.272, -0.15)):
            _planks(root, (0.128, 0.04, h), (d * math.cos(a), d * math.sin(a), z), color, 60 + k,
                    rot=(lean, 0, a + math.pi / 2))
    cone(0.25, 0.25, 0.03, (0, 0, 0.615), (0.09, 0.05, 0.025), parent=root)
    for k in range(5):
        x = -0.184 + 0.092 * k
        _planks(root, (0.086, 2 * math.sqrt(0.235**2 - x * x), 0.03), (x, 0, 0.65), hue(random.Random(k), CRATE_WOOD), k)
    for z, d in ((0.15, 0.306), (0.54, 0.306)):
        ring((0, 0, z), d - 0.002, 0.021, BRASS, rot=(0, 0, 0), parent=root)


def crate():
    ground()
    rng = random.Random(12)
    root = empty()
    root.rotation_euler = (0, 0, -0.12)
    s, high = 0.54, 0.50
    box((s - 0.05, s - 0.05, high - 0.03), (0, 0, high / 2), (0.05, 0.03, 0.02), parent=root)
    w = s / 4
    for k in range(4):
        at = -s / 2 + w * (k + 0.5)
        for size, loc in (((w - 0.01, 0.025, high), (at, -s / 2 + 0.01, high / 2)),
                          ((0.025, w - 0.01, high), (s / 2 - 0.01, at, high / 2)),
                          ((w - 0.01, s, 0.025), (at, 0, high - 0.01))):
            _planks(root, size, loc, hue(rng, CRATE_WOOD, 0.75, 1.05), rng.randrange(1 << 30))
    pale = (0.52, 0.33, 0.16)
    for z in (0.045, high - 0.04):
        _planks(root, (s + 0.04, 0.03, 0.075), (0, -s / 2 - 0.01, z), hue(rng, pale, 0.9, 1.1), 31)
        _planks(root, (0.03, s + 0.04, 0.075), (s / 2 + 0.01, 0, z), hue(rng, pale, 0.9, 1.1), 32)
    slant = math.atan2(high - 0.16, s)
    _planks(root, (0.60, 0.028, 0.07), (0, -s / 2 - 0.008, high / 2), pale, 33, rot=(0, -slant, 0))
    _planks(root, (0.028, 0.60, 0.07), (s / 2 + 0.008, 0, high / 2), pale, 34, rot=(slant, 0, 0))
    for x, y in ((-1, -1), (1, -1), (1, 1)):
        for z in (0.05, high - 0.045):
            box((0.10, 0.10, 0.10), (x * (s / 2 - 0.022), y * (s / 2 - 0.022), z), BRASS, bevel=0.012, parent=root,
                metal=0.4, rough=0.5)


def splinters(kind):
    """What is left of a barrel or crate: low enough to walk over."""
    ground()
    rng = random.Random(3 if kind == "barrel" else 14)
    dark = (0.055, 0.032, 0.018)
    for k in range(13):
        a, d = 2 * math.pi * k / 13 + rng.uniform(-0.3, 0.3), rng.uniform(0.04, 0.25)
        long = rng.uniform(0.14, 0.32)
        _planks(None, (long, rng.uniform(0.05, 0.09), 0.026), (d * math.cos(a), d * math.sin(a), rng.uniform(0.015, 0.05)),
                hue(rng, CRATE_WOOD, 0.7, 1.15), rng.randrange(1 << 30),
                rot=(rng.uniform(-0.12, 0.12), rng.uniform(-0.12, 0.12), rng.uniform(0, 3.1)))
    for _ in range(16):
        a, d = rng.uniform(0, 6.3), 0.34 * math.sqrt(rng.random())
        _planks(None, (rng.uniform(0.03, 0.09), 0.018, 0.014), (d * math.cos(a), d * math.sin(a), 0.01),
                rng.choice([dark, CRATE_WOOD]), rng.randrange(1 << 30), rot=(0, 0, rng.uniform(0, 3.1)))
    if kind == "barrel":
        ring((0.05, -0.05, 0.055), 0.24, 0.014, BRASS, rot=(0.10, 0.06, 0), stretch=0.86)
        ring((-0.13, 0.10, 0.03), 0.15, 0.013, BRASS, rot=(0.05, -0.06, 0.6), stretch=0.6)
    else:
        for x, y, turn in ((-0.22, -0.12, 0.4), (0.20, -0.16, 1.1), (0.10, 0.21, 0.2)):
            box((0.09, 0.09, 0.03), (x, y, 0.03), BRASS, bevel=0.01, rot=(0.15, 0.1, turn), metal=0.4, rough=0.5)


# ---------------------------------------------------------------- finds: bright, each with its own outline
def drop_potion():
    ground()
    red, glass = (0.95, 0.05, 0.10), (0.80, 0.86, 0.90)
    ball(0.115, (0, 0, 0.115), red, rough=0.15, emit=0.35)
    ring((0, 0, 0.215), 0.045, 0.014, BRASS, rot=(0, 0, 0))
    cone(0.042, 0.036, 0.075, (0, 0, 0.215), glass, rough=0.2)
    cone(0.034, 0.042, 0.05, (0, 0, 0.285), (0.55, 0.34, 0.16))
    ball(0.026, (0.035, -0.088, 0.155), (1, 0.85, 0.85), emit=1.0)


def drop_gold():
    ground()
    rng = random.Random(21)
    gold = (1.0, 0.70, 0.12)
    for k in range(20):
        a, d = rng.uniform(0, 6.3), 0.17 * math.sqrt(rng.random())
        z = 0.012 + 0.085 * max(0, 1 - d / 0.13)
        cone(0.047, 0.047, 0.018, (d * math.cos(a), d * math.sin(a), z), hue(rng, gold, 0.85, 1.0), seg=16,
             rot=(rng.uniform(-0.45, 0.45), rng.uniform(-0.45, 0.45), 0), rough=0.35, emit=0.3)


def drop_item():
    """A bundle in blue cloth, tied with a gold ribbon."""
    ground()
    cloth, gold = (0.12, 0.42, 0.85), (1.0, 0.72, 0.18)
    root = empty()
    root.rotation_euler = (0, 0, 0.25)
    block((0.27, 0.22, 0.17), (0, 0, 0.087), cloth, 5, r=0.05, rough=0.014, chip=0.0, step=0.025, parent=root)
    for size, loc in (((0.045, 0.235, 0.185), (0, 0, 0.088)), ((0.285, 0.045, 0.185), (0, 0, 0.088))):
        box(size, loc, gold, bevel=0.015, parent=root, emit=0.25)
    for side in (-1, 1):
        ring((0.045 * side, 0, 0.20), 0.038, 0.014, gold, rot=(math.pi / 2, 0.5 * side, 0), parent=root)
    ball(0.026, (0, 0, 0.19), gold, parent=root, emit=0.25)


# ---------------------------------------------------------------- traps
def spike_trap(up):
    """A plate of one tile, flush with the floor, darker by its holes only."""
    rng = random.Random(17)
    box((0.95, 0.95, 0.01), (0, 0, -0.03), (0.02, 0.018, 0.018))
    block((0.94, 0.94, 0.05), (0, 0, -0.018), hue(rng, FLAG, 0.95, 1.0), 71, r=0.016, rough=0.006, chip=0.012, step=0.04,
          crack=0.4)
    places = [(-0.27 + 0.27 * i, -0.27 + 0.27 * j) for i in range(3) for j in range(3)]
    for x, y in places:
        cone(0.052, 0.052, 0.004, (x, y, 0.007), (0.015, 0.012, 0.012), seg=18)
        ring((x, y, 0.006), 0.054, 0.007, (0.20, 0.165, 0.14), rot=(0, 0, 0))
        if up:
            high = 0.40 + rng.uniform(-0.03, 0.03)
            rod((x, y, 0), (x + rng.uniform(-0.015, 0.015), y + rng.uniform(-0.015, 0.015), high), 0.040,
                (0.62, 0.62, 0.66), r2=0.002, seg=10, metal=0.3, rough=0.4)


def broken_urn():
    ground()
    clay = (0.33, 0.16, 0.09)
    outline = [(0.065, 0), (0.075, 0.02), (0.115, 0.09), (0.132, 0.16), (0.118, 0.225)]
    n = 28
    bm = bmesh.new()
    lines = []
    for k, (r, z) in enumerate(outline):
        jag = 0.09 if k == len(outline) - 1 else 0
        lines.append([bm.verts.new((r * math.cos(2 * math.pi * i / n), r * math.sin(2 * math.pi * i / n),
                                    z + jag * mnoise.noise(Vector((i * 0.9, 1.7, 0))))) for i in range(n)])
    for a, b in zip(lines, lines[1:]):
        for i in range(n):
            bm.faces.new((a[i], a[(i + 1) % n], b[(i + 1) % n], b[i]))
    o = _finish(bm, "urn", STONE_MAT, (0, 0, 0), (0, 0, 0), None, True)
    o.color, o["off"], o["moss"], o["crack"] = (*clay, 1), (4.0, 2.0, 1.0), 0.0, 1.0
    cone(0.07, 0.09, 0.02, (0, 0, 0.12), (0.02, 0.015, 0.012), seg=20)
    for z in (0.14, 0.185):
        ring((0, 0, z), 0.130, 0.006, (0.52, 0.36, 0.16), rot=(0, 0, 0))
    rng = random.Random(6)
    for k in range(7):
        a, d = rng.uniform(-2.6, 1.0), rng.uniform(0.15, 0.24)
        block((rng.uniform(0.04, 0.08), rng.uniform(0.03, 0.06), 0.014), (d * math.cos(a), d * math.sin(a), 0.015),
              hue(rng, clay), k, r=0.005, rough=0.004, rot=(rng.uniform(-0.4, 0.4), rng.uniform(-0.4, 0.4), a))


def stump():
    """The foot of a fallen column."""
    ground()
    rng = random.Random(33)
    block((0.34, 0.34, 0.08), (0, 0, 0.04), hue(rng, DRESSED), 3, r=0.02, moss=0.2)
    block((0.24, 0.24, 0.20), (0, 0, 0.16), hue(rng, STONE, 1.0, 1.15), 8, r=0.10, rough=0.03, chip=0.05, step=0.02,
          crack=1.0, moss=0.08)
    for k in range(4):
        a, size = rng.uniform(-1.8, 0.4), rng.uniform(0.04, 0.07)
        block((size, size, size * 0.7), (0.21 * math.cos(a), 0.21 * math.sin(a), size * 0.3), hue(rng, STONE), k,
              r=size * 0.2, rough=size * 0.2, step=size * 0.25, rot=(0.2, 0.3, a))


def candles():
    """Burnt down and grown together."""
    ground()
    wax = (0.62, 0.55, 0.40)
    ball(0.12, (0, 0, 0), wax, scale=(1.1, 1.0, 0.22))
    for x, y, r, h in ((0, 0.02, 0.042, 0.24), (0.07, -0.02, 0.035, 0.15), (-0.065, -0.03, 0.038, 0.18),
                       (0.02, -0.075, 0.03, 0.09), (-0.01, 0.085, 0.034, 0.13)):
        cone(r * 1.15, r, h, (x, y, 0), wax, seg=14)
        ball(r, (x, y, h), wax, scale=(1, 1, 0.3))
        rod((x, y, h), (x + 0.004, y, h + 0.03), 0.005, (0.03, 0.02, 0.02))


def rubble(seed, count, spread):
    ground()
    rng = random.Random(seed)
    for _ in range(count):
        a, d = rng.uniform(0, 6.3), spread * rng.random() ** 0.8
        size = rng.uniform(0.03, 0.12) * (1.15 - d / spread * 0.6)
        block((size, size * rng.uniform(0.7, 1.1), size * rng.uniform(0.5, 0.8)),
              (d * math.cos(a), d * math.sin(a), size * 0.22), hue(rng, STONE, 0.8, 1.25), rng.randrange(1 << 30),
              r=size * 0.2, rough=size * 0.22, chip=size * 0.25, step=size * 0.2, moss=rng.choice([0, 0.1, 0.2]),
              rot=(rng.uniform(-0.5, 0.5), rng.uniform(-0.5, 0.5), rng.uniform(0, 3)))


def bone(a, b, r=0.013):
    rod(a, b, r, BONE)
    side = Vector((a[1] - b[1], b[0] - a[0], 0)).normalized() * r
    for p in (a, b):
        for k in (-1, 1):
            ball(r * 1.45, Vector(p) + side * k, BONE)


def bones():
    ground()
    skull = empty((0.10, -0.04, 0.0))
    skull.rotation_euler = (0.15, 0.1, 0.55)
    ball(0.075, (0, 0, 0.075), BONE, scale=(0.95, 1.12, 0.95), parent=skull)
    box((0.085, 0.05, 0.05), (0, -0.058, 0.03), BONE, bevel=0.015, parent=skull)
    for x in (-0.029, 0.029):
        ball(0.021, (x, -0.070, 0.07), (0.03, 0.02, 0.02), parent=skull)
    ball(0.010, (0, -0.083, 0.045), (0.05, 0.03, 0.03), scale=(0.8, 1, 1.4), parent=skull)
    bone((-0.22, 0.05, 0.02), (-0.02, 0.12, 0.02))
    bone((-0.16, -0.10, 0.02), (-0.05, 0.06, 0.04))
    bone((-0.05, -0.17, 0.02), (0.10, -0.20, 0.02), 0.010)


def ribs():
    ground()
    rod((-0.18, 0, 0.03), (0.18, 0.03, 0.03), 0.017, BONE)
    for k in range(5):
        for side in (-1, 1):
            if (k, side) == (3, 1):
                continue
            points = []
            for i in range(7):
                a = math.pi * 0.62 * i / 6
                points.append((-0.12 + 0.06 * k + 0.01 * i, side * 0.085 * math.sin(a) * (1 - 0.06 * k),
                               0.03 + 0.06 * (1 - math.cos(a))))
            for a, b in zip(points, points[1:]):
                rod(a, b, 0.008, BONE, seg=6)
    bone((0.14, -0.16, 0.02), (0.27, -0.03, 0.02))


# ---------------------------------------------------------------- what lies flat on the floor
def stain(color, reach, strength, seed):
    bm = bmesh.new()
    bmesh.ops.create_grid(bm, x_segments=1, y_segments=1, size=0.95)
    o = _finish(bm, "stain", STAIN_MAT, (0, 0, 0.002), (0, 0, 0), None, False)
    rng = random.Random(seed)
    o.color = (*color, 1)
    o["off"], o["reach"], o["strength"] = [rng.uniform(-40, 40) for _ in range(3)], float(reach), float(strength)


def moss_patch(seed):
    stain((0.095, 0.115, 0.035), 0.42, 0.85, seed)
    rng = random.Random(seed)
    for _ in range(26):
        a, d = rng.uniform(0, 6.3), 0.27 * math.sqrt(rng.random())
        ball(rng.uniform(0.012, 0.032), (d * math.cos(a), d * math.sin(a), 0), hue(rng, (0.10, 0.125, 0.035), 0.7, 1.4),
             scale=(1.3, 1.3, 0.6))


def grate():
    box((0.46, 0.46, 0.01), (0, 0, -0.004), (0.012, 0.012, 0.014))
    for k, (x, y, w, h) in enumerate(((0, 0.235, 0.54, 0.07), (0, -0.235, 0.54, 0.07), (0.235, 0, 0.07, 0.40),
                                      (-0.235, 0, 0.07, 0.40))):
        block((w, h, 0.035), (x, y, 0.004), hue(random.Random(k), DRESSED, 0.85, 1.0), 90 + k, r=0.01, moss=0.1)
    rust = (0.17, 0.13, 0.11)
    for k in range(5):
        box((0.028, 0.42, 0.02), (-0.15 + 0.075 * k, 0, 0.004), rust, bevel=0.005, metal=0.3, rough=0.7)
    box((0.42, 0.03, 0.02), (0, 0, 0.012), rust, bevel=0.005, metal=0.3, rough=0.7)
