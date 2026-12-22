"""The Warrior: barrel-chested, pot helm with a comb, layered shoulder plates, fur collar,
round shield, broad sword, cloak. An original design. Built from parts on joints of our own and
moved by the formulas below (D18: the hero's motion is written in code). Cloth is rendered a
second time by itself, in white, and tinted with the player's colour in the game."""

from mathutils import Quaternion

STEEL, BRASS, LEATHER, DARK = (0.23, 0.245, 0.28), (0.45, 0.26, 0.06), (0.20, 0.105, 0.05), (0.05, 0.045, 0.05)
UNDER = (0.10, 0.09, 0.09)
# Grey on the figure, so that no white fringe shows round the tinted cloth; white by itself.
CLOTH_GREY, CLOTH_WHITE = (0.30, 0.30, 0.30), (0.72, 0.72, 0.72)

METAL = painted("metal", 26, (1, 1, 0.25), 0.6, 1.25, 2.2, 0.3, 0.55, rim=0.55)
CLOTH = painted("cloth", 60, None, 0.85, 1.12, 1.3, 0.65, rim=0.25)
HIDE = painted("hide", 22, None, 0.65, 1.25, 1.5, 0.45, rim=0.3)

SHOULDER, ELBOW, WRIST = 0.24, 0.50, 0.80


def cloth(o):
    o.data.materials.clear()
    o.data.materials.append(CLOTH)
    o["cloth"] = True
    return o


