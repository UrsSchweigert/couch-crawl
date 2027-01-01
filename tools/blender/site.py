"""Pictures for the website (apps/site): whole scenes made of the game's own figures and stones,
with a camera and lamps of their own. Not part of the game: pack.py leaves them out."""
include("warrior.py")
make_hero = {"warrior": make_warrior}
include("heroes.py")
make_hero.update(HEROES)
include("battlemage.py")
include("rogue.py")
make_hero.update({"battlemage": make_battlemage, "rogue": make_rogue})
include("redress.py")
include("final.py")

CLASS_SCALE = 0.55
# The players' colours (packages/protocol/src/colors.ts), as light.
TEAM_COLORS = (0xB8741A, 0x5B8FAE, 0x2F7A5C, 0xBFA93A, 0x2B5684, 0x9C4318, 0x8F5576, 0xCFC6B0, 0x63479C, 0x99262B)
WARM, COLD, VIOLET = (1.0, 0.56, 0.22), (0.45, 0.62, 1.0), (0.62, 0.25, 1.0)
kept, lamps_ = [], []


def light(hex_):
    return tuple(((hex_ >> s & 255) / 255) ** 2.2 for s in (16, 8, 0))


def keep(place=None):
    """Takes what was just built out of the builders' list, as copies at a place of the scene."""
    bpy.context.view_layer.update()
    place = place or Matrix()
    out = []
    for o in objs:
        if o.type != "MESH" or not o.visible_camera or o.hide_render:
            continue
        c = o.copy()
        c.data = o.data.copy()
        c.parent = None
        c.matrix_world = place @ o.matrix_world
        scene.collection.objects.link(c)
        out.append(c)
    kept.extend(out)
    return out


def build(make, at=(0, 0, 0), turn=0.0, scale=1.0):
    """Builds a piece at the origin and leaves a copy of it at its place."""
    clear()
    make()
    made = keep(Matrix.Translation(at) @ Matrix.Rotation(turn, 4, "Z") @ Matrix.Scale(scale, 4))
    clear()
    return made


def party(members):
    """Heroes as (class, colour, clip, time, place, turn); a turn of 0 looks along -Y."""
    for kind in dict.fromkeys(m[0] for m in members):
        clear()
        turner = empty()
        figure_, pose_at = make_hero[kind](turner)
        for _, color, clip, t, at, turn in [m for m in members if m[0] == kind]:
            count = {"idle": 8, "run": 8, "swing": 8, "down": 6}[clip]
            frames = simulate(figure_, pose_at, clip, count)
            i = round(t * (count if clip in ("idle", "run") else count - 1)) % count
            figure_.apply(figure_.solve(pose_at(clip, t)), frames[i], None)
            k = CLASS_SCALE * figure_.b.size
            for c in keep(Matrix.Translation(at) @ Matrix.Rotation(turn, 4, "Z") @ Matrix.Scale(k, 4)):
                if c.get("cloth"):
                    c.color = (*(min(1, v * 1.15) for v in light(TEAM_COLORS[color])), 1)
        clear()


def fiend(make, pose_, clip, t, at, turn, scale):
    def made():
        model = make(empty())
        pose_(model, clip, t)
    return build(made, at, turn, scale)


def lamp(at, color, watts, size=0.12):
    data = bpy.data.lights.new("site", "POINT")
    data.color, data.energy, data.shadow_soft_size = color, watts, size
    o = bpy.data.objects.new("site", data)
    o.location = at
    scene.collection.objects.link(o)
    lamps_.append(o)


def area(at, to, color, watts, size):
    data = bpy.data.lights.new("site", "AREA")
    data.color, data.energy, data.size = color, watts, size
    o = bpy.data.objects.new("site", data)
    o.location = at
    o.rotation_euler = (Vector(at) - Vector(to)).to_track_quat("Z", "Y").to_euler()
    scene.collection.objects.link(o)
    lamps_.append(o)


