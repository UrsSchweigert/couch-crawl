"""Backgrounds for the team lead's phone app: one large room of each place, seen close and with
nobody in it. The camera looks as in the game (30 degrees above the floor, no perspective) and the
stones and props are the game's own, but it is one scene in one light, so everything stands in the
shade of everything else. What catches the eye is in the upper third and at the edges; below it lies
quiet floor, for the app puts its controls there. Not part of the game: pack.py leaves them out.

A room is its back corner: one wall runs from it down to the right (along x), one down to the left
(along y). PERCENT and SAMPLES make a quick look."""
include("site.py")

# The pale rim takes a figure off the stone behind it; here everything is to sit in its surroundings.
_painted = painted

def painted(name, grain, streak=None, lo=0.7, hi=1.25, edge=1.6, dark=0.5, shine=0.0, rim=0.0, rim_color=(1, 1, 1)):
    return _painted(name, grain, streak, lo, hi, edge, dark, shine * 0.35, rim * 0.1, rim_color)


include("surface.py")
include("landmarks.py")
include("final.py")

# The colour of the hall's fire. A name of its own: fiends.py, included by now, has a VIOLET too.
HALL_VIOLET = (0.42, 0.035, 0.46)

PIXELS = (1290, 2796)
WIDE = 4.1  # what the picture is across, in tiles of the floor
HIGH = WIDE * PIXELS[1] / PIXELS[0]
MARGIN = 0.9  # built beyond the frame, for shadows and light


# ---------------------------------------------------------------- where things are
def spot(u, v, z=0.0):
    """The place on the floor seen at u (-1 left edge, 1 right edge) and v (0 top, 1 bottom)."""
    r, away = u * WIDE / 2, (0.5 - v) * HIGH / math.sin(ELEV)
    return Vector(((r - away) / SQ2, (r + away) / SQ2, z))


def seen(x, y, margin=MARGIN):
    """Whether a place on the floor is in the picture, or near it."""
    r, up = (x + y) / SQ2, (y - x) / SQ2 * math.sin(ELEV)
    return abs(r) < WIDE / 2 + margin and abs(up) < HIGH / 2 + margin


class Room:
    def __init__(self, u, v):
        self.corner = spot(u, v)

    def at(self, along, s, out=0.0, z=0.0):
        """`s` along a wall from the corner, `out` from its middle into the room."""
        return self.corner + (Vector((s, -out, z)) if along == "x" else Vector((out, -s, z)))

    def on(self, make, along, s, z=0.0, scale=1.0):
        return build(lambda: make(along), self.at(along, s, 0, z), scale=scale)

    def walls(self, seed=1):
        rng = random.Random(seed)
        build(lambda: wall_joint(5), self.corner)
        for along in "xy":
            k = 1
            while seen(*self.at(along, k * CELL)[:2], 0.6):
                look_ = int(rng.random() < 0.4)
                build(lambda: wall_run(along, k % PHASES, look_), self.at(along, k * CELL))
                k += 1

    def reach(self, along):
        s = 0
        while seen(*self.at(along, s)[:2], 0.4):
            s += CELL
        return s


# ---------------------------------------------------------------- stone
def fine_grain():
    """So close, stone needs a surface of its own, not colour alone."""
    global FLOOR_MAT
    if STONE_MAT.node_tree.nodes.get("grain"):
        return
    tree = STONE_MAT.node_tree
    at = next(n for n in tree.nodes if n.type == "TEX_NOISE").inputs["Vector"].links[0].from_socket
    noise_ = tree.nodes.new("ShaderNodeTexNoise")
    noise_.inputs["Scale"].default_value, noise_.inputs["Detail"].default_value = 26, 6
    bump = tree.nodes.new("ShaderNodeBump")
    bump.name = "grain"
    bump.inputs["Strength"].default_value, bump.inputs["Distance"].default_value = 0.35, 0.012
    tree.links.new(at, noise_.inputs["Vector"])
    tree.links.new(noise_.outputs[0], bump.inputs["Height"])
    tree.links.new(bump.outputs["Normal"], tree.nodes["Principled BSDF"].inputs["Normal"])
    # The floor is what lies behind the app's controls: the same stone, with quieter blotches.
    FLOOR_MAT = STONE_MAT.copy()
    broad = next(n for n in FLOOR_MAT.node_tree.nodes if n.type == "MAP_RANGE")
    broad.inputs["To Min"].default_value, broad.inputs["To Max"].default_value = 0.84, 1.10


