"""Old Clapper, the boss of the crypt: a walking bell of verdigris bronze with a face in a dark
arch, its clapper swinging between two iron boots, and a small bell on a chain in each hand. It is
wrapped in the chain that once held it, wears a torn mantle under its yoke, and drags shackles."""
include("redress.py")
include("regalia.py")

VERDIGRIS = painted("verdigris", 13, None, 0.6, 1.35, 1.8, 0.45, 0.45, 0.8, RIM)
BRONZE = painted("bronze", 18, None, 0.7, 1.25, 1.7, 0.45, 0.5, 0.5, RIM)
IRON_ = painted("iron", 26, None, 0.65, 1.3, 1.8, 0.4, 0.3, 0.6, RIM)
BELL, BELL_DARK, GOLD = (0.030, 0.25, 0.26), (0.015, 0.11, 0.15), (0.42, 0.31, 0.10)
METAL_, SOUL = (0.10, 0.11, 0.18), (0.62, 0.20, 1.0)
PROFILE = [(0.36, 0.60), (0.40, 0.62), (0.47, 0.55), (0.60, 0.46), (0.82, 0.40), (1.08, 0.385), (1.28, 0.36),
           (1.41, 0.27), (1.48, 0.15), (1.50, 0.05)]


def band(z, r, thick, color, material):
    return dress(ring((0, 0, z), r, thick, color, rot=(0, 0, 0)), material, color)


MANTLE, HEM, CORD = (0.15, 0.022, 0.13), (0.55, 0.40, 0.13), (0.42, 0.30, 0.16)


def bell_at(a, z, off=0.0):
    """A place on the bell, or `off` before it; `a` in degrees, -90 is the front."""
    rows = PROFILE
    k = next((i for i in range(len(rows) - 1) if z < rows[i + 1][0]), len(rows) - 2)
    (z0, r0), (z1, r1) = rows[k], rows[k + 1]
    r = mix(r0, r1, (z - z0) / (z1 - z0)) + off
    return Vector((r * math.cos(math.radians(a)), r * math.sin(math.radians(a)), z))


def small_bell(at, color):
    x, y, z = at
    return [loft([(z - 0.17, x, y, 0.135, 0.135), (z - 0.11, x, y, 0.10, 0.10), (z - 0.02, x, y, 0.08, 0.08),
                  (z + 0.02, x, y, 0.035, 0.035)], color, BRONZE, seed=5),
            dress(ring((x, y, z - 0.165), 0.135, 0.013, color, rot=(0, 0, 0)), BRONZE, tuple(c * 0.7 for c in color)),
            dress(ring((x, y, z - 0.075), 0.093, 0.009, color, rot=(0, 0, 0)), BRONZE, tuple(c * 0.7 for c in color)),
            dress(ring((x, y, z + 0.035), 0.026, 0.010, color), IRON_, METAL_),
            orb(0.04, (x, y, z - 0.19), METAL_, IRON_)]


def mantle():
    """Torn cloth over the bell's shoulders; longer behind, short above the face."""
    torn = rag(17, 13, 0.42)

    def at(u, v):
        a = 360 * u + 90
        behind = 0.5 + 0.5 * math.cos(2 * math.pi * u)
        v_ = v * torn(u) * (0.52 + 0.48 * behind)
        z = 1.485 - mix(0.60, 0.86, behind) * v_
        p = bell_at(a, z, 0.030 + 0.035 * ease(v_ / 0.6) * (1 + 0.8 * folds(u, 11, 2.0)))
        return p

    def tint(u, v):
        if v > 0.93 or 0.82 < v < 0.85:
            return HEM
        return tuple(c * (1.35 - 0.6 * v) for c in MANTLE)
    return sheet(at, 198, 46, tint, closed=True, move=0.12, ripples=0.45,
                 gone=lambda u, v: ((u - 0.07) * 3) ** 2 + ((v - 0.62) * 0.8) ** 2 < 0.0032 or ((u - 0.88) * 3) ** 2 + ((v - 0.50) * 0.8) ** 2 < 0.002)


