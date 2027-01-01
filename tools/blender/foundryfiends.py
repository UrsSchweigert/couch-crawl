"""Five known fiends in the coat of the Old Foundry (docs/specs/foundry.md). Each keeps its joints, its
size and its way of moving, so that a player knows at once what it does; its body is made anew of what
lies about down there. They are the same types to the simulation, with a page of their own.

- Bramblet: a ball of gunmetal in barbed wire, nails for thorns, hot at their tips.
- Frostling: the ice imp has become its opposite: melt under black crust, with shards of slag glass.
- Bogbelly: a toad of scorched copper plates with a furnace for a belly, behind bars.
- Rime Spitter: an ash-grey vulture with singed feathers, a brass beak and glowing spurs.
- Snowroller: a brute of violet tempered steel under a ball of slag in iron hoops."""
include("icehouse.py")
include("mossworks.py")
include("molten.py")

GUNMETAL, GUNMETAL_DARK, WIRE, NAIL = (0.085, 0.105, 0.160), (0.045, 0.055, 0.090), (0.200, 0.095, 0.050), (0.200, 0.210, 0.250)
CRUST_BLACK, EMBER = (0.045, 0.036, 0.042), (0.90, 0.34, 0.035)
COPPER, COPPER_DARK = (0.300, 0.118, 0.050), (0.135, 0.052, 0.032)
ASH, SOOT, SCALD, BRASS = (0.300, 0.285, 0.290), (0.040, 0.036, 0.046), (0.250, 0.110, 0.085), (0.420, 0.255, 0.075)
TEMPERED, TEMPERED_DARK, SOOTY_BONE = (0.170, 0.065, 0.300), (0.075, 0.032, 0.150), (0.500, 0.390, 0.250)
HOT_EYES, COLD_EYES = (1.0, 0.62, 0.06), (0.08, 0.55, 1.0)


# ---------------------------------------------------------------- hot materials
def heated(material, how):
    """A painted material that also glows. `how` gives, for its nodes, how hot each place is (0 to 1)."""
    n = Nodes.__new__(Nodes)
    n.material, n.tree = material, material.node_tree
    n.out = n.tree.nodes["Principled BSDF"]
    n.at = n.vector("ADD", n.new("ShaderNodeTexCoord").outputs["Object"],
                    n.new("ShaderNodeAttribute", attribute_type="OBJECT", attribute_name="off").outputs["Vector"])
    hot = how(n)
    n.put(n.out.inputs["Emission Color"], _heat(n, n.ramp(hot, 0.0, 1.0, 0.42, 0.90)))
    n.put(n.out.inputs["Emission Strength"], n.ramp(hot, 0.06, 0.45, 0.0, 1.0))
    return material


def _seams(n):
    """Cracks in a crust, wider here and there; `cells` is how many there are to a length of 1."""
    wander = n.new("ShaderNodeTexNoise")
    n.put(wander.inputs["Vector"], n.at)
    wander.inputs["Scale"].default_value = 7
    plates = n.new("ShaderNodeTexVoronoi", feature="DISTANCE_TO_EDGE")
    n.put(plates.inputs["Vector"], n.vector("ADD", n.at, n.vector("SCALE", wander.outputs["Color"], 0.10)))
    n.put(plates.inputs["Scale"], n.prop("cells"))
    wide = n.math("MULTIPLY", n.prop("hot"), n.ramp(n.noise(3, 2), 0.35, 0.65, 0.35, 1.0))
    node = n.new("ShaderNodeMapRange", interpolation_type="SMOOTHSTEP")
    for key, x in (("Value", plates.outputs["Distance"]), ("From Min", n.math("MULTIPLY", wide, 0.03)), ("From Max", n.math("ADD", n.math("MULTIPLY", wide, 0.26), 0.014)),
                   ("To Min", 1.0), ("To Max", 0.0)):
        n.put(node.inputs[key], x)
    return node.outputs["Result"]


def _along(n):
    """Hotter towards the tip of a spike, whose own length is `long`."""
    at = n.new("ShaderNodeSeparateXYZ")
    n.put(at.inputs[0], n.new("ShaderNodeTexCoord").outputs["Object"])
    return n.ramp(n.math("DIVIDE", at.outputs[2], n.prop("long")), 0.30, 0.92, 0.0, 1.0)


