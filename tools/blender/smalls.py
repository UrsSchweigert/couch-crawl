"""The small things of the fight and the floor that move by themselves, on the page `smalls`: each is built
about the ground point and turned, placed and coloured by the game (apps/game/src/smalls.ts).
"""
include("icehouse.py")
include("mossworks.py")
include("bell.py")

BLACK_IRON = (0.060, 0.056, 0.070)
JOBS = []


def way_to(a, up):
    """`a` and `up` in degrees: round, and above the floor."""
    a, up = math.radians(a), math.radians(up)
    return Vector((math.cos(a) * math.cos(up), math.sin(a) * math.cos(up), math.sin(up)))


# ---------------------------------------------------------------- burrs and the dark lamp
def burr(seed):
    """A seed head in stout hooked thorns; nothing one wants on a sleeve. Seen as small as it is built, so
    most of it is its body: rust against the dark at the foot of the thorns."""
    orb(0.060, (0, 0, 0), (0.090, 0.028, 0.009), BURR_SKIN, seed=seed, lumps=0.010)
    n = 26
    for i in range(n):
        z = 1 - 2 * (i + 0.5) / n
        a, r = i * 2.39996 + seed, math.sqrt(1 - z * z)
        out = Vector((r * math.cos(a), r * math.sin(a), z))
        aside = out.cross(Vector((0.3, 0.2, 1))).normalized()
        orb(0.022, out * 0.046, (0.030, 0.011, 0.007), BURR_SKIN, seed=i)
        points = curve([out * 0.046, out * 0.078, out * 0.106 + aside * 0.003, out * 0.110 + aside * 0.014], 9)
        pipe(points, lambda t: 0.0165 * (1 - 0.90 * t), (0.140, 0.046, 0.014), BURR_SKIN, seg=7, seed=i)


BURR_SKIN = painted("burr-skin", 30, None, 0.7, 1.3, 1.5, 0.4, 0.15)


PALE_IRON = (0.185, 0.165, 0.160)


def dead_lamp():
    """A miner's lamp gone out: a black body between pale worn rims and bars, a hole in the glass. Black against
    light floors, pale against dark ones. Hangs from the end of its chain, which is the ground point."""
    chain([(0, 0, 0.0), (0, 0, -0.075)], (0.12, 0.11, 0.12), WROUGHT, 0.052, 0.034, 0.0085)
    top = -0.105
    lantern_cage((0, 0, top), 0.092, (0.022, 0.020, 0.028), WROUGHT, (0.008, 0.007, 0.012), 0.0, 6)
    dress(cone(0.074, 0.074, 0.105, (0, 0, top - 0.120), (0.012, 0.011, 0.018), seg=12), ICE, (0.012, 0.011, 0.018))
    dress(cone(0.112, 0.024, 0.062, (0, 0, top - 0.018), (0.009, 0.008, 0.012), seg=12), BURR_SKIN, (0.012, 0.010, 0.014))
    for z, r in ((top - 0.050, 0.100), (top - 0.190, 0.100)):
        ring = [Vector((r * math.cos(k * math.tau / 20), r * math.sin(k * math.tau / 20), z)) for k in range(20)]
        pipe(ring, 0.0095, PALE_IRON, WROUGHT, seg=7, closed=True)
    for k in range(6):
        x, y = 0.100 * math.cos(k * math.tau / 6 + 0.26), 0.100 * math.sin(k * math.tau / 6 + 0.26)
        pipe([Vector((x, y, top - 0.050)), Vector((x, y, top - 0.190))], 0.0065, PALE_IRON, WROUGHT, seg=6)


def lamp_hook():
    """The iron arm it hangs from on a hero: from the shoulder, the ground point, out to the right and
    bent down to a hook."""
    points = curve([Vector((0, 0, 0)), RIGHT * 0.10 + Vector((0, 0, 0.065)), RIGHT * 0.20 + Vector((0, 0, 0.055)), RIGHT * 0.225 + Vector((0, 0, 0.0))], 14)
    pipe(points, lambda t: 0.0165 - 0.006 * t, (0.060, 0.050, 0.050), WROUGHT, seg=8)


