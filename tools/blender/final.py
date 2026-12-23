"""The final boss, the Lantern King: a colossus of black-violet stone that hovers on the point of a
spinning top, with two great fists on slack chains, a crescent of gold horns behind its head and one
bright eye in its chest. He wears a night watchman's hood under a crown of stolen lights, a torn
cloak with a gold hem, armour in plates and the chain of his office; lanterns hang from the horns,
the keys of the town from his belt. Wide above and a point below, unlike any other figure. Shielded,
it is caged in turning rings and plates of light. And its arena's pieces: a floor plate and a brazier, unlit
and lit."""
include("redress.py")
include("regalia.py")

OBSIDIAN = painted("obsidian", 9, None, 0.6, 1.45, 2.3, 0.45, 0.6, 0.9, (0.92, 0.80, 1.0))
GILT = painted("gilt", 26, None, 0.7, 1.3, 1.9, 0.4, 0.55, 0.5, (1.0, 0.95, 0.8))
STONE_F, STONE_DARK, GILD = (0.11, 0.055, 0.24), (0.045, 0.022, 0.11), (0.78, 0.52, 0.10)
CORE, ARC, SHIELD = (1.0, 0.25, 0.75), (0.55, 0.85, 1.0), (0.12, 0.50, 1.0)


def band(at, r, thick, tilt, color, glow):
    o = ring(at, r, thick, color, rot=tilt)
    o.data.materials[0] = mat(color, emit=glow, rough=0.3)
    return o


CLOAK, THREAD, GOLD_F = (0.020, 0.085, 0.20), (0.62, 0.38, 0.08), (0.58, 0.34, 0.055)
STEEL_F, FLAME_F, CANDLE = (0.30, 0.29, 0.38), (1.0, 0.30, 0.035), (1.0, 0.16, 0.01)
CHEST = [(0.00, 0.0, 0.20, 0.17), (0.22, 0.0, 0.29, 0.23), (0.55, 0.0, 0.50, 0.33), (0.72, 0.02, 0.44, 0.30), (0.80, 0.02, 0.20, 0.18)]


def chest_at(a, z, off=0.0):
    """A place on the chest, or `off` before it; `a` in degrees, -90 is the front."""
    z_ = min(max(z, 0.0), 0.7999)
    k = next(i for i in range(len(CHEST) - 1) if z_ < CHEST[i + 1][0])
    (z0, *low), (z1, *high) = CHEST[k], CHEST[k + 1]
    y, rx, ry = (mix(p, q, (z_ - z0) / (z1 - z0)) for p, q in zip(low, high))
    a = math.radians(a)
    return Vector(((rx + off) * math.cos(a), y + (ry + off) * math.sin(a), z))


def cloak_tint(u, v, deep):
    """Night blue with a gold hem and rows of small lamps in gold thread; `deep` is the way down
    without the tears of the hem."""
    if v > 0.955 or 0.885 < v < 0.905:
        return THREAD
    for row, count in ((0.60, 10), (0.36, 8)):
        x, y = ((u * count + row * 2) % 1.0 - 0.5) / count * 2.2, deep - row
        # A flame over a bowl.
        if abs(x) / 0.024 + abs(y) / 0.052 < 1 or (abs(x) < 0.034 and 0.060 < y < 0.076):
            return THREAD
    k = 1.0 - 0.45 * v + 0.25 * math.sin(u * 40) * 0.3
    return tuple(c * k for c in CLOAK)


def cloak():
    """Over the shoulders and down the back in deep folds, torn into tails."""
    torn = rag(5, 11, 0.30)

    def at(u, v):
        a = 90 + (0.5 - u) * 236
        v_ = v * torn(u) * (0.80 + 0.20 * math.cos(math.radians(a - 90)))
        shoulder = ease(v_ / 0.10)
        z = 0.79 - 0.05 * shoulder - 0.94 * v_
        spread = 0.035 + 0.05 * v_
        p = chest_at(a, max(z, 0.60), spread)
        deep = 0.05 * ease(v_ / 0.5) * folds(u, 9, 1.0)
        r = 1.0 - 0.18 * ease((v_ - 0.35) / 0.65)
        way = Vector((math.cos(math.radians(a)), math.sin(math.radians(a)), 0))
        return Vector((p.x * r, p.y * r + 0.05 * v_, z)) + way * deep
    holes = [(0.31, 0.70, 0.016), (0.64, 0.60, 0.012), (0.72, 0.78, 0.018), (0.45, 0.82, 0.014)]
    return sheet(at, 260, 120, lambda u, v: cloak_tint(u, v, v * torn(u)), move=0.30, ripples=0.9,
                 gone=lambda u, v: any(((u - x) * 1.6) ** 2 + ((v - y) * 0.8) ** 2 < r * r for x, y, r in holes))


