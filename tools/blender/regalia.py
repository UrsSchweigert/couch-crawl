"""Cloth, chains and small metalwork for the bosses. Cloth is one sheet whose folds are a formula;
it moves by shape keys, which a pose sets (`sway`), so that game frames and films share it. A chain
is one mesh where it only swings with its joint, and loose links (`links`, `lay`) where both ends
move. Needs parts.py."""


def tinted(*args, **named):
    """painted(), with the colour of every face from the mesh (`tint`) instead of the object's."""
    was = Nodes.color
    Nodes.color = lambda self: self.new("ShaderNodeAttribute", attribute_type="GEOMETRY",
                                        attribute_name="tint").outputs["Color"]
    try:
        return painted(*args, **named)
    finally:
        Nodes.color = was


WOVEN = tinted("woven", 46, None, 0.82, 1.18, 1.45, 0.42, 0.0, 0.55, (0.92, 0.90, 1.0))
TINTED_METAL = tinted("tinted-metal", 24, None, 0.7, 1.3, 1.8, 0.4, 0.5, 0.6, (0.9, 0.93, 1.0))
TINTED_FUR = tinted("tinted-fur", 30, None, 0.8, 1.2, 1.3, 0.45, 0.0, 0.35, (0.8, 0.92, 1.0))


def tint_faces(o, colors):
    """`colors`: one for every face."""
    layer = o.data.attributes.new("tint", "FLOAT_COLOR", "CORNER")
    for p in o.data.polygons:
        for i in p.loop_indices:
            layer.data[i].color = (*colors[p.index], 1)


def made_of(bm, material, color=(1, 1, 1), seed=1, smooth=True):
    return dress(_finish(bm, "regalia", STONE_MAT, (0, 0, 0), (0, 0, 0), None, smooth), material, color, seed)


# ---------------------------------------------------------------- cloth
def sheet(at, cols, rows, tint, material=None, thick=0.012, closed=False, gone=None, out=1, move=1.0, ripples=1.0,
          still=False, seed=1):
    """Cloth: `at(u, v)` is a place on it, u across and v from the seam it hangs on down to the hem,
    `tint(u, v)` its colour, `gone(u, v)` true where it is torn away. Its shape keys, unless it is `still`: `x` and `y`
    swing the hem by `move`, `flare` lifts it away from the body, `sin` and `cos` are the two halves
    of a ripple that runs down it."""
    n = cols if closed else cols + 1
    points = [[Vector(at(i / cols, j / rows)) for i in range(n)] for j in range(rows + 1)]
    ways = []
    for j in range(rows + 1):
        for i in range(n):
            right, left = (points[j][(i + d) % n if closed else min(max(i + d, 0), cols)] for d in (1, -1))
            down, up = points[min(j + 1, rows)][i], points[max(j - 1, 0)][i]
            ways.append((right - left).cross(down - up).normalized() * out)
    bm = bmesh.new()
    verts = [bm.verts.new(p) for row in points for p in row]
    colors = []
    for j in range(rows):
        for i in range(cols):
            u, v = (i + 0.5) / cols, (j + 0.5) / rows
            if gone and gone(u, v):
                continue
            k = (i + 1) % n
            bm.faces.new((verts[j * n + i], verts[j * n + k], verts[(j + 1) * n + k], verts[(j + 1) * n + i]))
            colors.append(tint(u, v))
    # Points without a face stay, so that the shape keys can count on their order.
    o = made_of(bm, material or WOVEN, seed=seed)
    tint_faces(o, colors)
    if not still:
        o.shape_key_add(name="rest")
        # A whole number of ripples closes a circle.
        across = 2 if closed else 1.5
        shapes = {"x": lambda u, v, way: Vector((move * v**1.7, 0, 0)), "y": lambda u, v, way: Vector((0, move * v**1.7, 0)),
                  "flare": lambda u, v, way: way * (move * v**1.4),
                  "sin": lambda u, v, way: way * (0.05 * ripples * v**1.2 * math.sin(2 * math.pi * (1.2 * v + across * u))),
                  "cos": lambda u, v, way: way * (0.05 * ripples * v**1.2 * math.cos(2 * math.pi * (1.2 * v + across * u)))}
        for name, shift in shapes.items():
            key = o.shape_key_add(name=name)
            key.slider_min, key.slider_max, key.value = -3, 3, 0
            for m, way in enumerate(ways):
                j, i = divmod(m, n)
                key.data[m].co = points[j][i] + shift(i / cols, j / rows, way)
    solid = o.modifiers.new("thick", "SOLIDIFY")
    solid.thickness, solid.offset = thick, 0
    if not still:
        o["moves"] = 1  # for film.py
    return o


