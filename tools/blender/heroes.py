"""The Cleric and the Ranger, built and moved like the Warrior (warrior.py): the same scale,
clips, pivots and player-coloured cloth. Original designs.

The Cleric: slight, bare head with long dark hair and a gold circlet, a floor-long ivory robe,
a tall staff with a ringed, glowing tip. Mantle, stole and hem in the player's colour.
The Ranger: lean, legs bare of armour, pointed hood, long pale bow, quiver over the right
shoulder. Hood, short cape and sash in the player's colour."""

from mathutils import Matrix, Quaternion

BRASS, LEATHER, DARK = (0.45, 0.26, 0.06), (0.20, 0.105, 0.05), (0.05, 0.045, 0.05)
SKIN, HAIR = (0.55, 0.30, 0.19), (0.085, 0.04, 0.022)
IVORY, IVORY_DEEP = (0.62, 0.52, 0.33), (0.36, 0.28, 0.17)
MOSS, TAN, WOOD = (0.085, 0.125, 0.04), (0.30, 0.17, 0.065), (0.55, 0.34, 0.12)
STRING, FEATHER = (0.75, 0.72, 0.62), (0.80, 0.78, 0.70)
GLOW, GLOW_CORE = (1.0, 0.56, 0.07), (1.0, 0.80, 0.34)
# Grey on the figure, so that no white fringe shows round the tinted cloth; white by itself.
CLOTH_GREY, CLOTH_WHITE = (0.30, 0.30, 0.30), (0.72, 0.72, 0.72)

METAL = painted("metal", 26, (1, 1, 0.25), 0.6, 1.25, 2.2, 0.3, 0.55, rim=0.55)
CLOTH = painted("cloth", 60, None, 0.85, 1.12, 1.3, 0.65, rim=0.25)
HIDE = painted("hide", 22, None, 0.65, 1.25, 1.5, 0.45, rim=0.3)
LINEN = painted("linen", 40, None, 0.85, 1.12, 1.3, 0.65, rim=0.4)

UP, FORWARD = Vector((0, 0, 1)), Vector((0, -1, 0))


def cloth(o):
    o.data.materials.clear()
    o.data.materials.append(CLOTH)
    o["cloth"] = True
    return o


# Directions of the figure's own space: it faces -Y, its right is -X.
def way(x, y, z):
    return Vector((x, y, z)).normalized()


def level(degrees, z):
    """A direction at an angle from straight ahead, growing from the figure's right to its left."""
    a = math.radians(degrees)
    return way(math.sin(a), -math.cos(a), z)


def frame_of(along, front):
    along = along.normalized()
    front = (front - front.dot(along) * along).normalized()
    return Matrix((along, front, along.cross(front))).transposed()


def orient(along, front):
    """The turn that takes a held thing from rest (upright, facing ahead) to `along`, `front`."""
    return (frame_of(along, front) @ frame_of(UP, FORWARD).inverted()).to_quaternion()


# ---------------------------------------------------------------- sheets shaped per frame
def sheet(name, columns, rows, color, material, closed=False, thick=0.02, is_cloth=False, seed=8):
    bm = bmesh.new()
    grid = [[bm.verts.new((i * 0.01, j * 0.01, 0)) for i in range(columns)] for j in range(rows)]
    for a, b in zip(grid, grid[1:]):
        for i in range(columns if closed else columns - 1):
            k = (i + 1) % columns
            bm.faces.new((a[i], a[k], b[k], b[i]))
    o = _finish(bm, name, material, (0, 0, 0), (0, 0, 0), None, True)
    m = o.modifiers.new("t", "SOLIDIFY")
    m.thickness = thick
    m.offset = 0
    dress(o, material, color, seed)
    if is_cloth:
        o["cloth"] = True
    return o


def place(o, columns, points):
    for j, row in enumerate(points):
        for i, p in enumerate(row):
            o.data.vertices[j * columns + i].co = p
    o.data.update()


def segment(o, a, b):
    """Lays a rod built one unit long on +Z from `a` to `b`."""
    d = b - a
    o.location = a
    o.rotation_mode = "QUATERNION"
    o.rotation_quaternion = UP.rotation_difference(d.normalized())
    o.scale = (1, 1, d.length)


