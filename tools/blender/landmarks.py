"""What a place is known by, seen from across the room: large pieces for the Crypt (`cellar`), the
Mossworks (`garden`) and the Icehouse (`fair`), and the lamps on the walls of the Last Hall
(`lamps`). Upright pieces stand on whole cells of the simulation (half a tile), named with each.
Nothing here is red, glows green or has the light wood and brass of what can be broken."""

# Darker than the props' snow: pale fiends must stand out against so much of it.
PILED = (0.50, 0.57, 0.68)
OLD_WOOD, OLD_IRON = (0.17, 0.10, 0.055), (0.085, 0.08, 0.085)


def above_ground():
    """Cuts off what is under the floor; nothing else would hide it."""
    bpy.context.view_layer.update()
    graph = bpy.context.evaluated_depsgraph_get()
    for o in objs:
        if not o.data or not o.visible_camera or min((o.matrix_world @ Vector(c)).z for c in o.bound_box) > -0.004:
            continue
        bm = bmesh.new()
        bm.from_mesh(o.evaluated_get(graph).to_mesh())
        back = o.matrix_world.inverted()
        bmesh.ops.bisect_plane(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:], plane_co=back @ Vector((0, 0, 0.001)),
                               plane_no=o.matrix_world.to_3x3().transposed() @ Vector((0, 0, 1)), clear_inner=True)
        o.modifiers.clear()
        bm.to_mesh(o.data)
        bm.free()


def piled(x, y, r, seed, z=0.0):
    orb(r, (x, y, z), PILED, SNOW, (1.15, 1.05, 0.42), seed, 0.05)


# ---------------------------------------------------------------- the cellar
def cask():
    """A cask as large as a cart, on its side: 3 cells along x, 2 along y."""
    ground()
    turned_ = empty((0, 0, 0.55))
    turned_.rotation_euler = (0, math.pi / 2, 0)  # its own up is the room's x
    half, wide, n, rings = 0.66, 0.485, 26, 7
    for k in range(n):
        a = 2 * math.pi * k / n
        color = hue(random.Random(k), OLD_WOOD, 0.75, 1.3)
        for i in range(rings):
            lo, hi = -half + 2 * half * i / rings, -half + 2 * half * (i + 1) / rings
            r0, r1 = (wide * (1 - 0.17 * (z / half) ** 2) for z in (lo, hi))
            lean = math.atan2(r1 - r0, hi - lo)
            d = (r0 + r1) / 2 - 0.025
            o = block((0.122, 0.05, hi - lo + 0.006), (d * math.cos(a), d * math.sin(a), (lo + hi) / 2), color, 60 + k, r=0.007,
                      rough=0.003, chip=0.0, step=0.06, material=WOOD_MAT, parent=turned_, rot=(-lean, 0, a + math.pi / 2))
            o["off"] = [k * 3.7, k * 1.3, (lo + hi) / 2]  # the grain runs on from piece to piece
    inner = wide * 0.83
    cone(inner - 0.02, inner - 0.02, 0.03, (0, 0, half - 0.09), (0.05, 0.03, 0.018), seg=40, parent=turned_)
    for k in range(8):
        y = -inner + inner * 2 * (k + 0.5) / 8
        long = 2 * math.sqrt(max(0.0, (inner - 0.03) ** 2 - y * y))
        _planks(turned_, (long, inner / 4 - 0.006, 0.03), (0, y, half - 0.05), hue(random.Random(k + 40), OLD_WOOD, 0.95, 1.5), k)
    _planks(turned_, (0.09, inner * 1.75, 0.035), (0.02, 0, half - 0.022), hue(random.Random(3), OLD_WOOD, 0.8, 1.0), 90)
    for z in (-0.60, -0.36, 0.36, 0.60):
        ring((0, 0, z), wide * (1 - 0.17 * (z / half) ** 2) + 0.004, 0.021, OLD_IRON, rot=(0, 0, 0), parent=turned_)
    # The tap, and what it has dripped for years.
    rod((half - 0.03, 0, 0.27), (half + 0.10, 0, 0.27), 0.028, (0.30, 0.22, 0.10), metal=0.4, rough=0.5)
    rod((half + 0.07, 0, 0.27), (half + 0.07, 0, 0.20), 0.022, (0.30, 0.22, 0.10), metal=0.4, rough=0.5)
    rod((half + 0.06, -0.06, 0.32), (half + 0.06, 0.06, 0.32), 0.014, (0.30, 0.22, 0.10), metal=0.4, rough=0.5)
    for x in (-0.44, 0.44):
        for side in (-1, 1):
            block((0.13, 0.34, 0.20), (x, side * 0.27, 0.10), hue(random.Random(side + 7), OLD_WOOD, 0.6, 0.9), 70 + side,
                  r=0.02, material=WOOD_MAT, rot=(side * 0.22, 0, 0))
        _planks(None, (0.12, 0.86, 0.10), (x, 0, 0.05), OLD_WOOD, 80 + int(x * 10))
    rng = random.Random(4)
    for x, h in ((0.12, 0.10), (0.20, 0.06), (0.03, 0.07)):  # somebody counted the years in candles
        cone(0.036, 0.03, h, (x, -0.02 + rng.uniform(-0.04, 0.04), 1.03), (0.62, 0.55, 0.40), seg=12)