def shoulder_cape():
    """A second, shorter layer with a scalloped hem."""
    def at(u, v):
        a = 90 + (0.5 - u) * 336
        x = u * 15 % 1.0
        v_ = v * (0.80 + 0.20 * math.sqrt(max(0, 1 - (2 * x - 1) ** 2)))
        v_ *= 0.82 + 0.18 * ease((abs(u - 0.5) * -336 + 168) / 90)
        z = 0.88 - 0.12 * ease(v_ / 0.45) - 0.19 * v_
        p = chest_at(a, 0.72, 0.085 + 0.02 * folds(u, 13, 3.0) * v_)
        k = mix(0.36, 1.0, ease(v_ / 0.36))
        return Vector((p.x * k, 0.02 + (p.y - 0.02) * k, z))

    def tint(u, v):
        if v > 0.90 or 0.78 < v < 0.81 or min(u, 1 - u) < 0.014:
            return THREAD
        return tuple(c * (1.25 - 0.4 * v) for c in (0.035, 0.055, 0.20))
    return sheet(at, 180, 30, tint, move=0.05, ripples=0.25)


def king_hood():
    """The night watchman's hood under the crown, open at the face."""
    def at(u, v):
        a = math.radians(90 + (0.5 - u) * mix(356, 262, ease((v - 0.10) / 0.40)))
        e = mix(math.radians(88), math.radians(-38), v)
        r = 0.232 + 0.012 * folds(u, 7, 2.0) * v
        fall = ease((v - 0.72) / 0.28)
        return Vector((r * (math.cos(e) + 0.22 * fall) * math.cos(a), 0.01 + r * (math.cos(e) + 0.15 * fall) * math.sin(a),
                       0.03 + 1.08 * r * math.sin(e) - 0.02 * fall))
    return sheet(at, 80, 30, lambda u, v: THREAD if min(u, 1 - u) < 0.03 or v > 0.95 else tuple(c * (1.15 - 0.4 * v) for c in CLOAK),
                 thick=0.016, still=True)


def tail_cloth(turn, seed):
    """One of four torn strips on the spinning top, blown outwards."""
    torn = rag(seed, 3, 0.45)

    def at(u, v):
        v_ = v * torn(u)
        a = turn + (u - 0.5) * (0.80 - 0.25 * v_)
        r = 0.355 + 0.10 * math.sin(v_ * 2.0) + 0.02 * folds(u, 3, seed) * v_
        return Vector((r * math.cos(a - 0.45 * v_ * v_), r * math.sin(a - 0.45 * v_ * v_), 0.56 - 0.34 * v_))
    return sheet(at, 26, 26, lambda u, v: THREAD if v > 0.93 or min(u, 1 - u) < 0.05 else tuple(c * (1.3 - 0.6 * v) for c in CLOAK),
                 move=0.10, ripples=0.4)


def pauldron(k):
    """Three lames over the shoulder, each edged in gold."""
    made = []
    for i, (r, low) in enumerate(((0.200, 1.0), (0.225, 0.62), (0.215, 0.28))):
        mid = Vector((k * (0.40 + 0.035 * (2 - i)), 0.0, 0.70 - 0.065 * (2 - i)))

        def at(u, v, off, r=r, mid=mid):
            a, e = math.radians(mix(-100, 100, u)), math.radians(mix(89, 6, v))
            p = Vector((math.cos(e) * math.cos(a), math.cos(e) * math.sin(a) * 1.05, math.sin(e) * 0.80)) * (r + off)
            return mid + Vector((k * p.x, p.y, p.z))
        shade_ = (1.0, 1.35, 1.75)[i]
        made.append(shell(at, 0.04, 0.96, 0.0, 1.0, 0.022, lambda u, v: tuple(c * shade_ * (1.15 - 0.3 * v) for c in STONE_F), out=k))
        made.append(pipe([at(u / 16, 1.0, 0.016) for u in range(17)], 0.014, GOLD_F, GILT))
        made.append(studs([at(u / 6, 0.80, 0.026) for u in range(1, 6)], 0.013, GOLD_F, GILT))
    return made


def key_(at, long, turn):
    """A key hanging down: bow, shank and bit."""
    x, y, z = at
    c, s = math.cos(turn), math.sin(turn)
    made = [dress(ring((x, y, z - 0.035), 0.030, 0.009, GOLD_F, rot=(math.pi / 2, 0, turn)), GILT, GOLD_F),
            rod((x, y, z - 0.06), (x, y, z - 0.06 - long), 0.010, GOLD_F, seg=7)]
    for d in (0.0, 0.035):
        made.append(rod((x, y, z - 0.06 - long + d), (x + 0.036 * c, y + 0.036 * s, z - 0.06 - long + d), 0.009, GOLD_F, seg=6))
    return [dress(o, GILT, GOLD_F) for o in made]