# ---------------------------------------------------------------- the common body
class Body:
    def __init__(self, root, shoulder, hip):
        self.root = root
        self.rest, self.j = {}, {}
        self.rest[root] = Vector()
        self.shoulder = shoulder
        self.joint("hips", (0, 0, 0.58), root)
        self.joint("chest", (0, 0, 0.70), self.j["hips"])
        self.joint("head", (0, 0, 1.20), self.j["chest"])
        for s, k in (("l", 1), ("r", -1)):
            self.joint("upper." + s, (k * shoulder, 0, 1.11), self.j["chest"])
            self.joint("lower." + s, (k * 0.47, 0, 1.11), self.j["upper." + s])
            self.joint("hand." + s, (k * 0.74, 0, 1.10), self.j["lower." + s])
            self.joint("thigh." + s, (k * hip, 0, 0.56), self.j["hips"])
            self.joint("shin." + s, (k * (hip + 0.01), 0, 0.31), self.j["thigh." + s])

    def joint(self, name, at, parent):
        self.j[name] = pivot(at, parent, self.rest)

    def put(self, name, *made):
        hang(self.j[name], self.rest, *made)

    def face(self, hair):
        """Head, eyes, nose; hood or hair go over it."""
        self.put("head",
                 loft([(1.19, 0, -0.01, 0.07, 0.07), (1.26, 0, -0.02, 0.09, 0.09)], SKIN, HIDE),
                 orb(0.19, (0, -0.02, 1.40), SKIN, LINEN, (0.96, 0.98, 1.05)),
                 orb(0.028, (0, -0.215, 1.375), SKIN, LINEN),
                 ball(0.024, (-0.072, -0.198, 1.415), DARK),
                 ball(0.024, (0.072, -0.198, 1.415), DARK),
                 slab((0.07, 0.02, 0.018), (0, -0.19, 1.31), (0.22, 0.08, 0.06), HIDE, r=0.006, chip=0))

    def drive(self, hips, head, legs, arms):
        """`arms`: for each side the ways of upper arm and forearm, and the turn of the hand."""
        j = self.j
        j["hips"].location = Vector((0, 0, 0.58 + hips["bob"]))
        body = turned(z=hips["twist"]) @ turned(y=hips["roll"])
        lean = turned(x=hips["lean"])
        j["hips"].rotation_quaternion = turned(z=hips["twist"] * 0.4)
        j["chest"].rotation_quaternion = turned(z=hips["twist"] * 0.4).inverted() @ body @ lean
        chest = body @ lean
        j["head"].rotation_quaternion = turned(x=head) @ turned(z=-hips["twist"] * 0.8)
        for side, k in (("l", 1), ("r", -1)):
            upper, lower, hand = arms[side]
            out = Vector((k, 0, 0))
            q_upper = out.rotation_difference(upper)
            q_lower = out.rotation_difference(lower)
            j["upper." + side].rotation_quaternion = chest.inverted() @ q_upper
            j["lower." + side].rotation_quaternion = q_upper.inverted() @ q_lower
            j["hand." + side].rotation_quaternion = q_lower.inverted() @ (q_lower if hand is None else hand)
            forward, knee = legs[side]
            j["thigh." + side].rotation_quaternion = turned(z=hips["twist"] * 0.4).inverted() @ turned(x=-forward)
            j["shin." + side].rotation_quaternion = turned(x=knee)

    def where(self, joint, offset=(0, 0, 0)):
        """A point of a joint in the figure's own space; needs an updated scene."""
        return self.root.matrix_world.inverted() @ (self.j[joint].matrix_world @ Vector(offset))


def stance():
    hips = {"bob": 0.0, "lean": 0.0, "twist": 0.0, "roll": 0.0}
    legs = {"l": [0.0, 0.05], "r": [0.0, 0.05]}  # thigh forward, knee bent
    return hips, legs


def kneel(hips, legs, k):
    hips.update(bob=-0.30 * k, lean=0.50 * k, roll=0.10 * k)
    legs.update(l=[1.35 * k, 0.05 + 1.55 * k], r=[-0.05 * k, 0.05 + 1.60 * k])


# ---------------------------------------------------------------- Cleric
ROBE_N, ROBE_ROWS = 40, 12