JOBS += [*[(f"burr{k}", lambda k=k: burr(3 + 4 * k)) for k in range(3)], ("deadLamp", dead_lamp), ("lampHook", lamp_hook)]


# ---------------------------------------------------------------- the Ranger
NET_WIDE = 1.2  # radius of the net in here: the game makes it as wide as it holds
HEMP, HEMP_DARK = (0.165, 0.102, 0.050), (0.060, 0.036, 0.020)


def net():
    """Lies flat; its rim is the edge of what it holds. Knots where the ropes cross, iron hooks through the
    rim with their points in the floor."""
    rng = random.Random(7)
    step = NET_WIDE / 4
    lie = lambda x, y: 0.012 + 0.010 * mnoise.noise(Vector((x * 5, y * 5, 2)))
    for k in range(-3, 4):
        off = k * step + rng.uniform(-0.01, 0.01)
        half = math.sqrt(NET_WIDE ** 2 - off * off)
        for flip in (0, 1):
            points = []
            for i in range(25):
                s = -half + 2 * half * i / 24
                w = off + 0.016 * mnoise.noise(Vector((s * 2.3, k * 3.1, flip * 9 + 1))) * (1 - abs(s) / half)
                x, y = (w, s) if flip else (s, w)
                points.append((x, y, lie(x, y) + 0.008 * flip))
            rope(points, 0.0135, HEMP, WOVEN_ROPE, turns=26, seed=k + 9 * flip)
    for i in range(-3, 4):
        for j in range(-3, 4):
            if math.hypot(i, j) * step < NET_WIDE - 0.06:
                orb(0.028, (i * step, j * step, 0.020), HEMP_DARK, WOVEN_ROPE, (1, 1, 0.6), i * 7 + j, 0.006)
    rope([(NET_WIDE * math.cos(a), NET_WIDE * math.sin(a), 0.020) for a in (2 * math.pi * i / 96 for i in range(97))],
         0.024, HEMP, WOVEN_ROPE, turns=60, seed=2)
    for i in range(10):
        a = 2 * math.pi * i / 10
        out, side = Vector((math.cos(a), math.sin(a), 0)), Vector((-math.sin(a), math.cos(a), 0))
        up = Vector((0, 0, 1))
        at = out * NET_WIDE
        dress(ring(at + up * 0.030, 0.036, 0.011, BLACK_IRON, rot=(math.pi / 2, 0, a)), WROUGHT, BLACK_IRON)
        shank = curve([at - out * 0.02 + up * 0.05, at + out * 0.05 + up * 0.105, at + out * 0.115 + side * 0.01 + up * 0.075, at + out * 0.125 + side * 0.02 - up * 0.01], 12)
        pipe(shank, lambda t: 0.019 - 0.012 * t, (0.17, 0.165, 0.20), WROUGHT, seg=7, seed=i)
        spike(at + out * 0.10 + up * 0.09, at + out * 0.058 + side * 0.03 + up * 0.045, 0.011, (0.30, 0.29, 0.33), WROUGHT, i, tip=0.002, seg=5)


WOVEN_ROPE = painted("hemp", 60, None, 0.75, 1.25, 1.6, 0.40, 0.0, 0.25, (1.0, 0.95, 0.85))
JOBS += [("net", net)]


ARROW_LONG = 0.60  # from the tip to the notch


