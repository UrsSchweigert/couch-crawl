"""The Old Foundry (docs/specs/foundry.md). Two entries of the manifest:

- `foundry`, floors 11 and 12: cool grey basalt with riveted iron plates and worn brick in it, walls of
  sooty brick under an iron coping, tied with iron posts; slag as cells of half a tile with kerbs to lay
  round them; the slag vent; the ladle that gives the light; what stands and hangs about.
- `casting`, floor 13, the Casting Hall: pale, calm fireclay slabs with cold runnels in them, so that four
  bosses and their warnings are told apart from it; walls of heavy blocks with furnace mouths.

What is molten is yellow and orange, never the pinkish red of a warning (enemyView.ts). The iron is dull
and dark, so that nothing here looks like a chest, a barrel or a find."""
include("surface.py")
include("redress.py")
include("regalia.py")
include("molten.py")

SAND = painted("sand", 60, None, 0.85, 1.12, 1.2, 0.55)
QUIET = painted("quiet", 34, None, 0.86, 1.10, 1.5, 0.55)  # the hall's slabs, without the clouds of the other stone
CASTINGS = painted("castings", 30, None, 0.7, 1.25, 1.8, 0.45, 0.25, 0.2)
BASALT, SETT, PLATE = (0.165, 0.165, 0.180), (0.175, 0.105, 0.075), (0.085, 0.088, 0.105)
SOOTY, SOOTY_POST, COPING = (0.150, 0.082, 0.058), (0.135, 0.120, 0.120), (0.070, 0.072, 0.088)
FIRECLAY, CLAY_WALL, CLAY_POST = (0.315, 0.275, 0.235), (0.165, 0.135, 0.120), (0.205, 0.180, 0.165)
FORGED, RUSTY, BRONZE = (0.075, 0.078, 0.095), (0.155, 0.085, 0.052), (0.230, 0.155, 0.070)
BRICKS = (0.0, 0.13, 0.235, 0.34, 0.445, 0.55, 0.655, 0.76, 0.865)
BLOCKS = COURSES


# ---------------------------------------------------------------- slag
POOL = 2.0  # tiles after which the slag's picture repeats, each way


def _slag_material():
    """Rafts of crust on a melt. The place is wound round two circles, so that the picture repeats."""
    n = Nodes("slag")
    at = n.new("ShaderNodeSeparateXYZ")
    n.put(at.inputs[0], n.vector("ADD", n.new("ShaderNodeTexCoord").outputs["Object"],
                                 n.new("ShaderNodeAttribute", attribute_type="OBJECT", attribute_name="off").outputs["Vector"]))
    round_ = []
    for axis in (0, 1):
        turn = n.math("MULTIPLY", at.outputs[axis], 2 * math.pi / POOL)
        round_ += [n.math("MULTIPLY", n.math(op, turn, 0), POOL / (2 * math.pi)) for op in ("COSINE", "SINE")]
    place = n.new("ShaderNodeCombineXYZ")
    for i in range(3):
        n.put(place.inputs[i], round_[i])

    def noise4(scale, detail=3.0):
        node = n.new("ShaderNodeTexNoise", noise_dimensions="4D")
        n.put(node.inputs["Vector"], place.outputs[0])
        n.put(node.inputs["W"], round_[3])
        node.inputs["Scale"].default_value, node.inputs["Detail"].default_value = scale, detail
        return node
    wander = noise4(5.0, 2.0)
    rafts = n.new("ShaderNodeTexVoronoi", voronoi_dimensions="4D", feature="DISTANCE_TO_EDGE")
    n.put(rafts.inputs["Vector"], n.vector("ADD", place.outputs[0], n.vector("SCALE", wander.outputs["Color"], 0.16)))
    n.put(rafts.inputs["W"], round_[3])
    rafts.inputs["Scale"].default_value = 3.3
    seam = n.ramp(rafts.outputs["Distance"], 0.01, 0.17, 0.88, 0.0)
    open_ = n.ramp(noise4(2.6, 2.0).outputs[0], 0.53, 0.68, 0.0, 0.84)
    heat = n.math("MAXIMUM", seam, open_)
    heat = n.math("ADD", heat, n.math("MULTIPLY", n.math("SUBTRACT", noise4(14.0, 3.0).outputs[0], 0.5), 0.38))
    return _shine(n, _heat(n, heat))


SLAG = _slag_material()


# ---------------------------------------------------------------- stone
def cold(things=None):
    """No moss grows in a foundry."""
    for o in things if things is not None else objs:
        if "moss" in o:
            o["moss"] = -1.0


def plate(size, loc, color, seed, parent=None, rivets=0.0, rot=(0, 0, 0), r=0.008):
    """A plate of iron, riveted along its edges, `rivets` apart."""
    o = dress(block(size, loc, color, seed, r=r, rough=0.004, chip=0.004, step=0.06, parent=parent, rot=rot), IRONWORK, color, seed)
    made = [o]
    if rivets:
        x, y, z = (v / 2 for v in size)
        m = 0.030
        across = [-x + m + (2 * x - 2 * m) * i / max(1, round((2 * x - 2 * m) / rivets)) for i in range(max(1, round((2 * x - 2 * m) / rivets)) + 1)]
        down = [-y + m + (2 * y - 2 * m) * i / max(1, round((2 * y - 2 * m) / rivets)) for i in range(max(1, round((2 * y - 2 * m) / rivets)) + 1)]
        places = {(round(p, 4), q) for p in across for q in (-y + m, y - m)} | {(p, round(q, 4)) for q in down for p in (-x + m, x - m)}
        heads = studs([Vector((p, q, z)) for p, q in sorted(places)], 0.014, tuple(c * 1.5 for c in color), IRONWORK, 0.6)
        heads.location, heads.rotation_euler = o.location, o.rotation_euler
        if parent:
            heads.parent = parent
        made.append(heads)
    return made


def _wandering(o, middle):
    """Joints wander like those of the crypt (flagstone), and repeat with the patch."""
    for v in o.data.vertices:
        a, b = ((middle[k] + v.co[k]) / PATCH * 2 * math.pi for k in (0, 1))
        p = Vector((math.cos(a) * 2.2 + math.cos(b) * 0.9, math.sin(a) * 2.2 + 5, math.sin(b) * 2.2 + math.cos(b)))
        v.co.x += 0.05 * mnoise.noise(p * 1.3)
        v.co.y += 0.05 * mnoise.noise(p * 1.3 + Vector((31, 7, 3)))


