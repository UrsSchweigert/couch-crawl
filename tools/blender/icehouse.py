"""The Icehouse: three props, a white-blue lantern and the frost vent; Frostling, Rime Spitter
and Snowroller, re-dressed from the crypt's fiends; and the last boss, the Hoarfrost Hog."""
include("redress.py")

SNOW = painted("snow", 9, None, 0.85, 1.15, 1.25, 0.75, 0.2, 0.8, RIM)
ICE = painted("ice", 6, None, 0.6, 1.35, 2.0, 0.6, 0.8, 0.9, RIM)
FUR = painted("fur", 34, (1, 0.35, 1), 0.7, 1.3, 1.6, 0.5, 0.0, 0.85, RIM)
PLUME = painted("plume", 26, None, 0.75, 1.25, 1.4, 0.55, 0.15, 0.8, RIM)
BEAK = painted("beak", 30, None, 0.85, 1.15, 1.5, 0.5, 0.35, 0.4)
FROST, FROST_DARK, WHITE = (0.25, 0.55, 0.82), (0.07, 0.22, 0.52), (0.76, 0.86, 0.95)
NAVY, BEAK_Y, ICICLE = (0.015, 0.035, 0.17), (1.0, 0.50, 0.03), (0.45, 0.85, 1.0)


def icicle(a, b, r, color=ICICLE, glow=0.22, tip=0.004):
    return rod(a, b, r, color, seg=6, r2=tip, emit=glow, rough=0.2)


# ---------------------------------------------------------------- Frostling
def frostling(root):
    eyes_in((0.85, 0.20, 1.0))
    made = len(objs)
    n = mudling(root)
    recolor(objs[made:], [(TEAL, FROST), (TEAL_DARK, FROST_DARK), (SLATE, None), ((0.30, 0.40, 0.04), None),
                          ((0.55, 0.62, 0.08), None)])
    b = n["body"]
    put(b, orb(0.30, (0, 0.06, 0.34), WHITE, SNOW, (1.08, 1.0, 0.72), 3, 0.05))
    for base, tip, r in (((0.0, -0.02, 0.50), (0.0, -0.10, 0.80), 0.065), ((0.13, 0.03, 0.47), (0.25, 0.0, 0.70), 0.05),
                         ((-0.13, 0.03, 0.47), (-0.27, 0.02, 0.68), 0.05), ((0.0, 0.18, 0.46), (0.02, 0.36, 0.66), 0.05)):
        put(b, icicle(base, tip, r))
    for k in (-1, 1):
        put(b, spike((k * 0.27, -0.05, 0.34), (k * 0.50, -0.02, 0.48), 0.085, FROST, CLAY, tip=0.008, seg=10))
    put(b, orb(0.05, (0, -0.36, 0.205), BEAK_Y, BEAK))
    return n