def slabs(bed_=None):
    """The game's flagstones under the whole picture; the patch repeats, the stones' shades do not."""
    clear()
    n = PATCH * 2
    o = box((40, 40, 0.06), (0, 0, -0.085), (0.05, 0.043, 0.036))
    if bed_:
        o.data.materials[0] = bed_
        o.location.z = -0.052
    for i, j, w, h, seed in _flags():
        for a in range(-4, 5):
            for b in range(-4, 5):
                x, y = (i + a * n + w / 2) * CELL, -(j + b * n + h / 2) * CELL
                if seen(x, y):
                    o = flagstone(i, j, w, h, seed)
                    o.location += Vector((a * n * CELL, -b * n * CELL, 0))
                    o.data.materials[0], o["crack"] = FLOOR_MAT, 0.0
                    k = 1 + 0.16 * mnoise.noise(Vector((x * 0.7, y * 0.7, 3))) + 0.05 * random.Random(seed + 31 * a + b).uniform(-1, 1)
                    o.color = (*(c * k for c in o.color[:3]), 1)
    made = keep()
    clear()
    return made


def coat(tint, moss=0.0):
    """All stone so far gets the place's colour, and more or less moss."""
    for o in kept:
        if o.data.materials[0] in (STONE_MAT, FLOOR_MAT):
            o.color = (*(c * t for c, t in zip(o.color, tint)), 1)
            o["moss"] = o.get("moss", 0.0) + moss


# ---------------------------------------------------------------- what covers floor and walls
def field(x, y, seed):
    """Broad, calm patches with ragged edges, about -1 to 1."""
    p = Vector((x, y, seed * 7.3))
    return mnoise.noise(p * 0.75) + 0.36 * mnoise.noise(p * 2.3) + 0.16 * mnoise.noise(p * 6.1) + 0.07 * mnoise.noise(p * 15)


def sheet_over(cover, thick, color, material, step=0.035, lumps=0.012):
    """Snow or earth over the slabs: a sheet that dips under them where `cover` is below 0."""
    clear()
    bm = bmesh.new()
    n, m = int((WIDE + 1.2) / step), int((HIGH + 1.2) / math.sin(ELEV) / step)
    rows = []
    for j in range(m + 1):
        away = (j / m - 0.5) * m * step
        row = []
        for i in range(n + 1):
            r = (i / n - 0.5) * n * step
            x, y = (r - away) / SQ2, (r + away) / SQ2
            c = cover(x, y)
            z = thick * max(-1.0, 1 - math.exp(-3.2 * c)) + lumps * mnoise.noise(Vector((x * 3.1, y * 3.1, 5))) * min(1, max(0, c * 5))
            row.append(bm.verts.new((x, y, z - 0.006)))
        rows.append(row)
    for a, b in zip(rows, rows[1:]):
        for i in range(n):
            bm.faces.new((a[i], a[i + 1], b[i + 1], b[i]))
    dress(_finish(bm, "blanket", material, (0, 0, 0), (0, 0, 0), None, True), material, color)
    keep()
    clear()