def build_cleric(root):
    b = Body(root, 0.20, 0.11)
    put = b.put
    put("chest",
        loft([(0.64, 0, 0, 0.18, 0.14), (0.80, 0, -0.01, 0.21, 0.16), (1.02, 0, -0.01, 0.255, 0.18),
              (1.16, 0, 0, 0.20, 0.15), (1.22, 0, 0, 0.11, 0.11)], IVORY, LINEN, pw=2.2),
        # the stole: two broad bands from the mantle to the waist, in the player's colour
        cloth(slab((0.085, 0.045, 0.40), (-0.075, -0.185, 0.87), CLOTH_GREY, CLOTH, rot=(0.03, 0, 0), r=0.015)),
        cloth(slab((0.085, 0.045, 0.40), (0.075, -0.185, 0.87), CLOTH_GREY, CLOTH, rot=(0.03, 0, 0), r=0.015)),
        # the mantle over the shoulders: what is seen from above
        cloth(loft([(1.00, 0, 0.02, 0.335, 0.235), (1.10, 0, 0.01, 0.30, 0.215), (1.19, 0, 0, 0.19, 0.16),
                    (1.235, 0, 0, 0.11, 0.11)], CLOTH_GREY, CLOTH, pw=2.2, caps=False)),
        loft([(0.985, 0, 0.02, 0.343, 0.243), (1.02, 0, 0.02, 0.338, 0.238)], BRASS, METAL, pw=2.2, caps=False),
        orb(0.05, (0, -0.225, 1.08), BRASS, METAL, (1, 0.6, 1)))
    put("hips",
        loft([(0.63, 0, 0, 0.215, 0.165), (0.70, 0, 0, 0.21, 0.16)], LEATHER, HIDE, pw=2.4),
        slab((0.09, 0.06, 0.09), (0, -0.175, 0.665), BRASS, METAL, r=0.02),
        slab((0.10, 0.09, 0.12), (0.21, -0.07, 0.58), LEATHER, HIDE, 6))
    b.face(HAIR)
    put("head",
        # hair: a cap over the crown, a fall down the back and locks beside the face
        loft([(1.44, 0, 0.02, 0.215, 0.215), (1.53, 0, 0.01, 0.20, 0.205), (1.61, 0, 0.01, 0.145, 0.15),
              (1.645, 0, 0.01, 0.05, 0.05)], HAIR, HIDE, seed=4, dent=0.014),
        loft([(1.13, 0, 0.15, 0.13, 0.05), (1.28, 0, 0.14, 0.205, 0.09), (1.46, 0, 0.07, 0.21, 0.155)],
             HAIR, HIDE, seed=5, dent=0.018),
        loft([(1.24, -0.19, -0.04, 0.035, 0.05), (1.47, -0.18, -0.02, 0.06, 0.09)], HAIR, HIDE, seed=6, dent=0.012),
        loft([(1.24, 0.19, -0.04, 0.035, 0.05), (1.47, 0.18, -0.02, 0.06, 0.09)], HAIR, HIDE, seed=7, dent=0.012),
        dress(ring((0, 0.0, 1.50), 0.212, 0.022, BRASS, rot=(0.06, 0, 0)), METAL, (0.75, 0.48, 0.10)),
        ball(0.038, (0, -0.212, 1.525), GLOW_CORE, (1, 0.6, 1.2), emit=1.1),
        spike((0, -0.215, 1.54), (0, -0.23, 1.66), 0.028, (0.75, 0.48, 0.10), METAL))
    for s, k in (("l", 1), ("r", -1)):
        put("upper." + s, loft([(k * 0.18, 0, 1.11, 0.085, 0.085), (k * 0.48, 0, 1.11, 0.07, 0.07)], IVORY, LINEN, "x"))
        # wide sleeves, the cuffs in brass
        put("lower." + s,
            loft([(k * 0.45, 0, 1.11, 0.07, 0.07), (k * 0.58, 0, 1.10, 0.085, 0.09), (k * 0.70, 0, 1.07, 0.11, 0.14)],
                 IVORY, LINEN, "x"),
            loft([(k * 0.68, 0, 1.072, 0.116, 0.147), (k * 0.715, 0, 1.066, 0.117, 0.148)], BRASS, METAL, "x"))
        put("hand." + s, orb(0.065, (k * 0.755, 0, 1.10), SKIN, LINEN, (1.1, 0.95, 0.9)))
        put("shin." + s,
            loft([(0.33, k * 0.12, 0, 0.078, 0.082), (0.10, k * 0.12, 0, 0.068, 0.072)], IVORY_DEEP, LINEN),
            loft([(0.10, 0.06, k * 0.12, 0.062, 0.09), (0.0, 0.07, k * 0.12, 0.07, 0.11), (-0.14, 0.055, k * 0.12, 0.055, 0.11),
                  (-0.22, 0.04, k * 0.12, 0.03, 0.065)], LEATHER, HIDE, "y"))

    # The staff stands along +Z through the right hand.
    x, z = -0.755, 1.10
    put("hand.r",
        dress(rod((x, 0, z - 0.80), (x, 0, z + 0.60), 0.034, WOOD), HIDE, (0.24, 0.13, 0.055)),
        orb(0.05, (x, 0, z - 0.80), BRASS, METAL),
        dress(rod((x, 0, z + 0.55), (x, 0, z + 0.66), 0.052, BRASS), METAL, BRASS),
        dress(ring((x, 0, z + 0.80), 0.15, 0.030, BRASS, rot=(math.pi / 2, 0, 0)), METAL, (0.75, 0.48, 0.10)),
        spike((x - 0.14, 0, z + 0.86), (x - 0.23, 0, z + 0.97), 0.032, (0.75, 0.48, 0.10), METAL),
        spike((x + 0.14, 0, z + 0.86), (x + 0.23, 0, z + 0.97), 0.032, (0.75, 0.48, 0.10), METAL),
        spike((x, 0, z + 0.93), (x, 0, z + 1.08), 0.032, (0.75, 0.48, 0.10), METAL))
    # the light at its tip and the motes of a cast, placed anew for every frame
    glow = empty((0, 0, 0), b.j["hand.r"])
    glow.location = Vector((x, 0, z + 0.80)) - b.rest[b.j["hand.r"]]
    core = ball(0.085, (0, 0, 0), GLOW_CORE, emit=1.15)
    core.parent = glow
    motes = []
    for i in range(8):
        a = i * math.pi / 4
        m = spike((0, 0, 0), (0.085 * math.cos(a), 0, 0.085 * math.sin(a)), 0.026, GLOW, LINEN, seg=6)
        m.data.materials.clear()
        m.data.materials.append(mat(GLOW, emit=1.0))
        m.parent = glow
        motes.append((m, a))

    robe = sheet("robe", ROBE_N, ROBE_ROWS, IVORY, LINEN, closed=True, thick=0.015)
    hem = sheet("hem", ROBE_N, 3, CLOTH_GREY, CLOTH, closed=True, thick=0.02, is_cloth=True)
    trim = sheet("trim", ROBE_N, 2, BRASS, METAL, closed=True, thick=0.025)
    panel = sheet("panel", 5, ROBE_ROWS, CLOTH_GREY, CLOTH, thick=0.02, is_cloth=True)
    for o in (robe, hem, trim, panel):
        o.parent = root
    return b, (glow, motes), (robe, hem, trim, panel)