def statue():
    """Somebody the town once honoured, hat in hand; nobody knows for what. Stands on one cell."""
    ground()
    rng = random.Random(12)
    stone, dark = (0.42, 0.39, 0.35), (0.33, 0.305, 0.28)
    block((0.50, 0.50, 0.12), (0, 0, 0.06), hue(rng, dark), 1, r=0.02)
    block((0.42, 0.42, 0.26), (0, 0, 0.25), hue(rng, stone), 2, r=0.02, crack=1.0)
    block((0.48, 0.48, 0.07), (0, 0, 0.41), hue(rng, stone), 3, r=0.02)
    # A name plate, scratched out.
    for at, size in (((0, -0.215, 0.26), (0.24, 0.012, 0.10)), ((0.215, 0, 0.26), (0.012, 0.24, 0.10))):
        box(size, at, (0.24, 0.20, 0.13), bevel=0.004)
    root = empty((0, 0, 0.44))
    root.rotation_euler = (0, 0, math.radians(45))
    made = [loft([(0, 0, 0, 0.17, 0.15), (0.10, 0, 0, 0.165, 0.145), (0.34, 0, 0.01, 0.115, 0.10), (0.44, 0, 0.01, 0.11, 0.09),
                  (0.62, 0, 0, 0.145, 0.105), (0.72, 0, 0, 0.11, 0.085), (0.76, 0, 0, 0.05, 0.05)], stone, STONE_MAT, seed=5, dent=0.016)]
    for k in range(9):  # folds of the coat
        a = k * 2 * math.pi / 9
        made.append(rod((0.165 * math.cos(a), 0.145 * math.sin(a), 0.01), (0.105 * math.cos(a), 0.09 * math.sin(a), 0.40), 0.024, dark, r2=0.012))
    made += [ball(0.088, (0, -0.02, 0.85), stone, scale=(0.95, 1.0, 1.15)),
             ball(0.03, (0, -0.105, 0.845), stone, scale=(0.8, 1, 1)),
             ball(0.075, (0, -0.075, 0.775), stone, scale=(1, 0.75, 1.0))]  # a proud beard
    for side, points in ((1, ((0.135, 0, 0.67), (0.24, -0.05, 0.78), (0.22, -0.10, 1.03))),
                         (-1, ((-0.135, 0, 0.67), (-0.20, -0.02, 0.47), (-0.10, -0.15, 0.44)))):
        for a, b in zip(points, points[1:]):
            made.append(rod(a, b, 0.05, stone, r2=0.04))
            made.append(ball(0.048, b, stone))
    made += [cone(0.13, 0.13, 0.018, (0.22, -0.11, 1.07), stone, seg=28), cone(0.075, 0.065, 0.10, (0.22, -0.11, 1.08), stone, seg=24)]
    for k, o in enumerate(made):
        color = stone if k % 4 else dark
        dress(o, STONE_MAT, color, k)
        o["moss"], o["crack"] = 0.0, 0.7
        o.parent = root