def arrow(feathers):
    """Flies to the right on the screen, its tip at the ground point: a black broadhead with barbs, an ash
    shaft bound with sinew, three feathers; `feathers` white are coloured by the game."""
    at = lambda d, side=0.0, up=0.0: -RIGHT * d + NEAR * side + Vector((0, 0, up))
    rod(at(0.10), at(ARROW_LONG), 0.0125, (0.30, 0.17, 0.075), seg=8)
    # The head: two blades crossed, so that it is wide from everywhere.
    for turn in (0.55, 0.55 + math.pi / 2):
        side = NEAR * math.cos(turn) + Vector((0, 0, 1)) * math.sin(turn)
        flat = NEAR * -math.sin(turn) + Vector((0, 0, 1)) * math.cos(turn)
        bm = bmesh.new()
        rim = [(0, 0), (0.085, 0.040), (0.150, 0.052), (0.115, 0.012), (0.150, 0.0), (0.115, -0.012), (0.150, -0.052), (0.085, -0.040)]
        for sign in (1, -1):
            verts = [bm.verts.new(-RIGHT * d + side * s) for d, s in rim]
            ridge = bm.verts.new(-RIGHT * 0.09 + flat * 0.012 * sign)
            for a, b in zip(verts, verts[1:] + verts[:1]):
                bm.faces.new((a, b, ridge))
        made_of(bm, WROUGHT, (0.34, 0.34, 0.40), smooth=False)
    for d in (0.135, 0.150, 0.165, 0.425, 0.590):
        pipe([at(d - 0.005), at(d + 0.005)], 0.018, (0.10, 0.045, 0.03), DULL, seg=8)
    for k in range(3):
        turn = math.radians(90 + 120 * k)
        side = NEAR * math.cos(turn) + Vector((0, 0, 1)) * math.sin(turn)
        bm = bmesh.new()
        # Cut at an angle, with a split in it.
        rim = [(0.435, 0.008), (0.470, 0.050), (0.510, 0.064), (0.518, 0.050), (0.528, 0.066), (0.600, 0.064), (0.580, 0.008)]
        verts = [bm.verts.new(-RIGHT * d + side * s) for d, s in rim]
        bm.faces.new(verts)
        o = made_of(bm, FLAT_WHITE if feathers else DULL, (0.80, 0.80, 0.82) if feathers else (0.03, 0.03, 0.035), smooth=False)
        solid = o.modifiers.new("t", "SOLIDIFY")
        solid.thickness = 0.006


FLAT_WHITE = painted("feather-white", 40, None, 0.88, 1.12, 1.15, 0.7, 0.0)
JOBS += [("arrow", lambda: arrow(False)), ("arrowFeathers", lambda: arrow(True))]


# ---------------------------------------------------------------- the embers of the King's hall
from mathutils import Euler


def coal(k):
    """A broken lump of coal, longer than high: a few big black blocks split apart, with the fire only in the
    splits and on the edges next to them."""
    rng = random.Random(5 + k)
    fire = mat((1.0, 0.13, 0.008), emit=1.5)
    orb(0.074, (0, 0, 0.066), (1.0, 0.13, 0.008), fire, (1.2, 1.0, 0.85))
    blocks = [((-0.062, 0.022, 0.052), 0.072, 0.4), ((0.052, 0.046, 0.046), 0.066, 1.1), ((0.050, -0.050, 0.040), 0.064, 2.0),
              ((-0.036, -0.064, 0.042), 0.056, 2.9), ((0.004, -0.004, 0.112), 0.062, 0.8)]
    for i, ((x, y, z), size, turn) in enumerate(blocks):
        turned = Vector((x, y, 0))
        turned.rotate(Euler((0, 0, k * 2.1)))
        size *= 1.46
        slab((size * rng.uniform(0.95, 1.15), size * rng.uniform(0.72, 0.9), size * rng.uniform(0.85, 1.05)), turned + Vector((0, 0, z)), (0.010, 0.008, 0.011), OBSIDIANLIKE, i + 9 * k,
             rot=(rng.uniform(-0.35, 0.35), rng.uniform(-0.35, 0.35), turn + k), r=0.008, chip=0.022)


OBSIDIANLIKE = painted("coal", 18, None, 0.6, 1.4, 2.6, 0.80, 0.0, 0.85, (1.0, 0.20, 0.02))
JOBS += [(f"coal{k}", lambda k=k: coal(k)) for k in range(2)]