def robe_point(v, angle, bob, twist, lean, trail, sway, turn, grow=0.0):
    """A point of the skirt: `v` 0 at the waist, 1 at the hem; `angle` 0 faces ahead."""
    waist = 0.67 + bob
    wx, wy = 0.20 + 0.19 * v ** 1.2, 0.155 + 0.21 * v ** 1.2
    fold = 1 + 0.07 * v * math.sin(angle * 9)
    a = angle + twist * 0.4 * (1 - v)
    x = (wx * fold + grow) * math.sin(a)
    y = -(wy * fold + grow) * math.cos(a)
    # knees push the cloth ahead, the hem trails behind when running
    y += trail * v * v - sway * v * math.sin(angle) * 0.9
    y -= lean * 0.10 * (1 - v)
    z = waist - (waist - 0.085) * v
    z += 0.035 * v * math.sin(turn * 2 + angle * 2) * (1 if trail else 0) + 0.5 * trail * v * v * max(0, -math.cos(angle))
    # kneeling, the cloth that would pass the floor lies out on it
    if bob < -0.05:
        spread = -bob * 1.0 * v * v
        x *= 1 + spread
        y *= 1 + spread
        z = waist - (waist - 0.03) * min(1.0, v * 1.15)
    return Vector((x, y, max(z, 0.03 + 0.012 * v)))


def shape_robe(parts, **k):
    robe, hem, trim, panel = parts
    ring_ = lambda v, grow=0.0: [robe_point(v, 2 * math.pi * i / ROBE_N, grow=grow, **k) for i in range(ROBE_N)]
    place(robe, ROBE_N, [ring_(j / (ROBE_ROWS - 1)) for j in range(ROBE_ROWS)])
    place(hem, ROBE_N, [ring_(v, 0.012) for v in (0.82, 0.91, 1.0)])
    place(trim, ROBE_N, [ring_(v, 0.014) for v in (0.775, 0.815)])
    place(panel, 5, [[robe_point(0.82 * j / (ROBE_ROWS - 1), (i - 2) * 0.15, grow=0.022, **k) for i in range(5)]
                     for j in range(ROBE_ROWS)])


# The cast: twist, lean, the right arm (angle, height) twice, the staff (angle, height), the
# left arm twice, the size of the light, the reach of the motes and the stride.
CAST = (
    (-0.45, -0.12, (-100, -0.45), (-60, 0.30), (-150, 2.2), (40, -0.8), (20, -0.2), 1.3, 0.0, 0.2),
    (-0.15, 0.08, (-60, -0.20), (-25, 0.15), (-20, 2.0), (45, -0.4), (20, 0.1), 1.3, 0.0, 0.6),
    (0.20, 0.22, (-30, 0.05), (-8, 0.05), (0, 0.85), (50, -0.2), (30, 0.2), 1.45, 0.7, 0.9),
    (0.30, 0.26, (-20, 0.10), (-4, 0.05), (0, 0.60), (60, -0.1), (45, 0.3), 1.7, 1.1, 1.0),
    (0.30, 0.24, (-20, 0.10), (-4, 0.05), (0, 0.60), (65, -0.1), (55, 0.3), 1.55, 1.45, 1.0),
    (0.22, 0.18, (-25, 0.00), (-6, 0.02), (0, 0.80), (65, -0.3), (50, 0.1), 1.35, 1.6, 0.8),
    (0.10, 0.08, (-55, -0.60), (-15, -0.10), (-5, 2.5), (60, -0.8), (30, -0.4), 1.25, 0.0, 0.4),
    (0.00, 0.02, (-75, -1.20), (-18, -0.20), (-20, 6.0), (60, -1.5), (20, -0.9), 1.05, 0.0, 0.1),
)