def draped(boxes, seed, color):
    """A sheet over boxes (size, middle): pulled tight above, in folds below."""
    bm = bmesh.new()
    for size, at in boxes:
        made = bmesh.ops.create_cube(bm, size=1)["verts"]
        bmesh.ops.scale(bm, vec=size, verts=made)
        bmesh.ops.translate(bm, vec=at, verts=made)
    o = _finish(bm, "sheet", STONE_MAT, (0, 0, 0), (0, 0, 0), None, True)
    m = o.modifiers.new("r", "REMESH")
    m.mode, m.voxel_size = "VOXEL", 0.016
    m = o.modifiers.new("s", "SMOOTH")
    m.factor, m.iterations = 0.5, 22
    bpy.context.view_layer.update()
    mesh = bpy.data.meshes.new_from_object(o.evaluated_get(bpy.context.evaluated_depsgraph_get()))
    o.modifiers.clear()
    o.data = mesh
    top = max(at[2] + size[2] / 2 for size, at in boxes)
    for v in mesh.vertices:
        n = v.normal.copy()
        side = max(0.0, 1 - abs(n.z) * 1.4)
        low = 1 - v.co.z / top
        a = math.atan2(v.co.y, v.co.x)
        fold = math.sin(a * 11 + 2.5 * mnoise.noise(Vector((math.cos(a) * 2, math.sin(a) * 2, seed))))
        flat = Vector((n.x, n.y, 0))
        v.co += flat * side * ((0.004 + 0.026 * low) * fold + 0.045 * low * low)
        v.co += n * mnoise.noise(v.co * 4 + Vector((seed,) * 3)) * 0.014
        v.co.z = max(v.co.z, 0.004)
    for p in mesh.polygons:
        p.use_smooth = True
    return dress(o, SHEET, color, seed)


def sheet_chair():
    ground()
    draped([((0.44, 0.40, 0.34), (0, 0, 0.17)), ((0.44, 0.12, 0.72), (0, 0.17, 0.36)), ((0.10, 0.38, 0.50), (-0.19, 0, 0.25)),
            ((0.10, 0.38, 0.50), (0.19, 0, 0.25))], 3, (0.52, 0.45, 0.34))


def sheet_clock():
    """A tall clock; a corner of the sheet has slipped and shows its foot."""
    ground()
    draped([((0.30, 0.26, 1.10), (0, 0, 0.62)), ((0.38, 0.32, 0.26), (0, 0, 1.08)), ((0.36, 0.30, 0.20), (0, 0, 0.18))], 8,
           (0.48, 0.425, 0.33))
    _planks(None, (0.40, 0.34, 0.09), (0, 0, 0.045), OLD_WOOD, 5)


def rug():
    """Worn, a tile and a half by one, along x."""
    rng = random.Random(6)
    n, m = 72, 46
    wide, deep = 1.5, 0.96
    ink, ochre, cream, brown = (0.045, 0.065, 0.15), (0.42, 0.25, 0.07), (0.44, 0.37, 0.25), (0.15, 0.08, 0.045)
    groups = {ink: [], ochre: [], cream: [], brown: []}

    def at(i, j):
        x, y = -wide / 2 + wide * i / n, -deep / 2 + deep * j / m
        k = 0.012 * mnoise.noise(Vector((x * 4, y * 4, 1)))
        return Vector((x + 0.02 * mnoise.noise(Vector((y * 3, 2, 0))), y + 0.02 * mnoise.noise(Vector((x * 3, 7, 0))), 0.012 + abs(k)))

    for i in range(n):
        for j in range(m):
            edge = min(i, j, n - 1 - i, m - 1 - j)
            u, v = abs(i - n / 2 + 0.5), abs(j - m / 2 + 0.5)
            star = (u % 24) + v
            color = brown if edge < 2 else ochre if edge in (3, 9) else cream if edge < 9 and (i + j) % 6 < 2 else ink
            if edge > 10:
                color = ochre if 9 < star < 12 else cream if star < 5 else brown if 14 < star < 16 else ink
            bare = mnoise.noise(Vector((i * 0.09, j * 0.09, 5))) + rng.uniform(-0.15, 0.15)
            if bare > 0.46 and edge < 12:
                continue
            if bare > 0.28:
                color = brown
            groups[color].append((at(i, j), at(i + 1, j), at(i + 1, j + 1), at(i, j + 1)))
    for color, shapes in groups.items():
        quads(shapes, color, LINEN)
    for j in range(0, m, 1):  # fringe
        for side in (0, n):
            a = at(side, j + 0.5)
            rod(a, a + Vector(((1 if side else -1) * rng.uniform(0.03, 0.06), rng.uniform(-0.01, 0.01), -0.006)), 0.005, cream, seg=5)