def gauntlet(fist, k):
    """A fist of stone in plates, a flared cuff with fire inside, torn cloth at the wrist."""
    put(fist, slab((0.27, 0.27, 0.23), (0, -0.01, -0.01), STONE_F, OBSIDIAN, 11 + k, r=0.08, chip=0.03))
    # The cuff, open above.
    cuff = lambda u, v: Vector(((0.125 + 0.035 * v * v) * math.cos(2 * math.pi * u), (0.125 + 0.035 * v * v) * math.sin(2 * math.pi * u), 0.09 + 0.17 * v))
    put(fist, sheet(cuff, 40, 10, lambda u, v: GOLD_F if v > 0.86 or v < 0.1 else tuple(c * (1.6 if int(u * 8) % 2 else 1.1) for c in STONE_F),
                    TINTED_METAL, thick=0.028, closed=True, still=True),
        orb(0.128, (0, 0, 0.175), BLACK, DULL, (1, 1, 0.45)),
        *[spike((0.055 * math.cos(q * 1.26), 0.055 * math.sin(q * 1.26), 0.20), (0.085 * math.cos(q * 1.26 + 0.5), 0.085 * math.sin(q * 1.26 + 0.5), 0.33 + 0.04 * (q % 2)),
                0.030, CORE, mat(CORE, emit=1.0), tip=0.003, seg=6) for q in range(5)],
        studs([(cuff(i / 8 + 0.0625, 0.55) * 1.0 + Vector((math.cos(2 * math.pi * (i / 8 + 0.0625)), math.sin(2 * math.pi * (i / 8 + 0.0625)), 0)) * 0.016) for i in range(8)],
              0.014, GOLD_F, GILT))
    # The back of the hand: a gilt plate with an eye of light.
    put(fist, slab((0.24, 0.05, 0.15), (0, -0.145, 0.03), GOLD_F, GILT, 14 + k, r=0.02, chip=0.01),
        slab((0.17, 0.05, 0.09), (0, -0.160, 0.03), STONE_DARK, OBSIDIAN, 15 + k, r=0.02, chip=0.01),
        ball(0.030, (0, -0.187, 0.03), CORE, scale=(1.5, 0.5, 0.8), emit=1.6))
    for i in range(4):
        x = (i - 1.5) * 0.068
        put(fist, orb(0.044, (x, -0.165, -0.075), GOLD_F, GILT),
            pipe(curve([(x, -0.16, -0.075), (x * 1.04, -0.205, -0.15), (x * 1.0, -0.16, -0.215)], 8), lambda t: 0.040 - 0.008 * t, STONE_F, OBSIDIAN, seg=9),
            pipe([(x * 1.03, -0.200, -0.135), (x * 1.03, -0.200, -0.155)], 0.044, GOLD_F, GILT, seg=9),
            spike((x * 1.0, -0.16, -0.205), (x * 0.96, -0.10, -0.255), 0.030, STONE_DARK, OBSIDIAN, tip=0.006, seg=7))
    put(fist, pipe(curve([(-k * 0.13, -0.06, 0.0), (-k * 0.185, -0.13, -0.08), (-k * 0.13, -0.18, -0.15)], 8), lambda t: 0.045 - 0.012 * t, STONE_F, OBSIDIAN, seg=9))
    torn = rag(20 + k, 9, 0.5)
    wrist = sheet(lambda u, v: Vector(((0.150 + 0.05 * v + 0.012 * folds(u, 9, k)) * math.cos(2 * math.pi * u),
                                       (0.150 + 0.05 * v + 0.012 * folds(u, 9, k)) * math.sin(2 * math.pi * u), 0.115 - 0.17 * v * torn(u))),
                  72, 14, lambda u, v: THREAD if v > 0.90 else tuple(c * (1.3 - 0.5 * v) for c in CLOAK), closed=True, move=0.05, ripples=0.3)
    put(fist, wrist)
    return wrist


CHAIN_LONG = 1.0