def pose_cleric(model, clip, t, camera):
    b, (glow, motes), robe = model
    turn = 2 * math.pi * t
    s, c = math.sin(turn), math.cos(turn)
    hips, legs = stance()
    head = 0.0
    arm_l = [way(0.45, -0.05, -0.88), way(0.20, -0.55, -0.80), None]
    arm_r = [way(-0.55, -0.10, -0.82), way(-0.30, -0.90, -0.15)]
    staff = way(-0.16, -0.08, 1.0)
    size, reach, trail, sway = 1.0, 0.0, 0.0, 0.0

    if clip == "idle":
        hips["bob"] = 0.012 * s
        head = 0.04 * s
        size = 1.0 + 0.10 * s
    elif clip == "run":
        hips.update(bob=0.055 * abs(s) - 0.015, lean=0.18, twist=0.10 * c, roll=0.05 * s)
        legs = {"l": [0.48 * c, 0.10 + 0.6 * max(0, -s)], "r": [-0.48 * c, 0.10 + 0.6 * max(0, s)]}
        arm_l = [way(0.45, 0.55 * c, -0.75), way(0.25, -0.35 + 0.35 * c, -0.75), None]
        arm_r = [way(-0.55, -0.15 - 0.1 * c, -0.80), way(-0.35, -0.90, -0.05 + 0.08 * s)]
        staff = way(-0.18, -0.25 - 0.06 * c, 1.0)
        trail, sway, head = 0.14, 0.09 * c, -0.08
    elif clip == "swing":
        (twist, lean, upper, lower, aim, left_u, left_l, size, reach, stride) = CAST[round(t * (len(CAST) - 1))]
        hips.update(twist=twist, lean=lean, bob=-0.05 * stride)
        head = -0.4 * lean
        angle, high = aim
        ahead = level(angle, 0).dot(Vector((camera.x, camera.y, 0)).normalized())
        # pointed at the viewer the staff would be a dot: keep its head up then
        if ahead > 0 and high < 2:
            high += 0.9 * ahead
        arm_r = [level(*upper), level(*lower)]
        staff = level(angle, high)
        arm_l = [level(*left_u), level(*left_l), None]
        legs = {"l": [0.60 * stride, 0.15 + 0.4 * stride], "r": [-0.45 * stride, 0.05 + 0.2 * stride]}
        trail, sway = 0.05 * stride, 0.05 * stride
    elif clip == "down":
        k = ease(t * 1.15)
        kneel(hips, legs, k)
        head = 0.45 * k
        arm_l = [way(0.50, -0.35, -0.80), way(mix(0.2, -0.25, k), -0.8, -0.55), None]
        arm_r = [way(-0.55, -0.25, -0.80), way(-0.20, -0.90, mix(-0.15, 0.1, k))]
        staff = way(-0.16, mix(-0.08, -0.30, k), 1.0)
        size = mix(1.0, 0.55, k)

    held = orient(staff, FORWARD)
    b.drive(hips, head, legs, {"l": arm_l, "r": [arm_r[0], arm_r[1], held]})
    glow.scale = (size,) * 3
    # the motes face the viewer whichever way the staff points
    bpy.context.view_layer.update()
    facing = b.root.matrix_world.to_quaternion().inverted() @ Vector(VIEW)
    local = (b.j["hand.r"].matrix_world.to_quaternion().inverted() @ b.root.matrix_world.to_quaternion())
    to_view = local @ Vector((0, -1, 0)).rotation_difference(facing)
    glow.rotation_mode = "QUATERNION"
    glow.rotation_quaternion = to_view
    for m, a in motes:
        m.hide_render = reach == 0.0
        m.location = Vector((math.cos(a), 0, math.sin(a))) * (0.10 + 0.045 * reach)
        long = 0.6 + 0.4 * reach - (0.35 if int(round(a / (math.pi / 4))) % 2 else 0.0)
        m.scale = (long,) * 3
    shape_robe(robe, bob=hips["bob"], twist=hips["twist"], lean=hips["lean"], trail=trail, sway=sway, turn=turn)


# ---------------------------------------------------------------- Ranger
BOW_HALF, BOW_BEND = 0.66, 0.20