# ---------------------------------------------------------------- the garden
def garden_tree():
    """It came up through the slabs. Its trunk stands on one cell; the crown is high and small, to
    hide as little as possible."""
    ground()
    rng = random.Random(3)
    bark = (0.15, 0.09, 0.05)
    loft([(0, 0, 0, 0.21, 0.21), (0.16, 0.02, 0.01, 0.165, 0.16), (0.42, 0.05, 0.03, 0.14, 0.14), (0.72, 0.0, 0.02, 0.125, 0.12),
          (0.98, -0.02, 0.02, 0.125, 0.125), (1.25, 0.01, 0.03, 0.09, 0.09)], bark, BARK, seed=6, dent=0.03)
    for k in range(9):
        a = k * 0.7 + rng.uniform(-0.2, 0.2)
        far_, out_ = rng.uniform(0.30, 0.48), Vector((math.cos(a), math.sin(a), 0))
        dress(rod(out_ * 0.05 + Vector((0, 0, 0.22)), out_ * far_ * 0.6 + Vector((0, 0, 0.05)), 0.075, bark, r2=0.05), BARK, bark, k)
        dress(rod(out_ * far_ * 0.58 + Vector((0, 0, 0.055)), out_ * far_ - Vector((0, 0, 0.03)), 0.05, bark, r2=0.018), BARK, bark, k + 20)
    for k in range(6):  # slabs it has lifted
        a = k * 1.05 + 0.3
        block((0.24, 0.20, 0.06), (0.40 * math.cos(a), 0.40 * math.sin(a), 0.035), hue(rng, (0.20, 0.17, 0.12)), k, r=0.015, moss=0.3,
              rot=(0.35 * math.sin(a), -0.35 * math.cos(a), a))
    for a, z, far_ in ((0.5, 0.86, 0.34), (2.6, 0.95, 0.32), (4.4, 0.80, 0.30)):
        dress(rod((0, 0, z), (far_ * math.cos(a), far_ * math.sin(a), z + 0.36), 0.055, bark, r2=0.02), BARK, bark, 40)
    lumps = [(0, 0, 1.52, 0.30)]
    for k in range(7):
        a = k * 0.9 + rng.uniform(-0.2, 0.2)
        lumps.append((0.33 * math.cos(a), 0.33 * math.sin(a), rng.uniform(1.22, 1.45), rng.uniform(0.18, 0.25)))
    foliage(lumps, CANOPY, 5, 3800, 0.05)


def table_shrooms():
    """Mushrooms as big as tables: 2 cells each way."""
    ground()
    rng = random.Random(31)
    stalk = (0.66, 0.55, 0.46)
    for x, y, high, r, color in ((-0.10, 0.13, 0.66, 0.44, (0.30, 0.09, 0.44)), (0.25, -0.19, 0.38, 0.30, (0.40, 0.14, 0.48)),
                                 (-0.29, -0.26, 0.22, 0.19, (0.26, 0.07, 0.40))):
        loft([(0.0, x, y, r * 0.38, r * 0.38), (high * 0.5, x, y, r * 0.24, r * 0.24), (high, x, y, r * 0.28, r * 0.28)],
             stalk, FLESH, seed=int(r * 100))
        # Flat above, as a table is.
        loft([(high - 0.02, x, y, r, r), (high + r * 0.14, x, y, r * 0.97, r * 0.97), (high + r * 0.32, x, y, r * 0.72, r * 0.72),
              (high + r * 0.38, x, y, r * 0.30, r * 0.30)], color, CAP, seg=36, seed=int(r * 90), dent=0.02)
        loft([(high - 0.07, x, y, r * 0.32, r * 0.32), (high - 0.015, x, y, r * 0.96, r * 0.96)], (0.60, 0.46, 0.52), FLESH, caps=False)
        for _ in range(int(r * 30)):
            a, d = rng.uniform(0, 6.3), r * rng.uniform(0.2, 0.88)
            z = high + r * (0.38 - 0.26 * (d / r) ** 3)
            orb(rng.uniform(0.022, 0.045) * r / 0.34, (x + d * math.cos(a), y + d * math.sin(a), z), (0.82, 0.74, 0.70), FLESH, (1, 1, 0.45))
    grass([(x + rng.gauss(0, 0.07), y + rng.gauss(0, 0.07), rng.uniform(0.04, 0.13), rng.uniform(0.1, 0.6))
           for x, y in ((-0.10, 0.13), (0.25, -0.19), (-0.29, -0.26)) for _ in range(60)], rng=rng)