def _singed(n):
    """Embers along the end of a feather."""
    edge = n.new("ShaderNodeAttribute", attribute_type="GEOMETRY", attribute_name="singed").outputs["Fac"]
    return n.ramp(n.math("ADD", edge, n.math("MULTIPLY", n.math("SUBTRACT", n.noise(22, 2), 0.5), 0.5)), 0.62, 1.05, 0.0, 0.75)


CRUST = heated(painted("crust", 14, None, 0.5, 1.4, 2.4, 0.3, 0.15, 0.55, RIM), _seams)
TIPPED = heated(painted("tipped", 26, None, 0.75, 1.3, 1.6, 0.5, 0.3, 0.4, RIM), _along)
SINGED = heated(painted("singed", 26, None, 0.70, 1.25, 1.4, 0.50, 0.0, 0.7, RIM), _singed)
GUN = painted("gun", 20, None, 0.5, 1.3, 2.1, 0.30, 0.35, 0.8, RIM)
COPPERY = painted("coppery", 16, None, 0.45, 1.35, 2.0, 0.32, 0.30, 0.75, RIM)


def crust(o, cells=5.0, hot=0.5, color=CRUST_BLACK, seed=1):
    dress(o, CRUST, color, seed)
    o["cells"], o["hot"] = float(cells), float(hot)
    return o


def hotspike(a, b, r, color=NAIL, seed=1, tip=0.004, seg=7):
    o = spike(a, b, r, color, TIPPED, seed, tip=tip, seg=seg)
    o["long"] = (Vector(b) - Vector(a)).length
    return o


def maw(parent, size, at):
    """Fire behind the teeth of a mudling's or a boulderback's jaw."""
    o = melt(slab(size, at, MOLTEN, DULL, 4, r=min(size) * 0.45, chip=0.0), 4, 0.16)
    put(parent, o)


def spat(n):
    """What the two that spit throw: drops of slag."""
    for k, o in enumerate(n["puff"].children):
        melt(o, k, 0.06 * (k % 3))


# ---------------------------------------------------------------- Bramblet
def hotbramblet(root):
    eyes_in(HOT_EYES)
    made = len(objs)
    n = mudling(root)
    b = n["body"]
    recolor(objs[made:], [(TEAL, GUNMETAL), (TEAL_DARK, GUNMETAL_DARK), (SLATE, None), ((0.30, 0.40, 0.04), None), ((0.55, 0.62, 0.08), None)])
    for o in objs[made:]:
        if o.data and o.data.materials[0] == GRIM:
            o.data.materials[0] = GUN
    core = next(o for o in objs[made:] if o.data and o.parent == b and o.name.startswith("ball"))
    crust(core, 3.6, 0.07, GUNMETAL, 2)
    maw(b, (0.27, 0.05, 0.060), (0, -0.322, 0.175))
    rng = random.Random(9)
    center = Vector((0, 0.03, 0.24))
    for way_, at in around_(rng, 54, 0.31, center):
        if way_.y < -0.45 and way_.z > -0.5:
            continue  # the face stays free
        out_ = (way_ + Vector([rng.gauss(0, 0.16) for _ in range(3)])).normalized()
        foot, tip = at - out_ * 0.02, at + out_ * rng.uniform(0.14, 0.21)
        put(b, hotspike(foot, tip, 0.030, jit(rng, NAIL, 0.7, 1.2), rng.randrange(99)), orb(0.040, at + out_ * 0.012, jit(rng, GUNMETAL_DARK, 0.9, 1.5), GUN, (1, 1, 0.8)))
    for k, tilt in enumerate(((0.5, 0.2, 0), (-0.6, -0.4, 1), (1.2, 0.6, 2), (0.1, 1.3, 0.5), (-1.3, 0.1, 2.6))):  # barbed wire, wound round
        turn = Euler(tilt).to_matrix()
        line = [center + turn @ Vector((0.345 * math.cos(a), 0.345 * math.sin(a), 0)) for a in (i * 2 * math.pi / 40 for i in range(41))]
        put(b, *rope(line, 0.018, WIRE, IRONWORK, turns=7.0, seed=k))
        for i in range(0, 40, 5):
            p, out_ = line[i], (line[i] - center).normalized()
            side = (line[i + 1] - p).normalized()
            if p.y < -0.20 and abs(p.x) < 0.20 and p.z > 0.12:
                continue
            for s in (-1, 1):
                put(b, spike(p - (out_ + side * s * 0.6) * 0.018, p + (out_ * 0.8 + side * s) * 0.048, 0.010, tuple(c * 1.5 for c in WIRE), IRONWORK, i, seg=5))
    return n