def build_ranger(root):
    b = Body(root, 0.21, 0.12)
    put = b.put
    put("hips",
        loft([(0.46, 0, 0, 0.17, 0.125), (0.56, 0, 0, 0.215, 0.155), (0.68, 0, 0, 0.19, 0.145)], TAN, HIDE),
        loft([(0.62, 0, 0, 0.222, 0.17), (0.70, 0, 0, 0.215, 0.165)], LEATHER, HIDE, pw=2.4),
        slab((0.09, 0.05, 0.08), (0.05, -0.175, 0.66), BRASS, METAL, r=0.02),
        slab((0.11, 0.09, 0.13), (-0.20, -0.09, 0.57), LEATHER, HIDE, 6),
        cloth(slab((0.12, 0.04, 0.30), (0.12, -0.175, 0.50), CLOTH_GREY, CLOTH, rot=(-0.08, -0.12, 0), r=0.015)))
    put("chest",
        loft([(0.66, 0, 0, 0.19, 0.145), (0.82, 0, -0.01, 0.215, 0.165), (1.02, 0, -0.01, 0.265, 0.185),
              (1.16, 0, 0, 0.22, 0.16), (1.22, 0, 0, 0.11, 0.11)], MOSS, HIDE, pw=2.2),
        loft([(0.74, 0, -0.01, 0.213, 0.168), (0.98, 0, -0.012, 0.262, 0.188)], TAN, HIDE, pw=2.2, caps=False),
        # the strap of the quiver
        slab((0.07, 0.04, 0.56), (0.0, -0.195, 0.93), LEATHER, HIDE, 3, (0.03, -0.70, 0), r=0.012),
        # a short mantle: the hood's collar, in the player's colour
        cloth(loft([(1.045, 0, 0.02, 0.305, 0.22), (1.14, 0, 0.01, 0.27, 0.20), (1.22, 0, 0, 0.17, 0.15),
                    (1.26, 0, 0, 0.11, 0.11)], CLOTH_GREY, CLOTH, pw=2.2, caps=False)))
    b.face(HAIR)
    # The hood: a shell round the head, open in front, drawn out to a point behind.
    hood_n, hood_rows = 28, 9
    hood = sheet("hood", hood_n, hood_rows, CLOTH_GREY, CLOTH, thick=0.03, is_cloth=True)
    rows = []
    for j in range(hood_rows):
        v = j / (hood_rows - 1)
        z = 1.24 + 0.45 * v
        r = 0.245 * math.sqrt(max(0.0, 1 - (max(0, v - 0.45) / 0.55) ** 2))
        opening = 0.95 * math.sin(math.pi * min(1.0, 0.18 + v * 0.95)) + 0.05
        row = []
        for i in range(hood_n):
            a = opening + (2 * math.pi - 2 * opening) * i / (hood_n - 1)
            back = max(0.0, -math.cos(a))
            row.append(Vector((r * 1.03 * math.sin(a), -r * math.cos(a) + 0.01 + 0.24 * back ** 2 * v ** 2,
                               z - 0.05 * back * v + 0.03 * max(0.0, math.cos(a)) * v)))
        rows.append(row)
    place(hood, hood_n, rows)
    put("head", hood,
        cloth(spike((0, 0.22, 1.60), (0, 0.50, 1.50), 0.10, CLOTH_GREY, CLOTH, tip=0.008, seg=12)),
        loft([(1.475, 0, -0.035, 0.16, 0.16), (1.56, 0, -0.02, 0.13, 0.13)], HAIR, HIDE, seed=4, dent=0.014))

    # the quiver: slung from the right shoulder, the fletching above it
    lo, hi = Vector((0.13, 0.27, 0.70)), Vector((-0.20, 0.30, 1.25))
    d = (hi - lo).normalized()
    put("chest",
        dress(rod(lo, hi, 0.085, LEATHER, seg=16), HIDE, (0.24, 0.12, 0.045)),
        dress(rod(hi - d * 0.07, hi + d * 0.01, 0.097, BRASS, seg=16), METAL, BRASS),
        dress(rod(lo - d * 0.01, lo + d * 0.07, 0.093, BRASS, seg=16), METAL, BRASS))
    r = random.Random(3)
    for i, (dx, dy) in enumerate(((-0.055, 0.0), (0.0, 0.035), (0.05, -0.005), (0.0, -0.04))):
        a = hi + Vector((dx, dy, 0))
        tip = a + d * (0.24 + r.uniform(-0.03, 0.04)) + Vector((dx, dy, 0)) * 0.6
        put("chest",
            dress(rod(a - d * 0.05, tip, 0.012, WOOD), HIDE, WOOD),
            spike(tip - d * 0.12, tip + d * 0.02, 0.042, FEATHER, LINEN, i, tip=0.01, seg=5))

    for s, k in (("l", 1), ("r", -1)):
        put("upper." + s, loft([(k * 0.19, 0, 1.11, 0.085, 0.085), (k * 0.48, 0, 1.11, 0.068, 0.068)], MOSS, HIDE, "x"),
            orb(0.095, (k * 0.245, 0, 1.135), LEATHER, HIDE, (1.15, 1.0, 0.8)))
        put("lower." + s,
            loft([(k * 0.45, 0, 1.11, 0.066, 0.066), (k * 0.55, 0, 1.11, 0.082, 0.082), (k * 0.70, 0, 1.11, 0.064, 0.064),
                  (k * 0.72, 0, 1.11, 0.078, 0.078)], TAN, HIDE, "x"))
        put("hand." + s, orb(0.065, (k * 0.755, 0, 1.10), SKIN if s == "r" else LEATHER, HIDE, (1.1, 0.95, 0.9)))
        put("thigh." + s, loft([(0.60, k * 0.11, 0, 0.098, 0.105), (0.29, k * 0.13, 0, 0.072, 0.078)],
                               (0.13, 0.085, 0.045), HIDE))
        put("shin." + s,
            loft([(0.34, k * 0.13, 0, 0.098, 0.105), (0.28, k * 0.13, 0, 0.09, 0.095), (0.09, k * 0.13, 0.01, 0.072, 0.078)],
                 TAN, HIDE),
            loft([(0.10, 0.06, k * 0.13, 0.065, 0.095), (0.0, 0.07, k * 0.13, 0.072, 0.115), (-0.14, 0.055, k * 0.13, 0.058, 0.12),
                  (-0.23, 0.035, k * 0.13, 0.028, 0.07)], LEATHER, HIDE, "y"))

    # The bow stands along +Z through the left hand, its back towards -Y, the string behind.
    x, z = 0.755, 1.10

    def limb(u):
        return Vector((x, BOW_BEND * u * u - 0.035 * max(0, abs(u) - 0.82) / 0.18, z + BOW_HALF * u))

    steps = 14
    for i in range(steps):
        u0, u1 = -1 + 2 * i / steps, -1 + 2 * (i + 1) / steps
        thick = lambda u: 0.042 - 0.022 * abs(u)
        put("hand.l", dress(rod(limb(u0), limb(u1), thick(u0), WOOD, seg=10, r2=thick(u1)), LINEN, WOOD))
    put("hand.l",
        dress(rod((x, 0, z - 0.09), (x, 0, z + 0.09), 0.050, LEATHER), HIDE, LEATHER),
        orb(0.028, limb(-1), BRASS, METAL), orb(0.028, limb(1), BRASS, METAL))

    def line(radius, color):
        o = dress(rod((0, 0, 0), (0, 0, 1), radius, color, seg=6), LINEN, color)
        # rods are built where they are; keep the mesh one unit long on +Z at the origin
        bpy.context.view_layer.update()
        o.data.transform(o.matrix_world)
        o.matrix_world = Matrix()
        o.parent = root
        return o

    strings = [line(0.009, STRING), line(0.009, STRING)]
    shaft = line(0.016, WOOD)
    fletch = [spike((0, 0, 0), (0, 0, 1), 0.045, FEATHER, LINEN, seg=5)]
    point = [spike((0, 0, 0), (0, 0, 1), 0.040, (0.55, 0.58, 0.64), METAL, seg=6)]
    for o in fletch + point:
        bpy.context.view_layer.update()
        o.data.transform(o.matrix_world)
        o.matrix_world = Matrix()
        o.parent = root
    tips = [limb(-1) - b.rest[b.j["hand.l"]], limb(1) - b.rest[b.j["hand.l"]]]
    return b, strings, (shaft, fletch[0], point[0]), tips