def bed(along, look):
    """A raised bed 2 cells long and 1 deep. Beds set end to end make a longer one."""
    ground()
    rng = random.Random(60 + look + (5 if along == "y" else 0))
    root = empty()
    root.rotation_euler = (0, 0, 0 if along == "x" else -math.pi / 2)
    wood = (0.15, 0.115, 0.07)
    for y in (-0.215, 0.215):
        for z, high in ((0.07, 0.13), (0.205, 0.13)):
            _planks(root, (0.99, 0.045, high), (0, y, z), hue(rng, wood, 0.8, 1.25), rng.randrange(999))
        for x in (-0.36, 0.36):
            _planks(root, (0.06, 0.06, 0.33), (x, y * 1.14, 0.165), hue(rng, wood, 0.7, 1.0), rng.randrange(999))
    for x in (-0.475, 0.475):
        _planks(root, (0.045, 0.40, 0.25), (x, 0, 0.135), hue(rng, wood, 0.8, 1.1), rng.randrange(999))
    made = [box((0.93, 0.40, 0.20), (0, 0, 0.13), MUD_DARK)]
    start = len(objs)
    for k in range(9):
        orb(0.10, (-0.40 + 0.1 * k, rng.uniform(-0.08, 0.08), 0.205), MUD_DARK, MUD, (1, 1.5, 0.4), seed=k, lumps=0.04)
    rows = [(-0.36 + 0.24 * k, rng.uniform(-0.05, 0.05)) for k in range(4)]
    for k, (x, y) in enumerate(rows):
        if look == 0:  # cabbages, much too large
            for ring_, (n, r, z) in enumerate(((7, 0.085, 0.25), (5, 0.05, 0.31))):
                for i in range(n):
                    a = i * 2 * math.pi / n + ring_ + k
                    orb(0.062, (x + r * math.cos(a), y + r * math.sin(a), z), jit(rng, (0.16, 0.30, 0.20), 0.8, 1.2), LEAF, (1, 1, 0.75), seed=i + k)
            orb(0.075, (x, y, 0.33), (0.36, 0.46, 0.27), LEAF, seed=k)
        else:  # beans gone up their poles, in flower
            rod((x, y, 0.2), (x + 0.02, y, 0.68), 0.011, (0.24, 0.17, 0.09), seg=6)
            for i in range(13):
                a, z = i * 1.9, 0.24 + 0.034 * i
                orb(0.045, (x + 0.05 * math.cos(a), y + 0.05 * math.sin(a), z), jit(rng, (0.09, 0.23, 0.08), 0.8, 1.4), LEAF, (1.2, 1.2, 0.5), seed=i)
            for i in range(4):
                a = i * 1.6 + k
                orb(0.021, (x + 0.075 * math.cos(a), y + 0.075 * math.sin(a), rng.uniform(0.32, 0.62)), (0.78, 0.70, 0.52), LEAF)
    for o in made + objs[start:]:
        if o.parent is None and o is not root:
            o.parent = root


