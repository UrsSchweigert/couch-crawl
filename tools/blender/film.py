"""The introductions of the bosses (docs/specs/run.md): scenes made of the game's own figures and
stones like the website's (site.py), 12 pictures a second. The camera stands still, for the game
moves it (apps/game/src/intro.ts), so there is a margin round what matters. Between two pictures the
figure's movement is blurred. Several processes can share the pictures (DIRS, `shares` in the
manifest). PERCENT and SAMPLES make a quick look. Then: tools/blender/film.sh <id>"""
include("site.py")

FPS = 12


def smooth(a, b, t):
    """0 before a, 1 after b, and eased between."""
    return ease((t - a) / (b - a))


def ringing(t, start, every, fade):
    """A swing that begins with full force and dies down."""
    return math.cos(2 * math.pi * (t - start) / every) * math.exp(-(t - start) / fade) if t >= start else 0.0


# ---------------------------------------------------------------- Old Clapper
TOLL, STEPS = 2.5, (3.5, 4.3, 5.1)
STRIDE, SIZE_ = 0.17, 1.7


def crypt_hall():
    """The end of a long cellar; four fire bowls that burn low until the bell tolls."""
    paving(-5, 5, -5, 4)
    masonry(-6.5, 6.5, 3.9, 5.4, seed=21, gap_=(0, 1.25, 1.9), tone=0.7)
    arch(0, 3.8, 1.25, 1.9, wide=0.3)
    for x in (-2.75, 2.75):
        for y in (2.5, -0.6):
            build(pillar, (x, y, 0), 0.1 * y, 2.6)
            # What it carries, up into the dark.
            build(pillar, (x, y, 2.55), 0.7, 2.6)
    fires = []
    for x, y in ((-1.95, 1.9), (1.95, 1.9), (-2.35, -1.5), (2.35, -1.5)):
        build(fire_bowl, (x, y, 0), scale=1.3)
        before = len(kept)
        fire((x, y, 0.62), 1.35)
        lamp((x * 0.95, y - 0.1, 1.15), WARM, 60, 0.12)
        fires.append(([(o, o.matrix_world.copy()) for o in kept[before:]], lamps_[-1].data))
    build(candles, (-1.25, 0.9, 0), 0.4, 1.3)
    build(lambda: rubble(4, 22, 0.55), (2.5, 0.75, 0), scale=1.2)
    build(lambda: rubble(9, 16, 0.4), (-2.6, 0.7, 0), scale=1.2)
    build(bones, (1.45, -0.9, 0), 0.6, 1.2)
    build(crate, (-2.55, 1.45, 0), 0.3, 1.3)
    # Cold light through the arch behind it, and a little on it from the front.
    area((0, 6.4, 3.0), (0, 0.5, 1.2), COLD, 330, 2.0)
    box((9, 0.05, 7), (0, 7.4, 2.5), (0.05, 0.09, 0.2), emit=0.5)
    keep()
    clear()
    area((-2.6, -5.6, 3.2), (0, 0, 1.2), (0.75, 0.70, 1.0), 60, 1.6)
    front = lamps_[-1].data
    # The toll itself.
    lamp((0, -0.9, 1.0), VIOLET, 0, 0.3)
    return fires, front, lamps_[-1].data


def pose_bell(n, t):
    """Asleep, awake, far back, the toll, and three heavy steps."""
    b, tongue = n["body"], n["tongue"]
    back = smooth(1.4, 2.25, t) * (1 - smooth(2.3, TOLL, t))
    toll = ringing(t, TOLL, 0.8, 0.55)
    walk = min(max((t - 2.7) / 0.8, 0), 3)
    w = math.pi * walk
    s, c = math.sin(w), math.cos(w)
    # The way done: every step begins and ends at rest.
    done = math.floor(walk) + (1 - math.cos(math.pi * (walk % 1))) / 2
    n["root"].location = (0, 1.1 - 2 * STRIDE * SIZE_ * done, 0)
    # Landing presses it down.
    drop = 0.07 * sum(math.exp(-((t - at) / 0.11) ** 2) for at in STEPS) + 0.05 * smooth(2.42, TOLL, t) * math.exp(-max(t - TOLL, 0) / 0.15)
    loom = smooth(5.25, 5.8, t)
    breath = 0.012 * math.sin(t * 2.6)
    b.location = (0, 0, 0.05 * abs(s) - drop * 0.6 + breath)
    b.scale = (1 + drop, 1 + drop, 1 - drop)
    b.rotation_euler = (-0.05 * smooth(0.9, 1.3, t) + 0.10 * loom, 0.30 * back - 0.24 * toll + 0.10 * s * (1 if int(walk) % 2 else -1), 0)
    tongue.rotation_euler = (0, -0.8 * back + 0.95 * toll - 0.45 * math.sin(w - 0.8) * smooth(2.7, 3.3, t) * (1 - 0.8 * loom), 0)
    stand = smooth(2.7, 2.9, t)
    for side, k in (("l", 1), ("r", -1)):
        n["leg." + side].location = (k * 0.26, k * STRIDE * c * stand, 0.40 + max(0, k * s) * 0.12)
        raised = 1.9 * back + 0.5 * abs(toll) + 0.75 * loom
        n["arm." + side].rotation_euler = (k * 0.35 * c * stand * (1 - loom), -k * raised, 0)
    # Nothing on it stirs until it wakes; the toll throws everything out and to the side.
    dangle(n, 2 * math.pi * t / 1.6, 0.40 * toll - 0.25 * back, still=smooth(1.0, 1.5, t) * (1 - 0.6 * loom),
           lift=0.35 * smooth(TOLL - 0.05, TOLL + 0.1, t) * math.exp(-max(t - TOLL - 0.1, 0) / 0.5) + 2.0 * drop)


