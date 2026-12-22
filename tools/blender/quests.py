"""The things of the quests (docs/specs/quests.md): a cage with somebody in it and one that is open,
a winch, a pillar with a lock, the sealed door, and a key. Pale stone and gold only, and slim, so
that they stand apart from fiends, finds and traps and hide nobody."""
include("redress.py")

GILT = painted("gilt", 26, None, 0.7, 1.3, 1.9, 0.4, 0.55, 0.5, (1.0, 0.95, 0.8))
PALE = painted("pale", 18, None, 0.8, 1.15, 1.6, 0.5)
LINEN = painted("linen", 50, None, 0.85, 1.12, 1.4, 0.55)
GILD, MARBLE, CLOTH, SKIN = (0.78, 0.52, 0.10), (0.62, 0.59, 0.53), (0.72, 0.68, 0.60), (0.55, 0.36, 0.25)
DARK = (0.03, 0.025, 0.03)


def gold(o):
    return dress(o, GILT, GILD)


def bar(a, b, r=0.016):
    return gold(rod(a, b, r, GILD, seg=8))


def around(r, degrees, z):
    a = math.radians(degrees)
    return (r * math.cos(a), r * math.sin(a), z)


def prisoner():
    """A small townsperson in linen, hands at the bars."""
    dress(cone(0.17, 0.075, 0.42, (0, 0, 0.06), CLOTH, seg=20), LINEN, CLOTH)
    orb(0.095, (0, 0, 0.55), SKIN, LINEN)
    orb(0.102, (-0.018, 0.018, 0.575), (0.45, 0.40, 0.33), LINEN, (1, 1, 0.85))
    for k in (-1, 1):
        dress(rod((0.05 * k + 0.03, 0.05 * k - 0.03, 0.42), (0.12 * k + 0.16, 0.12 * k - 0.16, 0.47), 0.026, CLOTH, seg=8), LINEN, CLOTH)


CAGE_R, CAGE_H, BARS = 0.36, 0.74, 14
# The side towards the viewer, where the door is.
FRONT_ANGLE = 315


def cage(shut):
    ground()
    dress(cone(CAGE_R + 0.05, CAGE_R + 0.03, 0.055, (0, 0, 0), MARBLE, seg=40), PALE, MARBLE)
    for z in (0.06, CAGE_H):
        gold(ring((0, 0, z), CAGE_R, 0.022, GILD, rot=(0, 0, 0)))
    step_ = 360 / BARS
    for k in range(BARS):
        a = FRONT_ANGLE + (k + 0.5) * step_
        door_ = min(k, BARS - 1 - k) < 2
        if door_ and not shut:
            continue
        bar(around(CAGE_R, a, 0.06), around(CAGE_R, a, CAGE_H), 0.013)
    for k in range(BARS):
        # The dome.
        a, last = FRONT_ANGLE + (k + 0.5) * step_, None
        for i in range(6):
            t = math.pi / 2 * i / 5
            at = around(CAGE_R * math.cos(t), a, CAGE_H + 0.24 * math.sin(t))
            if last:
                bar(last, at, 0.011)
            last = at
    gold(ring((0, 0, CAGE_H + 0.31), 0.055, 0.016, GILD, rot=(math.pi / 2, 0, math.pi / 4)))
    if shut:
        prisoner()
        x, y, _ = around(CAGE_R + 0.03, FRONT_ANGLE, 0)
        o = box((0.13, 0.05, 0.13), (x, y, 0.40), GILD, bevel=0.012, rot=(0, 0, math.pi / 4))
        gold(o)
        x, y, _ = around(CAGE_R + 0.062, FRONT_ANGLE, 0)
        ball(0.022, (x, y, 0.41), DARK)
        return
    # The door has swung out, away from the way in.
    hinge = Vector(around(CAGE_R, FRONT_ANGLE + 2 * step_, 0))
    out = Vector((math.cos(math.radians(FRONT_ANGLE + 20)), math.sin(math.radians(FRONT_ANGLE + 20)), 0))
    for k in range(4):
        at = hinge + out * 0.10 * k
        bar((at.x, at.y, 0.09), (at.x, at.y, CAGE_H - 0.03), 0.013)
    for z in (0.09, CAGE_H - 0.03):
        end = hinge + out * 0.30
        bar((hinge.x, hinge.y, z), (end.x, end.y, z), 0.015)


def winch():
    """Two posts, a drum with a chain on it, and a wheel with grips."""
    ground()
    slab((0.62, 0.42, 0.07), (0, 0, 0.035), MARBLE, PALE, r=0.02)
    for x in (-0.23, 0.23):
        slab((0.08, 0.13, 0.56), (x, 0, 0.32), MARBLE, PALE, 3, r=0.02)
    dress(rod((-0.2, 0, 0.47), (0.2, 0, 0.47), 0.085, MARBLE, seg=20), PALE, MARBLE)
    for k in range(7):
        gold(ring((-0.13 + 0.043 * k, 0, 0.47), 0.096, 0.015, GILD, rot=(0, math.pi / 2, 0)))
    bar((0.0, -0.10, 0.47), (0.0, -0.10, 0.06), 0.014)
    # The wheel is on the side to be seen.
    x = -0.32
    bar((-0.2, 0, 0.47), (x - 0.03, 0, 0.47), 0.03)
    gold(ring((x, 0, 0.47), 0.20, 0.022, GILD, rot=(0, math.pi / 2, 0)))
    for k in range(6):
        a = k * math.pi / 3
        bar((x, 0, 0.47), (x, 0.28 * math.cos(a), 0.47 + 0.28 * math.sin(a)), 0.014)