def build(root):
    rest, j = {}, {}
    rest[root] = Vector()

    def joint(name, at, parent):
        j[name] = pivot(at, parent, rest)
        return j[name]

    def put(name, *made):
        hang(j[name], rest, *made)

    joint("hips", (0, 0, 0.58), root)
    joint("chest", (0, 0, 0.70), j["hips"])
    joint("head", (0, 0, 1.20), j["chest"])
    for s, k in (("l", 1), ("r", -1)):
        joint("upper." + s, (k * SHOULDER, 0, 1.11), j["chest"])
        joint("lower." + s, (k * ELBOW, 0, 1.11), j["upper." + s])
        joint("hand." + s, (k * WRIST, 0, 1.10), j["lower." + s])
        joint("thigh." + s, (k * 0.16, 0, 0.56), j["hips"])
        joint("shin." + s, (k * 0.17, 0, 0.31), j["thigh." + s])

    put("hips",
        loft([(0.40, 0, 0, 0.20, 0.15), (0.50, 0, 0, 0.27, 0.20), (0.62, 0, 0, 0.28, 0.21)], LEATHER, HIDE),
        loft([(0.60, 0, 0, 0.295, 0.225), (0.68, 0, 0, 0.295, 0.225)], LEATHER, HIDE, pw=2.4),
        slab((0.13, 0.05, 0.12), (0, -0.235, 0.64), BRASS, METAL, r=0.02),
        cloth(slab((0.30, 0.04, 0.34), (0, -0.23, 0.45), CLOTH_GREY, CLOTH, rot=(-0.10, 0, 0), r=0.015)),
        cloth(slab((0.28, 0.035, 0.30), (0, 0.215, 0.48), CLOTH_GREY, CLOTH, rot=(0.12, 0, 0), r=0.015)),
        slab((0.05, 0.24, 0.22), (0.29, 0, 0.53), STEEL, METAL, 3, (0, -0.25, 0)),
        slab((0.05, 0.24, 0.22), (-0.29, 0, 0.53), STEEL, METAL, 4, (0, 0.25, 0)),
        slab((0.12, 0.10, 0.13), (0.22, -0.17, 0.57), LEATHER, HIDE, 6))
    put("chest",
        loft([(0.66, 0, 0, 0.27, 0.20), (0.78, 0, -0.01, 0.33, 0.25), (0.95, 0, -0.02, 0.37, 0.28),
              (1.10, 0, 0, 0.33, 0.24), (1.20, 0, 0, 0.18, 0.16)], STEEL, METAL, pw=2.3),
        loft([(0.72, 0, -0.01, 0.315, 0.245), (0.77, 0, -0.01, 0.335, 0.26)], BRASS, METAL, pw=2.3),
        # surcoat over the breast plate: the player's colour, seen from the front
        cloth(slab((0.30, 0.055, 0.36), (0, -0.275, 0.92), CLOTH_GREY, CLOTH, rot=(0.05, 0, 0), r=0.02)),
        slab((0.33, 0.06, 0.05), (0, -0.28, 0.75), LEATHER, HIDE, 7, r=0.015))
    fur = random.Random(5)
    for i in range(110):
        a = fur.uniform(0, 2 * math.pi)
        k = fur.uniform(0.75, 1)
        p = Vector((0.25 * k * math.cos(a), 0.20 * k * math.sin(a), 1.17 + fur.uniform(-0.03, 0.04)))
        way = Vector((math.cos(a), math.sin(a), -0.6 + fur.uniform(-0.3, 0.5))).normalized() * 0.13 * fur.uniform(0.7, 1.2)
        put("chest", spike(p, p + way, 0.035, jit(fur, (0.30, 0.20, 0.12), 0.7, 1.25), HIDE, i, seg=6))

    put("head",
        loft([(1.20, 0, -0.02, 0.20, 0.20), (1.30, 0, -0.02, 0.235, 0.245), (1.48, 0, -0.01, 0.235, 0.25),
              (1.60, 0, 0, 0.19, 0.20), (1.67, 0, 0, 0.09, 0.10)], STEEL, METAL, seed=3),
        loft([(1.435, 0, -0.01, 0.25, 0.265), (1.485, 0, -0.01, 0.25, 0.265)], BRASS, METAL),
        slab((0.045, 0.03, 0.20), (0, -0.265, 1.36), BRASS, METAL, 3, r=0.012),
        slab((0.30, 0.04, 0.05), (0, -0.245, 1.405), DARK, HIDE, 3, r=0.01, chip=0),
        ball(0.022, (-0.075, -0.268, 1.405), (1, 0.85, 0.5), emit=1.2),
        ball(0.022, (0.075, -0.268, 1.405), (1, 0.85, 0.5), emit=1.2))
    for i in range(7):
        a = -0.9 + i * 0.33
        put("head", cloth(slab((0.09, 0.13, 0.19), (0, 0.26 * math.sin(a), 1.45 + 0.28 * math.cos(a)),
                                CLOTH_GREY, CLOTH, i, (-a, 0, 0), r=0.025)))

    for s, k in (("l", 1), ("r", -1)):
        put("upper." + s, loft([(k * 0.20, 0, 1.11, 0.10, 0.10), (k * 0.50, 0, 1.11, 0.09, 0.09)], UNDER, HIDE, "x"))
        for i, (x, r_) in enumerate(((0.42, 0.125), (0.345, 0.16), (0.25, 0.195))):
            put("upper." + s, loft([(k * (x - 0.09), 0, 1.13, r_ * 0.75, r_ * 0.75), (k * (x - 0.03), 0, 1.13, r_ * 1.02, r_),
                                    (k * (x + 0.06), 0, 1.13, r_, r_)], STEEL, METAL, "x", seed=i))
        # a shoulder cap in the player's colour: the part seen from above
        put("upper." + s, cloth(loft([(k * 0.17, 0, 1.235, 0.15, 0.09), (k * 0.27, 0, 1.25, 0.175, 0.11),
                                       (k * 0.33, 0, 1.235, 0.13, 0.08)], CLOTH_GREY, CLOTH, "x")),
            loft([(k * 0.285, 0, 1.13, 0.205, 0.205), (k * 0.32, 0, 1.13, 0.207, 0.207)], BRASS, METAL, "x"))
        put("lower." + s, loft([(k * 0.46, 0, 1.11, 0.085, 0.085), (k * 0.53, 0, 1.11, 0.11, 0.11),
                                (k * 0.70, 0, 1.11, 0.085, 0.085), (k * 0.745, 0, 1.11, 0.12, 0.12)], STEEL, METAL, "x"))
        put("hand." + s, orb(0.095, (k * 0.82, 0, 1.10), LEATHER, HIDE, (1.1, 0.95, 0.9)))
        put("thigh." + s, loft([(0.60, k * 0.15, 0, 0.13, 0.14), (0.29, k * 0.17, 0, 0.105, 0.11)], UNDER, HIDE))
        put("shin." + s,
            loft([(0.33, k * 0.17, 0, 0.11, 0.12), (0.25, k * 0.17, -0.01, 0.13, 0.14), (0.13, k * 0.17, 0.01, 0.105, 0.11)],
                 STEEL, METAL),
            orb(0.075, (k * 0.17, -0.10, 0.29), BRASS, METAL, (1, 0.7, 1)),
            loft([(0.10, 0.06, k * 0.17, 0.07, 0.11), (0.0, 0.075, k * 0.17, 0.08, 0.125), (-0.16, 0.06, k * 0.17, 0.062, 0.13),
                  (-0.25, 0.045, k * 0.17, 0.035, 0.08)], LEATHER, HIDE, "y"))

    # The sword lies along -Y from the grip.
    x, z = -0.88, 1.08
    put("hand.r",
        slab((0.045, 0.74, 0.17), (x, -0.53, z), (0.46, 0.50, 0.56), METAL, 9, r=0.018),
        slab((0.08, 0.08, 0.36), (x, -0.14, z), BRASS, METAL, 5, r=0.025),
        dress(rod((x, 0.13, z), (x, -0.12, z), 0.038, LEATHER), HIDE, LEATHER),
        orb(0.06, (x, 0.15, z), BRASS, METAL))
    # The shield lies flat on the back of the left hand, its face towards +Z.
    sx, up = 0.88, 1.13
    put("hand.l",
        cloth(loft([(up, sx, 0, 0.34, 0.34), (up + 0.05, sx, 0, 0.33, 0.33), (up + 0.085, sx, 0, 0.20, 0.20)],
                    CLOTH_GREY, CLOTH, seg=36)),
        dress(ring((sx, 0, up + 0.02), 0.34, 0.038, STEEL, rot=(0, 0, 0)), METAL, STEEL),
        loft([(up + 0.05, sx, 0, 0.14, 0.14), (up + 0.13, sx, 0, 0.12, 0.12), (up + 0.17, sx, 0, 0.04, 0.04)], BRASS, METAL))
    for i in range(8):
        a = i * math.pi / 4
        put("hand.l", orb(0.028, (sx + 0.335 * math.cos(a), 0.335 * math.sin(a), up + 0.05), BRASS, METAL))

    # The cloak: a sheet hung from the shoulders, shaped anew for every frame.
    bm = bmesh.new()
    rows = [[bm.verts.new((0, 0, 0)) for _ in range(17)] for _ in range(13)]
    for a, b in zip(rows, rows[1:]):
        for i in range(16):
            bm.faces.new((a[i], a[i + 1], b[i + 1], b[i]))
    cloak = _finish(bm, "cloak", CLOTH, (0, 0, 0), (0, 0, 0), None, True)
    m = cloak.modifiers.new("t", "SOLIDIFY")
    m.thickness = 0.025
    dress(cloak, CLOTH, CLOTH_GREY, 8)["cloth"] = True
    put("chest", cloak)
    return j, rest, cloak