# The shot: twist, lean, the bow arm (angle, height) twice, the drawing arm twice (as ways),
# the bow's upright, whether the string is in the hand, whether an arrow lies on it, stride.
SHOT = (
    (-0.55, -0.02, (5, -0.10), (0, -0.05), (-0.85, -0.10, -0.25), (0.45, -0.85, 0.05), 0.30, True, True, 0.4),
    (-0.95, -0.08, (2, 0.02), (0, 0.02), (-0.70, 0.62, 0.20), (0.66, -0.66, 0.36), 0.28, True, True, 0.8),
    (-0.95, 0.04, (2, 0.05), (0, 0.04), (-0.55, 0.80, 0.20), (0.00, 0.20, 0.45), 0.34, False, False, 1.0),
    (-0.90, 0.06, (3, 0.03), (0, 0.02), (-0.60, 0.75, 0.05), (-0.45, 0.65, 0.05), 0.55, False, False, 1.0),
    (-0.85, 0.05, (5, -0.05), (0, -0.03), (-0.65, 0.65, -0.10), (-0.50, 0.55, -0.15), 0.60, False, False, 0.9),
    (-0.65, 0.03, (15, -0.25), (5, -0.15), (-0.70, 0.45, -0.35), (-0.35, -0.10, 0.60), 0.55, False, False, 0.6),
    (-0.35, 0.01, (35, -0.55), (15, -0.35), (-0.60, 0.30, 0.30), (0.30, 0.30, 0.80), 0.45, False, False, 0.3),
    (-0.10, 0.00, (50, -1.00), (20, -0.65), (-0.60, -0.20, -0.75), (-0.10, -0.90, -0.35), 0.35, False, False, 0.1),
)