# ---------------------------------------------------------------- Frostling
def hotfrostling(root):
    eyes_in(COLD_EYES)
    made = len(objs)
    n = mudling(root)
    b = n["body"]
    recolor(objs[made:], [(SLATE, None), ((0.30, 0.40, 0.04), None), ((0.55, 0.62, 0.08), None)])
    for k, o in enumerate(objs[made:]):  # melt with rafts of crust on it; fists, feet and jaw have set
        if o.data and not o.hide_render and o.data.materials[0] == GRIM:
            dark = Vector(o.color[:3]).length < 0.25
            crust(o, 7.5 if dark else 5.0, 0.30 if dark else 1.25, CRUST_BLACK, k)
    maw(b, (0.27, 0.05, 0.060), (0, -0.322, 0.175))
    scowl(b, (0, -0.325, 0.340), 0.220, 0.110, CRUST_BLACK, COKE, 0.100)
    put(b, crust(orb(0.30, (0, 0.06, 0.34), CRUST_BLACK, COKE, (1.08, 1.0, 0.72), 3, 0.05), 6.0, 0.16))
    rng = random.Random(5)
    for i in range(13):  # plates of crust that stand up from its back
        a, e = math.radians(90 + (i % 5 - 2) * 38 + (i // 5) * 17), math.radians(12 + (i // 5) * 28)
        way_ = Vector((math.cos(a) * math.cos(e), math.sin(a) * math.cos(e), math.sin(e)))
        o = slab((0.19, 0.17, 0.05), way_ * 0.325 + Vector((0, 0.05, 0.25)), jit(rng, CRUST_BLACK, 0.8, 1.8), COKE, i, r=0.016, chip=0.03)
        o.rotation_euler = (way_ + Vector((rng.uniform(-0.3, 0.3), 0, -0.4))).to_track_quat("Z", "Y").to_euler()
        put(b, o)
    for base, tip, r in (((0.0, -0.02, 0.50), (0.0, -0.10, 0.82), 0.068), ((0.13, 0.03, 0.47), (0.25, 0.0, 0.72), 0.054),
                         ((-0.13, 0.03, 0.47), (-0.27, 0.02, 0.70), 0.054), ((0.0, 0.18, 0.46), (0.02, 0.36, 0.68), 0.054)):
        put(b, hotspike(base, tip, r, tuple(c * 1.6 for c in CRUST_BLACK), seg=6))
    for k in (-1, 1):
        put(b, hotspike((k * 0.27, -0.05, 0.34), (k * 0.51, -0.02, 0.50), 0.080, tuple(c * 1.4 for c in CRUST_BLACK), seg=6))
    for x, long in ((-0.19, 0.12), (-0.075, 0.07), (0.06, 0.085), (0.18, 0.14)):  # it drips from the brow
        put(b, melt(rod((x, -0.350, 0.365 + abs(x) * 0.4), (x * 1.03, -0.372, 0.365 + abs(x) * 0.4 - long), 0.020, MOLTEN, r2=0.008, seg=7), 3))
    return n


# ---------------------------------------------------------------- Bogbelly
def hotbogbelly(root):
    global TOAD, TOAD_DARK, BELLY, AMBER, WARTY
    was = TOAD, TOAD_DARK, BELLY, AMBER, WARTY
    TOAD, TOAD_DARK, BELLY, AMBER, WARTY = COPPER, COPPER_DARK, BRASS, HOT_EYES, COPPERY
    made = len(objs)
    eyes_in(HOT_EYES)
    try:
        n = bogbelly(root)
    finally:
        TOAD, TOAD_DARK, BELLY, AMBER, WARTY = was
    b, head, sac, mouth = n["body"], n["head"], n["sac"], n["mouth"]
    fire = [o for o in objs[made:] if o.data and o.name.startswith("ball") and o.parent in (b, sac) and (Vector(o.color[:3]) - Vector(BRASS)).length < 0.01]
    for k, o in enumerate(fire):
        crust(o, 5.5, 0.60 if o.parent == sac else 0.85, (0.060, 0.036, 0.030), k + 3)
    for o in objs[made:]:  # its warts go, chimneys come
        if o.data and o.parent == b and o.data.materials[0] == CAP:
            o.hide_render = True
    put(mouth, melt(slab((0.27, 0.05, 0.048), (0, -0.012, -0.005), MOLTEN, DULL, 3, r=0.02, chip=0.0), 2, 0.12))
    # The bars of the furnace, from hip to hip and down the middle, riveted to a hoop.
    at = lambda x, z: Vector((x, -0.135 - 0.228 * math.sqrt(max(0.0, 1 - (x / 0.300) ** 2 - ((z - 0.13) / 0.245) ** 2)), z))
    for z in (0.020, 0.110, 0.200):
        reach = 0.275 * math.sqrt(1 - ((z - 0.13) / 0.245) ** 2)
        put(b, pipe([at(reach * math.sin(a), z) + Vector((0, -0.012, 0)) for a in (math.radians(d_) for d_ in range(-90, 91, 10))], 0.017, GUNMETAL, GUN))
    for x in (-0.13, 0.0, 0.13):
        put(b, pipe([at(x, z) + Vector((0, -0.022, 0)) for z in (-0.05, 0.0, 0.05, 0.10, 0.15, 0.20, 0.25)], 0.017, GUNMETAL, GUN))
    # Plates on its back with rivets, and chimneys for warts.
    mid = Vector((0, 0.04, 0.17))
    spots = []
    for a in range(20, 161, 20):
        for lean in (0.20, 0.62):
            way = Vector((math.cos(math.radians(a)), math.sin(math.radians(a)) * lean, math.sin(math.radians(a)) * (1 - lean * 0.45)))
            k = 1 / math.sqrt((way.x / 0.405) ** 2 + (way.y / 0.362) ** 2 + (way.z / 0.285) ** 2)
            spots.append((mid + way * k, way))
    put(b, studs(spots, 0.019, BRASS, COPPERY))
    for at_, size in (((0.20, 0.20, 0.37), 0.070), ((-0.16, 0.27, 0.34), 0.058), ((0.0, 0.14, 0.44), 0.082), ((-0.30, 0.08, 0.28), 0.060), ((0.08, 0.36, 0.26), 0.052)):
        out_ = (Vector(at_) - mid).normalized()
        foot = Vector(at_) - out_ * size * 0.5
        end = foot + out_ * size * 1.9 + Vector((0, 0, size * 0.3))
        put(b, spike(foot, end, size * 0.95, GUNMETAL_DARK, GUN, tip=size * 0.55, seg=12), spike(end - out_ * size * 0.22, end + out_ * size * 0.04, size * 0.72, GUNMETAL, GUN, tip=size * 0.72, seg=12),
            melt(rod(end, end + out_ * size * 0.08, size * 0.50, MOLTEN, seg=12), 3))
    spat(n)
    return n


# ---------------------------------------------------------------- Rime Spitter
_quill, _icicle = quill, icicle


def _singed_quill(a, b, wide, out, color, seed=1, frozen=0.0, material=None):
    made = _quill(a, b, wide, out, color, seed, 0.0, material)
    o = made[0]
    dress(o, SINGED, color, seed)
    layer = o.data.attributes.new("singed", "FLOAT", "POINT")
    for i in range(len(o.data.vertices)):  # eight rows of four, from the quill to the tip
        layer.data[i].value = max(0.0, (i // 4 - 3) / 4)
    if frozen:
        a, b = Vector(a), Vector(b)
        made.append(hotspike(a.lerp(b, 0.72), b + (b - a).normalized() * frozen, wide * 0.20, NAIL, seed, seg=6))
    return made


def hotrimespitter(root):
    global quill, icicle, PLUMAGE, SCALP, RUFF, KERATIN, SHANK, PLUME
    was = quill, icicle, PLUMAGE, SCALP, RUFF, KERATIN, SHANK, PLUME
    quill, PLUMAGE, SCALP, RUFF, KERATIN, SHANK = _singed_quill, ASH, SCALD, SOOT, BRASS, GUNMETAL
    icicle = lambda a, b, r, *_, **__: hotspike(a, b, r, NAIL, int(r * 1000), seg=6)
    eyes_in(HOT_EYES)
    made = len(objs)
    try:
        n = rimespitter(root)
    finally:
        quill, icicle, PLUMAGE, SCALP, RUFF, KERATIN, SHANK, PLUME = was
    for o in objs[made:]:  # the brow, dark in the original's blue
        if o.data and o.data.materials[0] == GNARLED and (Vector(o.color[:3]) - Vector((0.10, 0.085, 0.19))).length < 0.01:
            dress(o, GNARLED, (0.085, 0.040, 0.036))
    # An iron collar with the end of a chain: somebody kept it once.
    head = n["head"]
    put(head, pipe([(0.092 * math.cos(a), -0.115 + 0.040 * math.sin(a), -0.050 + 0.092 * math.sin(a)) for a in (i * math.pi / 12 for i in range(24))], 0.018, GUNMETAL, GUN, closed=True),
        chain([(0.0, -0.165, -0.14), (0.010, -0.180, -0.31)], tuple(c * 1.4 for c in GUNMETAL), GUN, long=0.060, wide=0.042, wire=0.0090))
    spat(n)
    return n


# ---------------------------------------------------------------- Snowroller
def hotsnowroller(root):
    eyes_in(HOT_EYES)
    made = len(objs)
    n = boulderback(root)
    b, head = n["body"], n["head"]
    for o in objs[made:]:
        if o.data and o.parent == b and o.name.startswith(("block", "cone")):
            o.hide_render = True
    recolor(objs[made:], [(INDIGO, TEMPERED), (INDIGO_DARK, TEMPERED_DARK), (PALE, SOOTY_BONE)])
    for o in objs[made:]:
        if o.data and o.data.materials[0] in (ROCK, GRIM):
            o.data.materials[0] = GUN
    maw(head, (0.23, 0.05, 0.050), (0, -0.272, -0.070))
    for k in (-1, 1):  # iron on its horns and shins
        put(head, hotspike((k * 0.35, -0.27, 0.165), (k * 0.455, -0.385, 0.35), 0.050, SOOTY_BONE, 3, seg=8))
        for part in ("front", "back"):
            leg = n[f"{part}.{'l' if k > 0 else 'r'}"]
            r = 0.118 if part == "front" else 0.095
            put(leg, pipe([(k * 0.035, 0, -0.085), (k * 0.040, 0, -0.135)], r, GUNMETAL_DARK, GUN, seg=18),
                studs([(Vector((k * 0.038 + r * math.cos(a), r * math.sin(a), -0.110)), Vector((math.cos(a), math.sin(a), 0))) for a in (i * math.pi / 4 for i in range(8))], 0.016, BRASS, GUN))
    # The ball of slag on its back; it spins in the charge.
    shell_ = n["shell"] = empty((0, 0.14, 0.27), b)
    put(shell_, crust(orb(0.45, (0, 0, 0), CRUST_BLACK, COKE, (1.02, 1.0, 0.95), 4, 0.05), 4.2, 0.62, CRUST_BLACK, 6))
    for tilt in (0.0, 2.1):
        turn = Euler((tilt, 0.25, 0)).to_matrix()
        put(shell_, pipe([turn @ Vector((0.458 * math.cos(a), 0.458 * math.sin(a), 0)) for a in (i * math.pi / 24 for i in range(48))], 0.040, GUNMETAL, GUN, closed=True, flat=0.55, seg=10),
            studs([(turn @ Vector((0.490 * math.cos(a), 0.490 * math.sin(a), 0)), turn @ Vector((math.cos(a), math.sin(a), 0))) for a in (i * math.pi / 9 for i in range(18))], 0.020, BRASS, GUN))
    rng = random.Random(16)
    for i in range(13):
        z = 1 - 2 * (i + 0.5) / 13
        a = i * 2.39996
        way_ = Vector((math.cos(a) * math.sqrt(1 - z * z), math.sin(a) * math.sqrt(1 - z * z), z))
        if i % 2:
            s = rng.uniform(0.15, 0.22)
            o = slab((s, s * 0.9, 0.12), way_ * 0.43, jit(rng, CRUST_BLACK, 0.9, 1.9), COKE, i, r=0.03, chip=0.05)
            o.rotation_euler = way_.to_track_quat("Z", "Y").to_euler()
            put(shell_, o)
        else:
            put(shell_, hotspike(way_ * 0.40, way_ * 0.65, 0.052, tuple(c * 1.6 for c in CRUST_BLACK), i, seg=6))
    return n


FIENDS_HOT = {"hotbramblet": (hotbramblet, pose_mudling), "hotfrostling": (hotfrostling, pose_mudling), "hotbogbelly": (hotbogbelly, pose_bogbelly),
              "hotrimespitter": (hotrimespitter, pose_rimespitter), "hotsnowroller": (hotsnowroller, pose_snowroller)}


def render_entry(entry, out, only):
    figure(entry, out, only, *FIENDS_HOT[entry["id"]])