def pool():
    """Water that has seeped in, about a tile across, with lily pads. Lies on the floor."""
    rng = random.Random(17)
    bm = bmesh.new()
    rim = []
    for k in range(64):
        a = 2 * math.pi * k / 64
        r = 0.60 + 0.13 * mnoise.noise(Vector((math.cos(a) * 1.3, math.sin(a) * 1.3, 4)))
        rim.append((r * math.cos(a) * 1.1, r * math.sin(a) * 0.95))
    bm.faces.new([bm.verts.new((x, y, 0.004)) for x, y in rim])
    dress(_finish(bm, "water", CAP, (0, 0, 0), (0, 0, 0), None, False), WATER, (0.028, 0.115, 0.14))
    for k in range(0, 64, 2):
        x, y = rim[k]
        s = rng.uniform(0.045, 0.085)
        block((s * 1.4, s, 0.05), (x, y, 0.005), hue(rng, (0.17, 0.16, 0.12)), k, r=0.02, moss=0.25, rot=(0, 0, rng.uniform(0, 3)))
    for x, y, r in ((-0.24, 0.10, 0.12), (0.10, -0.20, 0.10), (0.26, 0.14, 0.085), (-0.08, -0.06, 0.07)):
        gap = rng.uniform(0, 6)
        bm = bmesh.new()
        ring_ = [(x + r * math.cos(gap + a * 0.31), y + r * math.sin(gap + a * 0.31), 0.012) for a in range(19)]
        bm.faces.new([bm.verts.new(p) for p in [(x, y, 0.012)] + ring_])
        dress(_finish(bm, "pad", LEAF, (0, 0, 0), (0, 0, 0), None, False), LEAF, jit(rng, (0.10, 0.27, 0.11)))
    for i in range(7):
        a = i * 0.9
        orb(0.024, (-0.24 + 0.035 * math.cos(a), 0.10 + 0.035 * math.sin(a), 0.03), (0.80, 0.62, 0.74), LEAF, (1, 1, 1.5))
    grass([(x * 1.06 + rng.gauss(0, 0.03), y * 1.06 + rng.gauss(0, 0.03), rng.uniform(0.04, 0.12), rng.uniform(0.1, 0.6))
           for x, y in rim for _ in range(4)], rng=rng)


# ---------------------------------------------------------------- the fair
def ice_stack():
    """Winter ice, cut and piled up to the ceiling once. Stands on one cell."""
    ground()
    rng = random.Random(15)
    blue = (0.30, 0.58, 0.82)
    for size, at, turn in (((0.50, 0.24, 0.27), (0, 0.125, 0.135), 0.02), ((0.50, 0.24, 0.27), (0, -0.125, 0.135), -0.03),
                           ((0.24, 0.48, 0.27), (-0.125, 0, 0.41), 0.03), ((0.24, 0.48, 0.27), (0.125, 0, 0.41), -0.02),
                           ((0.48, 0.23, 0.26), (0, 0.12, 0.68), -0.04), ((0.46, 0.23, 0.26), (0.02, -0.12, 0.68), 0.05),
                           ((0.24, 0.44, 0.26), (-0.10, 0.0, 0.94), 0.10), ((0.30, 0.28, 0.24), (0.02, 0.03, 1.19), 0.5)):
        block(size, at, hue(rng, blue, 0.85, 1.2), rng.randrange(99999), r=0.028, rough=0.007, chip=0.02, material=ICE, rot=(0, 0, turn))
    piled(0.02, 0.03, 0.13, 3, 1.31)
    piled(0.13, -0.02, 0.10, 4, 0.81)
    for x, y, r in ((-0.27, -0.20, 0.12), (0.16, -0.29, 0.11), (0.30, 0.10, 0.12), (-0.10, 0.28, 0.12)):
        piled(x, y, r, int(r * 100))
    for x, z in ((-0.16, 0.55), (-0.03, 0.55), (0.12, 0.55), (0.02, 0.27)):
        icicle((x, -0.245, z), (x, -0.25, z - rng.uniform(0.10, 0.2)), 0.018, glow=0.08)