def shape_cloak(cloak, lift, wave, turn, tilt=0.0, floor=0.05):
    """`lift` 0 hangs down, 1 flies out behind; `wave` ripples it. `tilt` is the body's lean: the
    lower cloth turns part of the way back, so that it drapes over the back, and below `floor` it
    lies out on the ground."""
    shoulder = Vector((0, 0.21, 1.16))
    for j in range(13):
        v = j / 12
        upright = turned(x=-0.4 * tilt * v)
        wide = 0.27 + 0.16 * v
        for i in range(17):
            u = (i - 8) / 8
            ripple = wave * v * math.sin(turn - v * 4 + u * 2.2)
            y = 0.22 + 0.15 * v + 0.06 * (1 - u * u) + 0.03 * v * math.sin(u * 11) + lift * 0.55 * v * v + ripple * 0.09
            z = 1.16 - 0.93 * v * (1 - 0.45 * lift * v) + ripple * 0.06
            p = upright @ (Vector((wide * u, y, z)) - shoulder) + shoulder
            if p.z < floor:
                p.y += (floor - p.z) * 0.7
                p.z = floor + 0.004 * j
            cloak.data.vertices[j * 17 + i].co = p
    cloak.data.update()


# Directions of the figure's own space: it faces -Y, its right is -X.
def way(x, y, z):
    return Vector((x, y, z)).normalized()


