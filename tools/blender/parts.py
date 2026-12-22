"""Materials and building blocks of heroes and fiends: separate solid parts in the dungeon's
own recipe (noise, dirt in hollows, worn edges), a soft key light from the top left painted
into the colour, and a pale rim so that a figure comes off the stone behind it."""
import random

# Towards the camera, see study/gen.py.
VIEW = (math.cos(ELEV) / SQ2, -math.cos(ELEV) / SQ2, math.sin(ELEV))


def painted(name, grain, streak=None, lo=0.7, hi=1.25, edge=1.6, dark=0.5, shine=0.0, rim=0.0,
            rim_color=(0.9, 0.93, 1.0)):
    n = Nodes(name)
    geo = n.new("ShaderNodeNewGeometry")

    def facing_(way):
        node = n.new("ShaderNodeVectorMath", operation="DOT_PRODUCT")
        n.put(node.inputs[0], geo.outputs["Normal"])
        node.inputs[1].default_value = Vector(way).normalized()
        return node.outputs["Value"]

    k = n.math("MULTIPLY", n.ramp(n.noise(4, 4), 0.3, 0.7, lo, hi), n.ramp(n.noise(grain, 3, streak), 0.3, 0.7, 0.8, 1.15))
    k = n.math("MULTIPLY", k, n.ramp(geo.outputs["Pointiness"], 0.43, 0.58, dark, edge))
    k = n.math("MULTIPLY", k, n.ramp(facing_((-0.35, -0.85, 1.0)), -0.6, 1, 0.55, 1.25))
    color = n.vector("SCALE", n.color(), k)
    if shine:
        color = n.mix(n.ramp(facing_((0.05, -0.75, 0.9)), 0.86, 1.0, 0, shine), color, (1, 0.97, 0.9, 1))
    if rim:
        color = n.mix(n.ramp(facing_(VIEW), 0.08, 0.5, rim, 0.0), color, (*rim_color, 1))
    n.put(n.out.inputs["Base Color"], color)
    return n.material


def dress(o, material, color, seed=1):
    o.data.materials.clear()
    o.data.materials.append(material)
    r = random.Random(seed)
    o.color = (*color, 1)
    o["off"] = [r.uniform(-40, 40) for _ in range(3)]
    return o


def loft(rows, color, material, axis="z", seg=28, pw=2.0, dent=0.006, seed=1, sub=1, caps=True):
    """A solid through rings, each given as (along, centre u, centre v, radius u, radius v)."""
    bm = bmesh.new()
    rings = []
    for a, cu, cv, ru, rv in rows:
        ring_ = []
        for i in range(seg):
            t = 2 * math.pi * i / seg
            c, s = math.cos(t), math.sin(t)
            u = cu + ru * math.copysign(abs(c) ** (2 / pw), c)
            v = cv + rv * math.copysign(abs(s) ** (2 / pw), s)
            ring_.append(bm.verts.new({"z": (u, v, a), "x": (a, u, v), "y": (v, a, u)}[axis]))
        rings.append(ring_)
    for a, b in zip(rings, rings[1:]):
        for i in range(seg):
            bm.faces.new((a[i], a[(i + 1) % seg], b[(i + 1) % seg], b[i]))
    if caps:
        bm.faces.new(rings[0][::-1])
        bm.faces.new(rings[-1])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    if sub:
        bmesh.ops.subdivide_edges(bm, edges=bm.edges[:], cuts=1, use_grid_fill=True)
    for v in bm.verts:
        v.co += v.co.normalized() * mnoise.noise(v.co * 9 + Vector((seed,) * 3)) * dent
    o = _finish(bm, "loft", STONE_MAT, (0, 0, 0), (0, 0, 0), None, True)
    m = o.modifiers.new("s", "SUBSURF")
    m.levels = m.render_levels = 1
    return dress(o, material, color, seed)


def orb(r, loc, color, material, scale=(1, 1, 1), seed=1, lumps=0.0):
    o = ball(r, loc, color, scale=scale)
    if lumps:
        for v in o.data.vertices:
            v.co += v.co.normalized() * (mnoise.noise(v.co * 6 + Vector((seed,) * 3)) * lumps)
        m = o.modifiers.new("s", "SUBSURF")
        m.levels = m.render_levels = 2
    return dress(o, material, color, seed)


def slab(size, loc, color, material, seed=1, rot=(0, 0, 0), r=0.03, chip=0.01):
    return dress(block(size, loc, color, seed, r=r, rough=0.006, chip=chip, rot=rot), material, color, seed)


def spike(a, b, r, color, material, seed=1, tip=0.004, seg=8):
    return dress(rod(a, b, r, color, seg=seg, r2=tip), material, color, seed)


def pivot(at, parent, rest):
    """A joint at a place of the figure's rest pose; `rest` remembers the places by joint."""
    o = empty(Vector(at) - (rest[parent] if parent else Vector()), parent)
    o.rotation_mode = "QUATERNION"
    rest[o] = Vector(at)
    return o


def hang(joint, rest, *made):
    """Puts parts, built at their places in the rest pose, on a joint."""
    for o in made:
        o.location = o.location - rest[joint]
        o.parent = joint
    return made[0]


def turned(x=0.0, y=0.0, z=0.0):
    return Euler((x, y, z)).to_quaternion()


def ease(t):
    t = min(1.0, max(0.0, t))
    return t * t * (3 - 2 * t)


def mix(a, b, t):
    return a + (b - a) * t