def glow(color, strength):
    """Light only: the lamp that stands for a fire must not bleach its flames."""
    m = bpy.data.materials.new("glow")
    m.use_nodes = True
    base = m.node_tree.nodes["Principled BSDF"].inputs
    base["Base Color"].default_value = (0, 0, 0, 1)
    base["Specular IOR Level"].default_value = 0
    base["Emission Color"].default_value = (*color, 1)
    base["Emission Strength"].default_value = strength
    return m


def fire(at, scale=1.0, colors=((1.0, 0.20, 0.01), (1.0, 0.42, 0.03), (1.0, 0.72, 0.22))):
    """Three nested tongues of flame."""
    rng = random.Random(int(at[0] * 100) + 7)
    for (r, high, hot), color in zip(((0.085, 0.36, 1.3), (0.06, 0.27, 2.2), (0.036, 0.17, 3.6)), colors):
        rows = 14
        for k in range(3):
            bend, late = rng.uniform(-0.05, 0.05), rng.uniform(0, 6)
            x, tall = (k - 1) * r * 0.75, high * (1.0 if k == 1 else rng.uniform(0.55, 0.75))
            rings = []
            for i in range(rows):
                v = i / (rows - 1)
                rings.append((v * tall, x * (1 - 0.6 * v) + bend * v * v + 0.018 * math.sin(v * 5 + late), 0.0,
                              max(0.001, r * 0.8 * math.sqrt(v + 0.04) * (1 - v) ** 0.8 * 1.5),
                              max(0.001, r * 0.7 * math.sqrt(v + 0.04) * (1 - v) ** 0.8 * 1.5)))
            loft(rings, color, glow(color, hot), dent=0.0, sub=0)
    keep(Matrix.Translation(at) @ Matrix.Scale(scale, 4))
    clear()


def paving(x0, x1, y0, y1, z=0.0):
    """Flagstones over whole tiles."""
    clear()
    n = PATCH * 2
    box(((x1 - x0) + 4, (y1 - y0) + 4, 0.06), ((x0 + x1) / 2, (y0 + y1) / 2, -0.075), (0.05, 0.043, 0.036))
    for i, j, w, h, seed in _flags():
        for a in range(-6, 7):
            for b in range(-6, 7):
                x, y = (i + a * n + w / 2) * CELL, -(j + b * n + h / 2) * CELL
                if x0 - 1 < x < x1 + 1 and y0 - 1 < y < y1 + 1:
                    flagstone(i, j, w, h, seed).location += Vector((a * n * CELL, -b * n * CELL, 0))
    keep(Matrix.Translation((0, 0, z)))
    clear()


def masonry(x0, x1, y, high, seed=3, gap_=None, tone=1.0):
    """A wall across the picture, course by course; `gap_` is an arch (middle, half width, spring)."""
    rng = random.Random(seed)
    clear()
    z = 0.0
    while z < high:
        h = rng.uniform(0.17, 0.25)
        x = x0 - rng.uniform(0, 0.4)
        while x < x1:
            w = rng.uniform(0.28, 0.6)
            inside = False
            if gap_:
                mid, half, spring = gap_
                reach = half if z + h / 2 < spring else math.sqrt(max(0, half ** 2 - (z + h / 2 - spring) ** 2))
                inside = x + w > mid - reach and x < mid + reach
                if inside and x < mid - reach - 0.12:
                    w, inside = mid - reach - x, False
                elif inside and x + w > mid + reach + 0.12:
                    x, w, inside = mid + reach, x + w - mid - reach, False
            if not inside:
                block((w - 0.014, 0.22, h - 0.014), (x + w / 2, y + rng.uniform(-0.012, 0.012), z + h / 2),
                      tuple(c * tone for c in hue(rng, STONE)), rng.randrange(1 << 30), r=0.022, step=0.05,
                      moss=0.25 if rng.random() < 0.15 else 0.0, crack=float(rng.random() < 0.2))
            x += w
        z += h
    # What shows through the joints; none behind the opening.
    if gap_:
        mid, half, spring = gap_
        for a, b in ((x0, mid - half), (mid + half, x1)):
            box((b - a, 0.12, high), ((a + b) / 2, y + 0.05, high / 2), GROUT)
        box((2 * half, 0.12, max(0.05, high - spring - half)), (mid, y + 0.05, (high + spring + half) / 2), GROUT)
    else:
        box((x1 - x0, 0.12, high), ((x0 + x1) / 2, y + 0.05, high / 2), GROUT)
    keep()
    clear()