def clapper(root):
    n = {}
    b = n["body"] = empty((0, 0, 0), root)
    put(b, loft([(z, 0, 0, r, r) for z, r in PROFILE], BELL, VERDIGRIS, seg=40, seed=3, dent=0.012))
    put(b, loft([(0.37, 0, 0, 0.55, 0.55), (0.50, 0, 0, 0.40, 0.40)], BELL_DARK, IRON_, caps=False))
    for z, r, thick in ((0.375, 0.61, 0.04), (0.50, 0.535, 0.022), (0.605, 0.458, 0.014), (1.14, 0.385, 0.028)):
        put(b, band(z, r, thick, GOLD, BRONZE))
    # Cast into it: teeth and beads round the lip, panels on the sides.
    dark_gold = tuple(c * 0.75 for c in GOLD)
    for i in range(30):
        a = 12 * i
        out_ = Vector((math.cos(math.radians(a)), math.sin(math.radians(a)), 0))
        put(b, spike(bell_at(a, 0.425, 0.0), bell_at(a, 0.485, 0.004), 0.030, GOLD, BRONZE, tip=0.004, seg=4))
    put(b, studs([(bell_at(12 * i + 6, 0.552, 0.004), Vector((math.cos(math.radians(12 * i + 6)), math.sin(math.radians(12 * i + 6)), 0.6))) for i in range(30)],
                 0.017, GOLD, BRONZE))
    for a in (-10, 30, 70, 110, 150, 190):
        frame_ = [bell_at(a + dx, z, 0.006) for dx, z in ((-13, 0.66), (13, 0.66), (13, 0.88), (9, 0.95), (0, 0.985), (-9, 0.95), (-13, 0.88))]
        put(b, pipe(curve(frame_ + [frame_[0]], 40), 0.0095, tuple(c * 1.5 for c in BELL), VERDIGRIS, seg=6))
        put(b, pipe([bell_at(a, 0.71, 0.008), bell_at(a, 0.90, 0.008)], 0.011, dark_gold, BRONZE, seg=6),
            studs([bell_at(a, 0.915, 0.008)], 0.022, GOLD, BRONZE, 1.0),
            dress(ring(bell_at(a, 0.735, 0.012), 0.034, 0.009, GOLD, rot=(math.pi / 2, 0, math.radians(a + 90))), BRONZE, dark_gold))
    # A riveted patch over an old wound.
    patch = lambda u, v, off: bell_at(u, v, off)
    put(b, shell(patch, 196, 224, 1.06, 0.82, 0.024, lambda u, v: tuple(c * 1.4 for c in METAL_)),
        studs([patch(u, v, 0.026) for u in (199, 210, 221) for v in (0.845, 1.035)] + [patch(u, 0.94, 0.026) for u in (199, 221)], 0.015, GOLD, BRONZE))
    # The yoke it hung from, strapped and bolted.
    put(b, slab((0.62, 0.16, 0.14), (0, 0, 1.58), METAL_, IRON_, 4, r=0.05, chip=0.03),
        band(1.52, 0.13, 0.045, METAL_, IRON_))
    for x in (-0.20, 0.0, 0.20):
        put(b, slab((0.055, 0.185, 0.165), (x, 0, 1.58), dark_gold, BRONZE, 5, r=0.012),
            studs([(Vector((x, -0.095, 1.58 + d)), Vector((0, -1, 0))) for d in (-0.045, 0.045)] + [(Vector((x, 0.0, 1.665)), Vector((0, 0, 1)))], 0.014, GOLD, BRONZE))
    for k in (-1, 1):
        put(b, orb(0.09, (k * 0.33, 0, 1.58), GOLD, BRONZE), dress(ring((k * 0.30, 0, 1.58), 0.082, 0.014, GOLD, rot=(0, math.pi / 2, 0)), BRONZE, dark_gold))
    cloth_ = n["mantle"] = mantle()
    put(b, cloth_, dress(ring((0, 0, 1.475), 0.165, 0.022, CORD, rot=(0, 0, 0)), CLOTH_CORD, CORD))
    # The face: a dark arch in a gilt frame, with a brow and glowing eyes.
    put(b, orb(0.24, (0, -0.335, 0.82), BLACK, DULL, (1.05, 0.42, 1.0)))
    arch_ = []
    for i in range(40):
        t = 2 * math.pi * i / 40
        x, z = 0.262 * math.cos(t), 0.825 + 0.248 * math.sin(t)
        r = bell_at(0, z)[0]
        arch_.append(Vector((x, -math.sqrt(max(0.01, r * r - x * x)) - 0.018, z)))
    put(b, pipe(arch_, 0.024, GOLD, BRONZE, closed=True),
        studs([(p + Vector((0, -0.020, 0)), Vector((0, -1, 0.2))) for p in arch_[::4]], 0.016, tuple(c * 1.35 for c in GOLD), BRONZE))
    for k in (-1, 1):
        eye_at = (k * 0.105, -0.445, 0.86)
        put(b, ball(0.062, eye_at, SOUL, scale=(1, 0.6, 0.8), emit=2.2))
        put(b, slab((0.24, 0.08, 0.07), (k * 0.125, -0.455, 0.98), GOLD, BRONZE, 7 + k, (0, k * -0.34, 0), r=0.025))
    for x in (-0.12, -0.075, -0.026, 0.026, 0.075, 0.12):
        put(b, spike((x, -0.425, 0.685), (x * 0.96, -0.452, 0.765 - abs(x) * 0.25), 0.024, PALE, HORN))
    for x in (-0.05, 0.0, 0.05):
        put(b, spike((x, -0.43, 0.80), (x, -0.448, 0.755), 0.018, PALE, HORN))
    # A crack that glows, and its branches.
    for line in (((-56, 1.12), (-50, 1.05), (-57, 0.99), (-49, 0.90), (-52, 0.80), (-45, 0.70), (-47, 0.62)),
                 ((-50, 1.05), (-42, 1.01), (-39, 0.95)), ((-49, 0.90), (-40, 0.86)), ((-52, 0.80), (-58, 0.74), (-56, 0.68))):
        put(b, pipe([bell_at(a, z, 0.002) for a, z in line], lambda t: 0.017 * (1 - 0.75 * t), SOUL, mat(SOUL, emit=1.2), seg=6))
    # The chain that held it, slung round it from high over the face to low behind.
    sling = [bell_at(a, 0.855 - 0.235 * math.sin(math.radians(a)), 0.036) for a in range(-38, 323, 6)]
    put(b, chain(sling, METAL_LIGHT, IRON_, long=0.125, wide=0.086, wire=0.0185))
    for name, a, long in (("tail.1", -38, 0.30), ("tail.2", 62, 0.26)):
        joint = n[name] = empty(bell_at(a, 0.855 - 0.235 * math.sin(math.radians(a)), 0.055), b)
        put(joint, chain([(0, 0, 0), (0, 0, -long)], METAL_LIGHT, IRON_, long=0.115, wide=0.08, wire=0.0175))
    # A lock where the ends meet.
    lock = bell_at(-38, 0.98, 0.05)
    put(b, slab((0.10, 0.05, 0.105), lock, GOLD, BRONZE, 9, (0, 0, math.radians(52)), r=0.016),
        orb(0.017, lock + Vector((0.014, -0.026, -0.005)), BLACK, DULL))
    # Bell ropes, frayed at the end.
    for s, k in (("l", 1), ("r", -1)):
        joint = n["rope." + s] = empty((k * 0.40, 0, 1.55), b)
        put(joint, *rope([(0, 0, 0.0 - 0.05 * i) for i in range(8)], 0.026, CORD, CLOTH_CORD, turns=4.0, seed=3),
            orb(0.040, (0, 0, 0.0), CORD, CLOTH_CORD), *tassel((0, 0, -0.36), 0.13, 0.042, CORD, HEM, CLOTH_CORD))
    tongue = n["tongue"] = empty((0, 0, 0.62), b)
    put(tongue, spike((0, 0, 0), (0, -0.05, -0.38), 0.045, METAL_, IRON_, tip=0.055),
        orb(0.13, (0, -0.06, -0.42), METAL_, IRON_, (1, 1, 1.15)), dress(ring((0, -0.06, -0.42), 0.128, 0.016, GOLD, rot=(0, 0, 0)), BRONZE, GOLD))
    for s, k in (("l", 1), ("r", -1)):
        arm = n["arm." + s] = empty((k * 0.40, -0.02, 0.98), b)
        put(arm, orb(0.10, (0, 0, 0), METAL_, IRON_),
            spike((0, 0, 0), (k * 0.20, -0.06, -0.20), 0.065, METAL_, IRON_, tip=0.055),
            orb(0.070, (k * 0.22, -0.07, -0.22), BELL_DARK, VERDIGRIS),
            studs([(Vector((k * 0.10 * math.cos(q), 0.10 * math.sin(q), 0.03)), Vector((k * math.cos(q), math.sin(q), 0.3))) for q in (-1.2, -0.4, 0.4, 1.2)], 0.016, GOLD, BRONZE),
            pipe([(k * 0.075, -0.022, -0.075), (k * 0.095, -0.028, -0.095)], 0.078, GOLD, BRONZE, seg=16),
            pipe([(k * 0.145, -0.043, -0.145), (k * 0.190, -0.057, -0.190)], lambda t: 0.066 + 0.018 * t, BELL, VERDIGRIS, seg=16),
            pipe([(k * 0.186, -0.056, -0.186), (k * 0.200, -0.060, -0.200)], 0.088, GOLD, BRONZE, seg=16))
        # Fingers closed round the chain.
        for i in range(3):
            put(arm, pipe(curve([(k * (0.265 + 0.0 * i), -0.045 - 0.030 * i, -0.215), (k * 0.300, -0.060 - 0.030 * i, -0.262), (k * 0.245, -0.075 - 0.026 * i, -0.300)], 6),
                          0.022, METAL_, IRON_, seg=7))
        hand = n["bell." + s] = empty((k * 0.24, -0.08, -0.27), arm)
        put(hand, chain([(0, 0, 0.03), (0, 0, -0.145)], METAL_LIGHT, IRON_, long=0.078, wide=0.056, wire=0.012),
            *small_bell((0, 0, -0.18), GOLD))
        leg = n["leg." + s] = empty((k * 0.26, 0, 0.40), root)
        put(leg, spike((0, 0, 0.02), (0, 0, -0.28), 0.075, METAL_, IRON_, tip=0.085),
            slab((0.26, 0.38, 0.14), (0, -0.07, -0.32), METAL_, IRON_, 12 + k, r=0.06, chip=0.03),
            slab((0.235, 0.12, 0.10), (0, -0.215, -0.33), GOLD, BRONZE, 14 + k, r=0.045, chip=0.02),
            slab((0.275, 0.055, 0.115), (0, -0.075, -0.305), (0.13, 0.055, 0.03), DULL, 15 + k, r=0.018),
            slab((0.07, 0.065, 0.055), (0, -0.085, -0.248), GOLD, BRONZE, 16 + k, r=0.012),
            studs([(Vector((d, -0.262, -0.30)), Vector((0, -1, 0.5))) for d in (-0.07, 0.0, 0.07)], 0.015, METAL_, IRON_),
            band(-0.22, 0.10, 0.03, GOLD, BRONZE))
        # A shackle with what is left of its chain.
        put(leg, pipe([(0, 0, -0.145), (0, 0, -0.185)], 0.105, METAL_LIGHT, IRON_, seg=18),
            chain(curve([(k * 0.06, 0.10, -0.165), (k * 0.10, 0.17, -0.27), (k * 0.10, 0.26, -0.365), (k * 0.17, 0.36, -0.372)], 14), METAL_LIGHT, IRON_,
                  long=0.092, wide=0.064, wire=0.014))
    return n