def clapper_film():
    include("clapper.py")
    fires, front, flash = crypt_hall()
    root = empty()
    root.scale = (SIZE_,) * 3
    n = clapper(root)
    n["root"] = root
    glow_ = [m for m in {o.data.materials[0] for o in objs if o.type == "MESH"} if strength(m).default_value > 0]
    base = [strength(m).default_value for m in glow_]
    # The toll runs over the floor.
    wave = [ring((0, 1.0, 0.03), 1.0, 0.012 + 0.01 * k, VIOLET, rot=(0, 0, 0)) for k in range(2)]
    for o in wave:
        o.data.materials[0] = mat(VIOLET, emit=3.0)

    def pose(t):
        pose_bell(n, t)
        for k, o in enumerate(wave):
            since = max(t - TOLL - 0.14 * k, 0)
            o.scale = (0.4 + 7.5 * since,) * 2 + (1,)

    def light_(t):
        awake = smooth(0.7, 0.85, t) * (0.35 if 0.95 < t < 1.1 else 1.0)
        tolled = 1.0 if t >= TOLL else 0.0
        burst = math.exp(-(t - TOLL) / 0.28) * tolled
        for m, was in zip(glow_, base):
            strength(m).default_value = was * (0.015 + awake * (0.42 + 0.5 * burst + 0.2 * smooth(5.2, 5.6, t)))
        flash.energy = 260 * burst + 9 * awake
        front.energy = 5 + 55 * smooth(TOLL, TOLL + 0.5, t)
        rng = random.Random(round(t * FPS))
        for i, (flames, data) in enumerate(fires):
            late = TOLL + (0.05 if i < 2 else 0.2)
            up = 0.05 + (0.95 * smooth(late, late + 0.15, t) + 0.35 * math.exp(-((t - late - 0.2) / 0.15) ** 2)) * (t >= late)
            data.energy = 62 * up * rng.uniform(0.88, 1.08)
            for o, at in flames:
                # The tongues were built standing at the bowl: they grow out of it.
                tall = max(0.25, up) * rng.uniform(0.86, 1.12)
                o.matrix_world = at @ Matrix.Diagonal((max(0.5, up) ** 0.5, 1, tall, 1))
        for k, o in enumerate(wave):
            o.hide_render = not 0 < t - TOLL - 0.14 * k < 0.75

    set_world((0.20, 0.24, 0.55), 0.045)
    look((0, -7.4, 1.15), (0, 0, 1.42), 35, 1280, 720)
    return pose, light_


# ---------------------------------------------------------------- shared by the other three
# surface.py has a paving of its own.
flagged = paving


def tinted_stone(made, tint, moss=0.0):
    """Gives the stones of a place its colour, and more moss than they were built with."""
    for o in made:
        o.color = (*(c * t for c, t in zip(o.color, tint)), 1)
        if moss:
            o["moss"] = o.get("moss", 0.0) + moss


def glowing(made, own=False):
    """What shines of these objects, as (strength, what it was built with). `own`: not together with
    other lamps of the same make."""
    if own:
        copies = {}
        for o in made:
            m = o.data.materials[0]
            copies[m] = copies.get(m) or m.copy()
            o.data.materials[0] = copies[m]
    found = {o.data.materials[0] for o in made if o.type == "MESH" and o.data.materials}
    found = [m for m in found if m.node_tree.nodes.get("Principled BSDF") and strength(m).default_value > 0]
    return [(strength(m), strength(m).default_value) for m in found]


def shine(lights, k):
    for socket, was in lights:
        socket.default_value = was * k


def _mist_material(tint):
    """A soft ball of breath, dust or snow. It shines a little by itself, for lamps would show it as
    a ball. Of its object's colour red is how thick it is, green how light."""
    n = Nodes("mist")
    facing_ = n.new("ShaderNodeLayerWeight")
    facing_.inputs["Blend"].default_value = 0.5
    middle = n.math("POWER", n.math("SUBTRACT", 1.0, facing_.outputs["Facing"]), 2.2)
    thick = n.new("ShaderNodeSeparateXYZ")
    n.put(thick.inputs[0], n.color())
    n.put(n.out.inputs["Alpha"], n.math("MULTIPLY", n.math("MULTIPLY", middle, thick.outputs[0]), n.ramp(n.noise(3.5, 3), 0.3, 0.7, 0.35, 1.0)))
    n.out.inputs["Base Color"].default_value = (0, 0, 0, 1)
    n.out.inputs["Emission Color"].default_value = (*tint, 1)
    n.put(n.out.inputs["Emission Strength"], thick.outputs[1])
    n.out.inputs["Specular IOR Level"].default_value = 0
    return n.material


class Puffs:
    """Balls of mist, each (from when, for how long, from where, how far it drifts, size at first and
    at last, how thick)."""

    def __init__(self, puffs, tint):
        look_ = _mist_material(tint)
        self.all = []
        for k, puff in enumerate(puffs):
            o = ball(1.0, (0, 0, 0), (1, 1, 1))
            o.data.materials[0] = look_
            o["off"] = [k * 3.1, k * 1.7, k * 0.9]
            o.visible_shadow = o.visible_diffuse = o.visible_glossy = False
            self.all.append((o, *puff))

    def pose(self, t):
        for o, start, long, at, way, small, large, _ in self.all:
            k = min(max((t - start) / long, 0), 1)
            slows = 1 - (1 - k) ** 2
            o.location = Vector(at) + Vector(way) * slows
            o.scale = (mix(small, large, slows),) * 3

    def light(self, t, bright):
        for o, start, long, *_, thick in self.all:
            k = (t - start) / long
            o.hide_render = not 0 < k < 1
            o.color = (thick * min(1, k * 6) * (1 - max(k, 0)) ** 1.3 if 0 < k < 1 else 0, bright, 0, 1)


class Sparks:
    """Small things thrown from a place that fall and lie, each (from when, from where, how fast)."""

    def __init__(self, sparks, r, color, emit=0.0, pull=2.2, drag=0.0, float_=0.0):
        self.all = []
        self.pull, self.drag, self.float = pull, drag, float_
        for k, (start, at, speed) in enumerate(sparks):
            o = ball(r * (0.6 + 0.8 * (k * 0.618 % 1)), at, color, emit=emit)
            self.all.append((o, start, Vector(at), Vector(speed)))

    def pose(self, t):
        for k, (o, start, at, speed) in enumerate(self.all):
            s = max(t - start, 0)
            far = (1 - math.exp(-self.drag * s)) / self.drag if self.drag else s
            p = at + speed * far - Vector((0, 0, self.pull / 2 * s * s))
            p += Vector((math.sin(1.3 * s + k), math.cos(1.1 * s + 2 * k), 0.6 * math.sin(0.9 * s + 3 * k))) * (self.float * min(1, s))
            p.z = max(p.z, 0.02)
            o.location = p

    def light(self, t):
        for o, start, *_ in self.all:
            o.hide_render = t <= start


