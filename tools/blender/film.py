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


def strength(m):
    return m.node_tree.nodes["Principled BSDF"].inputs["Emission Strength"]


FILMS = {"intro_clapper": clapper_film}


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