def sway(cloths, **values):
    """Sets shape keys; what is not named goes back to rest. `w` is the ripple's time in radians."""
    w = values.pop("w", None)
    size = values.pop("ripple", 1.0)
    if w is not None:
        values["sin"], values["cos"] = size * math.cos(w), -size * math.sin(w)
    for o in cloths:
        for key in o.data.shape_keys.key_blocks[1:]:
            key.value = values.get(key.name, 0.0)


def rag(seed, teeth, deep, rough=0.4):
    """A ragged hem: how much of the length is left at u. Whole numbers of teeth close a circle."""
    r = random.Random(seed)
    depth = [r.uniform(1 - rough, 1.0) if k % 2 else r.uniform(0, rough) * 0.6 for k in range(teeth * 2)]

    def left(u):
        x = (u % 1.0) * teeth * 2
        k = int(x)
        t = x - k
        return 1 - deep * mix(depth[k % (teeth * 2)], depth[(k + 1) % (teeth * 2)], t)
    return left


def folds(u, count, seed=0.0):
    """Rounded ridges with narrow valleys, from -1 to 1, that differ from fold to fold."""
    a = 2 * math.pi * (count * u + 0.16 * math.sin(2 * math.pi * u * 3 + seed) + 0.09 * math.sin(2 * math.pi * u * 7 + seed * 2))
    return 1 - 2 * abs(math.sin(a / 2)) ** 1.4 * 0.9


# ---------------------------------------------------------------- tubes, chains, studs
def frames_along(points, closed=False):
    """A direction and two sides for every point of a line, turning as little as possible."""
    n = len(points)
    out, side = [], None
    for i in range(n):
        a, b = (points[(i + d) % n] if closed else points[min(max(i + d, 0), n - 1)] for d in (-1, 1))
        way = (b - a).normalized()
        if side is None:
            side = way.orthogonal().normalized()
        side = (side - way * side.dot(way)).normalized()
        out.append((way, side, way.cross(side)))
    return out


def pipe(points, r, color, material, seg=8, closed=False, flat=1.0, seed=1):
    """`r`: a number, or a function of the way along (0 to 1). `flat` squeezes it across."""
    points = [Vector(p) for p in points]
    n = len(points)
    bm = bmesh.new()
    rings = []
    for i, (p, (_, a, b)) in enumerate(zip(points, frames_along(points, closed))):
        k = r(i / (n - 1)) if callable(r) else r
        rings.append([bm.verts.new(p + a * (k * math.cos(2 * math.pi * j / seg)) + b * (k * flat * math.sin(2 * math.pi * j / seg)))
                      for j in range(seg)])
    for c, d_ in zip(rings, rings[1:] + ([rings[0]] if closed else [])):
        for j in range(seg):
            bm.faces.new((c[j], c[(j + 1) % seg], d_[(j + 1) % seg], d_[j]))
    if not closed:
        bm.faces.new(rings[0][::-1])
        bm.faces.new(rings[-1])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return made_of(bm, material, color, seed)


def rope(points, r, color, material, turns=3.0, seed=1):
    """Three strands laid round each other; `turns` to a length of 1."""
    points = [Vector(p) for p in points]
    long = [0.0]
    for a, b in zip(points, points[1:]):
        long.append(long[-1] + (b - a).length)
    made = []
    for k in range(3):
        line = []
        for p, s_, (_, a, b) in zip(points, long, frames_along(points)):
            t = 2 * math.pi * (turns * s_ + k / 3)
            line.append(p + a * (0.55 * r * math.cos(t)) + b * (0.55 * r * math.sin(t)))
        made.append(pipe(line, 0.62 * r, color, material, seg=7, seed=seed + k))
    return made