# ---------------------------------------------------------------- Mother Morel
STAMP, SUPPER, HER = 3.2, Vector((-1.45, 0.05, 0)), 1.4


def garden():
    """The town's kitchen garden at night: beds nobody picks, and a pot that is always on."""
    flagged(-5, 5, -5, 4)
    masonry(-6.5, 6.5, 3.4, 3.1, seed=33, gap_=(1.75, 0.8, 1.35), tone=0.85)
    arch(1.75, 3.3, 0.8, 1.35, wide=0.24)
    tinted_stone(kept, (0.80, 1.0, 0.78), 0.10)
    include("mossworks.py")
    for x, y, turn, size in ((-2.9, 2.1, 0.0, 3.1), (3.15, 1.9, 1.9, 2.7), (-3.4, -1.0, 2.6, 1.7)):
        build(mushroom, (x, y, 0), turn, size)
    for x, y, turn, size in ((0.05, 2.75, 0.4, 1.7), (-1.55, 2.6, 2.0, 1.6), (3.2, -0.6, 0.9, 1.6)):
        build(planter, (x, y, 0), turn, size)
    for x, y, turn, size in ((-2.35, 1.1, 0.0, 1.5), (2.6, 2.6, 1.0, 1.9), (2.35, 0.9, 2.2, 1.2), (-0.8, 2.9, 3.0, 1.6), (-2.75, -1.75, 4.0, 1.2), (2.9, -1.8, 5.0, 1.1)):
        build(fern, (x, y, 0), turn, size)
    lit = []
    for x, y in ((-2.05, 1.75), (2.3, 1.75), (2.55, -1.15)):
        made = build(glow_lamp, (x, y, 0), x, 1.5)
        lamp((x * 0.97, y - 0.28, 1.15), (0.25, 0.85, 0.90), 40, 0.15)
        lit.append((glowing(made, own=True), lamps_[-1].data))
    # The pot, over embers: the only light at first.
    def pot():
        iron = (0.035, 0.035, 0.045)
        loft([(0.17, 0, 0, 0.18, 0.18), (0.22, 0, 0, 0.33, 0.33), (0.42, 0, 0, 0.44, 0.44), (0.62, 0, 0, 0.41, 0.41), (0.72, 0, 0, 0.36, 0.36)],
             iron, DULL_METAL, caps=False, dent=0.004)
        ring((0, 0, 0.72), 0.385, 0.035, iron, rot=(0, 0, 0))
        dress(objs[-1], DULL_METAL, (0.09, 0.085, 0.09))
        for k in range(3):
            a = 2 * math.pi * k / 3 + 0.5
            spike((0.33 * math.cos(a), 0.33 * math.sin(a), 0.32), (0.44 * math.cos(a), 0.44 * math.sin(a), 0.0), 0.045, iron, DULL_METAL, tip=0.035)
        for k in range(16):
            a, d_ = k * 2.39996, 0.085 * math.sqrt(k)
            ball(0.055, (d_ * math.cos(a), d_ * math.sin(a), 0.03), (1.0, 0.26, 0.03), emit=1.0 if k % 3 else 0.35)
        cone(0.35, 0.35, 0.02, (0, 0, 0.655), (0.30, 0.62, 0.10), emit=0.5)
        for k in range(9):
            a, d_ = k * 2.39996, 0.10 * math.sqrt(k)
            ball(0.045 + 0.012 * (k % 3), (d_ * math.cos(a), d_ * math.sin(a), 0.675), (0.45, 0.80, 0.16), scale=(1, 1, 0.55), emit=0.6)
    build(pot, SUPPER, scale=1.15)
    lamp(SUPPER + Vector((0, -0.05, 1.05)), (0.62, 1.0, 0.28), 26, 0.25)
    broth = lamps_[-1].data
    lamp(SUPPER + Vector((0, -0.45, 0.14)), WARM, 9, 0.10)
    embers = lamps_[-1].data
    # The night over the wall and through the gate.
    box((40, 0.05, 20), (0, 8, 5), (0.018, 0.045, 0.095), emit=0.55)
    rng = random.Random(12)
    for _ in range(60):
        ball(rng.uniform(0.010, 0.022), (rng.uniform(-7, 7), 7.9, rng.uniform(3.4, 7.5)), (0.75, 0.88, 1.0), emit=rng.choice((0.5, 0.9, 1.4)))
    keep()
    clear()
    area((2.2, 5.6, 4.2), (0, 0, 0.9), COLD, 190, 2.0)
    area((-2.2, -5.6, 3.4), (0, 0, 1.2), (0.80, 1.0, 0.72), 70, 1.8)
    return lit, broth, embers, lamps_[-1].data


def pose_cook(n, root, t):
    """At her pot; she hears somebody, turns round, swells, stamps, and comes to serve."""
    b, head, cap = n["body"], n["head"], n["cap"]
    heard = smooth(1.45, 1.75, t)
    turned_ = smooth(1.75, 2.45, t)
    up = smooth(2.35, 2.95, t) * (1 - smooth(3.08, STAMP, t))
    down = smooth(3.08, STAMP, t) * math.exp(-max(t - STAMP, 0) / 0.28)
    walk = min(max((t - 3.75) / 0.62, 0), 2)
    w = math.pi * walk
    s, c = math.sin(w), math.cos(w)
    going = smooth(3.7, 3.85, t) * (1 - smooth(4.95, 5.05, t))
    done = math.floor(walk) + (1 - math.cos(math.pi * (walk % 1))) / 2
    loom = smooth(5.1, 5.6, t)
    stir = 2 * math.pi * t / 1.25
    cooks = 1 - heard
    root.location = (mix(0.15, 0.0, turned_) , 0.75 - 0.62 * done, 0)
    root.rotation_euler = (0, 0, -1.15 * (1 - turned_))
    b.location = (0, 0, 0.06 + 0.04 * up - 0.05 * down + 0.03 * abs(s) * going)
    b.scale = (1 - 0.05 * up + 0.13 * down,) * 2 + (1 + 0.08 * up - 0.13 * down,)
    b.rotation_euler = (0.10 * cooks + 0.24 * down - 0.10 * up + 0.13 * loom, 0.035 * math.sin(stir) * cooks + 0.07 * s * going, 0.05 * c * going)
    # The head is round first.
    head.rotation_euler = (0.16 * cooks - 0.24 * up + 0.2 * down - 0.05 * loom, -0.07 * s * going + 0.16 * loom, 0.75 * heard * (1 - turned_))
    cap.scale = (1 + 0.18 * up - 0.05 * down,) * 2 + (1 - 0.04 * up - 0.12 * down,)
    n["arm.l"].rotation_euler = (-0.95 * cooks - 0.18 * cooks * math.sin(stir) - 0.5 * down - 0.22 * c * going - 0.75 * loom,
                                 -1.7 * up - 0.3 * down + 0.10 * cooks * math.cos(stir), 0)
    n["arm.r"].rotation_euler = (-0.35 * down + 0.22 * c * going, 0.95 * up + 0.12 * down, 0)
    for side, k in (("l", 1), ("r", -1)):
        n["leg." + side].location = (k * 0.28, -0.30 - k * 0.10 * c * going, 0.10 + max(0, k * s) * 0.08 * going)
    rustle(n, 2 * math.pi * t / 1.9, 0.2 * up - 0.12 * going, 0.5 * down - 0.15 * up, 0.35 + 0.65 * smooth(1.7, 2.4, t))
    return stir, cooks