def arch(mid, y, half, spring, wide=0.2):
    """Dressed stones round an opening."""
    rng = random.Random(12)
    clear()
    for side in (-1, 1):
        z = 0.0
        while z < spring - 0.01:
            h = min(rng.uniform(0.2, 0.27), spring - z)
            block((wide, 0.32, h - 0.012), (mid + side * (half + wide / 2 - 0.03), y, z + h / 2), hue(rng, DRESSED, 0.9, 1.1),
                  rng.randrange(1 << 30), r=0.024, crack=float(rng.random() < 0.3))
            z += h
    n = 15
    r_ = half + wide / 2 - 0.03
    for i in range(n):
        a = math.pi * (i + 0.5) / n
        block((wide + 0.02, 0.36 if i == n // 2 else 0.32, math.pi * r_ / n - 0.008), (mid + r_ * math.cos(a), y, spring + r_ * math.sin(a)),
              hue(rng, DRESSED, 0.95, 1.2), rng.randrange(1 << 30), r=0.022, rot=(0, -a, 0))
    keep()
    clear()


def steps(half, y0, tread, rise, count):
    """A broad flight across the picture, rising away from the viewer."""
    rng = random.Random(29)
    clear()
    for i in range(count):
        x = -half
        while x < half - 0.01:
            w = min(rng.uniform(0.55, 0.95), half - x)
            if half - x - w < 0.3:
                w = half - x
            high = rise * (i + 1)
            block((w - 0.012, tread + 0.04, high), (x + w / 2, y0 + tread * (i + 0.5) + 0.01, high / 2),
                  hue(rng, DRESSED, 0.85, 1.05), rng.randrange(1 << 30), r=0.024, chip=0.018, step=0.05,
                  crack=float(rng.random() < 0.25), moss=0.06)
            x += w
    top = rise * count
    box((2 * half, 3, top), (0, y0 + tread * count + 1.5, top / 2 - 0.01), (0.12, 0.10, 0.08))
    keep()
    clear()


def look(at, to, lens, wide, high, focus=None, stop=2.8):
    cam_data.type = "PERSP"
    cam_data.lens, cam_data.sensor_width = lens, 36
    cam_data.sensor_fit = "HORIZONTAL"
    cam.location = at
    cam.rotation_euler = (Vector(at) - Vector(to)).to_track_quat("Z", "Y").to_euler()
    scene.render.resolution_x, scene.render.resolution_y = wide, high
    if focus:
        cam_data.dof.use_dof = True
        cam_data.dof.focus_distance = (Vector(focus) - Vector(at)).length
        cam_data.dof.aperture_fstop = stop


def team_photo():
    """Ten colleagues on the stairs, by torchlight, as for a photo."""
    paving(-4, 4, -4, 1)
    steps(1.75, 0.0, 0.42, 0.17, 4)
    gap_ = (0, 0.78, 1.42)
    masonry(-4, 4, 1.95, 4.2, gap_=gap_)
    arch(0, 1.88, gap_[1], gap_[2])
    for x in (-1.62, 1.62):
        build(fire_bowl, (x * 1.12, -0.42, 0), scale=1.15)
        fire((x * 1.12, -0.42, 0.56), 1.15)
        lamp((x * 1.10, -0.50, 0.95), WARM, 34, 0.10)
    for x in (-1.42, 1.42):
        build(lambda: banner("x"), (x, 1.82, 0.72), scale=1.5)
    face_ = lambda x, y: math.atan2(-x, y + 5.2) * 0.8
    rows = (
        (-0.34, 0.0, (("warrior", 0, -0.66), ("cleric", 7, -0.03), ("warrior", 9, 0.62))),
        (0.22, 0.17, (("ranger", 2, -0.98), ("warrior", 4, -0.36), ("ranger", 3, 0.30), ("cleric", 8, 0.95))),
        (1.06, 0.51, (("cleric", 6, -0.68), ("warrior", 1, 0.0), ("ranger", 5, 0.66))),
    )
    who, n = [], 0
    for y, z, row in rows:
        for kind, color, x in row:
            who.append((kind, color, "idle", (n * 0.37) % 1, (x, y + 0.05 * math.sin(n * 2.1), z), face_(x, y) + 0.12 * math.sin(n * 1.7)))
            n += 1
    party(who)
    # Daylight through the arch, and a soft light on their faces.
    area((0, 4.6, 2.6), (0, 0, 0.6), (1.0, 0.74, 0.40), 420, 1.6)
    area((-1.5, -3.6, 2.3), (0, 0, 0.75), (1.0, 0.80, 0.60), 105, 1.2)
    box((9, 0.05, 7), (0, 6.5, 2.5), (1.0, 0.50, 0.13), emit=0.75)
    keep()
    clear()
    # Everybody wants to be in the picture.
    make, pose_ = FIENDS["mudling"]
    fiend(make, pose_, "walk", 0.3, (0.93, -0.98, 0), -0.40, 0.46)
    set_world((0.30, 0.38, 0.62), 0.05)


def everyone_has_a_job():
    """Four against a pack: one holds them, two strike, one gets a colleague back up."""
    paving(-5, 5, -4, 4)
    masonry(-6, 6, 2.6, 3.4, seed=8, gap_=(-1.3, 0.62, 1.05), tone=0.8)
    arch(-1.3, 2.52, 0.62, 1.05)
    build(lambda: banner("x"), (1.1, 2.48, 0.62), scale=1.5)
    for x, y in ((-2.55, 1.75), (2.7, 1.5)):
        build(fire_bowl, (x, y, 0), scale=1.15)
        fire((x, y, 0.56), 1.2)
        lamp((x * 0.97, y - 0.15, 1.0), WARM, 60, 0.10)
    build(barrel, (2.05, 1.9, 0), 0.4, 1.1)
    build(crate, (1.55, 2.05, 0), 0.2, 1.1)
    right = math.pi / 2
    party((
        ("warrior", 9, "swing", 0.43, (0.25, -0.35, 0), right - 0.35),
        ("ranger", 2, "swing", 0.15, (-0.55, 0.75, 0), right - 0.15),
        ("warrior", 4, "down", 1.0, (-1.05, -0.55, 0), right - 0.75),
        ("cleric", 3, "swing", 0.45, (-1.72, -0.30, 0), right - 0.35),
    ))
    # The light of the hand that helps.
    lamp((-1.25, -0.75, 0.62), (0.62, 1.0, 0.42), 9, 0.08)
    lamp((-1.45, -0.20, 1.15), (1.0, 0.86, 0.45), 9, 0.06)
    pack = (("mudling", "attack", 0.4, (1.12, -0.62, 0), 0.62), ("mudling", "walk", 0.2, (1.32, 0.10, 0), 0.62),
            ("puffcap", "attack", 0.5, (2.0, 0.62, 0), 0.68), ("boulderback", "charge", 0.3, (2.12, -0.38, 0), 0.80),
            ("mudling", "walk", 0.7, (1.72, -1.05, 0), 0.58))
    for name, clip, t, at, scale in pack:
        make, pose_ = FIENDS[name]
        fiend(make, pose_, clip, t, at, -right + 0.35, scale)
    lamp((2.6, -0.6, 1.4), COLD, 26, 0.3)
    area((-0.6, -4.0, 2.8), (0.2, 0, 0.5), (1.0, 0.82, 0.64), 85, 1.6)
    set_world((0.30, 0.38, 0.62), 0.05)


def before_the_king():
    """Seven of them, seen from behind, and what waits at the bottom."""
    paving(-6, 6, -4, 5)
    masonry(-7, 7, 4.6, 5.2, seed=15, tone=0.55)
    for x in (-2.7, 2.7):
        build(pillar, (x, 2.9, 0), scale=2.2)
    fiend(finalboss, pose_finalboss, "attack", 0.4, (0, 2.1, 0.10), 0.0, 1.42)
    for x in (-1.95, 1.95):
        build(lambda: final_brazier(True), (x, 1.1, 0), scale=1.05)
        lamp((x * 0.9, 0.55, 1.5), VIOLET, 42, 0.12)
    build(lambda: final_plate(True), (0, 0.55, 0.0), scale=1.3)
    lamp((0, 0.5, 0.45), (1.0, 0.66, 0.24), 20, 0.25)
    back = math.pi
    party((
        ("warrior", 9, "idle", 0.1, (-0.32, -0.55, 0), back + 0.10),
        ("cleric", 7, "idle", 0.5, (0.22, -0.85, 0), back - 0.05),
        ("warrior", 0, "idle", 0.7, (0.72, -0.50, 0), back - 0.15),
        ("ranger", 2, "swing", 0.15, (-0.92, -0.72, 0), back - 0.25),
        ("cleric", 8, "idle", 0.2, (-1.42, -0.95, 0), back + 0.30),
        ("ranger", 3, "swing", 0.12, (1.28, -0.80, 0), back + 0.30),
        ("warrior", 4, "idle", 0.4, (1.80, -0.62, 0), back - 0.35),
    ))
    area((0, 4.2, 3.6), (0, 0, 0.6), (0.55, 0.38, 1.0), 210, 1.4)
    area((-2.2, -4.0, 2.6), (0, -0.6, 0.6), (1.0, 0.72, 0.46), 95, 1.0)
    set_world((0.30, 0.30, 0.62), 0.05)


def alone(kind, color, clip, t, turn):
    """One hero with nothing around, for a cut-out: torchlight from the left, cold light from behind."""
    def make():
        party(((kind, color, clip, t, (0, 0, 0), turn),))
        area((-1.7, -3.2, 2.3), (0, 0, 0.6), (1.0, 0.76, 0.52), 95, 1.0)
        area((1.9, 2.2, 2.2), (0, 0, 0.7), (0.50, 0.66, 1.0), 120, 0.9)
        set_world((0.30, 0.38, 0.62), 0.12)
    return make


FULL = ((0.0, -5.4, 1.05), (0.0, 0.0, 0.62), 172, (1000, 1200), None)
SCENES = {
    # id: (builder, camera at, looks to, lens, pixels, in focus)
    "site-team": (team_photo, (0.0, -5.6, 1.25), (0.0, 0.2, 0.93), 71, (1560, 1851), None),
    "site-jobs": (everyone_has_a_job, (0.15, -5.4, 1.75), (0.15, 0.1, 0.56), 41, (1800, 1125), None),
    "site-king": (before_the_king, (0.0, -5.0, 1.05), (0.0, 0.6, 1.22), 33, (2000, 1000), None),
    "site-warrior": (alone("warrior", 9, "idle", 0.1, 0.45), *FULL),
    "site-cleric": (alone("cleric", 3, "idle", 0.2, 0.25), *FULL),
    "site-ranger": (alone("ranger", 2, "swing", 0.15, 0.95), *FULL),
    "site-battlemage": (alone("battlemage", 4, "idle", 0.1, 0.3), *FULL),
    "site-rogue": (alone("rogue", 5, "idle", 0.1, 0.35), *FULL),
}


def render_entry(entry, out, only):
    make, at, to, lens, (wide, high), focus = SCENES[entry["id"]]
    if only and not only.fullmatch(entry["id"]):
        return
    kept.clear()
    make()
    look(at, to, lens, wide, high, focus)
    scene.render.film_transparent = entry.get("cutout", False)
    scene.render.resolution_percentage = int(os.environ.get("PERCENT", 100))
    scene.cycles.max_bounces = 6
    scene.view_settings.view_transform = "AgX"
    scene.view_settings.look = "AgX - Medium High Contrast"
    scene.view_settings.exposure = entry.get("exposure", 0)
    shot(os.path.join(out, entry["id"] + ".png"), int(os.environ.get("SAMPLES", entry["samples"])), True, True)