def finalboss(root):
    n = {}
    b = n["body"] = empty((0, 0, 0.0), root)
    # The top it hovers on: its own joint, so that it can turn.
    spin = n["spin"] = empty((0, 0, 0), b)
    put(spin, loft([(0.10, 0, 0, 0.02, 0.02), (0.32, 0, 0, 0.19, 0.19), (0.56, 0, 0, 0.34, 0.34), (0.66, 0, 0, 0.27, 0.27)],
                   STONE_DARK, OBSIDIAN, seg=8, seed=4, sub=0, dent=0.0),
        band((0, 0, 0.55), 0.345, 0.035, (0, 0, 0), GOLD_F, 0.15),
        dress(ring((0, 0, 0.33), 0.200, 0.020, GOLD_F, rot=(0, 0, 0)), GILT, GOLD_F),
        spike((0, 0, 0.20), (0, 0, 0.055), 0.10, GOLD_F, GILT, tip=0.006, seg=8),
        studs([Vector((0.375 * math.cos(math.pi * i / 8), 0.375 * math.sin(math.pi * i / 8), 0.55)) for i in range(16)], 0.017, GOLD_F, GILT))
    cloths = n["cloths"] = {"cloak": [], "tails": [], "wrists": []}
    for k in range(4):
        a = k * math.pi / 2
        put(spin, spike((0.30 * math.cos(a), 0.30 * math.sin(a), 0.55), (0.52 * math.cos(a), 0.52 * math.sin(a), 0.42),
                        0.07, GOLD_F, GILT, tip=0.008))
        # Lines of light down its edges.
        c = a + math.pi / 4
        put(spin, rod((0.315 * math.cos(c), 0.315 * math.sin(c), 0.50), (0.215 * math.cos(c), 0.215 * math.sin(c), 0.36), 0.013, CORE, seg=5, emit=1.0))
        strip = tail_cloth(c, 40 + k)
        put(spin, strip)
        cloths["tails"].append(strip)
    torso = n["torso"] = empty((0, 0, 0.70), b)
    put(torso, loft([(z, 0, y, rx, ry) for z, y, rx, ry in CHEST], STONE_DARK, OBSIDIAN, seg=20, seed=7, sub=1),
        band((0, 0, 0.04), 0.215, 0.04, (0, 0, 0), GOLD_F, 0.12))
    # Armour: two breastplates, and lames over the belly.
    for k in (-1, 1):
        plate = lambda u, v, off, k=k: chest_at(-90 + k * u, v, off + 0.014)
        put(torso, shell(plate, 5, 66, 0.72, 0.40, 0.034, lambda u, v: tuple(c * (1.35 - 0.45 * v) for c in STONE_F), out=-k),
            pipe(outline(plate, 5, 66, 0.72, 0.40, 0.022), 0.013, GOLD_F, GILT, closed=True),
            studs([plate(u, 0.44, 0.036) for u in (40, 48, 56)], 0.013, GOLD_F, GILT))
        # Runes, cut in and lit from within.
        for u, z in ((27, 0.63), (36, 0.62)):
            put(torso, pipe([plate(u - 4, z + 0.035, 0.036), plate(u + 1, z, 0.036), plate(u - 4, z - 0.045, 0.036)], 0.0075, CORE, mat(CORE, emit=1.2), seg=5))
    for i in range(3):
        lame = lambda u, v, off: chest_at(-90 + u, v, off + 0.006 * i)
        z = 0.10 + 0.085 * i
        put(torso, shell(lame, -64, 64, z + 0.095, z, 0.024, lambda u, v: tuple(c * (1.5 - 0.7 * v) for c in STONE_F)),
            pipe([lame(u, z, 0.014) for u in range(-64, 65, 8)], 0.0105, GOLD_F, GILT))
    # The eye in its chest, lidded in gold, with rays.
    eye_ = n["core"] = empty((0, -0.345, 0.45), torso)
    put(eye_, ball(0.14, (0, 0, 0), CORE, scale=(1, 0.55, 1), emit=1.3), ball(0.05, (0, -0.075, 0), (1.0, 0.9, 1.0), scale=(0.55, 0.5, 1.5), emit=1.8),
        band((0, -0.02, 0), 0.165, 0.035, (math.pi / 2, 0, 0), GOLD_F, 0.15),
        dress(ring((0, -0.062, 0), 0.105, 0.010, GOLD_F), GILT, GOLD_F))
    for i in range(16):
        a = 2 * math.pi * i / 16
        out_ = Vector((math.cos(a), 0, math.sin(a)))
        put(eye_, spike(out_ * 0.17 + Vector((0, -0.03, 0)), out_ * (0.255 if i % 2 == 0 else 0.215) + Vector((0, -0.015, 0)), 0.020, GOLD_F, GILT, tip=0.003, seg=5))
    # Cloth.
    for o in (cloak(), shoulder_cape()):
        put(torso, o)
        cloths["cloak"].append(o)
    for k in (-1, 1):
        put(torso, *pauldron(k),
            pipe(curve([(k * 0.50, 0.02, 0.78), (k * 0.64, 0.05, 0.90), (k * 0.68, 0.06, 1.06)], 8), lambda t: 0.075 * (1 - t) + 0.004, STONE_DARK, OBSIDIAN, seg=7),
            pipe(curve([(k * 0.50, 0.02, 0.78), (k * 0.535, 0.03, 0.81)], 3), 0.080, GOLD_F, GILT),
            spike((k * 0.44, -0.11, 0.80), (k * 0.50, -0.15, 0.95), 0.045, GOLD_F, GILT, tip=0.005, seg=6),
            dress(ring((k * 0.56, -0.05, 0.545), 0.045, 0.014, STEEL_F, rot=(math.pi / 2, 0, 0.4 * k)), GILT, STEEL_F))
    # The chain of his office, under the eye, with a seal.
    around = [chest_at(-90 + 64 * x, 0.70 - 0.52 * (1 - x * x), 0.075 + 0.03 * (1 - x * x)) for x in (i / 16 for i in range(-16, 17))]
    low = around[16]
    put(torso, chain(around, GOLD_F, GILT, long=0.088, wide=0.064, wire=0.0125),
        dress(cone(0.062, 0.062, 0.022, (low.x, low.y - 0.005, low.z - 0.055), GOLD_F, seg=8, rot=(math.pi / 2, 0, 0)), GILT, GOLD_F),
        ball(0.030, (low.x, low.y - 0.03, low.z - 0.055), FLAME_F, scale=(1, 0.5, 1), emit=1.3))
    put(torso, dress(cone(0.066, 0.055, 0.030, (0, -0.395, 0.720), GOLD_F, seg=8, rot=(math.pi / 2 - 0.5, 0, 0)), GILT, GOLD_F),
        ball(0.034, (0, -0.425, 0.737), ARC, scale=(1, 0.6, 1), emit=0.9))
    # At his belt the watchman's keys and a small lantern.
    for name, a, parts_ in (("keys", -138, lambda: [dress(ring((0, 0, -0.055), 0.055, 0.010, STEEL_F, rot=(math.pi / 2, 0, 0.8)), GILT, STEEL_F)]
                             + [o for i, long in enumerate((0.10, 0.13, 0.085)) for o in key_(((i - 1) * 0.034, (i - 1) * 0.034, -0.085), long, 0.5 + i)]),
                            ("lamp", -42, lambda: [chain([(0, 0, 0), (0, 0, -0.10)], STEEL_F, GILT, long=0.055, wide=0.040, wire=0.009),
                                                   *lantern_cage((0, 0, -0.125), 0.055, (0.34, 0.20, 0.05), GILT, FLAME_F, 1.9)])):
        joint = n[name] = empty(chest_at(a, 0.045, 0.055), torso)
        put(joint, *parts_())
    head = n["head"] = empty((0, -0.05, 0.93), torso)
    put(head, orb(0.19, (0, 0, 0.03), STONE_DARK, OBSIDIAN, (0.95, 0.9, 1.1), 3), king_hood(),
        # The mask: brow, nose, cheeks and chin.
        slab((0.32, 0.08, 0.055), (0, -0.155, 0.105), GOLD_F, GILT, 4, r=0.022, rot=(-0.2, 0, 0)),
        spike((0, -0.185, 0.11), (0, -0.205, -0.045), 0.026, GOLD_F, GILT, tip=0.018, seg=5))
    for k in (-1, 1):
        put(head, ball(0.045, (k * 0.072, -0.165, 0.04), ARC, scale=(1.3, 0.6, 0.55), emit=2.2),
            slab((0.095, 0.05, 0.13), (k * 0.085, -0.145, -0.055), GOLD_F, GILT, 6 + k, r=0.018, rot=(0.25, k * 0.35, k * 0.35)),
            slab((0.12, 0.04, 0.035), (k * 0.075, -0.188, 0.092), GOLD_F, GILT, 8 + k, r=0.012, rot=(0, k * -0.30, 0)))
    for x in (-0.028, 0.0, 0.028):
        put(head, rod((x, -0.180, -0.055), (x, -0.165, -0.125), 0.008, BLACK, seg=5))
    # The crown he made himself: a hoop with prongs, and a stolen light on every one.
    put(head, dress(cone(0.222, 0.236, 0.055, (0, 0.0, 0.115), GOLD_F, seg=36), GILT, GOLD_F))
    for z, r in ((0.118, 0.228), (0.168, 0.240)):
        put(head, dress(ring((0, 0, z), r, 0.011, GOLD_F, rot=(0, 0, 0)), GILT, GOLD_F))
    for i in range(9):
        a = -math.pi / 2 + 2 * math.pi * i / 9
        out_ = Vector((math.cos(a), math.sin(a), 0))
        tall = 0.20 if i == 0 else 0.13 if i % 2 else 0.095
        foot = out_ * 0.236 + Vector((0, 0, 0.155))
        tip = out_ * 0.268 + Vector((0, 0, 0.155 + tall))
        put(head, spike(foot, tip, 0.040, GOLD_F, GILT, tip=0.009, seg=5),
            ball(0.030 if i else 0.040, tip + Vector((0, 0, 0.022)), CANDLE, scale=(1, 1, 1.45), emit=1.5),
            ball(0.019, out_ * 0.236 + Vector((0, 0, 0.143)), CORE if i % 2 else ARC, scale=(1, 1, 1), emit=0.7))
    # The crescent behind the head, bound with rings; a lantern on a chain from either tip.
    crown = n["crown"] = empty((0, 0.20, 0.02), head)
    points = [Vector((0.52 * math.sin(a), 0, -0.52 * math.cos(a) + 0.20)) for a in
              (math.radians(d) for d in range(-125, 126, 5))]
    put(crown, pipe(points, lambda t: 0.012 + 0.080 * math.sin(math.pi * t) ** 0.8, GOLD_F, GILT, seg=14, flat=0.7))
    for i in (6, 9, 12, 15, 35, 38, 41, 44):
        t = i / 50
        r = 0.012 + 0.080 * math.sin(math.pi * t) ** 0.8
        way = (points[i + 1] - points[i - 1]).normalized() * 0.011
        put(crown, pipe([points[i] - way, points[i] + way], r + 0.010, (0.45, 0.27, 0.05), GILT, seg=14, flat=0.75))
    for s, k, i in (("l", 1, 47), ("r", -1, 3)):
        # The crook that holds it clear of the horn.
        hook = points[0 if k < 0 else -1] + Vector((k * 0.17, -0.02, 0.0))
        put(crown, pipe(curve([points[i], points[i] + Vector((k * 0.03, 0, 0.09)), hook + Vector((-k * 0.03, 0, 0.055)), hook], 12), 0.016, GOLD_F, GILT))
        joint = n["lantern." + s] = empty(hook, crown)
        put(joint, chain([(0, 0, 0.02), (0, 0, -0.17)], STEEL_F, GILT, long=0.066, wide=0.048, wire=0.0105),
            *lantern_cage((0, 0, -0.205), 0.092, (0.34, 0.20, 0.05), GILT, FLAME_F, 2.0))
    n["chains"] = []
    for s, k in (("l", 1), ("r", -1)):
        fist = n["fist." + s] = empty((k * 0.80, -0.10, 0.92), b)
        cloths["wrists"].append(gauntlet(fist, k))
        put(fist, dress(ring((-k * 0.165, 0, 0.225), 0.042, 0.013, STEEL_F, rot=(math.pi / 2, 0, 0)), GILT, STEEL_F))
        made = links(14, STEEL_F, GILT, long=0.098, wide=0.068, wire=0.0145, seed=60 + k)
        put(b, *made)
        n["chains"].append((made, fist, k))
    shards = n["shards"] = empty((0, 0, 0.55), b)
    rng = random.Random(12)
    for k in range(5):
        a = k * 2 * math.pi / 5 + 0.4
        at = Vector((0.66 * math.cos(a), 0.60 * math.sin(a), rng.uniform(-0.12, 0.10)))
        put(shards, spike(at, at + Vector((0, 0, rng.uniform(0.14, 0.24))), 0.055, (0.20, 0.50, 0.85), GILT, tip=0.004, seg=5),
            spike(at, at - Vector((0, 0, 0.09)), 0.055, (0.20, 0.50, 0.85), GILT, tip=0.004, seg=5),
            dress(ring(at, 0.056, 0.010, GOLD_F, rot=(0, 0, 0)), GILT, GOLD_F))
    # The shield: rings round the whole figure and six plates of light.
    shield = n["shield"] = empty((0, 0, 1.02), b)
    rings = n["rings"] = empty((0, 0, 0), shield)
    for tilt in ((0.30, 0.0, 0), (-0.55, 0.45, 0), (0.15, -0.80, 0)):
        put(rings, band((0, 0, 0), 0.93, 0.016, tilt, SHIELD, 0.45))
    for k in range(6):
        a = k * math.pi / 3
        at = (0.95 * math.cos(a), 0.95 * math.sin(a), -0.18 if k % 2 else 0.12)
        out_ = Vector((math.cos(a), math.sin(a), 0))
        side = Vector((-math.sin(a), math.cos(a), 0))
        corners = [Vector(at) + side * (0.19 * math.cos(i * math.pi / 3)) + Vector((0, 0, 0.19 * math.sin(i * math.pi / 3)))
                   for i in range(6)]
        for i in range(6):  # the outline of a six-sided plate, so that the figure shows through
            put(shield, rod(corners[i], corners[(i + 1) % 6], 0.026, SHIELD, seg=6, emit=0.55))
        put(shield, ball(0.055, Vector(at) + out_ * 0.01, SHIELD, emit=0.8))
    return n