def morel_film():
    lit, broth, embers, front = garden()
    root = empty()
    root.scale = (HER,) * 3
    n = morel(root)
    hers = glowing(objs)
    ladle = empty()
    put(ladle, rod((0, 0, 0), (0, 0, 1.0), 0.026, ROOT, seg=8), orb(0.10, (0, 0, 0.0), ROOT, BARK_, (1, 1, 0.7)))
    dress(ladle.children[0], BARK_, ROOT)
    rng = random.Random(5)
    # The spores she keeps under her hat.
    top = Vector((0, 0.7, 2.1))
    thrown = []
    for k in range(150):
        a, rise = rng.uniform(0, 2 * math.pi), rng.uniform(-0.1, 1.0)
        way = Vector((math.cos(a), math.sin(a) * 0.8, 0))
        thrown.append((STAMP - 0.03 + rng.uniform(0, 0.12), top + way * rng.uniform(0.2, 0.6), (way * rng.uniform(1.5, 5.5) + Vector((0, 0, rise * 2.6)))))
    spores = Sparks(thrown, 0.024, GLOW_, emit=2.6, pull=0.05, drag=1.9, float_=0.12)
    steam = Puffs([(-1.2 + 0.32 * k, 1.9, SUPPER + Vector((rng.uniform(-0.2, 0.2), rng.uniform(-0.1, 0.1), 0.85)), (rng.uniform(-0.15, 0.25), 0.1, 1.25), 0.14, 0.42, 0.20) for k in range(22)]
                  + [(STAMP, 0.9, (0.9 * math.cos(a), 0.7 + 0.9 * math.sin(a), 0.12), (1.1 * math.cos(a), 1.1 * math.sin(a), 0.18), 0.15, 0.55, 0.30) for a in (k * math.pi / 6 for k in range(12))], (0.62, 0.95, 0.50))
    wave = ring((0, 0.7, 0.03), 1.0, 0.012, GLOW_, rot=(0, 0, 0))
    wave.data.materials[0] = mat(GLOW_, emit=2.4)
    wave.modifiers.new("round", "SUBSURF").render_levels = 2

    def pose(t):
        stir, cooks = pose_cook(n, root, t)
        # From her hand into the pot; when she turns it stays, leaning on the rim.
        foot = SUPPER + Vector((0.14 * math.cos(stir), 0.10 * math.sin(stir), 0.62))
        stop = 2 * math.pi * 1.45 / 1.25
        rest_ = SUPPER + Vector((0.14 * math.cos(stop), 0.10 * math.sin(stop), 0.62))
        hand = placed(n["arm.l"], (0.222, -0.150, -0.30), None) if t < 1.55 else ladle["hand"]
        if t < 1.55:
            ladle["hand"] = hand
        hand = Vector(hand)
        if t >= 1.45:
            foot = rest_
            hand = hand.lerp(SUPPER + Vector((0.42, 0.10, 0.95)), smooth(1.55, 1.8, t))
        way = hand - foot
        ladle.location = foot
        ladle.rotation_euler = way.to_track_quat("Z", "Y").to_euler()
        ladle.scale = (1, 1, 1.25)
        spores.pose(t)
        steam.pose(t)
        since = max(t - STAMP, 0)
        wave.scale = (0.8 + 7.0 * since,) * 2 + (1,)

    def light_(t):
        rng = random.Random(round(t * FPS))
        after = 1.0 if t >= STAMP else 0.0
        burst = math.exp(-(t - STAMP) / 0.3) * after
        shine(hers, 0.10 + 0.55 * smooth(1.5, 1.8, t) + 0.35 * burst)
        broth.energy = 26 * rng.uniform(0.92, 1.06) * (1 - 0.35 * smooth(STAMP, STAMP + 0.6, t)) + 90 * burst
        embers.energy = 9 * rng.uniform(0.8, 1.15)
        front.energy = 3 + 92 * smooth(STAMP, STAMP + 0.5, t)
        for k, (lights, data) in enumerate(lit):
            on = smooth(STAMP + 0.06 * k, STAMP + 0.06 * k + 0.12, t)
            shine(lights, 0.03 + 0.97 * on)
            data.energy = 1.0 + 52 * on + 30 * burst
        spores.light(t)
        steam.light(t, 0.16 + 0.25 * burst)
        wave.hide_render = not 0 < t - STAMP < 0.8

    set_world((0.16, 0.30, 0.42), 0.06)
    look((0, -7.4, 1.25), (0, 0, 1.36), 35, 1280, 720)
    return pose, light_


# ---------------------------------------------------------------- the Hoarfrost Hog
STOMP, HALT, HIS, END = 3.0, 4.0, 1.55, -1.0