# ---------------------------------------------------------------- Rime Spitter
def rimespitter(root):
    """A round puffin-like bird on the joints of the Puffcap."""
    n = {}
    b = n["body"] = empty((0, 0, 0.10), root)
    put(b, loft([(0.02, 0, 0.02, 0.12, 0.12), (0.12, 0, 0.02, 0.27, 0.26), (0.28, 0, 0.02, 0.28, 0.27),
                 (0.44, 0, 0.0, 0.20, 0.19), (0.52, 0, -0.01, 0.13, 0.12)], NAVY, PLUME, seed=4),
        orb(0.215, (0, -0.105, 0.22), WHITE, PLUME, (1.0, 0.82, 1.08), 5))
    for x, z in ((-0.07, 0.04), (0.0, 0.07), (0.07, 0.04)):
        put(b, spike((x, 0.24, 0.14), (x * 2.2, 0.46, 0.14 + z), 0.055, NAVY, PLUME, tip=0.01))
    head = n["head"] = empty((0, 0.01, 0.60), b)
    put(head, orb(0.205, (0, -0.03, -0.01), NAVY, PLUME, (1.05, 1.0, 0.98), 6))
    for k in (-1, 1):
        put(head, orb(0.115, (k * 0.085, -0.155, -0.015), WHITE, PLUME, (0.95, 0.55, 1.05), 7 + k),
            orb(0.042, (k * 0.092, -0.215, 0.025), BLACK, DULL, (1, 0.6, 1)),
            ball(0.028, (k * 0.092, -0.238, 0.025), (0.30, 0.90, 1.0), scale=(1, 0.6, 0.9), emit=2.0))
    mouth = n["mouth"] = empty((0, -0.24, -0.08), head)
    put(mouth, spike((0, 0.01, 0.025), (0, -0.25, -0.02), 0.095, BEAK_Y, BEAK, tip=0.012, seg=10),
        spike((0, 0.02, -0.045), (0, -0.17, -0.075), 0.055, (0.80, 0.28, 0.03), BEAK, tip=0.01, seg=10),
        dress(ring((0, -0.07, 0.015), 0.069, 0.018, ICICLE, stretch=0.9), BEAK, (0.35, 0.75, 0.95)))
    for base, tip in (((0.0, 0.0, 0.17), (0.02, -0.08, 0.34)), ((0.05, 0.03, 0.16), (0.16, 0.04, 0.28)),
                      ((-0.05, 0.04, 0.15), (-0.12, 0.10, 0.27))):
        put(head, icicle(base, tip, 0.038))
    n["cap"] = empty((0, 0, 0), head)
    for s, k in (("l", 1), ("r", -1)):
        leg = n["leg." + s] = empty((k * 0.11, 0, 0.10), root)
        put(leg, spike((0, -0.02, 0.06), (0, -0.03, -0.07), 0.035, BEAK_Y, BEAK, tip=0.03),
            slab((0.17, 0.23, 0.045), (k * 0.02, -0.10, -0.075), BEAK_Y, BEAK, 3 + k, r=0.02))
        arm = n["arm." + s] = empty((k * 0.23, 0.01, 0.34), b)
        put(arm, loft([(0.02, k * 0.02, 0, 0.045, 0.11), (-0.11, k * 0.085, 0.03, 0.055, 0.125),
                       (-0.27, k * 0.11, 0.09, 0.022, 0.05)][::-1], NAVY, PLUME, seed=9))
    puff = n["puff"] = empty((0, -0.4, 0.42), root)
    r = random.Random(8)
    for _ in range(11):
        at = (r.uniform(-0.13, 0.13), r.uniform(-0.12, 0.06), r.uniform(-0.09, 0.14))
        put(puff, ball(r.uniform(0.025, 0.055), at, (0.70, 0.92, 1.0), emit=0.55))
    return n


def pose_rimespitter(n, clip, t):
    pose_puffcap(n, clip, t)
    mouth = n["mouth"]
    mouth.scale = (1 + (mouth.scale.x - 1) * 0.4,) * 3
    for side, k in (("l", 1), ("r", -1)):
        n["arm." + side].rotation_euler.y *= 1.5  # it flaps
        if clip == "walk":
            n["arm." + side].rotation_euler = (0, -k * (0.25 + 0.3 * abs(math.sin(2 * math.pi * t))), 0)
    n["puff"].location.y -= 0.12


# ---------------------------------------------------------------- Snowroller
def snowroller(root):
    eyes_in((0.85, 0.20, 1.0))
    made = len(objs)
    n = boulderback(root)
    b = n["body"]
    for o in objs[made:]:
        if o.data and o.parent == b and o.name.startswith(("block", "cone")):
            o.hide_render = True
    recolor(objs[made:], [(INDIGO, FROST), (INDIGO_DARK, FROST_DARK), (PALE, (0.86, 0.78, 0.55))])
    # The snowball on its back; it spins in the charge.
    shell = n["shell"] = empty((0, 0.14, 0.27), b)
    put(shell, orb(0.45, (0, 0, 0), WHITE, SNOW, (1.02, 1.0, 0.95), 4, 0.05))
    for tilt in (0.0, 2.1):
        put(shell, dress(ring((0, 0, 0), 0.445, 0.032, FROST, rot=(tilt, 0.25, 0)), ICE, FROST))
    rng = random.Random(16)
    for i in range(13):
        z = 1 - 2 * (i + 0.5) / 13
        a = i * 2.39996
        way_ = Vector((math.cos(a) * math.sqrt(1 - z * z), math.sin(a) * math.sqrt(1 - z * z), z))
        if i % 2:
            put(shell, orb(rng.uniform(0.09, 0.14), way_ * 0.39, jit(rng, WHITE, 0.85, 1.05), SNOW, seed=i, lumps=0.05))
        else:
            put(shell, icicle(way_ * 0.38, way_ * 0.62, 0.05))
    return n