def hang_loose(n, w, lift=0.0, back=0.0, still=1.0):
    """What hangs on the last boss, after its joints are set: cloth, lanterns and the chains of the
    fists. `w` is the time of a loop in radians, `lift` blows the cloth out, `back` lets the cloak
    trail behind."""
    cloths = n["cloths"]
    sway(cloths["cloak"], w=w, ripple=still, x=0.10 * math.sin(w - 0.7) * still, y=back, flare=lift)
    sway(cloths["tails"], w=w, ripple=still, flare=0.4 * still + lift)
    sway(cloths["wrists"], w=w, ripple=still, flare=lift)
    tilt = [n["body"].rotation_euler[i] + n["torso"].rotation_euler[i] for i in (0, 1)]
    head = n["head"].rotation_euler
    for name, late in (("lantern.l", 0.0), ("lantern.r", 1.3), ("keys", 0.6), ("lamp", 2.0)):
        up = (tilt[0] + head[0], tilt[1] + head[1]) if name.startswith("lantern") else tilt
        # Most of the way back to hanging straight, and a swing of its own.
        n[name].rotation_euler = (-0.85 * up[0] + 0.10 * still * math.cos(w - late), -0.85 * up[1] + 0.16 * still * math.sin(w - late), 0)
    for made, fist, k in n["chains"]:
        a = placed(n["torso"], (k * 0.56, -0.05, 0.50), n["body"])
        c = placed(fist, (-k * 0.165, 0, 0.190), n["body"])
        lay(made, sag(a, c, CHAIN_LONG))