def foundry_flag(i, j, w, h, seed):
    """One flag of the patch: basalt, or sometimes a riveted plate or a bed of brick."""
    rng = random.Random(seed)
    wide, high = w * CELL - 0.014, h * CELL - 0.014
    middle = Vector(((i + w / 2) * CELL, -(j + h / 2) * CELL, -0.05 - rng.uniform(0, 0.010)))
    kind = rng.random()
    if w * h in (2, 4) and kind < 0.20:
        made = plate((wide, high, 0.10), middle, hue(rng, PLATE, 0.9, 1.25), seed, rivets=0.115)
    elif w * h <= 2 and kind < 0.52:
        made = []
        rows = 4 * h if w >= h else 4 * w
        for k in range(rows):
            for q in range(-1, 5):
                long = 0.25
                s0 = max(0.0, q * long + (0.125 if k % 2 else 0.0))
                s1 = min((w if w >= h else h) * CELL, (q + 1) * long + (0.125 if k % 2 else 0.0))
                if s1 - s0 < 0.05:
                    continue
                t = (k + 0.5) * CELL * (h if w >= h else w) / rows
                at = (i * CELL + (s0 + s1) / 2, -j * CELL - t) if w >= h else (i * CELL + t, -j * CELL - (s0 + s1) / 2)
                size = (s1 - s0 - 0.012, CELL / 4 - 0.012) if w >= h else (CELL / 4 - 0.012, s1 - s0 - 0.012)
                made.append(block((*size, 0.10), (*at, middle.z - rng.uniform(0, 0.006)), hue(rng, SETT, 0.7, 1.25), rng.randrange(1 << 30), r=0.014,
                                  rough=0.006, chip=0.012, step=0.05))
    else:
        o = block((wide, high, 0.10), middle, hue(rng, BASALT, 0.82, 1.18), seed, r=0.020, rough=0.009, chip=0.018, step=0.04,
                  rot=(rng.uniform(-0.010, 0.010), rng.uniform(-0.010, 0.010), 0), crack=0.7 if rng.random() < 0.25 else 0.0)
        _wandering(o, middle)
        made = [o]
    return made


def casting_flag(i, j, w, h, seed):
    """Fireclay: large, pale and quiet."""
    rng = random.Random(seed)
    middle = Vector(((i + w / 2) * CELL, -(j + h / 2) * CELL, -0.05 - rng.uniform(0, 0.004)))
    color = hue(rng, FIRECLAY, 0.72, 0.84)
    return [dress(block((w * CELL - 0.010, h * CELL - 0.010, 0.10), middle, color, seed, r=0.012, rough=0.005, chip=0.010, step=0.05), QUIET, color, seed)]


def _slabs():
    """The hall's patch: slabs of two cells by two and by four, and along its first row and column of
    cells the cold runnels, which make squares of five tiles of the whole hall."""
    rng = random.Random(77)
    n = PATCH * 2
    stones = []
    for row in range(1, n, 3):
        i = 1
        while i < n:
            w = min(n - i, rng.choice((2, 3, 3, 4)))
            if n - i - w == 1:
                w += 1
            stones.append((i, row, w, 3, rng.randrange(1 << 30)))
            i += w
    return stones