def pose_ranger(model, clip, t, camera):
    b, strings, (shaft, fletch, point), tips = model
    turn = 2 * math.pi * t
    s, c = math.sin(turn), math.cos(turn)
    hips, legs = stance()
    head = 0.0
    arm_l = [way(0.55, -0.10, -0.82), way(0.35, -0.75, -0.55)]
    bow, front = way(0.28, -0.22, 1.0), way(0.45, -1.0, 0.0)
    arm_r = [way(-0.50, 0.0, -0.86), way(-0.25, -0.50, -0.82), None]
    drawn = nocked = False

    if clip == "idle":
        hips["bob"] = 0.012 * s
        head = 0.05 * s
    elif clip == "run":
        hips.update(bob=0.075 * abs(s) - 0.02, lean=0.30, twist=0.16 * c, roll=0.05 * s)
        legs = {"l": [0.85 * c, 0.15 + 1.2 * max(0, -s)], "r": [-0.85 * c, 0.15 + 1.2 * max(0, s)]}
        arm_l = [way(0.55, 0.15 + 0.25 * c, -0.80), way(0.30, -0.70, -0.55 - 0.15 * c)]
        bow, front = way(0.35, -0.75, 0.70 + 0.06 * s), way(0.3, -0.5, -0.8)
        arm_r = [way(-0.50, -0.65 * c, -0.65), way(-0.30, -0.75 - 0.3 * c, -0.20), None]
        head = -0.18
    elif clip == "swing":
        twist, lean, upper, lower, r_u, r_l, cant, drawn, nocked, stride = SHOT[round(t * (len(SHOT) - 1))]
        hips.update(twist=twist, lean=lean, bob=-0.07 * stride)
        head = -0.3 * lean
        arm_l = [level(*upper), level(*lower)]
        # canted towards the viewer's side, so the bow is a shape and not a stroke
        side = 1.0 if camera.x >= 0 else -1.0
        bow, front = way(cant * side, -0.05, 1.0), way(0.25 * side, -1.0, 0.0)
        arm_r = [way(*r_u), way(*r_l), None]
        legs = {"l": [0.55 * stride, 0.10 + 0.35 * stride], "r": [-0.45 * stride, 0.05 + 0.2 * stride]}
    elif clip == "down":
        k = ease(t * 1.15)
        kneel(hips, legs, k)
        head = 0.45 * k
        arm_l = [way(0.60, -0.20, -0.78), way(0.40, -0.75, mix(-0.55, -0.40, k))]
        bow = way(0.28, -0.22, 1.0).lerp(way(0.75, -0.35, 0.55), k).normalized()
        arm_r = [way(-0.55, -0.30 * k, -0.80), way(-0.20, -0.70, -0.70), None]

    b.drive(hips, head, legs, {"l": [arm_l[0], arm_l[1], orient(bow, front)], "r": arm_r})
    bpy.context.view_layer.update()
    low, high = (b.where("hand.l", p) for p in tips)
    nock = b.where("hand.r", (-0.02, 0, 0)) if drawn else (low + high) / 2
    segment(strings[0], low, nock)
    segment(strings[1], nock, high)
    for o in (shaft, fletch, point):
        o.hide_render = not nocked
    if nocked:
        grip = b.where("hand.l", (0.015, 0, 0.03))
        aim = (grip - nock).normalized()
        end = grip + aim * 0.16
        segment(shaft, nock, end)
        segment(fletch, nock + aim * 0.15, nock - aim * 0.01)
        segment(point, end - aim * 0.01, end + aim * 0.11)


HEROES = {"cleric": (build_cleric, pose_cleric), "ranger": (build_ranger, pose_ranger)}


def render_entry(entry, out, only):
    make, pose = HEROES[entry["id"]]
    turner = empty()
    turner.scale = (entry["scale"],) * 3
    root = empty((0, 0, 0), turner)
    model = make(root)
    cloths = [o for o in objs if o.type == "MESH" and o.get("cloth")]
    others = [o for o in objs if o.type == "MESH" and not o.get("cloth")]
    for clip, count in entry["animations"].items():
        for i in range(count):
            t = i / (count if clip in ("idle", "run") else count - 1)
            for d_ in range(entry["directions"]):
                name = f"{entry['id']}_{clip}_{d_}_{i:02d}"
                if only and not only.fullmatch(name):
                    continue
                turner.rotation_euler = (0, 0, math.radians(45 + 45 * d_))
                pose(model, clip, t, turned(z=-math.radians(45 + 45 * d_)) @ Vector(VIEW))
                colour_shot(os.path.join(out, name + ".png"), entry["samples"])
                normal_shot(os.path.join(out, name + "_n.png"), 8)
                for o in cloths:
                    o.color = (*CLOTH_WHITE, 1)
                for o in others:
                    o.is_holdout = True
                colour_shot(os.path.join(out, name + "_c.png"), entry["samples"])
                for o in cloths:
                    o.color = (*CLOTH_GREY, 1)
                for o in others:
                    o.is_holdout = False