def level(degrees, z):
    """A direction at an angle from straight ahead, growing from the figure's right to its left."""
    a = math.radians(degrees)
    return way(math.sin(a), -math.cos(a), z)


# The blow, from the right hip's side all the way round to behind the left: a short pull-back,
# four frames of strike, a held follow-through, two frames of recovery. Each is twist, lean, then
# angle and height of the upper arm, the forearm and the sword, the sword's size and the stride.
SWING = (
    (-0.80, -0.14, (-105, 0.30), (-150, 0.50), (-165, 0.70), 1.10, 0.2),
    (-0.40, 0.12, (-85, 0.12), (-92, 0.15), (-105, 0.20), 1.25, 0.7),
    (0.05, 0.28, (-48, 0.00), (-38, 0.02), (-38, 0.05), 1.30, 1.0),
    (0.45, 0.34, (-18, -0.05), (15, 0.00), (30, 0.00), 1.30, 1.0),
    (0.80, 0.36, (8, -0.18), (58, -0.05), (92, 0.00), 1.30, 1.0),
    (1.00, 0.32, (20, -0.35), (88, -0.15), (142, 0.10), 1.20, 0.9),
    (0.55, 0.16, (0, -0.70), (52, -0.25), (78, 0.45), 1.05, 0.5),
    (0.15, 0.05, (-40, -1.30), (-5, -0.65), (5, 0.70), 1.00, 0.2),
)


