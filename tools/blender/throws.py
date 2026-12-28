"""What the bosses throw (docs/specs/run.md), a page for each of them, `throws-<who>`:

clapper  `throwBell0` to `11`: a small sister of the Supper bell (bell.py), tumbling; `throwBellDown`
morel    `throwSpore0` to `7`: a husk with thorns, rotten and hot within, tumbling
hog      `throwIce0` to `2`: a spear of ice, point down; `throwIceDown` is one stuck in the floor
king     `throwLantern`: one of his stolen lanterns, falling; `throwLanternDown`; and `throwHammer0` to
         `4`: his hammer, from the blow on the floor (0) to raised high (4), 20 degrees apart, turned
         about the end of its handle

What flies is drawn about its middle, IN_AIR above the ground point; the hammer about HANDLE_END. Both are
known to the game (apps/game/src/throwMotion.ts)."""
include("icehouse.py")
include("final.py")
include("mossworks.py")
include("bell.py")

IN_AIR = Vector((0, 0, 0.9))
TUMBLE = (Vector(VIEW) * 0.80 + Vector((0, 0, 1)) * 0.45 + RIGHT * 0.25).normalized()  # mostly round and round on the screen
LONG = 1.25  # of the hammer's handle, from its end to the middle of the head
HANDLE_END = -WAY * 0.62 + NEAR * 0.75 + Vector((0, 0, 0.429))  # low on the canvas: the raised head has to fit


def turned_by(at, axis, degrees, made, size=1.0):
    joint = empty(at)
    joint.scale = (size,) * 3
    joint.rotation_mode = "QUATERNION"
    joint.rotation_quaternion = Quaternion(axis, math.radians(degrees))
    for o in made:
        if not o.parent:
            o.parent = joint
    return joint


# ---------------------------------------------------------------- Old Clapper
def little_bell(teeth=1.0):
    """The big one's body, bands and teeth, coarser, for it is seen at half the size."""
    made = [cast_body(), loft([(0.012, 0, 0, 0.40, 0.40), (0.12, 0, 0, 0.30, 0.30)], (0.02, 0.015, 0.015), DULL, seg=30),
            hoop(0.045, 0.006, 0.040), hoop(0.19, 0.004, 0.022), hoop(0.60, 0.004, 0.026)]
    for i in range(9):
        a = 40 * i + 10
        made.append(spike(on(a, 0.03, -0.02), on(a, 0.0, -0.03) - Vector((0, 0, 0.24 * teeth)), 0.075, tuple(1.6 * c for c in IRON), WROUGHT, i, tip=0.006, seg=6))
    for line in (((-20, 0.54), (-10, 0.44), (-22, 0.36), (-8, 0.26), (-12, 0.14)), ((-10, 0.44), (6, 0.38)), ((160, 0.54), (172, 0.42), (158, 0.30), (170, 0.16))):
        points = [on(a, z, 0.006) for a, z in line]
        made.append(pipe(points, lambda t: 0.050 * (1 - 0.6 * t), SOOT, DULL, seg=6))
        made.append(pipe([p + Vector((p.x, p.y, 0)) * 0.11 for p in points], lambda t: 0.024 * (1 - 0.6 * t), FIRE, mat(FIRE, emit=1.6), seg=6))
    made.append(dress(ring((0, 0, 0.83), 0.085, 0.038, IRON, rot=(math.pi / 2, 0, 0.8)), WROUGHT, tuple(1.6 * c for c in IRON)))
    made += [orb(0.14, (0, 0, -0.06), IRON, WROUGHT), spike((0, 0, 0.3), (0, 0, -0.05), 0.04, IRON, WROUGHT, tip=0.04)]
    return made


def bell_in_air(k):
    made = little_bell()
    for o in made:
        o.location = o.location - Vector((0, 0, 0.36))
    turned_by(IN_AIR, TUMBLE, 30 * k, made, 0.56)


def bell_down():
    """On its side, half sunk, as it came to rest."""
    made = little_bell(0.8)
    for o in made:
        o.location = o.location - Vector((0, 0, 0.3))
    turned_by(Vector((0, 0, 0.19)), (RIGHT * 0.4 + NEAR).normalized(), -72, made, 0.56)