def stall():
    """The stall of the winter fair, shut in the middle of a sale: 3 cells along x, 2 along y."""
    ground()
    rng = random.Random(41)
    wood, blue, white = (0.13, 0.095, 0.085), (0.05, 0.13, 0.36), (0.60, 0.65, 0.72)
    wide, deep = 1.42, 0.90
    for x in (-wide / 2 + 0.04, wide / 2 - 0.04):
        for y, high in ((-deep / 2 + 0.04, 0.98), (deep / 2 - 0.04, 1.26)):
            block((0.065, 0.065, high), (x, y, high / 2), hue(rng, wood), rng.randrange(999), r=0.01, material=WOOD_MAT)
    for k in range(9):  # counter, on the two sides that are seen
        w = (wide - 0.06) / 9
        _planks(None, (w - 0.008, 0.035, 0.42), (-wide / 2 + 0.03 + w * (k + 0.5), -deep / 2 + 0.03, 0.22), hue(rng, wood, 0.75, 1.3), 100 + k)
    for k in range(5):
        w = (deep - 0.06) / 5
        _planks(None, (0.035, w - 0.008, 0.42), (wide / 2 - 0.03, -deep / 2 + 0.03 + w * (k + 0.5), 0.22), hue(rng, wood, 0.75, 1.3), 120 + k)
        _planks(None, (wide - 0.04, w - 0.008, 0.02), (0, deep / 2 - 0.02, 0.16 + 0.2 * k), hue(rng, wood, 0.6, 0.9), 140 + k)
    _planks(None, (wide + 0.06, 0.20, 0.04), (0, -deep / 2 + 0.07, 0.45), hue(rng, wood, 1.2, 1.4), 150)
    _planks(None, (0.18, deep + 0.02, 0.04), (wide / 2 - 0.06, 0, 0.45), hue(rng, wood, 1.2, 1.4), 151)
    # The awning: stripes from the ridge at the back over the front, with a scalloped edge.
    n, steps = 10, 8
    for k in range(n):
        x0, x1 = (-wide / 2 - 0.05 + (wide + 0.10) * i / n for i in (k, k + 1))
        shapes = []
        rows = []
        for i in range(steps + 1):
            t = i / steps
            rows.append((deep / 2 + 0.02 - (deep + 0.16) * t, 1.30 - 0.32 * t - 0.05 * math.sin(math.pi * t)))
        for (y0, z0), (y1, z1) in zip(rows, rows[1:]):
            shapes.append((Vector((x0, y0, z0)), Vector((x0, y1, z1)), Vector((x1, y1, z1)), Vector((x1, y0, z0))))
        y, z = rows[-1]
        edge = [Vector((x0 + (x1 - x0) * i / 6, y - 0.012, z - 0.07 - 0.055 * math.sin(math.pi * i / 6))) for i in range(7)]
        for i in range(6):
            a, b = (Vector((x0 + (x1 - x0) * j / 6, y, z)) for j in (i, i + 1))
            shapes.append((a, edge[i], edge[i + 1], b))
        quads(shapes, blue if k % 2 else white, LINEN)
    for k in range(6):  # snow has slid down it and stayed
        t = rng.uniform(0.05, 0.75)
        orb(rng.uniform(0.13, 0.2), (-0.60 + 0.24 * k, deep / 2 - (deep + 0.1) * t, 1.31 - 0.32 * t - 0.02), PILED, SNOW,
            (1.3, 1.1, 0.22), k, 0.04)
    # What was for sale: snow globes and a wooden goose, who came first.
    for x in (-0.52, -0.33, -0.14):
        cone(0.05, 0.04, 0.035, (x, -deep / 2 + 0.06, 0.47), (0.20, 0.13, 0.08), seg=16)
        ball(0.052, (x, -deep / 2 + 0.06, 0.545), (0.55, 0.75, 0.90), rough=0.15)
    g = Vector((0.30, -deep / 2 + 0.06, 0.47))
    ball(0.075, g + Vector((0, 0, 0.075)), (0.62, 0.60, 0.55), scale=(1.5, 0.9, 0.95))
    rod(g + Vector((0.08, 0, 0.09)), g + Vector((0.115, 0, 0.22)), 0.026, (0.62, 0.60, 0.55), r2=0.02)
    ball(0.034, g + Vector((0.12, 0, 0.235)), (0.62, 0.60, 0.55))
    rod(g + Vector((0.145, 0, 0.235)), g + Vector((0.20, 0, 0.225)), 0.014, (0.70, 0.36, 0.05), r2=0.004)
    for x, y, r in ((-0.66, -0.47, 0.13), (-0.2, -0.50, 0.10), (0.45, -0.50, 0.12), (0.74, -0.2, 0.13), (0.74, 0.3, 0.12)):
        piled(x, y, r, int(r * 100))


def flags(along):
    """A string of pennants on a wall, two cells long. None is red."""
    root = facing(along)
    rng = random.Random(8)
    colors = ((0.06, 0.17, 0.46), (0.62, 0.42, 0.10), (0.60, 0.65, 0.72), (0.05, 0.33, 0.38))
    n = 7
    line = [Vector((-0.5 + i / n, -0.135, 0.83 - 0.15 * (1 - (2 * i / n - 1) ** 2))) for i in range(n + 1)]
    for a, b in zip(line, line[1:]):
        rod(a, b, 0.007, (0.30, 0.25, 0.18), parent=root, seg=6)
    for at in (line[0], line[-1]):
        ball(0.02, at, OLD_IRON, parent=root)
    for i, (a, b) in enumerate(zip(line, line[1:])):
        tip = a.lerp(b, 0.5) + Vector((rng.uniform(-0.02, 0.02), -0.03, -rng.uniform(0.17, 0.21)))
        a, b = a.lerp(b, 0.08), a.lerp(b, 0.92)
        middle = a.lerp(b, 0.5) + Vector((0, -0.012, 0))
        o = quads([(a, tip, middle, middle.lerp(a, 0.5)), (middle, tip, b, b.lerp(middle, 0.5))], colors[i % 4], LINEN)
        o.parent = root