CLOTH_CORD = painted("cord", 40, None, 0.75, 1.25, 1.5, 0.45, 0.0, 0.4)
METAL_LIGHT = (0.17, 0.175, 0.25)


def dangle(n, w, lean=0.0, still=1.0, lift=0.0):
    """What hangs on Old Clapper: the mantle, ropes, ends of chain and the bells in his hands. `w` is
    the time of a swing in radians, `lean` what tilts them all to one side."""
    sway([n["mantle"]], w=w, ripple=still, x=0.5 * lean, flare=lift)
    tilt = n["body"].rotation_euler
    for name, late in (("rope.l", 0.3), ("rope.r", 0.9), ("tail.1", 0.0), ("tail.2", 1.6)):
        n[name].rotation_euler = (-0.8 * tilt[0] + 0.08 * still * math.cos(w - late),
                                  -0.7 * tilt[1] + 0.14 * still * math.sin(w - late) - 0.6 * lean, 0)
    for s in "lr":
        up = n["arm." + s].rotation_euler
        n["bell." + s].rotation_euler = (-0.8 * (up[0] + tilt[0]), -0.75 * (up[1] + tilt[1]) + 0.12 * still * math.sin(w) - 0.8 * lean, 0)


def pose_clapper(n, clip, t):
    b, tongue = n["body"], n["tongue"]
    w = 2 * math.pi * t
    s, c = math.sin(w), math.cos(w)
    b.location, b.scale, b.rotation_euler = (0, 0, 0), (1, 1, 1), (0, 0, 0)
    tongue.rotation_euler = (0, 0, 0)
    for side, k in (("l", 1), ("r", -1)):
        n["arm." + side].rotation_euler = (0, 0, 0)
        n["leg." + side].location = (k * 0.26, 0, 0.40)
    lean, lift, still = 0.0, 0.0, 1.0
    if clip == "walk":
        b.location.z = 0.05 * abs(s)
        b.rotation_euler = (0.03, 0.12 * s, 0.06 * c)
        tongue.rotation_euler = (0, -0.55 * math.sin(w - 0.8), 0)
        for k, side in ((1, "l"), (-1, "r")):
            n["leg." + side].location = (k * 0.26, -k * 0.13 * c, 0.40 + max(0, k * s) * 0.11)
            n["arm." + side].rotation_euler = (-k * 0.35 * c, 0, 0)
    elif clip == "attack":
        # 0 to 2 leans far over with the bells raised, 3 the toll, 4 and 5 rings out
        tip, arms, swing, drop = [(0.14, 0.9, -0.3, 0), (0.24, 1.7, -0.6, 0), (0.30, 1.9, -0.8, -0.04),
                                   (-0.26, 0.5, 0.95, 0.06), (0.14, 0.3, -0.55, 0.02), (-0.05, 0.1, 0.25, 0)][round(t * 5)]
        b.rotation_euler = (0, tip, 0)
        b.location.z = -drop
        b.scale = (1 + drop, 1 + drop, 1 - drop)
        tongue.rotation_euler = (0, swing, 0)
        w, lean, lift = 0.0, 0.45 * swing, 6.0 * max(0.0, drop)
        for side, k in (("l", 1), ("r", -1)):
            n["arm." + side].rotation_euler = (0, -k * arms, 0)
    elif clip == "die":
        # the boots give way and the bell tips over and settles
        k = [0.2, 0.5, 0.85, 1.0][round(t * 3)]
        w, still, lift = 0.0, 1 - k, 0.3 * k
        b.location = (-0.06 * k, 0, -0.22 * k)
        b.rotation_euler = (-0.15 * k, 0.60 * k, 0)
        tongue.rotation_euler = (0, -0.9 * k, 0)
        for side, sign in (("l", 1), ("r", -1)):
            n["arm." + side].rotation_euler = (0, -sign * 0.7 * k, 0)
            n["leg." + side].location = (sign * (0.26 + 0.14 * k), -0.10 * k, 0.40 - 0.05 * k)
    dangle(n, w, lean, still=still, lift=lift)


def render_entry(entry, out, only):
    figure(entry, out, only, clapper, pose_clapper)