def pose_snowroller(n, clip, t):
    pose_boulderback(n, clip, t)
    n["shell"].rotation_euler = (2 * math.pi * t if clip == "charge" else 0, 0, 0)
    if clip == "die":
        k = [0.2, 0.55, 0.85, 1.0][round(t * 3)]
        n["shell"].rotation_euler = (0.5 * k, 0.3 * k, 0)


# ---------------------------------------------------------------- the Hoarfrost Hog
HIDE, HIDE_DARK, TUSK, SNOUT = (0.085, 0.13, 0.36), (0.035, 0.05, 0.17), (0.92, 0.84, 0.62), (0.55, 0.30, 0.55)


def hog(root):
    n = {}
    b = n["body"] = empty((0, 0, 0.55), root)
    put(b, loft([(-0.55, 0, -0.04, 0.22, 0.22), (-0.34, 0, 0.0, 0.46, 0.45), (0.02, 0, 0.06, 0.52, 0.52),
                 (0.40, 0, -0.02, 0.45, 0.42), (0.64, 0, -0.05, 0.20, 0.20)], HIDE, FUR, axis="y", seg=34, seed=5, dent=0.03))
    # A mantle of hoarfrost over the shoulders, with a crest of ice down the spine.
    put(b, orb(0.44, (0, -0.02, 0.24), WHITE, SNOW, (1.02, 1.12, 0.78), 6, 0.07),
        orb(0.30, (0, 0.34, 0.14), WHITE, SNOW, (1.05, 1.0, 0.72), 7, 0.06))
    for y, z, long, r in ((-0.36, 0.40, 0.32, 0.075), (-0.17, 0.53, 0.45, 0.095), (0.05, 0.57, 0.42, 0.09),
                          (0.26, 0.48, 0.34, 0.08), (0.45, 0.33, 0.25, 0.06)):
        put(b, icicle((0, y, z - 0.08), (0, y + long * 0.45, z + long * 0.85), r))
        for k in (-1, 1):
            put(b, icicle((k * 0.20, y + 0.05, z - 0.14), (k * (0.22 + long * 0.55), y + 0.05 + long * 0.35, z - 0.14 + long * 0.55), r * 0.65))
    rng = random.Random(3)
    for k in range(18):  # shaggy locks along the flanks
        side = -1 if k % 2 else 1
        y = -0.42 + 0.11 * (k // 2) + rng.uniform(-0.03, 0.03)
        put(b, spike((side * 0.42, y, 0.0), (side * 0.50, y + 0.08, -0.30 - rng.uniform(0, 0.08)), 0.085,
                     jit(rng, HIDE if k % 3 else (0.35, 0.55, 0.80), 0.85, 1.15), FUR, tip=0.006))
    put(b, spike((0, 0.62, 0.02), (0, 0.80, 0.14), 0.05, HIDE, FUR, tip=0.02), orb(0.075, (0, 0.82, 0.16), WHITE, SNOW, lumps=0.04))
    head = n["head"] = empty((0, -0.52, 0.04), b)
    put(head, orb(0.34, (0, -0.10, 0.0), HIDE, FUR, (1.05, 1.0, 0.95), 9, 0.02),
        slab((0.52, 0.16, 0.14), (0, -0.33, 0.17), WHITE, SNOW, 4, (0.35, 0, 0), r=0.065, chip=0.03),
        loft([(-0.58, 0, -0.10, 0.15, 0.13), (-0.40, 0, -0.08, 0.19, 0.17), (-0.26, 0, -0.06, 0.21, 0.19)],
             SNOUT, SKINLIKE, axis="y", seed=2),
        orb(0.17, (0, -0.575, -0.10), SNOUT, SKINLIKE, (1.0, 0.45, 0.88), 3),
        slab((0.30, 0.30, 0.12), (0, -0.36, -0.26), HIDE_DARK, FUR, 5, r=0.05))
    for k in (-1, 1):
        put(head, orb(0.045, (k * 0.065, -0.655, -0.085), BLACK, DULL, (0.8, 0.5, 1.1)),
            spike((k * 0.19, -0.38, -0.22), (k * 0.40, -0.52, -0.16), 0.085, TUSK, HORN, tip=0.06),
            spike((k * 0.40, -0.52, -0.16), (k * 0.46, -0.56, 0.14), 0.062, TUSK, HORN, tip=0.004),
            orb(0.075, (k * 0.165, -0.375, 0.065), BLACK, DULL, (1, 0.6, 0.85)),
            ball(0.050, (k * 0.165, -0.41, 0.065), (0.30, 0.95, 1.0), scale=(1, 0.6, 0.8), emit=2.3),
            spike((k * 0.24, -0.05, 0.22), (k * 0.48, 0.0, 0.50), 0.13, HIDE, FUR, tip=0.008, seg=10),
            spike((k * 0.27, -0.10, 0.25), (k * 0.43, -0.06, 0.44), 0.06, SNOUT, SKINLIKE, tip=0.004))
        put(head, icicle((k * 0.10, -0.40, -0.30), (k * 0.11, -0.42, -0.48), 0.035))
    for part, y in (("front", -0.30), ("back", 0.40)):
        for s, k in (("l", 1), ("r", -1)):
            leg = n[part + "." + s] = empty((k * 0.33, y, 0.42), root)
            put(leg, spike((0, 0, 0.12), (k * 0.02, 0, -0.24), 0.18, HIDE, FUR, tip=0.11, seg=14),
                slab((0.24, 0.27, 0.15), (k * 0.02, -0.03, -0.34), HIDE_DARK, DULL, 20 + k, r=0.06, chip=0.02),
                orb(0.135, (k * 0.02, -0.01, -0.22), WHITE, SNOW, (1.05, 1.05, 0.55), seed=k + 3, lumps=0.07))
    return n


def pose_hog(n, clip, t):
    b, head = n["body"], n["head"]
    w = 2 * math.pi * t
    s, c = math.sin(w), math.cos(w)
    b.location, b.scale, b.rotation_euler = (0, 0, 0.55), (1, 1, 1), (0, 0, 0)
    head.location, head.rotation_euler = (0, -0.52, 0.04), (0, 0, 0)
    legs = [(n[f"{part}.{side}"], part, k, y, phase) for part, side, k, y, phase in
            (("front", "l", 1, -0.30, 0), ("front", "r", -1, -0.30, math.pi),
             ("back", "l", 1, 0.40, math.pi), ("back", "r", -1, 0.40, 0))]
    for leg, part, k, y, _ in legs:
        leg.location, leg.rotation_euler = (k * 0.33, y, 0.42), (0, 0, 0)
    if clip == "walk":
        b.location.z = 0.55 + 0.035 * abs(s)
        b.rotation_euler = (0.035 * math.sin(2 * w), 0.06 * s, 0.03 * c)
        head.rotation_euler = (0.09 * math.sin(2 * w + 1), 0, -0.07 * c)
        for leg, part, k, y, phase in legs:
            leg.rotation_euler.x = 0.42 * math.cos(w + phase)
            leg.location.z = 0.42 + max(0, math.sin(w + phase)) * 0.11
    elif clip == "attack":
        # 0 to 2 rears up, 3 stamps down, 4 and 5 settles
        up, down = [(0.45, 0), (0.8, 0), (1, 0), (0, 1), (0, 0.55), (0, 0.15)][round(t * 5)]
        b.rotation_euler = (-0.36 * up + 0.08 * down, 0, 0)
        b.location.z = 0.55 + 0.08 * up - 0.11 * down
        b.scale = (1 + 0.08 * down, 1 + 0.05 * down, 1 - 0.08 * down)
        head.rotation_euler = (-0.15 * up + 0.30 * down, 0, 0)
        for leg, part, k, y, _ in legs:
            if part == "front":
                leg.location = (k * (0.33 + 0.06 * down), y - 0.05 * up, 0.42 + 0.26 * up)
                leg.rotation_euler.x = -0.75 * up
            else:
                leg.rotation_euler.x = 0.20 * up
    elif clip == "charge":
        b.location = (0, -0.03, 0.52 + 0.09 * abs(s))
        b.rotation_euler = (0.14 + 0.10 * c, 0, 0)
        head.rotation_euler = (0.32, 0, 0)
        for leg, part, k, y, _ in legs:
            leg.rotation_euler.x = (0.85 if part == "front" else -0.85) * c + (0.12 if k > 0 else -0.12)
            leg.location.z = 0.42 + max(0, s if part == "front" else -s) * 0.17
    elif clip == "die":
        k = [0.2, 0.55, 0.85, 1.0][round(t * 3)]
        b.location.z = 0.55 - 0.26 * k
        b.scale = (1 + 0.06 * k, 1 + 0.03 * k, 1 - 0.22 * k)
        b.rotation_euler = (0, 0.30 * k, 0)
        head.rotation_euler = (0.45 * k, 0, 0.35 * k)
        head.location.z = 0.04 - 0.05 * k
        for leg, part, sign, y, _ in legs:
            leg.location = (sign * (0.33 + 0.18 * k), y + (-0.1 if part == "front" else 0.1) * k, 0.42 - 0.22 * k)
            leg.rotation_euler.y = -sign * 1.0 * k


SKINLIKE = painted("snoutskin", 22, None, 0.75, 1.2, 1.5, 0.5, 0.3, 0.7, RIM)


# ---------------------------------------------------------------- props
def ice_shard(a, b, r, seed, color=(0.34, 0.64, 0.86)):
    o = rod(a, b, r, color, seg=6, r2=r * 0.12)
    return dress(o, ICE, color, seed)


def snow_at(x, y, r, seed, z=0.0):
    orb(r, (x, y, z), (0.74, 0.82, 0.92), SNOW, (1.15, 1.05, 0.42), seed, 0.05)


def ice_block():
    """Cut blocks of ice, stacked."""
    ground()
    rng = random.Random(5)
    for size, loc, turn in (((0.40, 0.36, 0.30), (-0.06, 0.04, 0.15), 0.25), ((0.26, 0.26, 0.23), (0.24, -0.18, 0.115), -0.4),
                            ((0.30, 0.28, 0.24), (-0.04, 0.05, 0.42), -0.2)):
        block(size, loc, hue(rng, (0.30, 0.60, 0.84), 0.9, 1.15), rng.randrange(99999), r=0.035, rough=0.008, chip=0.022,
              material=ICE, rot=(0, 0, turn))
    snow_at(-0.05, 0.05, 0.13, 3, 0.55)
    for x, y, r in ((-0.28, -0.16, 0.10), (0.10, -0.33, 0.07), (0.30, 0.10, 0.09)):
        snow_at(x, y, r, int(r * 100))


def frozen_crate():
    """A dull crate caught in ice: no brass and no light wood, so it does not look breakable."""
    ground()
    rng = random.Random(9)
    for k in range(4):
        w = 0.11
        at = -0.22 + w * (k + 0.5)
        for size, loc in (((w - 0.01, 0.03, 0.40), (at, -0.21, 0.20)), ((0.03, w - 0.01, 0.40), (0.21, at, 0.20))):
            _planks(None, size, loc, hue(rng, (0.10, 0.085, 0.09), 0.8, 1.2), 100 + k + int(loc[0] * 50))
    box((0.40, 0.40, 0.38), (0, 0, 0.19), (0.04, 0.035, 0.045))
    for z in (0.06, 0.34):
        _planks(None, (0.46, 0.035, 0.055), (0, -0.228, z), (0.13, 0.11, 0.12), 121)
        _planks(None, (0.035, 0.46, 0.055), (0.228, 0, z), (0.13, 0.11, 0.12), 122)
    snow_at(0, 0, 0.23, 7, 0.42)
    # The ice that holds it.
    for a, b, r in (((-0.27, -0.20, 0), (-0.30, -0.24, 0.36), 0.13), ((0.24, -0.24, 0), (0.30, -0.30, 0.24), 0.12),
                    ((0.28, 0.20, 0), (0.36, 0.24, 0.46), 0.13), ((-0.05, -0.27, 0), (-0.02, -0.33, 0.19), 0.09),
                    ((-0.20, 0.22, 0), (-0.28, 0.30, 0.56), 0.14)):
        ice_shard(a, b, r, int(r * 1000))
    for x in (-0.14, -0.03, 0.10):
        icicle((x, -0.25, 0.38), (x, -0.255, 0.38 - rng.uniform(0.09, 0.19)), 0.022, glow=0.1)
    for x, y, r in ((-0.20, -0.30, 0.09), (0.30, 0.02, 0.10)):
        snow_at(x, y, r, int(r * 200))


def icicle_pillar():
    ground()
    rng = random.Random(21)
    for x, y, high, r in ((0.0, 0.02, 1.05, 0.16), (-0.17, -0.04, 0.66, 0.11), (0.16, -0.10, 0.48, 0.095),
                          (0.10, 0.16, 0.78, 0.10), (-0.10, 0.17, 0.40, 0.09), (-0.04, -0.19, 0.28, 0.08)):
        ice_shard((x, y, 0), (x * 1.25 + rng.uniform(-0.03, 0.03), y * 1.25, high), r, rng.randrange(999),
                  hue(rng, (0.30, 0.62, 0.86), 0.9, 1.15))
    for k in range(7):
        a = k * 0.9 + 0.3
        snow_at(0.26 * math.cos(a), 0.26 * math.sin(a), rng.uniform(0.07, 0.12), k)


def lantern():
    """A white-blue lantern hung from an iron crook: the Icehouse's light."""
    ground()
    iron = (0.05, 0.055, 0.085)
    block((0.30, 0.30, 0.09), (0, 0, 0.045), (0.16, 0.19, 0.25), 6, r=0.025)
    snow_at(0.07, 0.06, 0.10, 2, 0.085)
    rod((0.06, 0.02, 0.08), (0.06, 0.02, 0.96), 0.028, iron, metal=0.5, rough=0.5)
    rod((0.06, 0.02, 0.96), (-0.09, -0.07, 0.98), 0.022, iron, metal=0.5, rough=0.5)
    rod((-0.09, -0.07, 0.98), (-0.09, -0.07, 0.88), 0.012, iron, metal=0.5, rough=0.5)
    x, y = -0.09, -0.07
    ball(0.105, (x, y, 0.72), (0.70, 0.88, 1.0), scale=(1, 1, 1.15), emit=1.2)
    for z, r1, r2 in ((0.82, 0.135, 0.02), (0.575, 0.11, 0.075)):
        cone(r1, r2, 0.07, (x, y, z), iron, metal=0.5, rough=0.5)
    for k in range(4):
        a = k * math.pi / 2 + 0.4
        rod((x + 0.10 * math.cos(a), y + 0.10 * math.sin(a), 0.62), (x + 0.10 * math.cos(a), y + 0.10 * math.sin(a), 0.84),
            0.011, iron, metal=0.5, rough=0.5)


def frost_vent(up):
    """An iron grate of one tile rimed over; sprung, it blows a fan of frost."""
    rng = random.Random(23)
    iron = (0.075, 0.09, 0.14)
    box((0.94, 0.94, 0.02), (0, 0, -0.016), (0.008, 0.012, 0.025))
    for k in range(4):
        a = k * math.pi / 2
        box((0.94, 0.09, 0.035), (math.sin(a) * 0.43, math.cos(a) * 0.43, 0.0), iron, bevel=0.008, rot=(0, 0, -a),
            metal=0.4, rough=0.5)
    for k in range(5):
        box((0.80, 0.065, 0.02), (0, -0.28 + 0.14 * k, 0.0), iron, bevel=0.006, metal=0.4, rough=0.5)
    for _ in range(16):
        a, d = rng.uniform(0, 6.3), rng.uniform(0.33, 0.45)
        snow_at(d * math.cos(a), d * math.sin(a), rng.uniform(0.025, 0.06), rng.randrange(99), 0.015)
    if up:
        for k in range(17):
            a, d = k * 2.39996, 0.30 * math.sqrt((k + 0.5) / 17)
            at = Vector((d * math.cos(a), d * math.sin(a), 0.01))
            high = 0.55 - 0.9 * d + rng.uniform(-0.05, 0.08)
            icicle(at, at * 1.7 + Vector((0, 0, high)), 0.05, (0.66, 0.90, 1.0), 0.55)
        for _ in range(26):
            a, d = rng.uniform(0, 6.3), rng.uniform(0.05, 0.42)
            ball(rng.uniform(0.02, 0.05), (d * math.cos(a), d * math.sin(a), rng.uniform(0.15, 0.62)), (0.80, 0.94, 1.0), emit=0.6)


FIGURES = {"frostling": (frostling, pose_mudling), "rimespitter": (rimespitter, pose_rimespitter),
           "snowroller": (snowroller, pose_snowroller), "hog": (hog, pose_hog)}


def render_entry(entry, out, only):
    if entry["id"] in FIGURES:
        figure(entry, out, only, *FIGURES[entry["id"]])
        return
    pictures([("iceBlock", ice_block), ("frozenCrate", frozen_crate), ("iciclePillar", icicle_pillar),
              ("lanternIce", lantern), ("trapFrostArmed", lambda: frost_vent(False)),
              ("trapFrostUp", lambda: frost_vent(True))], out, only)