def lock():
    """A pillar to the chest with a gold plate and a keyhole. The mark over it is drawn by the game."""
    ground()
    slab((0.40, 0.40, 0.08), (0, 0, 0.04), MARBLE, PALE, r=0.02)
    slab((0.26, 0.26, 0.56), (0, 0, 0.34), MARBLE, PALE, 5, r=0.03)
    slab((0.34, 0.34, 0.07), (0, 0, 0.65), MARBLE, PALE, 7, r=0.02)
    gold(box((0.30, 0.30, 0.02), (0, 0, 0.695), GILD, bevel=0.006))
    # On both sides that can be seen.
    for turn, x, y in ((0, 0, -1), (-math.pi / 2, -1, 0)):
        gold(box((0.17, 0.03, 0.26), (x * 0.135, y * 0.135, 0.37), GILD, bevel=0.01, rot=(0, 0, turn)))
        ball(0.036, (x * 0.152, y * 0.152, 0.41), DARK, scale=(1, 1, 1))
        rod((x * 0.158, y * 0.158, 0.40), (x * 0.158, y * 0.158, 0.31), 0.015, DARK, r2=0.026)


HALF, SPRING = 0.42, 0.66


def arch(shut):
    """Free in the room, along x, with two leaves of gold bars; light comes through once it is open."""
    ground()
    slab((1.14, 0.40, 0.06), (0, 0, 0.03), MARBLE, PALE, r=0.02)
    for side in (-1, 1):
        for i in range(3):
            slab((0.17, 0.24, 0.205), (side * (HALF + 0.03), 0, 0.165 + 0.21 * i), MARBLE, PALE, 10 + i + side, r=0.022)
    for i in range(9):
        a = math.pi * (i + 0.5) / 9
        o = slab((0.165, 0.26 if i == 4 else 0.23, 0.15), ((HALF + 0.03) * math.cos(a), 0, SPRING + 0.04 + (HALF + 0.03) * math.sin(a)),
                 MARBLE, PALE, 20 + i, rot=(0, -a, 0), r=0.02)
        if i == 4:
            gold(o)
    top = lambda x: SPRING + 0.04 + math.sqrt(max(0.0, (HALF - 0.05) ** 2 - x * x))
    inner = HALF - 0.05
    if shut:
        for side in (-1, 1):
            for k in range(5):
                x = side * (0.035 + k * (inner - 0.05) / 4)
                bar((x, 0, 0.06), (x, 0, top(x)), 0.026)
            for z in (0.16, 0.42, 0.68):
                bar((side * 0.03, -0.012, z), (side * inner, -0.012, z), 0.022)
        gold(cone(0.085, 0.085, 0.05, (0, -0.02, 0.44), GILD, seg=24, rot=(math.pi / 2, 0, 0)))
        ball(0.026, (0, -0.075, 0.45), DARK)
        return
    glow = (0.95, 0.78, 0.42)
    box((2 * inner, 0.012, SPRING - 0.02), (0, 0.044, 0.06 + (SPRING - 0.02) / 2), glow, emit=0.55)
    cone(inner, inner, 0.012, (0, 0.062, SPRING + 0.04), glow, seg=40, rot=(math.pi / 2, 0, 0), emit=0.55)
    for side in (-1, 1):
        for k in range(4):
            y = -0.12 - 0.08 * k
            bar((side * inner, y, 0.06), (side * inner, y, 0.72 + 0.06 * (3 - k)), 0.022)
        for z in (0.16, 0.42, 0.66):
            bar((side * inner, -0.10, z), (side * inner, -0.38, z), 0.02)


def key():
    """On the floor, large enough to be seen from afar."""
    ground()
    z = 0.045
    gold(ring((-0.20, 0.20, z), 0.115, 0.032, GILD, rot=(0, 0, 0)))
    bar((-0.12, 0.12, z), (0.26, -0.26, z), 0.028)
    for t, long_ in ((0.15, 0.13), (0.22, 0.17)):
        bar((t, -t, z), (t - long_ * 0.7, -t - long_ * 0.7, z), 0.024)
    gold(ring((-0.11, 0.11, z), 0.035, 0.02, GILD, rot=(math.pi / 2, 0, math.pi / 4)))


def render_entry(entry, out, only):
    pictures([("questCage", lambda: cage(True)), ("questCageOpen", lambda: cage(False)), ("questWinch", winch), ("questLock", lock),
              ("questArch", lambda: arch(True)), ("questArchOpen", lambda: arch(False)), ("questKey", key)], out, only, 96)