def pose_finalboss(n, clip, t):
    b, torso, head, spin, shards = n["body"], n["torso"], n["head"], n["spin"], n["shards"]
    shield = n["shield"]
    w = 2 * math.pi * t
    s, c = math.sin(w), math.cos(w)
    b.location, b.rotation_euler = (0, 0, 0), (0, 0, 0)
    torso.location, torso.rotation_euler, torso.scale = (0, 0, 0.70), (0, 0, 0), (1, 1, 1)
    head.rotation_euler = (0, 0, 0)
    spin.location, spin.rotation_euler = (0, 0, 0), (0, 0, w / 4)  # four points: a quarter turn loops
    shards.location, shards.rotation_euler, shards.scale = (0, 0, 0.55), (0, 0, 0), (1, 1, 1)
    n["core"].scale = (1, 1, 1)
    lift, back, still = 0.0, 0.0, 1.0
    for o in [shield, *shield.children_recursive]:
        o.hide_render = clip != "shielded"
    fists = [(n["fist." + side], k) for side, k in (("l", 1), ("r", -1))]
    for fist, k in fists:
        fist.location, fist.rotation_euler = (k * 0.80, -0.10, 0.92), (0, 0, 0)
    if clip == "idle":
        b.location.z = 0.04 * s
        shards.rotation_euler.z = w / 5
        for fist, k in fists:
            fist.location.z = 0.92 + 0.05 * math.sin(w - 1.0)
    elif clip == "walk":
        b.location.z = 0.03 * abs(s)
        b.rotation_euler = (0.16, 0.05 * s, 0)
        shards.rotation_euler.z = w / 5
        back = 0.45
        for fist, k in fists:
            fist.location = (k * 0.80, -0.10 + 0.16 * k * c, 0.90 + 0.04 * k * s)
    elif clip == "attack":
        # 0 to 2 the fists rise high, 3 both slam down in front, 4 and 5 recover
        up, down = [(0.4, 0), (0.8, 0), (1, 0), (0, 1), (0, 0.7), (0, 0.25)][round(t * 5)]
        b.rotation_euler = (-0.20 * up + 0.28 * down, 0, 0)
        b.location.z = 0.06 * up - 0.10 * down
        n["core"].scale = (1 + 0.4 * up,) * 3
        lift, back = 0.45 * down - 0.10 * up, 0.35 * up
        for fist, k in fists:
            fist.location = (k * (0.80 - 0.10 * up - 0.42 * down), -0.10 - 0.50 * down, 0.92 + 0.42 * up - 0.60 * down)
            fist.rotation_euler = (-1.1 * up + 0.4 * down, 0, 0)
    elif clip == "shielded":
        # arms crossed before the chest inside the turning cage
        b.location.z = 0.03 * s
        head.rotation_euler = (0.20, 0, 0)
        shield.rotation_euler = (0, 0, w / 6)  # six plates: a sixth of a turn loops
        for fist, k in fists:
            fist.location = (k * 0.27, -0.50, 0.98)
            fist.rotation_euler = (0, k * 0.55, -k * 0.35)
    elif clip == "down":
        # the top tips over, the fists drop, the shards fall, the eye shuts
        k_ = [0.25, 0.6, 0.9, 1.0][round(t * 3)]
        spin.rotation_euler = (0, 0, 0)
        w, still, lift = 0.0, 1 - k_, 0.35 * k_
        b.location = (0, 0, -0.08 * k_)
        torso.location.z = 0.70 - 0.26 * k_
        torso.rotation_euler = (0.55 * k_, 0.30 * k_, 0)
        head.rotation_euler = (0.55 * k_, 0.25 * k_, 0)
        n["core"].scale = (1, 1, 1 - 0.85 * k_)
        shards.location.z = 0.55 - 0.45 * k_
        shards.scale = (1 + 0.25 * k_, 1 + 0.25 * k_, 1 - 0.5 * k_)
        for fist, k in fists:
            fist.location = (k * (0.80 + 0.05 * k_), -0.10 - 0.30 * k_, 0.92 - 0.76 * k_)
            fist.rotation_euler = (0.35 * k_, k * 0.5 * k_, 0)
    hang_loose(n, w, lift, back, still)