# ---------------------------------------------------------------- what fiends spit, by place
def tumbled(turn, made):
    joint = empty((0, 0, 0))
    joint.rotation_mode = "QUATERNION"
    joint.rotation_quaternion = Quaternion((Vector(VIEW) * 0.7 + RIGHT * 0.5 + Vector((0, 0, 0.4))).normalized(), math.radians(turn))
    for o in made:
        if not o.parent:
            o.parent = joint


def crypt_spore():
    """A pod with a mouth: violet skin over black, ribs, spines, and the glow of what is in it."""
    made = [orb(0.085, (0, 0, 0), (0.115, 0.022, 0.20), SKIN, lumps=0.022)]
    for k in range(7):
        a = 2 * math.pi * k / 7
        rib = [Vector((0.092 * math.cos(a) * math.sin(t), 0.092 * math.sin(a) * math.sin(t), 0.094 * math.cos(t))) for t in (0.55 + 0.32 * i for i in range(8))]
        made.append(pipe(rib, lambda t: 0.013 * math.sin(math.pi * (0.12 + 0.8 * t)) + 0.003, (0.075, 0.018, 0.12), SKIN, seg=6))
        made.append(spike(rib[4], rib[4] * 1.62 + Vector((0, 0, -0.012)), 0.016, (0.34, 0.20, 0.36), HORN, k, tip=0.002, seg=6))
        made.append(spike(rib[0], rib[0] * 1.34 + Vector((0.02 * math.cos(a), 0.02 * math.sin(a), 0.01)), 0.014, (0.46, 0.28, 0.46), HORN, k, tip=0.002, seg=6))
    made.append(ball(0.040, (0, 0, 0.066), (0.62, 0.07, 1.0), emit=1.3))
    return made


def moss_gob():
    """Peat and rotten moss held together by slime, with roots and stones in it."""
    rng = random.Random(4)
    made = [orb(0.080, (0, 0, 0), (0.026, 0.016, 0.010), BARK_, (1.1, 0.95, 0.9), lumps=0.05)]
    for i in range(16):
        out = way_to(i * 137.5, math.degrees(math.asin(1 - 2 * (i + 0.5) / 16)))
        made.append(orb(rng.uniform(0.026, 0.040), out * 0.074, hue(rng, (0.060, 0.090, 0.018), 0.6, 1.4), MOSSY, (1, 1, 0.8), i, 0.02))
        if i % 3 == 0:
            aside = out.cross(Vector((0.2, 0.4, 1))).normalized()
            made.append(pipe(curve([out * 0.07, out * 0.125, out * 0.15 + aside * 0.03, out * 0.145 + aside * 0.06], 8), lambda t: 0.010 * (1 - 0.8 * t), (0.46, 0.31, 0.16), BARK_, seg=5))
        if i % 5 in (1, 3):
            made.append(orb(0.030, out * 0.098, (0.50, 0.68, 0.03), SLIMY, (1, 1, 1.2), i))
    return made


def rime_ball():
    """Spat ice: a clot of splinters, all points."""
    rng = random.Random(8)
    made = [orb(0.055, (0, 0, 0), (0.16, 0.36, 0.60), ICE, lumps=0.02)]
    for i in range(15):
        out = way_to(i * 137.5 + 20, math.degrees(math.asin(1 - 2 * (i + 0.5) / 15)))
        made.append(ice_shard(out * 0.02, out * rng.uniform(0.105, 0.165), 0.030, i, (0.16, 0.38, 0.66) if i % 3 else (0.46, 0.74, 0.92)))
    return made


MOSSY = painted("moss-gob", 44, None, 0.6, 1.35, 1.7, 0.35, 0.0, 0.4, (0.85, 1.0, 0.6))
SLIMY = painted("slimy", 12, None, 0.8, 1.2, 1.4, 0.6, 0.8, 0.5, (0.9, 1.0, 0.6))
SPAT = (("Crypt", crypt_spore), ("Moss", moss_gob), ("Ice", rime_ball))
JOBS += [(f"spat{name}{k}", lambda make=make, k=k: tumbled(90 * k, make())) for name, make in SPAT for k in range(4)]