def pose(model, clip, t, camera=None):
    """`t` is 0 to 1 through the clip; `camera` is the way to the viewer in the figure's space, for
    a clip that turns the flat of the blade towards it."""
    j, rest, cloak = model
    turn = 2 * math.pi * t
    s, c = math.sin(turn), math.cos(turn)
    hips = {"bob": 0.0, "lean": 0.0, "twist": 0.0, "roll": 0.0}
    head = 0.0
    legs = {"l": [0.0, 0.05], "r": [0.0, 0.05]}  # thigh forward, knee bent
    # where the upper arm, forearm and sword or shield face point
    arm_l = [way(0.55, -0.05, -0.83), way(0.25, -0.75, -0.55), way(0.55, -0.80, 0.20)]
    arm_r = [way(-0.55, 0.0, -0.83), way(-0.25, -0.75, -0.55), way(-0.30, -0.75, 0.58)]
    cape = (0.0, 0.05, turn, 0.0)
    size = 1.0

    if clip == "idle":
        hips["bob"] = 0.012 * s
        head = 0.04 * s
    elif clip == "run":
        hips.update(bob=0.075 * abs(s) - 0.02, lean=0.22, twist=0.14 * c, roll=0.05 * s)
        legs = {"l": [0.75 * c, 0.15 + 1.1 * max(0, -s)], "r": [-0.75 * c, 0.15 + 1.1 * max(0, s)]}
        arm_l = [way(0.55, 0.25 * c, -0.80), way(0.25, -0.75, -0.35 - 0.2 * c), way(0.50, -0.82, 0.20)]
        arm_r = [way(-0.55, -0.50 * c, -0.75), way(-0.30, -0.65 - 0.2 * c, -0.45), way(-0.35, -0.45 - 0.3 * c, 0.72)]
        cape = (0.55, 0.7, 2 * turn, 0.0)
        head = -0.12
    elif clip == "swing":
        twist, lean, upper, lower, blade, big, stride = SWING[round(t * (len(SWING) - 1))]
        hips.update(twist=twist, lean=lean, bob=-0.09 * stride)
        head = -0.5 * lean
        # Seen end on a sword is a dot: away from the viewer it points up, towards them down.
        angle, high = blade
        ahead = level(angle, 0).dot(Vector((camera.x, camera.y, 0)).normalized())
        high = mix(high, -0.45, ahead) if ahead > 0 else high - 0.65 * ahead
        arm_r = [level(*upper), level(*lower), level(angle, high)]
        size = big
        back = ease(t * 2)
        arm_l = [way(0.70, mix(-0.35, 0.45, back), -0.65), way(0.55, mix(-0.75, 0.05, back), -0.60),
                 way(0.85, mix(-0.55, 0.10, back), 0.25)]
        legs = {"l": [0.75 * stride, 0.15 + 0.55 * stride], "r": [-0.60 * stride, 0.05 + 0.25 * stride]}
        cape = (0.55 * math.sin(math.pi * min(1.0, t * 1.2)), 0.7, turn, 0.0)
    elif clip == "down":
        # Sinks to one knee, the sword's point on the floor, the head hanging.
        k = ease(t * 1.15)
        hips.update(bob=-0.30 * k, lean=0.55 * k, roll=0.10 * k)
        head = 0.45 * k
        legs = {"l": [1.35 * k, 0.05 + 1.55 * k], "r": [-0.05 * k, 0.05 + 1.60 * k]}
        arm_l = [way(0.60, -0.15, -0.80), way(0.30, -0.60, -0.75), way(0.45, -0.60, mix(0.20, 0.75, k))]
        arm_r = [way(-0.55, -0.35 * k, -0.80), way(-0.20, -0.75, -0.65),
                 way(-0.30, -0.75, 0.58).lerp(way(-0.05, -0.45, -0.90), k).normalized()]
        cape = (0.0, 0.0, 0.0, 0.55 * k, 0.05 + 0.30 * k)

    j["hips"].location = Vector((0, 0, 0.58 + hips["bob"]))
    body = turned(z=hips["twist"]) @ turned(y=hips["roll"])
    lean = turned(x=hips["lean"])
    j["hips"].rotation_quaternion = turned(z=hips["twist"] * 0.4)
    j["chest"].rotation_quaternion = turned(z=hips["twist"] * 0.4).inverted() @ body @ lean
    j["head"].rotation_quaternion = turned(x=head) @ turned(z=-hips["twist"] * 0.6)
    chest = body @ lean
    for side, k, (upper, lower, held) in (("l", 1, arm_l), ("r", -1, arm_r)):
        out = Vector((k, 0, 0))
        q_upper = out.rotation_difference(upper)
        q_lower = out.rotation_difference(lower)
        # The sword points along -Y at rest, the face of the shield along +Z.
        q_hand = (Vector((0, -1, 0)) if side == "r" else Vector((0, 0, 1))).rotation_difference(held)
        if side == "r" and camera is not None:
            # Rolled about its length until the flat of the blade faces the viewer.
            flat = q_hand @ Vector((1, 0, 0))
            wanted = (camera - camera.dot(held) * held).normalized()
            if wanted.dot(flat) < 0:
                wanted = -wanted
            q_hand = Quaternion(held, math.atan2(flat.cross(wanted).dot(held), flat.dot(wanted))) @ q_hand
            j["hand.r"].scale = (size,) * 3
        elif side == "r":
            j["hand.r"].scale = (1, 1, 1)
        j["upper." + side].rotation_quaternion = chest.inverted() @ q_upper
        j["lower." + side].rotation_quaternion = q_upper.inverted() @ q_lower
        j["hand." + side].rotation_quaternion = q_lower.inverted() @ q_hand
        forward, knee = legs[side]
        j["thigh." + side].rotation_quaternion = turned(z=hips["twist"] * 0.4).inverted() @ turned(x=-forward)
        j["shin." + side].rotation_quaternion = turned(x=knee)
    shape_cloak(cloak, *cape)


def render_entry(entry, out, only):
    turner = empty()
    turner.scale = (entry["scale"],) * 3
    root = empty((0, 0, 0), turner)
    model = build(root)
    cloths = [o for o in objs if o.type == "MESH" and o.get("cloth")]
    others = [o for o in objs if o.type == "MESH" and not o.get("cloth")]
    for clip, count in entry["animations"].items():
        for i in range(count):
            t = i / (count if clip in ("idle", "run") else count - 1)
            pose(model, clip, t, Vector(VIEW) if clip == "swing" else None)
            for d_ in range(entry["directions"]):
                name = f"{entry['id']}_{clip}_{d_}_{i:02d}"
                if only and not only.fullmatch(name):
                    continue
                turner.rotation_euler = (0, 0, math.radians(45 + 45 * d_))
                if clip == "swing":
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