def curve(points, count):
    """A smooth line through a few places (Catmull and Rom)."""
    p = [Vector(q) for q in points]
    p = [p[0] * 2 - p[1], *p, p[-1] * 2 - p[-2]]
    out = []
    for i in range(count + 1):
        x = i / count * (len(p) - 3)
        k = min(int(x), len(p) - 4)
        t = x - k
        a, b, c, d_ = p[k:k + 4]
        out.append(0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d_) * t * t + (3 * b - a - 3 * c + d_) * t**3))
    return out


def sag(a, b, long, count=24):
    """A chain of a length between two places, which hangs through if it is longer than the way."""
    a, b = Vector(a), Vector(b)
    way = (b - a).length
    deep = math.sqrt(max(0.0, 3 / 8 * way * (long - way))) if long > way else 0.0
    return [a.lerp(b, i / count) - Vector((0, 0, 4 * deep * (i / count) * (1 - i / count))) for i in range(count + 1)]


def _link(bm, long, wide, wire, place):
    """One link along its own X: two half circles and two straight sides."""
    r = wide / 2 - wire
    half = long / 2 - wide / 2
    around, seg, rings = 14, 6, []
    for i in range(around):
        a = 2 * math.pi * i / around
        mid = Vector(((half if math.cos(a) > 0 else -half) + r * math.cos(a), r * math.sin(a), 0))
        out = Vector((math.cos(a), math.sin(a), 0))
        rings.append([bm.verts.new(place @ (mid + out * (wire * math.cos(2 * math.pi * j / seg))
                                            + Vector((0, 0, wire * math.sin(2 * math.pi * j / seg))))) for j in range(seg)])
    for i in range(around):
        c, d_ = rings[i], rings[(i + 1) % around]
        for j in range(seg):
            bm.faces.new((c[j], d_[j], d_[(j + 1) % seg], c[(j + 1) % seg]))


def _places(points, count):
    """Where `count` links lie on a line, every second one on its edge."""
    points = [Vector(p) for p in points]
    long = [0.0]
    for a, b in zip(points, points[1:]):
        long.append(long[-1] + (b - a).length)
    frames = frames_along(points)
    out, k = [], 0
    for i in range(count):
        s_ = (i + 0.5) / count * long[-1]
        while k < len(points) - 2 and long[k + 1] < s_:
            k += 1
        t = (s_ - long[k]) / max(1e-9, long[k + 1] - long[k])
        way, side, up = frames[k]
        if i % 2:
            side, up = up, -side
        turn = Matrix((way, side, up)).transposed()
        out.append(Matrix.Translation(points[k].lerp(points[k + 1], t)) @ turn.to_4x4())
    return out


def chain(points, color, material, long=0.09, wide=0.06, wire=0.012, seed=1):
    """A chain along a line as one mesh; as many links as fit."""
    points = [Vector(p) for p in points]
    length = sum((b - a).length for a, b in zip(points, points[1:]))
    count = max(1, round(length / (long - 2.2 * wire)))
    bm = bmesh.new()
    for place in _places(points, count):
        _link(bm, long, wide, wire, place)
    return made_of(bm, material, color, seed)


def links(count, color, material, long=0.09, wide=0.06, wire=0.012, seed=1):
    """Loose links, to be laid along another line in every pose."""
    made = []
    for k in range(count):
        bm = bmesh.new()
        _link(bm, long, wide, wire, Matrix())
        o = made_of(bm, material, color, seed + k)
        o["moves"] = 1  # for film.py
        made.append(o)
    return made


def lay(chain_, points):
    for o, place in zip(chain_, _places(points, len(chain_))):
        o.location = place.to_translation()
        o.rotation_euler = place.to_euler("XYZ", o.rotation_euler)


def placed(o, at, top):
    """A place of a joint as one of a joint above it, without waiting for the scene to update."""
    at = Vector(at)
    while o is not top:
        at = o.matrix_basis @ at
        o = o.parent
    return at