def ice_house():
    """Where the winter fair was held: the flags still hang over the finishing line."""
    flagged(-5, 5, -5, 5)
    masonry(-6.5, 6.5, 5.2, 5.4, seed=44, gap_=(0, 1.55, 1.75), tone=0.9)
    arch(0, 5.1, 1.55, 1.75, wide=0.32)
    for x in (-2.85, 2.85):
        for y in (3.4, 0.4):
            build(pillar, (x, y, 0), 0.1 * y, 2.7)
            build(pillar, (x, y, 2.65), 0.7, 2.7)
    tinted_stone(kept, (0.72, 0.92, 1.25))
    include("icehouse.py")
    rng = random.Random(8)
    for x, y, turn, size in ((-3.0, 1.9, 0.3, 2.0), (3.15, 2.0, 1.2, 1.8)):
        build(ice_block, (x, y, 0), turn, size)
    for x, y, turn, size in ((-1.95, 4.3, 0.0, 1.9), (2.0, 4.4, 2.0, 1.7), (3.3, -1.0, 1.0, 1.5), (-3.45, -0.9, 3.0, 1.6)):
        build(icicle_pillar, (x, y, 0), turn, size)
    build(frozen_crate, (-2.35, -0.55, 0), 0.4, 1.3)

    def drifts():
        for k in range(46):
            side = -1 if k % 2 else 1
            y = rng.uniform(-3.2, 4.8)
            snow_at(side * rng.uniform(1.75, 3.6), y, rng.uniform(0.18, 0.50), k, -0.05)
        for k in range(26):
            snow_at(rng.uniform(-1.8, 1.8), rng.uniform(-3.2, 4.6), rng.uniform(0.10, 0.24), 60 + k, -0.055)
    build(drifts)

    def hangs():
        x = -5.0
        while x < 5:
            w = rng.uniform(0.5, 0.9)
            block((w - 0.014, 0.34, 0.17), (x + w / 2, 4.98, 3.96), tuple(c * t for c, t in zip(hue(rng, DRESSED), (0.72, 0.92, 1.25))), rng.randrange(1 << 30), r=0.024)
            snow_at(x + w / 2, 4.95, 0.26, int(100 * x) + 900, 4.02)
            x += w
        for k in range(44):
            x = rng.uniform(-5, 5)
            high = 3.9 + rng.uniform(-0.1, 0.1)
            icicle((x, 4.88, high), (x, 4.88, high - rng.uniform(0.25, 0.95)), rng.uniform(0.04, 0.09))
        # A string of pennants from pillar to pillar.
        a, c = Vector((-2.7, 0.35, 3.25)), Vector((2.7, 0.35, 3.25))
        line = sag(a, c, 5.7, 36)
        pipe(line, 0.014, (0.42, 0.34, 0.22), DULL, seg=6)
        colors = (BLANKET, (0.50, 0.36, 0.10), (0.10, 0.22, 0.42))
        for k in range(2, 35, 2):
            p = line[k]
            torn = 1.0 if k % 10 else 0.55
            sheet(lambda u, v, p=p, torn=torn: p + Vector(((u - 0.5) * 0.24 * (1 - v), 0.03 * math.sin(3 * u + 2 * v + p.x), -0.36 * torn * v)),
                  6, 8, lambda u, v, k=k: colors[k // 2 % 3], still=True)
        for k in range(12):
            p = line[3 * k + 1]
            icicle(p, p - Vector((0, 0, rng.uniform(0.08, 0.2))), 0.018)
    build(hangs)
    lit = []
    for x, y in ((-1.75, 2.9), (1.9, 2.9), (-2.05, -0.95), (2.15, -0.95)):
        made = build(lantern, (x, y, 0), 0.0, 1.6)
        lamp((x - 0.1, y - 0.35, 1.2), (0.55, 0.80, 1.0), 40, 0.15)
        lit.append((glowing(made, own=True), lamps_[-1].data))
    area((0, 7.8, 3.4), (0, 1.0, 1.2), COLD, 420, 2.2)
    box((10, 0.05, 7), (0, 9.0, 2.5), (0.10, 0.20, 0.36), emit=0.6)
    keep()
    clear()
    area((-2.6, -5.8, 3.3), (0, 0, 1.1), (0.92, 0.95, 1.0), 85, 1.8)
    return lit, lamps_[-1].data


def pose_racer(n, root, t):
    """Asleep on his feet, awake, two scrapes of the hoof, up, down, and straight at the viewer."""
    b, head = n["body"], n["head"]
    awake = smooth(0.75, 1.0, t)
    scrapes = sum(math.sin(math.pi * min(max((t - at) / 0.5, 0), 1)) ** 2 * (1 if t < at + 0.5 else 0) for at in (1.25, 1.8))
    swing = sum(math.sin(2 * math.pi * min(max((t - at) / 0.5, 0), 1)) for at in (1.25, 1.8))
    up = smooth(2.3, 2.78, t) * (1 - smooth(2.86, STOMP, t))
    down = smooth(2.88, STOMP, t) * math.exp(-max(t - STOMP, 0) / 0.16)
    run = smooth(3.12, 3.25, t) * (1 - smooth(3.82, HALT, t))
    # Slides to a stop on stiff legs.
    skid = smooth(3.82, HALT, t) * (1 - smooth(4.12, 4.6, t))
    far = 0.0 if t < 3.1 else min((t - 3.1) / 0.9, 1)
    far = far ** 1.5 * 0.88 + 0.12 * smooth(HALT, 4.3, t)
    root.location = (0, mix(2.7, END, far), 0)
    w = 2 * math.pi * (t - 3.12) / 0.36
    s, c = math.sin(w), math.cos(w)
    breath = math.sin(2 * math.pi * (t - 4.3) / 0.85) * smooth(4.3, 4.6, t)
    calm = 0.5 * math.sin(2 * math.pi * t / 2.2) * (1 - awake)
    proud = smooth(5.15, 5.55, t)
    b.location = (0, 0.16 * skid - 0.03 * run, 0.55 + 0.08 * up - 0.11 * down + run * (0.09 * abs(s) - 0.03) - 0.05 * skid + 0.012 * (breath + calm))
    b.scale = (1 + 0.08 * down + 0.012 * breath, 1 + 0.05 * down, 1 - 0.08 * down + 0.014 * breath)
    b.rotation_euler = (-0.36 * up + 0.08 * down + run * (0.10 + 0.09 * c) - 0.17 * skid - 0.03 * proud, 0.03 * scrapes, 0)
    head.location = (0, -0.52, 0.04 - 0.05 * (1 - awake))
    head.rotation_euler = (0.42 * (1 - awake) + 0.20 * scrapes - 0.15 * up + 0.30 * down + 0.22 * run - 0.12 * skid + 0.07 * breath * (1 - proud) - 0.24 * proud,
                           0.10 * proud, 0.10 * swing * 0.4)
    for part, y in (("front", -0.30), ("back", 0.40)):
        for side, k in (("l", 1), ("r", -1)):
            leg = n[part + "." + side]
            front = part == "front"
            leg.location = (k * (0.33 + (0.06 * down if front else 0)), y - (0.05 * up if front else 0),
                            0.42 + (0.26 * up if front else 0) + run * max(0, s if front else -s) * 0.17)
            leg.rotation_euler = (run * ((0.85 if front else -0.85) * c + 0.12 * k) + (-0.75 * up - 0.42 * skid if front else 0.20 * up - 0.30 * skid), 0, 0)
    hoof = n["front.l"]
    hoof.location.z += 0.10 * scrapes * (1 if swing > 0 else 0.25)
    hoof.rotation_euler.x += -0.55 * swing
    rattle(n, 2 * math.pi * t / 1.4, 0.2 * up + 1.0 * run - 0.55 * skid, 0.5 * down + 0.25 * skid, 0.25 + 0.75 * awake)


def hog_film():
    lit, front = ice_house()
    root = empty()
    root.scale = (HIS,) * 3
    n = hog(root)
    # His trunk and snout are built with side and height exchanged, which shows from the front.
    for o in objs:
        if o.name.startswith("loft") and o.parent in (n["body"], n["head"]):
            for v in o.data.vertices:
                v.co.x, v.co.z = v.co.z, v.co.x
            o.data.flip_normals()
    his = glowing([o for o in objs if o.type == "MESH" and o.parent is n["head"]])
    rng = random.Random(6)
    kicked = []
    for at in (1.25, 1.8):  # thrown back by the hoof
        kicked += [(at + 0.24 + rng.uniform(0, 0.12), (0.5 + rng.uniform(-0.15, 0.15), 2.0, 0.08), (rng.uniform(-0.6, 0.9), rng.uniform(0.4, 1.8), rng.uniform(0.8, 2.2))) for _ in range(26)]
    for _ in range(80):  # the stomp
        a = rng.uniform(0, 2 * math.pi)
        kicked.append((STOMP, (0.7 * math.cos(a), 1.95 + 0.4 * math.sin(a), 0.06), (2.4 * math.cos(a) * rng.random(), 2.0 * math.sin(a) * rng.random(), rng.uniform(1.0, 3.0))))
    for _ in range(170):  # and the stop
        side = rng.choice((-1, 1))
        kicked.append((3.86 + rng.uniform(0, 0.26), (side * rng.uniform(0.3, 0.8), END - rng.uniform(0.35, 0.85), 0.06),
                       (side * rng.uniform(0.3, 2.6), rng.uniform(-2.2, -0.4), rng.uniform(0.7, 3.2))))
    # Shaken from the vault.
    for _ in range(140):
        kicked.append((STOMP + rng.uniform(0.02, 0.5), (rng.uniform(-3, 3), rng.uniform(-1.5, 4.5), rng.uniform(4.2, 5.2)), (0, 0, -0.4)))
    flakes = Sparks(kicked, 0.026, (0.85, 0.92, 1.0), pull=5.0)
    puffs = []

    def snort(at, y, strong, high=0.74):
        for side in (-1, 1):
            for k in range(3):
                puffs.append((at + 0.05 * k, 0.95, (side * 0.12, y, high), (side * (0.30 + 0.08 * k) * strong, (-0.55 - 0.18 * k) * strong, -0.10 + 0.14 * k), 0.07, 0.30 * strong, 0.55))
    # The snout is this far before him.
    before_ = 1.85
    for at, y, strong in ((0.1, 2.7, 0.7), (0.95, 2.7, 1.0), (1.95, 2.7, 1.1), (4.35, END + 0.05, 1.1), (5.15, END, 1.2)):
        # His head hangs while he sleeps.
        snort(at, y - before_, strong, 0.48 if at < 0.5 else 0.74)
    for a in (k * math.pi / 7 for k in range(14)):
        puffs.append((STOMP, 0.9, (0.6 * math.cos(a), 2.0 + 0.5 * math.sin(a), 0.1), (1.1 * math.cos(a), 0.9 * math.sin(a), 0.2), 0.15, 0.55, 0.45))
    for k in range(16):
        side = -1 if k % 2 else 1
        puffs.append((3.84 + 0.018 * k, 1.15, (side * 0.55, END - 0.45 - 0.02 * k, 0.12), (side * rng.uniform(0.5, 1.5), rng.uniform(-0.9, -0.1), rng.uniform(0.15, 0.7)), 0.16, 0.62, 0.50))
    for k in range(9):  # raised by the run
        puffs.append((3.2 + 0.08 * k, 0.9, ((-1) ** k * 0.45, 2.6 - 0.40 * k, 0.12), ((-1) ** k * 0.4, 0.5, 0.35), 0.14, 0.5, 0.40))
    mist = Puffs(puffs, (0.62, 0.80, 1.0))

    def pose(t):
        pose_racer(n, root, t)
        flakes.pose(t)
        mist.pose(t)

    def light_(t):
        awake = smooth(0.78, 0.9, t) * (0.25 if 1.0 < t < 1.12 else 1.0)
        shine(his, 0.01 + awake * (0.55 + 0.25 * smooth(5.0, 5.5, t)))
        rng = random.Random(round(t * FPS))
        for k, (lights, data) in enumerate(lit):
            # The nearer ones as he passes them.
            at = STOMP if k < 2 else 3.6
            on = 0.06 + 0.94 * smooth(at, at + 0.14, t) + 0.5 * math.exp(-((t - at - 0.16) / 0.12) ** 2)
            shine(lights, min(1.0, on))
            data.energy = 42 * on * rng.uniform(0.96, 1.03)
        front.energy = 4 + 105 * smooth(3.5, 4.1, t)
        flakes.light(t)
        mist.light(t, 0.20 + 0.28 * smooth(3.4, 4.0, t))

    set_world((0.22, 0.34, 0.60), 0.06)
    look((0, -7.4, 1.10), (0, 0, 1.36), 35, 1280, 720)
    return pose, light_


# ---------------------------------------------------------------- the Lantern King
SLAM, KING = 3.2, 1.36


def last_hall():
    """Bare, but for the lights he took."""
    flagged(-6, 6, -5, 5)
    masonry(-7, 7, 4.6, 5.8, seed=15, tone=0.7)
    for x in (-3.0, 3.0):
        build(pillar, (x, 3.3, 0), 0.1, 2.9)
        build(pillar, (x, 3.3, 2.85), 0.7, 2.9)
    tinted_stone(kept, (0.92, 0.82, 1.25))
    fires = []
    for x, y in ((-2.0, 2.3), (2.0, 2.3), (-2.55, -0.9), (2.55, -0.9)):
        build(lambda: final_brazier(False), (x, y, 0), scale=1.35)
        before = len(kept)
        fire((x, y, 0.80), 1.7, ((0.22, 0.02, 1.0), (0.42, 0.10, 1.0), (0.75, 0.42, 1.0)))
        lamp((x * 0.95, y - 0.3, 1.5), VIOLET, 60, 0.14)
        fires.append(([(o, o.matrix_world.copy()) for o in kept[before:]], lamps_[-1].data))
    plates = []
    for a in range(5):
        a = math.pi * (a + 0.5) / 5 + math.pi
        plates.append(glowing(build(lambda: final_plate(True), (1.95 * math.cos(a), 0.55 + 1.75 * math.sin(a), 0.0), a, 0.95)))
    area((0, 3.7, 5.6), (0, 0, 1.4), (0.55, 0.38, 1.0), 200, 1.8)
    clear()
    area((-2.6, -5.8, 3.4), (0, 0, 1.5), (0.88, 0.80, 1.0), 95, 1.8)
    return fires, plates[0], lamps_[-2].data, lamps_[-1].data


def pose_king(n, root, t):
    """Bowed over what he has; the lights go home to him; he looks up, lifts his fists and strikes."""
    b, torso, head, spin, shards, shield = (n[k] for k in ("body", "torso", "head", "spin", "shards", "shield"))
    awake = smooth(1.9, 2.4, t)
    up = smooth(2.35, 2.95, t) * (1 - smooth(3.06, SLAM, t))
    down = smooth(3.06, SLAM, t) * (1 - smooth(3.55, 4.1, t))
    guard = smooth(4.75, 5.3, t)
    w = 2 * math.pi * t / 2.6
    s = math.sin(w)
    root.location = (0, 1.25 - 1.35 * smooth(3.7, 5.0, t), 0)
    b.location = (0, 0, 0.02 + 0.04 * s + 0.08 * up - 0.10 * down)
    b.rotation_euler = (0.12 * (1 - awake) - 0.20 * up + 0.24 * down + 0.10 * smooth(3.7, 4.2, t) * (1 - smooth(4.6, 5.1, t)), 0, 0)
    torso.location, torso.rotation_euler = (0, 0, 0.70), (0.16 * (1 - awake), 0, 0)
    head.rotation_euler = (0.42 * (1 - awake) - 0.10 * up + 0.05 * down + 0.06 * guard, 0, 0)
    # Four points, faster as he wakes.
    spin.rotation_euler = (0, 0, 0.5 * t + 1.2 * max(t - 2.0, 0))
    shards.rotation_euler = (0, 0, 0.35 * t)
    n["core"].scale = (1 + 0.35 * up,) * 2 + ((0.12 + 0.88 * smooth(2.0, 2.25, t)) * (1 + 0.35 * up),)
    for side, k in (("l", 1), ("r", -1)):
        fist = n["fist." + side]
        fist.location = (k * (0.80 - 0.10 * up - 0.42 * down + 0.04 * guard), -0.10 - 0.50 * down - 0.10 * guard,
                         0.92 - 0.16 * (1 - awake) + 0.05 * math.sin(w - 1.0) + 0.42 * up - 0.60 * down + 0.10 * guard)
        fist.rotation_euler = (-1.1 * up + 0.4 * down, 0, 0)
    shield.rotation_euler = (0, 0, 0.8 * max(t - 4.4, 0))
    shield.scale = (mix(0.7, 1.0, guard),) * 3
    blown = 0.45 * down + 0.12 * guard * math.exp(-max(t - 5.0, 0) / 0.4)
    hang_loose(n, w, blown - 0.10 * up, 0.35 * up + 0.30 * smooth(3.7, 4.1, t) * (1 - smooth(4.7, 5.2, t)), 0.4 + 0.6 * awake)


def king_film():
    fires, plates, behind, front = last_hall()
    root = empty()
    root.scale = (KING,) * 3
    n = finalboss(root)
    for o in n["rings"].children:
        o.modifiers.new("round", "SUBSURF").render_levels = 2
    cage = [o for o in n["shield"].children_recursive if o.type == "MESH"]
    caged = glowing(cage)
    # The colours he glows in: candles and lanterns, the eyes, the eye in his chest.
    def of(*colors):
        found = [o for o in objs if o.type == "MESH" and o not in cage and tuple(round(c, 2) for c in inputs_of(o)["Emission Color"].default_value[:3]) in [tuple(round(c, 2) for c in color) for color in colors]]
        return glowing(found)
    candles_, eyes_, heart = of(CANDLE, FLAME_F), of(ARC), of(CORE, (1.0, 0.9, 1.0))
    rng = random.Random(31)
    # The town's lights, on their way to him.
    lights = []
    for k in range(46):
        a = k * 2.39996
        at = Vector((3.6 * math.cos(a) * math.sqrt((k + 1) / 46), -0.4 + 2.6 * math.sin(a) * math.sqrt((k + 1) / 46), rng.uniform(0.25, 3.3)))
        home = Vector((0.33 * math.cos(a), 1.0 + 0.33 * math.sin(a), 2.55))
        o = ball(0.040, (0, 0, 0), (1.0, 0.45, 0.10), scale=(1, 1, 1.35), emit=2.4)
        lights.append((o, at, home, rng.uniform(0.55, 1.35), rng.uniform(0.6, 0.8), rng.uniform(0, 6)))
    pools = []
    for k in range(4):
        lamp((0, 0, 1), WARM, 0, 0.3)
        pools.append(lamps_[-1])
    lamp((0, 0.5, 2.9), WARM, 0, 0.25)
    crown_ = lamps_[-1]
    lamp((0, -0.9, 0.7), VIOLET, 0, 0.3)
    flash = lamps_[-1].data
    wave = [ring((0, 0.35, 0.03), 1.0, 0.012 + 0.01 * k, (1.0, 0.62, 0.16), rot=(0, 0, 0)) for k in range(2)]
    for o in wave:
        o.modifiers.new("round", "SUBSURF").render_levels = 2
        o.data.materials[0] = mat((1.0, 0.62, 0.16), emit=3.0)

    def place_(entry, t):
        o, at, home, start, long, turn = entry
        k = ease((t - start) / long) ** 1.3
        drift = Vector((0.10 * math.sin(1.1 * t + turn), 0.08 * math.cos(0.9 * t + turn), 0.10 * math.sin(1.4 * t + 2 * turn)))
        # Round him once on the way in.
        p = at.lerp(home, k) + drift * (1 - k)
        far = p - Vector((home.x * k, 1.0, p.z))
        bent = 1.6 * k * (1 - k) * 2
        x, y = far.x * math.cos(bent) - far.y * math.sin(bent), far.x * math.sin(bent) + far.y * math.cos(bent)
        return Vector((home.x * k + x, 1.0 + y, p.z)), k

    def pose(t):
        pose_king(n, root, t)
        for entry in lights:
            p, k = place_(entry, t)
            entry[0].location = p
            entry[0].scale = (1 - 0.5 * k,) * 3
        for k, o in enumerate(wave):
            o.scale = (0.5 + 7.0 * max(t - SLAM - 0.13 * k, 0),) * 2 + (1,)

    def light_(t):
        rng = random.Random(round(t * FPS))
        home = 0
        for q, pool in enumerate(pools):
            mine = [place_(e, t) for e in lights if (e[1].x > 0) + 2 * (e[1].z > 1.7) == q]
            out_ = [p for p, k in mine if k < 0.98]
            home += len(mine) - len(out_)
            if out_:
                pool.location = sum(out_, Vector()) / len(out_) + Vector((0, -0.8, 0))
            pool.data.energy = 15 * len(out_) / len(mine) * rng.uniform(0.95, 1.05)
        for e in lights:
            e[0].hide_render = place_(e, t)[1] >= 0.98
        has = home / len(lights)
        shine(candles_, 0.03 + 0.85 * has)
        crown_.location = (0, root.location.y - 0.75, 3.0)
        crown_.data.energy = 55 * has * rng.uniform(0.95, 1.05)
        shine(eyes_, 0.01 + 0.8 * smooth(2.2, 2.32, t))
        burst = math.exp(-(t - SLAM) / 0.28) * (t >= SLAM)
        shine(heart, 0.02 + 0.62 * smooth(2.0, 2.2, t) + 0.4 * burst)
        flash.energy = 280 * burst
        behind.energy = 25 + 175 * smooth(2.0, 3.4, t)
        front.energy = 6 + 95 * smooth(SLAM, SLAM + 0.6, t)
        shine(plates, 0.02 + 0.8 * smooth(SLAM + 0.05, SLAM + 0.2, t))
        for i, (flames, data) in enumerate(fires):
            late = SLAM + (0.05 if i < 2 else 0.2)
            up = (0.95 * smooth(late, late + 0.15, t) + 0.35 * math.exp(-((t - late - 0.2) / 0.15) ** 2)) * (t >= late)
            data.energy = 62 * up * rng.uniform(0.88, 1.08)
            for o, at in flames:
                o.hide_render = up < 0.05
                o.matrix_world = at @ Matrix.Diagonal((max(0.5, up) ** 0.5, 1, max(0.25, up) * rng.uniform(0.86, 1.12), 1))
        guard = smooth(4.75, 5.3, t)
        shine(caged, 0.9 * guard + 0.8 * math.exp(-((t - 5.2) / 0.12) ** 2))
        for o in cage:
            o.hide_render = guard < 0.03
        for k, o in enumerate(wave):
            o.hide_render = not 0 < t - SLAM - 0.13 * k < 0.75

    set_world((0.30, 0.24, 0.55), 0.045)
    look((0, -7.4, 1.15), (0, 0, 1.62), 33, 1280, 720)
    return pose, light_


def inputs_of(o):
    return o.data.materials[0].node_tree.nodes["Principled BSDF"].inputs


def strength(m):
    return m.node_tree.nodes["Principled BSDF"].inputs["Emission Strength"]


FILMS = {"intro_clapper": clapper_film, "intro_morel": morel_film, "intro_hog": hog_film, "intro_king": king_film}


def render_entry(entry, out, only):
    kept.clear()
    pose, light_ = FILMS[entry["id"]]()
    count, shares = entry["frames"], entry["shares"]
    # Two keys a picture, straight lines between them: enough for the blur.
    bpy.context.preferences.edit.keyframe_new_interpolation_type = "LINEAR"
    moving = [o for o in objs if o.type == "EMPTY" or o.parent is None or o.get("moves")]
    # Cloth moves by its shape keys (regalia.py).
    cloth_ = [key for o in moving if o.type == "MESH" and o.data.shape_keys for key in o.data.shape_keys.key_blocks[1:]]
    for half in range(-1, 2 * count + 1):
        pose(half / 2 / FPS)
        for o in moving:
            for path in ("location", "rotation_euler", "scale"):
                o.keyframe_insert(path, frame=half / 2)
        for key in cloth_:
            key.keyframe_insert("value", frame=half / 2)
    # The cores are shared with the other processes.
    scene.render.threads = max(3, (os.cpu_count() or 1) // shares)
    scene.render.use_motion_blur = True
    scene.render.motion_blur_shutter = 0.5
    # Kept data leaves stale copies of moved parts (redress.py).
    scene.render.use_persistent_data = False
    scene.render.film_transparent = False
    scene.render.resolution_percentage = int(os.environ.get("PERCENT", 100))
    scene.cycles.max_bounces = 4
    # Many balls of mist lie behind each other; past the limit they are black.
    scene.cycles.transparent_max_bounces = 128
    scene.view_settings.view_transform = "AgX"
    scene.view_settings.look = "AgX - Medium High Contrast"
    share = os.environ.get("DIRS")
    for i in range(count):
        name = f"{entry['id']}_{i:02d}"
        if (only and not only.fullmatch(name)) or (share and i % shares != int(share)):
            continue
        scene.frame_set(i)
        light_(i / FPS)
        shot(os.path.join(out, name + ".png"), int(os.environ.get("SAMPLES", entry["samples"])), True, True)