# ---------------------------------------------------------------- the arena's pieces
def final_plate(lit):
    """A round floor plate of one tile with a seven-pointed star."""
    ground()
    rng = random.Random(4)
    cone(0.46, 0.45, 0.035, (0, 0, -0.012), (0.05, 0.045, 0.07), seg=40)
    for k in range(12):
        a = k * math.pi / 6
        block((0.19, 0.085, 0.05), (0.40 * math.cos(a), 0.40 * math.sin(a), 0.005), hue(rng, (0.24, 0.21, 0.28), 0.9, 1.1),
              k, r=0.015, rot=(0, 0, a + math.pi / 2))
    glow = dict(emit=1.6) if lit else dict(metal=0.4, rough=0.5)
    color = (1.0, 0.72, 0.16) if lit else (0.10, 0.085, 0.06)
    points = [Vector((0.31 * math.cos(2 * math.pi * k / 7 - math.pi / 2), 0.31 * math.sin(2 * math.pi * k / 7 - math.pi / 2), 0.03))
              for k in range(7)]
    for k in range(7):
        rod(points[k], points[(k + 3) % 7], 0.016, color, seg=6, **glow)
    for p in points:
        ball(0.038, p, color, scale=(1, 1, 0.5), **glow)
    ball(0.085, (0, 0, 0.02), (1.0, 0.95, 0.75) if lit else (0.07, 0.06, 0.08), scale=(1, 1, 0.45), **(dict(emit=1.5) if lit else {}))