def loaf(room, along, thick, drip, color, material, seed=1, wide=0.135):
    """What lies on a wall and hangs over its edge, as far as `drip` in uneven tongues. Returns how
    far it hangs at a place along the wall."""
    long = room.reach(along) + 0.4
    off = seed * 9.1 + (50 if along == "y" else 0)

    def hangs(s):
        k = 0.5 + 0.5 * mnoise.noise(Vector((s * 2.1, off, 0))) + 0.38 * mnoise.noise(Vector((s * 7.5, off, 4)))
        return 0.03 + drip * min(1.0, max(0.0, k)) ** 1.8

    clear()
    bm = bmesh.new()
    count, rows = int(long / 0.022), []
    profile = [i / 10 for i in range(-10, 11)] + [1 + i / 10 for i in range(1, 11)]
    for i in range(count + 1):
        s = -0.14 + long * i / count
        high = thick * (0.75 + 0.5 * mnoise.noise(Vector((s * 1.7, off, 8))))
        row = []
        for t in profile:
            if t <= 1:
                out, z = t * wide, TOP + 0.012 + high * (1 - abs(t) ** 3) - (0.03 if t < -0.95 else 0)
            else:
                k = t - 1
                out = wide + 0.022 * math.sin(math.pi * min(1, k + 0.25)) - 0.045 * k ** 4
                z = TOP + 0.012 - hangs(s) * k
            p = room.at(along, s, out, z)
            bump = 0.010 * mnoise.noise(p * 9)
            row.append(bm.verts.new(p + Vector((bump, -bump, bump))))
        rows.append(row)
    for a, b in zip(rows, rows[1:]):
        for i in range(len(profile) - 1):
            bm.faces.new((a[i], b[i], b[i + 1], a[i + 1]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    dress(_finish(bm, "loaf", material, (0, 0, 0), (0, 0, 0), None, True), material, color, seed)
    keep()
    clear()
    return hangs


def upright(way=(0, 0, 1)):
    """Leaves are lit like the ground they grow on: by their own normals, half of them would be black."""
    way = Vector(way).normalized()
    for o in objs:
        if o.data and o.data.materials[0] == LEAF:
            # The far side of a leaf would be lit from below.
            for p in o.data.polygons:
                if p.normal.dot(Vector(VIEW)) < 0:
                    p.flip()
            o.data.normals_split_custom_set([way] * len(o.data.loops))


# ---------------------------------------------------------------- light
def daylight(color, energy, way=(-0.55, -0.35, 1.0), soft=0.5, shadows=True):
    """An even light from the top left of the picture, for no part of it may be black."""
    data = bpy.data.lights.new("site", "SUN")
    data.color, data.energy, data.angle = color, energy, soft
    data.use_shadow = shadows
    o = bpy.data.objects.new("site", data)
    o.rotation_euler = Vector(way).to_track_quat("Z", "Y").to_euler()
    scene.collection.objects.link(o)
    lamps_.append(o)


def next_door(room, high=1.7):
    """The rooms behind the walls lie in dusk: an unseen roof keeps most of the light off them."""
    c = room.corner
    for size, at in (((8, 24, 0.05), (c.x - 1.05 - 4, c.y, high)), ((24, 8, 0.05), (c.x + 12 - 1.05, c.y + 0.1 + 4, high))):
        o = box(size, at, (0.02, 0.02, 0.02))
        o.visible_camera = False
        kept.append(o)
        objs.remove(o)


def halo(at, r, color, strength):
    """The bloom round a flame or lamp, as the game draws it: adds light, casts none."""
    m = bpy.data.materials.new("halo")
    m.use_nodes = True
    tree = m.node_tree
    tree.nodes.clear()
    new = tree.nodes.new
    at_, long, ramp_, shine_, clear_, both, out = (new("ShaderNode" + k) for k in (
        "TexCoord", "VectorMath", "MapRange", "Emission", "BsdfTransparent", "AddShader", "OutputMaterial"))
    long.operation = "LENGTH"
    ramp_.inputs["From Min"].default_value, ramp_.inputs["From Max"].default_value = 1.0, 0.0
    power = new("ShaderNodeMath")
    power.operation, power.inputs[1].default_value = "POWER", 2.8
    times = new("ShaderNodeMath")
    times.operation, times.inputs[1].default_value = "MULTIPLY", strength
    shine_.inputs[0].default_value = (*color, 1)
    link = tree.links.new
    link(at_.outputs["Object"], long.inputs[0])
    link(long.outputs["Value"], ramp_.inputs["Value"])
    link(ramp_.outputs["Result"], power.inputs[0])
    link(power.outputs[0], times.inputs[0])
    link(times.outputs[0], shine_.inputs[1])
    link(shine_.outputs[0], both.inputs[0])
    link(clear_.outputs[0], both.inputs[1])
    link(both.outputs[0], out.inputs[0])
    bm = bmesh.new()
    bmesh.ops.create_grid(bm, x_segments=1, y_segments=1, size=1)
    # Well before everything, or walls and floor would cut it.
    o = _finish(bm, "halo", m, Vector(at) + Vector(VIEW) * 4, cam.rotation_euler, None, False)
    o.scale = (r, r, r)
    for ray in ("diffuse", "glossy", "shadow", "transmission", "volume_scatter"):
        setattr(o, "visible_" + ray, False)
    kept.append(o)
    objs.remove(o)


def camera():
    cam_data.type, cam_data.sensor_fit, cam_data.ortho_scale = "ORTHO", "HORIZONTAL", WIDE
    cam.location = Vector(VIEW) * 30
    cam.rotation_euler = Vector(VIEW).to_track_quat("Z", "Y").to_euler()
    cam_data.clip_end = 100
    cam_data.dof.use_dof = False
    scene.render.resolution_x, scene.render.resolution_y = PIXELS


def grounded(make):
    def made():
        make()
        above_ground()
    return made


# ---------------------------------------------------------------- the four rooms
def bowl(at, size=1.0, watts=60, colors=None, tone=WARM, bloom=0.5):
    fire((at[0], at[1], at[2] + 0.50 * size), 1.15 * size, **(dict(colors=colors) if colors else {}))
    lamp(Vector(at) + Vector((0.06, -0.06, 1.0 * size)), tone, watts, 0.16)
    halo(Vector(at) + Vector((0, 0, 0.72 * size)), 1.0 * size, tone, bloom)


def crypt_room():
    """The cellar: two casks along the wall, a fire in the corner, the host's banner."""
    room = Room(0.28, 0.17)
    slabs()
    room.walls(3)
    coat((1.16, 0.84, 0.56), -0.5)
    for s in (1.75, 2.95):
        build(cask, room.at("y", s, 0.86))
    build(fire_bowl, room.at("y", 0.62, 0.62))
    bowl(room.at("y", 0.62, 0.62), 1.0, 70)
    room.on(banner, "x", 1.25)
    build(candles, room.at("y", 3.72, 0.5), 0.3)
    daylight((1.0, 0.70, 0.44), 0.42)
    daylight((1.0, 0.62, 0.40), 0.26, shadows=False)
    lamp(spot(0.05, 0.42, 2.3), (1.0, 0.60, 0.28), 125, 0.8)
    # Another fire, out of the picture.
    lamp(spot(1.5, 0.80, 0.9), WARM, 60, 0.3)
    set_world((1.0, 0.72, 0.52), 0.10)
    return room


def moss_room():
    """The garden: a tree that came up through the slabs, a planted bed, mushrooms and a lamp."""
    include("mossworks.py")
    room = Room(-0.30, 0.17)
    slabs()
    room.walls(5)
    coat((0.95, 0.50, 0.30), 0.04)
    for o in kept:
        if o.data.materials[0] == FLOOR_MAT:  # trodden earth lies on the slabs
            o.color = (*(c * k for c, k in zip(o.color[:3], (0.62, 0.78, 0.80))), 1)
    cover = lambda x, y: field(x, y, 2) + 0.30
    sheet_over(cover, 0.04, (0.075, 0.13, 0.04), LEAF, lumps=0.03)
    rng = random.Random(9)
    places = []
    while len(places) < 75000:
        p = spot(rng.uniform(-1.15, 1.15), rng.uniform(-0.04, 1.04))
        c = cover(p.x, p.y)
        if c < -0.05 or rng.random() > 0.25 + c * 4:
            continue
        lush = 0.5 + 0.5 * mnoise.noise(p * 1.4)
        tone = 0.45 + 0.5 * mnoise.noise(p * 1.1 + Vector((9, 3, 1))) + rng.uniform(-0.22, 0.22)
        places.append((p.x, p.y, rng.uniform(0.03, 0.06) + 0.045 * lush * rng.random(), min(0.99, max(0, tone))))
    greens = ((0.09, 0.155, 0.047), (0.105, 0.175, 0.05), (0.12, 0.195, 0.054), (0.14, 0.215, 0.06))
    clear()
    grass(places, greens, rng)
    upright()
    keep()
    clear()
    for along in "xy":
        hangs = loaf(room, along, 0.06, 0.42, (0.075, 0.125, 0.038), LEAF, 3)
        shapes = [[] for _ in greens]
        long = room.reach(along)
        for _ in range(int(long * 2600)):
            s, k = rng.uniform(-0.12, long), rng.uniform(-1, 1.6)
            down = 0 if k < 0 else hangs(s) * k / 1.5
            out = 0.13 * (1 + k * 2) if k < 0 else 0.168 + rng.uniform(-0.012, 0.02)
            p = room.at(along, s, out, TOP + 0.05 - down if k > 0 else TOP + 0.06)
            size = rng.uniform(0.018, 0.034)
            side = Vector((1, 1, 0)).normalized() * size * 0.7
            tip = Vector((rng.uniform(-0.4, 0.4), rng.uniform(-0.4, 0.4), -1.5 if k > 0 else 0.9)) * size + room.at(along, 0, 0.012) - room.corner
            tone = 0.62 - 0.35 * down / 0.4 + rng.uniform(-0.3, 0.3)
            shapes[min(3, max(0, int(tone * 4)))].append((p, p + tip / 2 - side, p + tip, p + tip / 2 + side))
        clear()
        for some, tone in zip(shapes, greens):
            quads(some, tone, LEAF)
        upright(room.at(along, 0, 0.6, 0.8) - room.corner)
        keep()
        clear()
    build(grounded(garden_tree), room.at("x", 3.0, 0.85), 0.5, 1.12)
    for s in (1.55, 2.55):
        build(lambda: bed("y", 0), room.at("y", s - 0.35, 0.42))
    build(table_shrooms, spot(0.70, 0.50))
    build(glow_lamp, room.at("x", 0.75, 0.55))
    p = room.at("x", 0.75, 0.55, 0.72)
    lamp(p + Vector((0.12, -0.12, 0.25)), (0.25, 0.85, 0.90), 26, 0.16)
    halo(p, 0.85, (0.10, 0.75, 0.85), 0.35)
    daylight((0.90, 1.0, 0.74), 1.3, (-0.25, -0.70, 1.0))
    daylight((0.60, 1.0, 0.85), 0.35, shadows=False)
    lamp(spot(0.0, 0.5, 3.4), (0.80, 1.0, 0.70), 120, 1.2)
    set_world((0.55, 0.85, 0.80), 0.28)
    return room


def ice_room():
    """The winter fair: its stall, a stack of cut ice, pennants, and snow over it all."""
    include("icehouse.py")
    room = Room(-0.34, 0.17)
    slabs()
    room.walls(7)
    coat((0.62, 0.84, 1.18), -0.5)
    for o in kept:
        if o.data.materials[0] == FLOOR_MAT:  # under clear ice
            o.color = (*(c * k for c, k in zip(o.color[:3], (0.75, 1.15, 1.30))), 1)
    sheet_over(lambda x, y: field(x, y, 5) + 0.47, 0.05, (0.46, 0.55, 0.69), painted("drifted", 60, None, 0.94, 1.06, 1.1, 0.85), lumps=0.03)
    rng = random.Random(4)
    for along in "xy":
        hangs = loaf(room, along, 0.10, 0.17, (0.62, 0.71, 0.84), SNOW, 6, 0.145)

        def tips():
            s = 0.2
            while s < room.reach(along):
                p = room.at(along, s, 0.14, TOP - hangs(s) * 0.8)
                icicle(p, p - Vector((0, 0, rng.uniform(0.06, 0.22))), rng.uniform(0.010, 0.020), (0.42, 0.68, 0.88), 0.03)
                s += rng.uniform(0.05, 0.22)
        build(tips)
    build(grounded(stall), room.at("x", 2.85, 0.66))
    build(grounded(ice_stack), room.at("y", 1.35, 0.5), 0.1)
    build(grounded(drift), room.at("x", 0.5, 0.26), 0.0, 0.75)
    room.on(flags, "x", 1.35, -0.06)
    build(lantern, room.at("y", 0.55, 0.75))
    p = room.at("y", 0.55, 0.75) + Vector((-0.09, -0.07, 0.72))
    lamp(p + Vector((0.15, -0.15, 0.12)), (0.75, 0.90, 1.0), 26, 0.14)
    halo(p, 0.8, (0.55, 0.80, 1.0), 0.35)
    daylight((0.76, 0.88, 1.0), 0.30)
    daylight((0.62, 0.78, 1.0), 0.10, shadows=False)
    lamp(spot(0.0, 0.42, 2.6), (0.68, 0.84, 1.0), 30, 1.0)
    set_world((0.55, 0.72, 1.0), 0.10)
    return room


def gilded():
    """What lies in the joints of the Last Hall: dull gold here and there."""
    n = Nodes("gilded")
    k = n.ramp(n.noise(0.9, 3), 0.56, 0.68, 0, 1)
    n.put(n.out.inputs["Base Color"], n.mix(k, (0.02, 0.014, 0.03, 1), (0.42, 0.24, 0.08, 1)))
    n.out.inputs["Emission Color"].default_value = (0.8, 0.42, 0.10, 1)
    n.put(n.out.inputs["Emission Strength"], n.math("MULTIPLY", k, 0.05))
    return n.material


def hall_room():
    """The Last Hall: bare violet stone, and the town's lamps on its walls."""
    room = Room(0.0, 0.17)
    slabs(gilded())
    room.walls(9)
    coat((0.76, 0.60, 1.0), -0.5)
    for along in "xy":
        for s in (0.95, 2.35, 3.75):
            room.on(wall_lamps, along, s)
            p = room.at(along, s, 0.155, 0.60)
            lamp(room.at(along, s, 0.42, 0.62), (1.0, 0.60, 0.22), 7, 0.2)
            halo(p, 0.75, (1.0, 0.52, 0.16), 0.22)
    at = room.at("y", 0.75, 0.75)
    build(lambda: final_brazier(False), at)
    bowl(at + Vector((0, 0, 0.1)), 1.0, 34, ((0.22, 0.02, 1.0), (0.42, 0.10, 1.0), (0.75, 0.42, 1.0)), HALL_VIOLET, 0.4)
    daylight((0.80, 0.68, 1.0), 0.42)
    daylight((0.66, 0.50, 1.0), 0.26, shadows=False)
    lamp(spot(0.0, 0.44, 2.5), (0.72, 0.50, 1.0), 105, 0.9)
    set_world((0.60, 0.45, 1.0), 0.16)
    return room


ROOMS = {"room_crypt": crypt_room, "room_moss": moss_room, "room_ice": ice_room, "room_hall": hall_room}


def render_entry(entry, out, only):
    global LINEN, SHEET, WATER, painted
    if only and not only.fullmatch(entry["id"]):
        painted = _painted
        return
    make = ROOMS[entry["id"]]
    kept.clear()
    LINEN = painted("linen", 26, None, 0.8, 1.15, 1.25, 0.55)
    SHEET = painted("sheet", 110, None, 0.94, 1.06, 1.2, 0.6)
    WATER = painted("water", 7, (1, 2.2, 1), 0.7, 1.5, 1.0, 1.0)
    fine_grain()
    room = make()
    next_door(room)
    camera()
    # The server renders several at once and shares its cores between them.
    scene.render.threads = max(4, (os.cpu_count() or 1) // 4)
    scene.render.use_persistent_data = False
    scene.render.film_transparent = False
    scene.render.resolution_percentage = int(os.environ.get("PERCENT", 100))
    scene.cycles.max_bounces = 5
    scene.cycles.transparent_max_bounces = 32
    scene.view_settings.view_transform = "Standard"
    scene.view_settings.look = "None"
    scene.view_settings.exposure = 0
    shot(os.path.join(out, entry["id"] + ".png"), int(os.environ.get("SAMPLES", entry["samples"])), True, True)
    painted = _painted