def runnels():
    """Gutters of old bronze let into the floor, one each way, cold for years and dull."""
    made = []
    half = PATCH / 2
    dull, deep = tuple(c * 0.50 for c in BRONZE), tuple(c * 0.24 for c in BRONZE)
    for along in "xy":
        for lane, wide, color, high in ((0.25, 0.12, deep, -0.018), (0.175, 0.045, dull, 0.0), (0.325, 0.045, dull, 0.0)):
            for k in range(PATCH):
                size = (0.992, wide, 0.05) if along == "x" else (wide, 0.992, 0.05)
                at = (k + 0.5, -lane, high - 0.025) if along == "x" else (lane, -k - 0.5, high - 0.0255)
                made.append(dress(block(size, at, color, 400 + k, r=0.008, rough=0.004, chip=0.004, step=0.08), CASTINGS, color, 400 + k))
        for lane in (0.075, 0.425):  # a narrow course of fireclay on either side takes up the rest of the cells
            for k in range(PATCH * 2 // 3 + 1):
                long = PATCH / (PATCH * 2 // 3 + 1)
                size = (long - 0.008, 0.145, 0.09) if along == "x" else (0.145, long - 0.008, 0.09)
                at = ((k + 0.5) * long, -lane, -0.048) if along == "x" else (lane, -(k + 0.5) * long, -0.0485)
                color = hue(random.Random(k), FIRECLAY, 0.56, 0.64)
                made.append(dress(block(size, at, color, 410 + k, r=0.008, rough=0.003, chip=0.006, step=0.07), QUIET, color, 410 + k))
    middle = tuple(c * 0.55 for c in BRONZE)
    made.append(dress(block((0.28, 0.28, 0.06), (0.25, -0.25, -0.026), middle, 420, r=0.012, rough=0.004, chip=0.004), CASTINGS, middle, 420))
    made.append(studs([Vector((0.25 + 0.10 * math.cos(a), -0.25 + 0.10 * math.sin(a), 0.004)) for a in (k * math.pi / 3 for k in range(6))], 0.015,
                      dull, CASTINGS, 0.6))
    return made


def laid(stones, make, u, v, extra=None):
    """Tile (u, v) of a patch with what lies around it; pack.py cuts out the diamond."""
    n = PATCH * 2
    box((3, 3, 0.06), (0, 0, -0.075), (0.045, 0.040, 0.040))
    cx, cy = u + 0.5, v + 0.5
    for i, j, w, h, seed in stones:
        for a in (i - n, i, i + n):
            for b in (j - n, j, j + n):
                if a * CELL > cx + 1 or (a + w) * CELL < cx - 1 or b * CELL > cy + 1 or (b + h) * CELL < cy - 1:
                    continue
                for o in make(i, j, w, h, seed):
                    o.location += Vector(((a - i) * CELL - cx, cy - (b - j) * CELL, 0))
    if extra:
        for p in (-PATCH, 0, PATCH):
            for q in (-PATCH, 0, PATCH):
                if -PATCH - 1 < p - cx < 1 and -PATCH - 1 < q - cy < 1:
                    for o in extra():
                        o.location += Vector((p - cx, cy - q, 0))
    cold()


def dressed_in(courses, stone, post, build):
    """The crypt's masonry (stonework.py) in other courses and colours."""
    global COURSES, STONE, DRESSED
    was = COURSES, STONE, DRESSED
    COURSES, STONE, DRESSED = courses, stone, post
    try:
        build()
    finally:
        COURSES, STONE, DRESSED = was
    cold()


def iron_coping(from_):
    """The top course is of cast iron."""
    rng = random.Random(6)
    for o in objs:
        if o.data and o.name.startswith("block") and o.location.z > from_:
            color = hue(rng, COPING, 0.85, 1.25)
            dress(o, IRONWORK, color, 3)


def tie(along, top=0.90, color=COPING):
    """An iron post against the brick that keeps a hot wall from bulging, with its bolts."""
    made = []
    for s0, s1, t1 in ((-0.055, 0.055, 0.128), (-0.022, 0.022, 0.160)):
        o = run_box(along, s0, s1, 0.06, t1, 0.0, top, color, 31, r=0.008, rough=0.003, chip=0.004)
        made.append(dress(o, IRONWORK, color, 31))
    root = facing(along)
    heads = studs([(Vector((x, -0.130, z)), Vector((0, -1, 0))) for x in (-0.039, 0.039) for z in (0.09, 0.30, 0.51, 0.72)], 0.014,
                  tuple(c * 1.6 for c in color), IRONWORK)
    heads.parent = root


def foundry_wall(along, phase, look):
    dressed_in(BRICKS, SOOTY, SOOTY_POST, lambda: wall_run(along, phase, look))
    iron_coping(BRICKS[-1])
    if phase % 4 == 2:
        tie(along)


def casting_wall(along, phase, look):
    dressed_in(BLOCKS, CLAY_WALL, CLAY_POST, lambda: wall_run(along, phase, look))
    iron_coping(BLOCKS[-1])


def masonry(courses, stone, post, wall):
    """The names and builders of everything a wall is made of, as the crypt has them."""
    plain = lambda build: lambda: (dressed_in(courses, stone, post, build), iron_coping(courses[-1]))
    jobs = [(f"wall{a}{p}{look}", lambda a=a, p=p, k=k: wall(a, p, k)) for a in "xy" for p in range(PHASES) for k, look in enumerate("ab")]
    jobs += [(f"wall{m}", plain(lambda m=m: wall_joint(m))) for m in range(1, 16) if m not in (3, 12)]
    jobs += [(f"jamb{a}{k}", plain(lambda a=a, side=side: jamb(a, side))) for a in "xy" for k, side in enumerate((1, -1))]
    return jobs


# ---------------------------------------------------------------- slag on the floor
def slag_cell(u, v):
    """A cell (half a tile) of slag, level with the floor. Cell (u, v) of a patch of four by four."""
    half = CELL / 2 + OVERLAP * 0.6
    bm = bmesh.new()
    bm.faces.new([bm.verts.new(p) for p in ((-half, -half, 0), (half, -half, 0), (half, half, 0), (-half, half, 0))])
    o = _finish(bm, "slag", SLAG, (0, 0, 0), (0, 0, 0), None, False)
    o["off"] = [(u + 0.5) * CELL, -(v + 0.5) * CELL, 0.0]


def slag_light(along, side):
    """Unseen slag on one side of a kerb, which lights its inner face."""
    size, at = ((1.5, 0.75, 0.01), (0, -side * 0.40, -0.01)) if along == "x" else ((0.75, 1.5, 0.01), (side * 0.40, 0, -0.01))
    o = box(size, at, (1.0, 0.42, 0.05), emit=2.2)
    o.visible_camera = False


def slag_kerb(along, side, look):
    """What lies between a cell of slag and the floor beside it: basalt with a lip of iron, half a tile
    long. The slag is on the side of growing t (1) or shrinking t (-1)."""
    rng = random.Random(50 + look + (7 if along == "x" else 0))
    slag_light(along, side)
    split = (-0.25, rng.uniform(-0.06, 0.06), 0.25)
    for s0, s1 in zip(split, split[1:]):
        run_box(along, s0 - 0.004, s1 + 0.004, -0.052, 0.052, -0.05, 0.072 + rng.uniform(-0.006, 0.006), hue(rng, BASALT, 0.72, 1.05), rng.randrange(1 << 30),
                r=0.016, chip=0.016, crack=float(rng.random() < 0.3))
    t = side * 0.045
    lip = run_box(along, -0.255, 0.255, t - 0.018, t + 0.018, -0.05, 0.088, FORGED, 9 + look, gap=0.0, r=0.006, rough=0.004, chip=0.008)
    dress(lip, IRONWORK, FORGED, 9 + look)
    # Where it has slopped over and gone cold.
    if look:
        x = rng.uniform(-0.10, 0.10)
        at = (x, -side * 0.01, 0.076) if along == "x" else (side * 0.01, -x, 0.076)
        orb(0.050, at, (0.028, 0.024, 0.028), COKE, (1.4, 1.2, 0.5), 4, 0.02)
    cold()


def slag_post():
    """The stone over the corners of kerbs."""
    rng = random.Random(8)
    block((0.135, 0.135, 0.16), (0, 0, 0.030), hue(rng, BASALT, 0.85, 0.95), 15, r=0.018, chip=0.014)
    plate((0.100, 0.100, 0.02), (0, 0, 0.114), FORGED, 16)
    studs([Vector((0, 0, 0.124))], 0.022, tuple(c * 1.5 for c in FORGED), IRONWORK, 0.6)
    cold()


def slag_bridge(along):
    """An iron plate to walk on over a runnel one cell wide: a tile long, a tile wide."""
    root = facing(along)
    for k in range(4):
        made = plate((0.235, 0.80, 0.035), (-0.375 + 0.25 * k, 0, 0.062), hue(random.Random(k), PLATE, 1.1, 1.5), 60 + k, rivets=0.19, parent=root)
    for y in (-0.36, 0.36):
        plate((1.0, 0.055, 0.07), (0, y, 0.040), FORGED, 65, parent=root)
    for y in (-0.15, 0.0, 0.15):
        plate((0.96, 0.020, 0.014), (0, y, 0.084), tuple(c * 1.3 for c in PLATE), 66, parent=root)


def slag_vent(up):
    """An iron drain of one tile over the melt; sprung, it throws slag up."""
    rng = random.Random(23)
    box((0.94, 0.94, 0.02), (0, 0, -0.030), (0.012, 0.009, 0.008))
    glow = cone(0.36, 0.36, 0.005, (0, 0, -0.018), MOLTEN, seg=32)
    melt(glow, 3, 0.0 if up else 0.34)
    for k in range(4):
        a = k * math.pi / 2
        plate((0.94, 0.12, 0.05), (math.sin(a) * 0.41, math.cos(a) * 0.41, 0.0), PLATE, 70 + k, rivets=0.20, rot=(0, 0, -a))
    for k in range(12):  # a wheel of bars
        a = k * math.pi / 6
        b = Vector((math.cos(a), math.sin(a), 0))
        dress(rod(b * 0.13, b * 0.40, 0.022, FORGED, seg=6), IRONWORK, FORGED, k)
    for r in (0.13, 0.26, 0.385):
        dress(ring((0, 0, 0.004), r, 0.021, FORGED, rot=(0, 0, 0)), IRONWORK, FORGED)
    for _ in range(9):  # old splashes, cold
        a, d = rng.uniform(0, 6.3), rng.uniform(0.36, 0.46)
        orb(rng.uniform(0.022, 0.042), (d * math.cos(a), d * math.sin(a), 0.022), (0.030, 0.026, 0.030), COKE, (1.3, 1.1, 0.5), rng.randrange(99), 0.02)
    if not up:
        return
    for k in range(13):  # tongues that bend outwards, thick below and thin above
        a, d = k * 2.39996, 0.23 * math.sqrt((k + 0.5) / 13)
        foot = Vector((d * math.cos(a), d * math.sin(a), 0.0))
        high = 0.66 - 1.35 * d + rng.uniform(-0.05, 0.06)
        out = Vector((math.cos(a), math.sin(a), 0))
        line = curve([foot, foot + out * 0.03 + Vector((0, 0, high * 0.6)), foot + out * (0.08 + d * 0.5) + Vector((0, 0, high))], 9)
        melt(pipe(line, lambda t, k=k: 0.056 * (1 - t) ** 0.6 * (1 + 0.20 * math.sin(t * 17 + k)) + 0.006, MOLTEN, MELT, seg=9), k, 0.10 * (k % 3))
        drop(line[-1] + out * 0.02 + Vector((0, 0, 0.03)), rng.uniform(0.018, 0.034), k)
    for k in range(24):
        a, d = rng.uniform(0, 6.3), rng.uniform(0.15, 0.50)
        drop((d * math.cos(a), d * math.sin(a), rng.uniform(0.10, 0.62) * (1.1 - d)), rng.uniform(0.012, 0.030), k + 40, (1, 1, 1.3), 0.12 * (k % 2))


# ---------------------------------------------------------------- what gives light
def crucible(r, high, z, parent=None, hot=True, seed=1, color=(0.070, 0.064, 0.072)):
    """A pot of graphite with a lip, and what is in it. Its middle is the place of the ground."""
    pot = loft([(z, 0, 0, r * 0.62, r * 0.62), (z + high * 0.12, 0, 0, r * 0.80, r * 0.80), (z + high * 0.55, 0, 0, r * 0.98, r * 0.98),
                (z + high * 0.92, 0, 0, r, r), (z + high, 0, 0, r * 1.05, r * 1.05), (z + high, 0, 0, r * 0.88, r * 0.88),
                (z + high * 0.88, 0, 0, r * 0.84, r * 0.84)], color, IRONWORK, seg=28, seed=seed, sub=0)
    top = cone(r * 0.87, r * 0.87, 0.006, (0, 0, z + high * 0.90), MOLTEN, seg=32)
    melt(top, seed, 0.0 if hot else 0.62)
    for o in (pot, top):
        o.parent = parent
    return pot, top


def ladle():
    """The light of the Foundry: a casting ladle full of melt, hung between two iron trestles."""
    ground()
    root = empty()
    root.rotation_euler = (0, 0, math.radians(-12))
    for k in (-1, 1):
        for y in (-0.15, 0.15):
            dress(rod((k * 0.285, y, 0), (k * 0.235, 0, 0.56), 0.024, FORGED, seg=6, parent=root), IRONWORK, FORGED)
        dress(rod((k * 0.277, -0.11, 0.15), (k * 0.277, 0.11, 0.15), 0.016, FORGED, seg=6, parent=root), IRONWORK, FORGED)
        plate((0.075, 0.38, 0.035), (k * 0.285, 0, 0.018), FORGED, 20 + k, parent=root)
        dress(ring((k * 0.235, 0, 0.575), 0.040, 0.016, FORGED, rot=(0, math.pi / 2, 0), parent=root), IRONWORK, FORGED)
        dress(rod((k * 0.19, 0, 0.575), (k * 0.285, 0, 0.575), 0.025, RUSTY, parent=root), IRONWORK, RUSTY)
    crucible(0.195, 0.34, 0.34, root, seed=2)
    for z in (0.44, 0.575):
        dress(ring((0, 0, z), 0.193 if z > 0.5 else 0.184, 0.017, RUSTY, rot=(0, 0, 0), parent=root), IRONWORK, RUSTY)
    # A tongue of melt over the lip, gone slow, and a hand wheel to tip it.
    line = curve([(0.05, -0.155, 0.645), (0.055, -0.205, 0.668), (0.06, -0.222, 0.60), (0.062, -0.215, 0.49)], 10)
    o = melt(pipe(line, lambda t: 0.032 - 0.010 * t, MOLTEN, MELT, seg=9), 5, 0.04)
    o.parent = root
    o = drop((0.062, -0.215, 0.475), 0.030, 6, (1, 1, 1.35))
    o.parent = root
    wheel = empty((0.33, 0, 0.575), root)
    wheel.rotation_euler = (0, math.pi / 2, 0)
    dress(ring((0, 0, 0), 0.085, 0.012, FORGED, rot=(0, 0, 0), parent=wheel), IRONWORK, FORGED)
    for k in range(3):
        a = k * math.pi / 3
        dress(rod((-0.08 * math.cos(a), -0.08 * math.sin(a), 0), (0.08 * math.cos(a), 0.08 * math.sin(a), 0), 0.009, FORGED, parent=wheel, seg=6), IRONWORK, FORGED)


def casting_font(lit):
    """The Casting Hall's lights, in the places of the King's braziers: a crucible in an iron cradle on a
    six-sided block of fireclay."""
    ground()
    for r1, r2, high, z in ((0.24, 0.20, 0.10, 0), (0.155, 0.135, 0.24, 0.10), (0.20, 0.22, 0.07, 0.34)):
        o = cone(r1, r2, high, (0, 0, z), CLAY_POST, seg=6)
        dress(o, STONE_MAT, tuple(c * 1.15 for c in CLAY_POST), 3)
        o["moss"], o["crack"] = -1.0, 0.0
    dress(ring((0, 0, 0.105), 0.165, 0.020, BRONZE, rot=(0, 0, 0)), CASTINGS, BRONZE)
    crucible(0.215, 0.27, 0.40, hot=lit, seed=7)
    for k in range(6):
        a = k * math.pi / 3 + math.pi / 6
        c, s = math.cos(a), math.sin(a)
        line = curve([(0.205 * c, 0.205 * s, 0.39), (0.255 * c, 0.255 * s, 0.50), (0.262 * c, 0.262 * s, 0.68), (0.30 * c, 0.30 * s, 0.76)], 8)
        pipe(line, lambda t: 0.022 - 0.012 * t, BRONZE, CASTINGS)
    dress(ring((0, 0, 0.53), 0.238, 0.020, BRONZE, rot=(0, 0, 0)), CASTINGS, BRONZE)
    if lit:
        rng = random.Random(12)
        for k in range(9):  # it seethes
            a, d = k * 2.39996, 0.14 * math.sqrt((k + 0.5) / 9)
            high = 0.17 * (1 - d / 0.17) + rng.uniform(0.04, 0.10)
            at = Vector((d * math.cos(a), d * math.sin(a), 0.645))
            melt(pipe(curve([at, at * 1.0 + Vector((0.01, 0, high * 0.6)), at + Vector((0, 0.01, high))], 6), lambda t: 0.040 * (1 - t) ** 0.7 + 0.005, MOLTEN, MELT), k)
    else:
        for k in range(7):
            a, d = k * 2.39996, 0.13 * math.sqrt((k + 0.5) / 7)
            orb(0.050, (d * math.cos(a), d * math.sin(a), 0.645), (0.035, 0.030, 0.034), COKE, (1.3, 1.2, 0.5), k, 0.03)


# ---------------------------------------------------------------- what stands about
def cupola():
    """A shaft furnace in place of a pillar: brick in iron hoops, its tap hole towards the eye."""
    ground()
    rng = random.Random(3)
    block((0.50, 0.50, 0.11), (0, 0, 0.055), hue(rng, BASALT), 2, r=0.02)
    z, rows, n = 0.11, 11, 13
    for row in range(rows):
        high = 0.098
        r = 0.215 if row < 7 else 0.215 - 0.018 * (row - 6)
        cone(r - 0.03, r - 0.03, high, (0, 0, z), (0.02, 0.015, 0.014), seg=24)
        for k in range(n):
            a = 2 * math.pi * (k + 0.5 * (row % 2)) / n
            if row in (1, 2) and abs((a + math.pi / 4 + math.pi) % (2 * math.pi) - math.pi) < 0.32:
                continue
            block((2 * math.pi * r / n - 0.010, 0.075, high - 0.010), ((r - 0.03) * math.cos(a), (r - 0.03) * math.sin(a), z + high / 2), hue(rng, SOOTY, 0.75, 1.35),
                  rng.randrange(1 << 30), r=0.012, rough=0.005, chip=0.012, step=0.05, rot=(0, 0, a + math.pi / 2))
        z += high
    for high, r in ((0.335, 0.224), (0.62, 0.224), (0.845, 0.215), (1.13, 0.150)):
        dress(ring((0, 0, high), r, 0.020, FORGED, rot=(0, 0, 0)), IRONWORK, FORGED)
    # The fire is seen in its mouth above, as a glow.
    loft([(z - 0.01, 0, 0, 0.17, 0.17), (z + 0.05, 0, 0, 0.20, 0.20), (z + 0.05, 0, 0, 0.145, 0.145), (z - 0.01, 0, 0, 0.13, 0.13)], FORGED, IRONWORK, sub=0)
    melt(cone(0.142, 0.142, 0.005, (0, 0, z + 0.022), MOLTEN, seg=24), 4, 0.05)
    for k in range(7):
        a, d = k * 2.39996, 0.10 * math.sqrt((k + 0.5) / 7)
        orb(0.042, (d * math.cos(a), d * math.sin(a), z + 0.035), (0.040, 0.030, 0.030), COKE, (1, 1, 0.7), k, 0.03)
    # Tap hole and spout.
    front = empty()
    front.rotation_euler = (0, 0, math.pi / 4)  # its -Y looks at the eye
    hole = drop((0, -0.165, 0.275), 0.085, 8, (1, 0.5, 1.05))
    hole.parent = front
    for k in range(7):
        a = math.pi * k / 6
        block((0.050, 0.07, 0.045), (0.098 * math.cos(a), -0.205, 0.275 + 0.098 * math.sin(a)), hue(rng, SETT, 1.0, 1.4), 80 + k, r=0.008, parent=front,
              rot=(0, -a + math.pi / 2, 0))
    plate((0.15, 0.16, 0.03), (0, -0.285, 0.165), FORGED, 90, parent=front, rot=(0.20, 0, 0))
    for x in (-0.07, 0.07):
        plate((0.022, 0.17, 0.065), (x, -0.285, 0.190), FORGED, 91, parent=front, rot=(0.20, 0, 0))
    o = melt(pipe(curve([(0, -0.19, 0.235), (0, -0.27, 0.205), (0, -0.365, 0.180), (0, -0.385, 0.09), (0, -0.385, 0.0)], 14), lambda t: 0.036 - 0.014 * t, MOLTEN, MELT, seg=9), 9)
    o.parent = front
    o = drop((0, -0.385, 0.0), 0.085, 10, (1.2, 0.9, 0.22), 0.05)
    o.parent = front
    cold()


def pigs():
    """Pigs of iron, stacked crosswise."""
    ground()
    rng = random.Random(14)
    for layer in range(4):
        for k in range(4 - (layer == 3) * 2):
            at = -0.165 + 0.11 * k + rng.uniform(-0.008, 0.008) + (0.05 if layer == 3 else 0)
            turn = rng.uniform(-0.05, 0.05) + (0 if layer % 2 else math.pi / 2)
            loc = (rng.uniform(-0.02, 0.02), at) if layer % 2 else (at, rng.uniform(-0.02, 0.02))
            color = hue(rng, (0.105, 0.098, 0.105), 0.75, 1.35)
            o = loft([(-0.225, 0, 0, 0.045, 0.030), (-0.215, 0, 0, 0.052, 0.036), (0.215, 0, 0, 0.052, 0.036), (0.225, 0, 0, 0.045, 0.030)], color, CASTINGS, axis="x", seg=12,
                     pw=3.2, seed=layer * 7 + k, sub=0)
            o.location = (*loc, 0.040 + 0.076 * layer)
            o.rotation_euler = (0, 0, turn)


def coke_heap():
    """Coke with a shovel stuck in it."""
    ground()
    rng = random.Random(5)
    for k in range(120):
        a, d = k * 2.39996, 0.33 * math.sqrt((k + 0.5) / 120)
        high = 0.30 * (1 - (d / 0.34) ** 1.5)
        s = rng.uniform(0.045, 0.080)
        block((s, s * rng.uniform(0.8, 1.2), s * 0.85), (d * math.cos(a), d * math.sin(a), high * rng.uniform(0.80, 1.0) + 0.02), hue(rng, (0.050, 0.046, 0.054), 0.6, 1.5), k, r=0.014,
              rough=0.014, chip=0.016, step=0.03, material=COKE, rot=(rng.uniform(0, 3), rng.uniform(0, 3), rng.uniform(0, 3)))
    cone(0.30, 0.02, 0.27, (0, 0, 0), (0.016, 0.014, 0.016), seg=24)
    a, b = Vector((0.03, -0.07, 0.24)), Vector((0.20, 0.10, 0.76))
    dress(rod(a, b, 0.019, WOOD, seg=8), WOOD_MAT, (0.15, 0.090, 0.050))
    dress(rod(b + Vector((-0.05, 0.05, 0.0)), b + Vector((0.05, -0.05, 0.0)), 0.019, WOOD), WOOD_MAT, (0.15, 0.090, 0.050))
    plate((0.15, 0.022, 0.20), a.lerp(b, -0.10), FORGED, 4, rot=(-0.33, 0.30, 0.75))


def lamp_rack():
    """Lamps of the town that were never fetched: castings on two shelves, without a light."""
    ground()
    for x in (-0.27, 0.27):
        for y in (-0.10, 0.10):
            dress(rod((x, y, 0), (x, y, 0.84), 0.016, FORGED, seg=6), IRONWORK, FORGED)
        dress(rod((x, -0.10, 0.84), (x, 0.10, 0.84), 0.016, FORGED, seg=6), IRONWORK, FORGED)
    for z in (0.11, 0.475):
        plate((0.60, 0.25, 0.022), (0, 0, z), tuple(c * 1.3 for c in PLATE), 7 + int(z * 10), rivets=0.18)
    dress(rod((-0.27, 0.10, 0.12), (0.27, 0.10, 0.47), 0.010, FORGED, seg=6), IRONWORK, FORGED)
    dull = (0.030, 0.028, 0.034)
    for k, (x, y, z, r) in enumerate(((-0.17, 0.0, 0.15, 0.082), (0.02, -0.01, 0.15, 0.082), (0.20, 0.02, 0.15, 0.070), (-0.18, 0.01, 0.515, 0.082), (0.01, 0.0, 0.515, 0.070))):
        color = hue(random.Random(k + 3), BRONZE, 0.50, 0.95)
        for o in lantern_cage((x, y, z + 2.38 * r), r, color, CASTINGS, dull, 0.0):
            pass
    o = empty((0.19, -0.01, 0.545))  # one that fell over
    o.rotation_euler = (math.pi / 2, 0, 0.5)
    for part in lantern_cage((0, 0, 0.10), 0.062, hue(random.Random(9), BRONZE, 0.6, 0.8), CASTINGS, dull, 0.0):
        part.parent = o


def anvil():
    ground()
    rng = random.Random(2)
    for k in range(9):  # a stump in a hoop
        a = k * 2 * math.pi / 9
        block((0.125, 0.07, 0.29), (0.145 * math.cos(a), 0.145 * math.sin(a), 0.145), hue(rng, OLD_TIMBER, 0.75, 1.3), k, r=0.015, material=WOOD_MAT, rot=(0, 0, a + math.pi / 2))
    dress(cone(0.15, 0.15, 0.285, (0, 0, 0), OLD_TIMBER, seg=20), WOOD_MAT, OLD_TIMBER)
    for z in (0.07, 0.22):
        dress(ring((0, 0, z), 0.182, 0.014, FORGED, rot=(0, 0, 0)), IRONWORK, FORGED)
    steel = (0.120, 0.124, 0.145)
    top = empty((0, 0, 0.285))
    top.rotation_euler = (0, 0, 0.55)
    made = [slab((0.24, 0.15, 0.055), (0, 0, 0.028), steel, CASTINGS, 3, r=0.02), slab((0.15, 0.085, 0.10), (0, 0, 0.09), steel, CASTINGS, 4, r=0.02),
            slab((0.33, 0.130, 0.080), (0.03, 0, 0.170), steel, CASTINGS, 5, r=0.014),
            loft([(-0.125, 0, 0.170, 0.060, 0.038), (-0.20, 0, 0.178, 0.045, 0.028), (-0.29, 0, 0.192, 0.010, 0.008)], steel, CASTINGS, axis="x", seg=14)]
    # A hammer across it, and a bar that is still warm at one end.
    made += [slab((0.055, 0.12, 0.050), (0.12, 0.01, 0.238), (0.085, 0.085, 0.10), CASTINGS, 6, r=0.010),
             dress(rod((0.12, 0.05, 0.238), (0.10, -0.28, 0.232), 0.013, WOOD, seg=8), WOOD_MAT, (0.20, 0.115, 0.060)),
             dress(rod((-0.02, 0.19, 0.222), (-0.025, -0.02, 0.222), 0.013, steel, seg=6), CASTINGS, steel),
             melt(rod((-0.025, -0.02, 0.222), (-0.027, -0.14, 0.222), 0.014, MOLTEN, seg=6), 5, 0.06)]
    for o in made:
        o.parent = top


OLD_TIMBER = (0.120, 0.075, 0.045)


def mould_boxes():
    """Moulding boxes of iron and sand, stacked; the top one is open and shows half a lamp."""
    ground()
    rng = random.Random(11)
    z = 0
    for k, (w, d, h, turn) in enumerate(((0.50, 0.40, 0.17, 0.04), (0.46, 0.38, 0.15, -0.10), (0.44, 0.36, 0.13, 0.14))):
        root = empty((0, 0, z))
        root.rotation_euler = (0, 0, turn)
        color = hue(rng, RUSTY, 0.65, 1.0)
        for y in (-d / 2, d / 2):
            plate((w, 0.026, h), (0, y, h / 2), color, k, parent=root)
        for x in (-w / 2, w / 2):
            plate((0.026, d, h), (x, 0, h / 2), color, k + 9, parent=root)
            dress(ring((x * 1.13, 0, h * 0.5), 0.042, 0.011, FORGED, rot=(math.pi / 2, 0, 0), parent=root), IRONWORK, FORGED)
        for x in (-0.14, 0.0, 0.14):
            plate((0.022, 0.036, h * 0.94), (x, -d / 2 - 0.012, h / 2), color, k + 20, parent=root)
        o = slab((w - 0.03, d - 0.03, h - 0.012), (0, 0, h / 2 - 0.006), (0.155, 0.118, 0.085), SAND, k, r=0.01)
        o.parent = root
        z += h + 0.004
    # The print: a lamp on its side, in shade.
    dark = (0.055, 0.040, 0.030)
    for size, at in (((0.13, 0.13, 0.004), (0.0, 0)), ((0.05, 0.19, 0.004), (-0.08, 0)), ((0.05, 0.15, 0.004), (0.085, 0)), ((0.06, 0.03, 0.004), (0.135, 0)), ((0.07, 0.035, 0.004), (-0.135, 0))):
        o = slab(size, (*at, 0.121), dark, SAND, 3, r=0.002, chip=0.0)
        o.parent = root


def casting_bed():
    """Three cells by two of moulding sand in an iron frame, with the prints of six lamps and a gutter
    between them: two are filled and still hot. Lies on the floor."""
    rng = random.Random(4)
    o = slab((1.42, 0.92, 0.035), (0, 0, 0.0), (0.150, 0.115, 0.085), SAND, 2, r=0.012, chip=0.006)
    for y in (-0.47, 0.47):
        plate((1.50, 0.050, 0.065), (0, y, 0.012), FORGED, 5)
    for x in (-0.725, 0.725):
        plate((0.050, 0.90, 0.065), (x, 0, 0.012), FORGED, 6)
    dark, cooled = (0.045, 0.034, 0.028), (0.115, 0.090, 0.070)
    slab((1.24, 0.055, 0.004), (0, 0, 0.018), dark, SAND, 3, r=0.002, chip=0.0)
    for k, x in enumerate((-0.44, 0.0, 0.44)):
        for side in (-1, 1):
            hot = (k, side) in ((0, -1), (1, 1))
            for w, y0, y1 in ((0.035, 0.02, 0.10), (0.17, 0.10, 0.15), (0.13, 0.15, 0.30), (0.19, 0.30, 0.345), (0.05, 0.345, 0.39)):
                o = box((w, y1 - y0 + 0.004, 0.006), (x, side * (y0 + y1) / 2, 0.019), dark, bevel=0.002)
                if hot:
                    melt(o, 3 + k, 0.10)
                else:
                    dress(o, CASTINGS if (k + side) % 2 else SAND, cooled if (k + side) % 2 else dark, k)
    for x0, x1, cooler in ((-0.62, -0.40, 0.02), (-0.40, 0.03, 0.10)):
        melt(box((x1 - x0, 0.038, 0.006), ((x0 + x1) / 2, 0, 0.0215), MOLTEN), 8, cooler)
    for _ in range(14):
        orb(rng.uniform(0.010, 0.022), (rng.uniform(-0.66, 0.66), rng.choice((-1, 1)) * rng.uniform(0.40, 0.44), 0.02), (0.05, 0.045, 0.05), COKE, seed=rng.randrange(99))


def dead_slag(seed):
    """Where slag was spilt once: black glass, flat on the floor."""
    rng, first = random.Random(seed), len(objs)
    for k in range(11):
        a, d = k * 2.39996 + seed, 0.21 * math.sqrt((k + 0.3) / 11)
        orb(rng.uniform(0.05, 0.10) * (1.25 - 2 * d), (d * math.cos(a) * 1.3, d * math.sin(a), 0.0), hue(rng, (0.034, 0.032, 0.042), 0.7, 1.4), COKE, (1.5, 1.2, 0.24), k, 0.03)
    above(objs[first:])


def above(made):
    """Cuts off what is under the floor (landmarks.py)."""
    bpy.context.view_layer.update()
    graph = bpy.context.evaluated_depsgraph_get()
    for o in made:
        bm = bmesh.new()
        bm.from_mesh(o.evaluated_get(graph).to_mesh())
        bmesh.ops.bisect_plane(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:], plane_co=o.matrix_world.inverted() @ Vector((0, 0, 0.001)),
                               plane_no=o.matrix_world.to_3x3().transposed() @ Vector((0, 0, 1)), clear_inner=True)
        o.modifiers.clear()
        bm.to_mesh(o.data)
        bm.free()


# ---------------------------------------------------------------- what hangs on the walls
def tools(along):
    """Tongs, a rake and a hook on a rail."""
    root = facing(along)
    iron = tuple(c * 1.25 for c in FORGED)
    made = [rod((-0.20, -0.135, 0.76), (0.20, -0.135, 0.76), 0.012, iron, seg=6)]
    for x in (-0.18, 0.18):
        made.append(rod((x, -0.09, 0.76), (x, -0.14, 0.76), 0.015, iron, seg=6))
    for k in (-1, 1):  # tongs
        made.append(pipe(curve([(-0.11 + k * 0.022, -0.155, 0.75), (-0.11 + k * 0.010, -0.155, 0.52), (-0.11 - k * 0.028, -0.155, 0.40), (-0.11 - k * 0.006, -0.155, 0.31)], 12), 0.0105, iron, IRONWORK))
    made += [rod((0.02, -0.15, 0.78), (0.02, -0.15, 0.24), 0.011, iron, seg=6), slab((0.13, 0.022, 0.050), (0.02, -0.152, 0.245), iron, IRONWORK, 2, r=0.006),
             pipe(curve([(0.13, -0.15, 0.78), (0.13, -0.15, 0.38), (0.13, -0.155, 0.31), (0.165, -0.155, 0.28), (0.19, -0.155, 0.32)], 16), 0.011, iron, IRONWORK)]
    for o in made:
        dress(o, IRONWORK, iron).parent = root


def hoist(along):
    """A pulley on an arm, its chain and a heavy hook."""
    root = facing(along)
    made = [dress(rod((0, -0.09, 0.84), (0, -0.25, 0.84), 0.022, FORGED, seg=6), IRONWORK, FORGED), dress(rod((0, -0.10, 0.66), (0, -0.22, 0.83), 0.014, FORGED, seg=6), IRONWORK, FORGED),
            dress(ring((0, -0.245, 0.765), 0.050, 0.020, RUSTY, rot=(0, math.pi / 2, 0)), IRONWORK, RUSTY),
            chain([(0, -0.293, 0.76), (0, -0.293, 0.44)], tuple(c * 1.5 for c in FORGED), IRONWORK, long=0.062, wide=0.044, wire=0.0095),
            chain([(0, -0.197, 0.76), (0.01, -0.197, 0.55)], tuple(c * 1.5 for c in FORGED), IRONWORK, long=0.062, wide=0.044, wire=0.0095),
            pipe(curve([(0, -0.293, 0.43), (0, -0.293, 0.385), (0.042, -0.293, 0.345), (0.02, -0.293, 0.295), (-0.035, -0.293, 0.31), (-0.04, -0.293, 0.35)], 22), lambda t: 0.019 - 0.010 * t, tuple(c * 1.3 for c in FORGED), IRONWORK)]
    for o in made:
        o.parent = root


def furnace_mouth(along):
    """The wall of the Casting Hall: a furnace two cells wide behind it, its arch of pale brick, the melt
    behind bars."""
    root = facing(along)
    rng = random.Random(21)
    back = box((0.40, 0.02, 0.36), (0, -0.112, 0.27), (0.02, 0.012, 0.010), parent=root)
    hot = []
    for z, wide, high in ((0.185, 0.36, 0.17), (0.30, 0.34, 0.10), (0.375, 0.26, 0.07)):
        hot.append(melt(box((wide, 0.012, high), (0, -0.122, z), MOLTEN), 3, 0.40 * (z - 0.12)))
    for o in hot:
        o.parent = root
    for k in range(9):
        a = math.pi * k / 8
        block((0.070, 0.085, 0.085), (0.235 * math.cos(a), -0.135, 0.26 + 0.205 * math.sin(a)), hue(rng, FIRECLAY, 0.70, 0.95), k, r=0.010, parent=root, rot=(0, -a + math.pi / 2, 0))
    for x in (-0.235, 0.235):
        for z in (0.055, 0.145, 0.220):
            block((0.085, 0.085, 0.080), (x, -0.135, z), hue(rng, FIRECLAY, 0.70, 0.95), int(z * 100), r=0.010, parent=root)
    plate((0.62, 0.17, 0.050), (0, -0.150, 0.078), FORGED, 3, parent=root)
    for x in (-0.13, -0.045, 0.045, 0.13):
        dress(rod((x, -0.165, 0.09), (x, -0.165, 0.43 - 1.6 * x * x), 0.013, FORGED, parent=root, seg=6), IRONWORK, FORGED)
    dress(rod((-0.19, -0.168, 0.25), (0.19, -0.168, 0.25), 0.013, FORGED, parent=root, seg=6), IRONWORK, FORGED)
    # Pipes that carry its heat on along the wall, with a flange at either end.
    for x0, x1 in ((-0.50, -0.30), (0.30, 0.50)):
        pipe([(x0, -0.150, 0.66), (x1, -0.150, 0.66)], 0.050, RUSTY, IRONWORK, seg=14).parent = root
    pipe(curve([(-0.30, -0.150, 0.66), (-0.20, -0.155, 0.66), (0.20, -0.155, 0.66), (0.30, -0.150, 0.66)], 12), 0.050, RUSTY, IRONWORK, seg=14).parent = root
    for x in (-0.46, -0.16, 0.16, 0.46):
        pipe([(x - 0.014, -0.152, 0.66), (x + 0.014, -0.152, 0.66)], 0.066, BRONZE, CASTINGS, seg=16).parent = root


JOBS = {
    "foundry": lambda: [(f"floor{u}{v}", lambda u=u, v=v: laid(_flags(), foundry_flag, u, v)) for u in range(PATCH) for v in range(PATCH)]
    + masonry(BRICKS, SOOTY, SOOTY_POST, foundry_wall)
    + [("pillar", cupola)]
    + [(f"slag{u}{v}", lambda u=u, v=v: slag_cell(u, v)) for u in range(4) for v in range(4)]
    + [(f"slagKerb{a}{k}{look}", lambda a=a, side=side, n=n: slag_kerb(a, side, n)) for a in "xy" for k, side in enumerate((1, -1)) for n, look in enumerate("ab")]
    + [("slagPost", slag_post), ("slagBridgex", lambda: slag_bridge("x")), ("slagBridgey", lambda: slag_bridge("y")),
       ("trapSlagArmed", lambda: slag_vent(False)), ("trapSlagUp", lambda: slag_vent(True)), ("lampFoundry", ladle), ("pigs", pigs), ("cokeHeap", coke_heap),
       ("lampRack", lamp_rack), ("anvil", anvil), ("mouldBoxes", mould_boxes), ("castingBed", casting_bed), ("deadSlag0", lambda: dead_slag(1)), ("deadSlag1", lambda: dead_slag(6))]
    + [(f"{name}{a}", lambda a=a, build=build: build(a)) for name, build in (("tools", tools), ("hoist", hoist)) for a in "xy"],
    "casting": lambda: [(f"floor{u}{v}", lambda u=u, v=v: laid(_slabs(), casting_flag, u, v, runnels)) for u in range(PATCH) for v in range(PATCH)]
    + masonry(BLOCKS, CLAY_WALL, CLAY_POST, casting_wall)
    + [("castFontUnlit", lambda: casting_font(False)), ("castFontLit", lambda: casting_font(True))]
    + [(f"furnaceMouth{a}", lambda a=a: furnace_mouth(a)) for a in "xy"],
}


def render_entry(entry, out, only):
    pictures(JOBS[entry["id"]](), out, only)