def final_brazier(lit):
    """A six-sided stone font on a gilt foot; lit, a tall violet-white flame."""
    ground()
    rng = random.Random(8)
    cone(0.22, 0.17, 0.09, (0, 0, 0), (0.17, 0.14, 0.22), seg=6)
    cone(0.09, 0.075, 0.36, (0, 0, 0.08), (0.11, 0.09, 0.17), seg=6)
    ring((0, 0, 0.12), 0.095, 0.022, GILD, rot=(0, 0, 0))
    cone(0.10, 0.25, 0.17, (0, 0, 0.42), (0.19, 0.15, 0.26), seg=6)
    ring((0, 0, 0.59), 0.235, 0.028, GILD, rot=(0, 0, 0))
    for _ in range(18):
        a, d = rng.uniform(0, 6.3), 0.17 * math.sqrt(rng.random())
        ball(rng.uniform(0.035, 0.05), (d * math.cos(a), d * math.sin(a), 0.59), (0.055, 0.045, 0.065))
    if lit:
        for x, y, high, r, color in ((0, 0, 0.50, 0.14, (0.55, 0.20, 1.0)), (-0.09, -0.03, 0.30, 0.08, (0.75, 0.30, 1.0)),
                                     (0.09, -0.02, 0.34, 0.08, (0.65, 0.25, 1.0)), (0.01, -0.09, 0.28, 0.075, (0.95, 0.80, 1.0))):
            rod((x, y, 0.60), (x * 0.3, y, 0.60 + high), r, color, seg=12, r2=0.003, emit=1.25)
            ball(r, (x, y, 0.62), color, scale=(1, 1, 0.8), emit=1.25)


def render_entry(entry, out, only):
    if entry["id"] == "finalboss":
        figure(entry, out, only, finalboss, pose_finalboss, loops=("idle", "walk", "shielded"))
        return
    pictures([("finalPlateUnlit", lambda: final_plate(False)), ("finalPlateLit", lambda: final_plate(True)),
              ("finalBrazierUnlit", lambda: final_brazier(False)), ("finalBrazierLit", lambda: final_brazier(True))],
             out, only)