def studs(places, r, color, material, flat=0.7, seed=1):
    """Rivets or beads as one mesh; `places` as (place, way out) or only places."""
    bm = bmesh.new()
    for p in places:
        at, way = p if isinstance(p, tuple) and isinstance(p[1], Vector) else (p, Vector((0, 0, 1)))
        turn = Matrix.Translation(at) @ way.to_track_quat("Z", "Y").to_matrix().to_4x4() @ Matrix.Diagonal((r, r, r * flat, 1))
        bmesh.ops.create_uvsphere(bm, u_segments=10, v_segments=6, radius=1, matrix=turn)
    return made_of(bm, material, color, seed)


def tassel(at, long, r, color, band_, metal):
    """A knob with a fringe under it."""
    x, y, z = at
    teeth = 9
    fringe = sheet(lambda u, v: (x + r * (0.55 + 0.6 * v + 0.12 * math.cos(2 * math.pi * teeth * u)) * math.cos(2 * math.pi * u),
                                 y + r * (0.55 + 0.6 * v + 0.12 * math.cos(2 * math.pi * teeth * u)) * math.sin(2 * math.pi * u),
                                 z - 0.8 * r - v * long * (1 - 0.12 * (int(u * teeth * 2) % 2))),
                   36, 5, lambda u, v: tuple(c * (0.75 + 0.35 * (int(u * 18) % 2)) for c in color), closed=True, still=True, thick=0.006)
    return [orb(r * 0.85, (x, y, z), band_, metal), fringe]


def lantern_cage(at, r, color, metal, light_, glow_=1.5, sides=6):
    """A lantern on its ring: a foot, bars, a roof and the light it holds."""
    x, y, z = at
    made = [loft([(z - 2.3 * r, x, y, 0.75 * r, 0.75 * r), (z - 2.12 * r, x, y, 1.05 * r, 1.05 * r), (z - 1.95 * r, x, y, 0.95 * r, 0.95 * r)],
                 color, metal, seg=sides, sub=0, dent=0),
            loft([(z - 0.75 * r, x, y, 1.12 * r, 1.12 * r), (z - 0.55 * r, x, y, 1.05 * r, 1.05 * r), (z - 0.1 * r, x, y, 0.32 * r, 0.32 * r),
                  (z + 0.08 * r, x, y, 0.2 * r, 0.2 * r)], color, metal, seg=sides, sub=0, dent=0),
            dress(ring((x, y, z + 0.28 * r), 0.24 * r, 0.09 * r, color), metal, color),
            spike((x, y, z - 2.25 * r), (x, y, z - 2.75 * r), 0.22 * r, color, metal, tip=0.02 * r),
            ball(0.62 * r, (x, y, z - 1.38 * r), light_, scale=(1, 1, 1.12), emit=glow_)]
    for k in range(sides):
        a = 2 * math.pi * (k + 0.0) / sides
        dx, dy = 0.92 * r * math.cos(a), 0.92 * r * math.sin(a)
        made.append(rod((x + dx, y + dy, z - 2.0 * r), (x + dx, y + dy, z - 0.7 * r), 0.09 * r, color, seg=6))
        dress(made[-1], metal, color)
    return made


def shell(at, u0, u1, v0, v1, thick, tint, material=None, cols=20, rows=12, out=1, seed=1):
    """A plate of armour on a surface `at(u, v, off)`, `off` away from it."""
    o = sheet(lambda u, v: at(mix(u0, u1, u), mix(v0, v1, v), thick / 2 + 0.25 * thick * math.sin(math.pi * u) * math.sin(math.pi * v)),
              cols, rows, tint, material or TINTED_METAL, thick, out=out, still=True, seed=seed)
    bevel = o.modifiers.new("edge", "BEVEL")
    bevel.width, bevel.segments, bevel.limit_method, bevel.angle_limit = thick * 0.3, 2, "ANGLE", 1.0
    return o


def outline(at, u0, u1, v0, v1, off, steps=10):
    """The edge of such a plate as a closed line."""
    corners = [(u0, v0), (u1, v0), (u1, v1), (u0, v1)]
    return [Vector(at(mix(a[0], c[0], t / steps), mix(a[1], c[1], t / steps), off))
            for a, c in zip(corners, corners[1:] + corners[:1]) for t in range(steps)]