# ---------------------------------------------------------------- dropped gear
OLD_WOOD = painted("old-wood", 26, (1, 0.18, 1), 0.55, 1.35, 1.9, 0.30, 0.0)
OLD_IRON = painted("old-iron", 16, None, 0.6, 1.3, 2.0, 0.4, 0.0, 0.15, (0.8, 0.78, 0.8))


def strongbox(cover=None, light=False):
    """A small chest out of a grave: planks gone grey, black iron worn pale at its edges, a heavy hasp. The lid stands
    a finger open. `cover` is what has grown on it: moss or frost. `light`: what shines out of the gap and of the
    keyhole, white; the game gives it the colour of the rarity, and nothing else on the chest has one."""
    rng = random.Random(12)
    turn = empty((0, 0, 0))
    turn.rotation_euler = (0, 0, math.radians(24))
    turn.scale = (0.88, 0.88, 0.88)  # shown larger: a small picture is enough
    made = []
    wide, deep, high, foot = 0.29, 0.185, 0.115, 0.022
    greys = ((0.135, 0.092, 0.060), (0.102, 0.067, 0.043), (0.165, 0.117, 0.079), (0.118, 0.080, 0.053))
    iron = (0.105, 0.098, 0.100)
    # Three planks on each side, not quite even, over a dark inside.
    made.append(slab((wide - 0.03, deep - 0.03, high - 0.01), (0, 0, foot + high / 2), (0.012, 0.010, 0.009), DULL, 1, r=0.004, chip=0.0))
    for i in range(3):
        z = foot + high * (i + 0.5) / 3
        off = rng.uniform(-0.004, 0.004)
        made.append(slab((wide + off, deep, high / 3 - 0.005), (off, 0, z), greys[i], OLD_WOOD, 20 + i, r=0.005, chip=0.008))
    base = foot + high
    gap = 0.016
    lid = empty((0, deep / 2, base))
    lid.rotation_euler = (math.radians(-7), 0, 0)
    top = []
    # The lid: a low barrel of five staves.
    for i in range(5):
        a0, a1 = math.pi * (i + 0.005) / 5, math.pi * (i + 0.995) / 5
        stave = lambda u, v, off: Vector((u, -deep / 2 + (deep / 2 + off) * math.cos(v), gap / 2 + (0.066 + off) * math.sin(v)))
        top.append(shell(stave, -wide / 2, wide / 2, a0, a1, 0.014, lambda u, v: (1, 1, 1), OLD_WOOD, out=-1))
        dress(top[-1], OLD_WOOD, greys[(i + 1) % 4])
    for x in (-wide / 2 + 0.012, wide / 2 - 0.012):
        top.append(loft([(x + e, -deep / 2, gap / 2, deep / 2 - 0.006, 0.062) for e in (-0.007, 0.007)], greys[1], OLD_WOOD, axis="x", seg=24, dent=0.0))
    for x in (-wide / 2 + 0.034, wide / 2 - 0.034):
        arch = [(x, -deep / 2 + (deep / 2 + 0.012) * math.cos(a), gap / 2 + 0.079 * math.sin(a)) for a in (math.pi * i / 16 for i in range(17))]
        top.append(pipe(arch, 0.015, iron, OLD_IRON, seg=8, flat=0.55))
        for a in (0.45, 1.57, 2.65):
            top.append(studs([(x, -deep / 2 + (deep / 2 + 0.022) * math.cos(a), gap / 2 + 0.089 * math.sin(a))], 0.0095, (0.15, 0.14, 0.14), OLD_IRON))
        for y in (-deep / 2 - 0.006, deep / 2 + 0.006):
            made.append(slab((0.030, 0.010, high), (x, y, foot + high / 2), iron, OLD_IRON, 30, r=0.003, chip=0.003))
        for z in (foot + 0.022, base - 0.022):
            made.append(studs([(x, -deep / 2 - 0.014, z)], 0.0085, (0.15, 0.14, 0.14), OLD_IRON))
    # Corners shod in iron, and one plank end broken off.
    for sx in (-1, 1):
        for sy in (-1, 1):
            made.append(slab((0.030, 0.030, 0.040), (sx * (wide / 2 - 0.006), sy * (deep / 2 - 0.006), foot + 0.004), iron, OLD_IRON, 40 + sx + 3 * sy, r=0.004, chip=0.004))
    # The hasp, bent up, and the plate it was locked to.
    top.append(slab((0.034, 0.010, 0.050), (0, -deep - 0.012, -0.004), iron, OLD_IRON, 50, r=0.004, chip=0.003))
    made.append(slab((0.054, 0.012, 0.050), (0, -deep / 2 - 0.007, base - 0.050), iron, OLD_IRON, 51, r=0.004, chip=0.004))
    if light:
        glow = mat((1, 1, 1), emit=3.0)
        made.append(slab((wide - 0.022, deep - 0.012, gap * 1.3), (0, 0, base + gap * 0.55), (1, 1, 1), glow, 60, r=0.002, chip=0.0))
        made.append(orb(0.0125, (0, -deep / 2 - 0.013, base - 0.050), (1, 1, 1), glow, (1, 0.5, 1.3)))
    else:
        made.append(slab((wide - 0.022, deep - 0.012, gap * 1.3), (0, 0, base + gap * 0.55), (0.01, 0.009, 0.008), DULL, 60, r=0.002, chip=0.0))
        made.append(orb(0.0125, (0, -deep / 2 - 0.013, base - 0.050), (0.01, 0.01, 0.01), DULL, (1, 0.5, 1.3)))
    if cover:
        color, stuff = ((0.085, 0.165, 0.022), MOSSY) if cover == "moss" else ((0.62, 0.72, 0.82), RIMY)
        # One thick patch to the left of the middle and one at the right end, and scraps between.
        for i in range(34):
            # Mostly on the lid and the far side, and a little at the feet.
            u, v = rng.choice((rng.gauss(-0.055, 0.032), rng.gauss(0.095, 0.022))), rng.uniform(0.30, 0.74) * math.pi
            size = rng.uniform(0.020, 0.034)
            top.append(orb(size, (u, -deep / 2 + (deep / 2 + 0.008) * math.cos(v), gap / 2 + 0.074 * math.sin(v)), hue(rng, color, 0.75, 1.25), stuff, (1.35, 1.1, 0.42), i, 0.006))
        for i in range(12):
            x = rng.uniform(-wide / 2, wide / 2)
            made.append(orb(rng.uniform(0.012, 0.022), (x, -deep / 2 - 0.004, 0.010), hue(rng, color, 0.7, 1.2), stuff, (1.4, 1.0, 0.7), i, 0.005))
        for i in range(7):
            x = rng.uniform(-wide / 2 + 0.02, wide / 2 - 0.02)
            top.append(spike((x, -deep - 0.008, 0.006), (x, -deep - 0.012, -rng.uniform(0.022, 0.050)), 0.0075, color, stuff, i, tip=0.001, seg=5))
    for o in top:
        if not o.parent:
            o.parent = lid
    lid.parent = turn
    for o in made:
        if not o.parent:
            o.parent = turn


RIMY = painted("rimy", 30, None, 0.85, 1.12, 1.2, 0.7, 0.2, 0.3, (0.9, 0.96, 1.0))
JOBS += [("strongbox", strongbox), ("strongboxMoss", lambda: strongbox("moss")), ("strongboxIce", lambda: strongbox("ice")),
         ("strongboxLight", lambda: strongbox(light=True))]


def render_entry(entry, out, only):
    scene.render.use_persistent_data = False
    pictures(JOBS, out, only, entry["samples"])