def drift():
    """Snow blown against a wall: two cells wide, one deep."""
    ground()
    for x, y, r, high in ((-0.10, 0.04, 0.34, 0.40), (0.20, 0.02, 0.27, 0.26), (-0.33, -0.02, 0.18, 0.18), (0.05, -0.13, 0.22, 0.15),
                          (0.40, -0.03, 0.12, 0.10)):
        orb(r, (x, y, 0), PILED, SNOW, (1.2, 0.85, high / r), int(r * 100), 0.05)


# ---------------------------------------------------------------- the last hall
def wall_lamps(along):
    """Three of the town's lamps on a rail, two cells long."""
    root = facing(along)
    gold = (0.50, 0.34, 0.11)
    rod((-0.44, -0.15, 0.80), (0.44, -0.15, 0.80), 0.016, gold, parent=root, metal=0.4, rough=0.5)
    for x in (-0.44, 0.44):
        ball(0.028, (x, -0.15, 0.80), gold, parent=root, metal=0.4)
    for x in (-0.36, 0.36):
        rod((x, -0.10, 0.80), (x, -0.15, 0.80), 0.02, gold, parent=root)
    for k, (x, drop) in enumerate(((-0.29, 0.10), (0.0, 0.17), (0.29, 0.10))):
        z = 0.80 - drop
        rod((x, -0.155, 0.80), (x, -0.155, z), 0.007, gold, parent=root)
        cone(0.055, 0.012, 0.045, (x, -0.155, z - 0.045), gold, seg=8, parent=root, metal=0.4, rough=0.5)
        ball(0.045, (x, -0.155, z - 0.095), (1.0, 0.66, 0.25), scale=(0.9, 0.9, 1.25), parent=root, emit=1.3)
        cone(0.032, 0.05, 0.028, (x, -0.155, z - 0.172), gold, seg=8, parent=root, metal=0.4, rough=0.5)
        for i in range(4):
            a = i * math.pi / 2 + math.pi / 4
            c, s = 0.05 * math.cos(a), 0.05 * math.sin(a)
            rod((x + c, -0.155 + s, z - 0.15), (x + c, -0.155 + s, z - 0.045), 0.006, gold, parent=root, seg=5)


JOBS = {
    "cellar": ((), lambda: [("cask", cask), ("statue", statue), ("sheet0", sheet_chair), ("sheet1", sheet_clock), ("rug", rug)]),
    "garden": (("mossworks.py",), lambda: [("gardenTree", garden_tree), ("tableShrooms", table_shrooms), ("pool", pool)]
               + [(f"bed{a}{k}", lambda a=a, k=k: bed(a, k)) for a in "xy" for k in range(2)]),
    "fair": (("icehouse.py",), lambda: [("iceStack", ice_stack), ("stall", stall), ("drift", drift)]
             + [(f"flags{a}", lambda a=a: flags(a)) for a in "xy"]),
    "lamps": ((), lambda: [(f"wallLamps{a}", lambda a=a: wall_lamps(a)) for a in "xy"]),
}


def render_entry(entry, out, only):
    global LINEN, SHEET, WATER
    base, jobs = JOBS[entry["id"]]
    for name in ("surface.py", "redress.py", *base):
        include(name)
    LINEN = painted("linen", 26, None, 0.8, 1.15, 1.25, 0.55)
    SHEET = painted("sheet", 110, None, 0.94, 1.06, 1.2, 0.6)
    WATER = painted("water", 7, (1, 2.2, 1), 0.7, 1.5, 1.0, 1.0)
    
    def whole(build):
        build()
        above_ground()

    pictures([(name, lambda build=build: whole(build)) for name, build in jobs()], out, only)