# ---------------------------------------------------------------- Mother Morel
def husk():
    """A ball of ridges and pits like her cap, but black with rot, with thorns, and fire deep in it."""
    rng = random.Random(9)
    n = 26
    pits = []
    for i in range(n):  # evenly about a ball
        z = 1 - 2 * (i + 0.5) / n
        a = i * 2.39996 + rng.uniform(-0.12, 0.12)
        r = math.sqrt(1 - z * z)
        pits.append(Vector((r * math.cos(a), r * math.sin(a), z)))

    def deep(p):
        near = sorted((q - p).length for q in pits)[:2]
        return ease((near[1] - near[0] - 0.05) / 0.22)
    bm = bmesh.new()
    bmesh.ops.create_icosphere(bm, subdivisions=5, radius=1)
    for v in bm.verts:
        way = v.co.normalized()
        v.co = way * (0.27 - 0.060 * deep(way) + 0.018 * mnoise.noise(way * 2.2))
    colors = []
    for f in bm.faces:
        d_ = deep(f.calc_center_median().normalized())
        ridge, pit = (0.150, 0.066, 0.030), (0.022, 0.009, 0.014)
        colors.append(tuple(mix(p, q, d_) for p, q in zip(ridge, pit)))
    body = made_of(bm, TINTED_CAP, seed=4)
    tint_faces(body, colors)
    made = [body]
    for i, q in enumerate(pits):
        if i % 2:
            made.append(ball(0.034, q * 0.222, (1.0, 0.16, 0.012), emit=1.2))
        else:
            side = (pits[(i + 5) % n] - q * q.dot(pits[(i + 5) % n])).normalized()
            foot = (q + side * 0.30).normalized()
            made.append(spike(foot * 0.24, foot * 0.40 + side * 0.03, 0.040, (0.24, 0.15, 0.13), HORN, i, tip=0.004, seg=6))
    # Roots it was torn off by.
    for k in range(4):
        a = 1.6 * k
        made.append(pipe(curve([(0, 0, -0.22), (0.07 * math.cos(a), 0.07 * math.sin(a), -0.33), (0.15 * math.cos(a + 0.6), 0.15 * math.sin(a + 0.6), -0.40),
                                (0.13 * math.cos(a + 1.2), 0.13 * math.sin(a + 1.2), -0.48)], 9), lambda t: 0.028 * (1 - 0.85 * t), ROOT, BARK_, seg=6))
    return made


def spore(k):
    turned_by(IN_AIR, TUMBLE, 45 * k, husk(), 0.86)


# ---------------------------------------------------------------- the Hog
DEEP_ICE = (0.10, 0.30, 0.58)


def spear(kind):
    """Shards frozen into one point; `kind` turns it and moves the small ones."""
    made = [ice_shard((0, 0, 0.18), (0, 0, -0.52), 0.125, 3 + kind, (0.26, 0.56, 0.82)), ice_shard((0, 0, 0.17), (0.02, 0.01, 0.40), 0.12, 6, DEEP_ICE)]
    for k in range(6):
        a = 1.05 * k + 0.7 * kind
        way = Vector((math.cos(a), math.sin(a), 0))
        low, high = (-0.10 - 0.16 * ((k * 5 + kind) % 3) / 2, 0.26 + 0.13 * ((k * 7 + kind) % 3) / 2)
        made.append(ice_shard(way * 0.085 + Vector((0, 0, 0.10)), way * 0.10 + Vector((0, 0, low)), 0.062, 20 + k, (0.40, 0.70, 0.92)))
        made.append(ice_shard(way * 0.085 + Vector((0, 0, 0.08)), way * 0.20 + Vector((0, 0, high)), 0.066, 30 + k, DEEP_ICE if k % 2 else (0.30, 0.60, 0.85)))
    made.append(orb(0.115, (0, 0, 0.15), (0.74, 0.82, 0.92), SNOW, (1.15, 1.15, 0.55), kind, 0.05))
    return made


def ice(kind):
    turned_by(IN_AIR, Vector((0, 0, 1)), 40 * kind, spear(kind))


def ice_down():
    """Its point in the floor, which it has broken up."""
    ground()
    turned_by(Vector((0, 0, 0.30)), (RIGHT * 0.5 + NEAR).normalized(), 14, spear(0))
    for k in range(9):
        a = 0.7 * k
        way = Vector((math.cos(a), math.sin(a), 0))
        ice_shard(way * 0.10, way * (0.20 + 0.05 * (k % 3)) + Vector((0, 0, 0.07 + 0.05 * (k % 2))), 0.042, 50 + k, (0.34, 0.64, 0.86))


# ---------------------------------------------------------------- the Lantern King
BLACK_STONE, OLD_GOLD, HOT = (0.050, 0.030, 0.095), (0.36, 0.19, 0.032), (1.0, 0.13, 0.008)
DARK_IRON = (0.095, 0.088, 0.115)


def his_lantern(burst=False):
    """Black iron and gold, with horns; what burns in it is not a candle."""
    r = 0.155
    made = lantern_cage((0, 0, 1.25 * r), r, OLD_GOLD, GILT, HOT, 1.3, 6)
    for k in range(6):
        a = math.radians(60 * k)
        way = Vector((math.cos(a), math.sin(a), 0))
        made.append(pipe(curve([way * 0.15 + Vector((0, 0, 0.09)), way * 0.225 + Vector((0, 0, 0.13)), way * 0.235 + Vector((0, 0, 0.215))], 6),
                         lambda t: 0.024 * (1 - 0.85 * t), BLACK_STONE, OBSIDIAN, seg=6))
        made.append(spike(way * 0.15 + Vector((0, 0, -0.135)), way * 0.20 + Vector((0, 0, -0.225)), 0.026, BLACK_STONE, OBSIDIAN, k, tip=0.004, seg=6))
        if burst and k % 2:
            made.append(spike(way * 0.10 + Vector((0, 0, -0.03)), way * 0.34 + Vector((0, 0, 0.02)), 0.05, HOT, mat(HOT, emit=1.3), k, tip=0.004, seg=6))
    return made


def lantern_in_air():
    turned_by(IN_AIR, Vector((0, 0, 1)), 12, his_lantern(), 1.32)


def lantern_down():
    turned_by(Vector((0, 0, 0.25)), (RIGHT * 0.6 + NEAR).normalized(), -58, his_lantern(True), 1.32)


def hammer(step):
    """Its head is a lantern of black stone, barred with gold, with his fire in it and a horn behind. Built as
    it strikes: face down at the ground point, the handle level, away from the viewer."""
    made = []
    head = lambda z: Vector((0, 0, z))
    made.append(loft([(0.02, 0, 0, 0.250, 0.250), (0.05, 0, 0, 0.285, 0.285), (0.15, 0, 0, 0.285, 0.285), (0.19, 0, 0, 0.225, 0.225), (0.47, 0, 0, 0.225, 0.225),
                      (0.51, 0, 0, 0.275, 0.275), (0.60, 0, 0, 0.265, 0.265), (0.66, 0, 0, 0.13, 0.13)], BLACK_STONE, OBSIDIAN, seg=8, seed=4, sub=0, dent=0.012))
    # Studs in its face, bands, and slits with fire behind them.
    for k in range(8):
        a = math.radians(45 * k)
        way = Vector((math.cos(a), math.sin(a), 0))
        made.append(spike(way * 0.17 + head(0.03), way * 0.18 + head(-0.045), 0.042, DARK_IRON, WROUGHT, k, tip=0.006, seg=6))
        b = a + math.radians(22.5)
        out = Vector((math.cos(b), math.sin(b), 0))
        made.append(rod(out * 0.206 + head(0.225), out * 0.206 + head(0.44), 0.036, HOT, seg=6, emit=1.25))
        made.append(pipe([way * 0.232 + head(0.18), way * 0.240 + head(0.33), way * 0.232 + head(0.485)], 0.024, DARK_IRON, WROUGHT, seg=6))
        made.append(spike(way * 0.27 + head(0.10), way * 0.345 + head(0.10), 0.046, DARK_IRON, WROUGHT, k, tip=0.004, seg=6))
    for z, r in ((0.055, 0.288), (0.155, 0.285), (0.19, 0.238), (0.475, 0.238), (0.525, 0.280), (0.60, 0.268)):
        made.append(dress(ring(head(z), r, 0.018, DARK_IRON, rot=(0, 0, 0)), *((GILT, OLD_GOLD) if z in (0.155, 0.525) else (WROUGHT, DARK_IRON))))
    made.append(pipe(curve([head(0.62), head(0.76) - WAY * 0.01, head(0.88) + WAY * 0.07, head(0.95) + WAY * 0.19], 10), lambda t: 0.095 * (1 - 0.93 * t), BLACK_STONE, OBSIDIAN, seg=8))
    # The head is heavy: all of it so much larger.
    big = empty((0, 0, 0))
    big.scale = (1.3,) * 3
    for o in made:
        o.parent = big
    made = [big]
    # The handle: black wood wound with leather, held in gold.
    z = 0.429
    along = lambda d: -WAY * d + head(z)
    made.append(pipe([along(d / 20 * LONG) for d in range(21)], lambda t: 0.062 - 0.012 * math.sin(math.pi * t), (0.10, 0.055, 0.045), BARK_, seg=9))
    for d in range(9):
        made.append(pipe([along(0.66 + 0.055 * d), along(0.695 + 0.055 * d)], 0.064, (0.12, 0.030, 0.034), DULL, seg=9))
    for d, r in ((0.36, 0.100), (0.43, 0.080), (0.61, 0.078), (1.17, 0.080)):
        made.append(pipe([along(d - 0.022), along(d + 0.022)], r, OLD_GOLD, GILT, seg=12))
    made.append(spike(along(1.18), along(LONG + 0.14), 0.072, DARK_IRON, WROUGHT, tip=0.006, seg=6))
    made.append(chain([along(1.17) - head(0.05), along(1.20) - head(0.25)], STEEL_F, GILT, 0.09, 0.062, 0.013))
    for o in made:
        o.location = o.location + WAY * LONG - head(z)
    # Round the end of the handle: the head goes up.
    turned_by(HANDLE_END, WAY.cross(Vector((0, 0, 1))), 20 * step, made, 1.0)


OF = {"throws-clapper": [*[(f"throwBell{k}", lambda k=k: bell_in_air(k)) for k in range(12)], ("throwBellDown", bell_down)],
      "throws-morel": [(f"throwSpore{k}", lambda k=k: spore(k)) for k in range(8)],
      "throws-hog": [*[(f"throwIce{k}", lambda k=k: ice(k)) for k in range(3)], ("throwIceDown", ice_down)],
      "throws-king": [("throwLantern", lantern_in_air), ("throwLanternDown", lantern_down), *[(f"throwHammer{k}", lambda k=k: hammer(k)) for k in range(5)]]}


def render_entry(entry, out, only):
    scene.render.use_persistent_data = False
    pictures(OF[entry["id"]], out, only, entry["samples"])
