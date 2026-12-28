"""The small things of the fight and the floor that move by themselves, on the page `smalls`: each is built
about the ground point and turned, placed and coloured by the game (apps/game/src/smalls.ts).
"""
include("icehouse.py")
include("mossworks.py")
include("bell.py")

BLACK_IRON = (0.060, 0.056, 0.070)
JOBS = []


def way_to(a, up):
    """`a` and `up` in degrees: round, and above the floor."""
    a, up = math.radians(a), math.radians(up)
    return Vector((math.cos(a) * math.cos(up), math.sin(a) * math.cos(up), math.sin(up)))


# ---------------------------------------------------------------- burrs and the dark lamp
def burr(seed):
    """A seed head in stout hooked thorns; nothing one wants on a sleeve. Seen as small as it is built, so
    most of it is its body: rust against the dark at the foot of the thorns."""
    orb(0.060, (0, 0, 0), (0.090, 0.028, 0.009), BURR_SKIN, seed=seed, lumps=0.010)
    n = 26
    for i in range(n):
        z = 1 - 2 * (i + 0.5) / n
        a, r = i * 2.39996 + seed, math.sqrt(1 - z * z)
        out = Vector((r * math.cos(a), r * math.sin(a), z))
        aside = out.cross(Vector((0.3, 0.2, 1))).normalized()
        orb(0.022, out * 0.046, (0.030, 0.011, 0.007), BURR_SKIN, seed=i)
        points = curve([out * 0.046, out * 0.078, out * 0.106 + aside * 0.003, out * 0.110 + aside * 0.014], 9)
        pipe(points, lambda t: 0.0165 * (1 - 0.90 * t), (0.140, 0.046, 0.014), BURR_SKIN, seg=7, seed=i)


BURR_SKIN = painted("burr-skin", 30, None, 0.7, 1.3, 1.5, 0.4, 0.15)


PALE_IRON = (0.185, 0.165, 0.160)


def dead_lamp():
    """A miner's lamp gone out: a black body between pale worn rims and bars, a hole in the glass. Black against
    light floors, pale against dark ones. Hangs from the end of its chain, which is the ground point."""
    chain([(0, 0, 0.0), (0, 0, -0.075)], (0.12, 0.11, 0.12), WROUGHT, 0.052, 0.034, 0.0085)
    top = -0.105
    lantern_cage((0, 0, top), 0.092, (0.022, 0.020, 0.028), WROUGHT, (0.008, 0.007, 0.012), 0.0, 6)
    dress(cone(0.074, 0.074, 0.105, (0, 0, top - 0.120), (0.012, 0.011, 0.018), seg=12), ICE, (0.012, 0.011, 0.018))
    dress(cone(0.112, 0.024, 0.062, (0, 0, top - 0.018), (0.009, 0.008, 0.012), seg=12), BURR_SKIN, (0.012, 0.010, 0.014))
    for z, r in ((top - 0.050, 0.100), (top - 0.190, 0.100)):
        ring = [Vector((r * math.cos(k * math.tau / 20), r * math.sin(k * math.tau / 20), z)) for k in range(20)]
        pipe(ring, 0.0095, PALE_IRON, WROUGHT, seg=7, closed=True)
    for k in range(6):
        x, y = 0.100 * math.cos(k * math.tau / 6 + 0.26), 0.100 * math.sin(k * math.tau / 6 + 0.26)
        pipe([Vector((x, y, top - 0.050)), Vector((x, y, top - 0.190))], 0.0065, PALE_IRON, WROUGHT, seg=6)


def lamp_hook():
    """The iron arm it hangs from on a hero: from the shoulder, the ground point, out to the right and
    bent down to a hook."""
    points = curve([Vector((0, 0, 0)), RIGHT * 0.10 + Vector((0, 0, 0.065)), RIGHT * 0.20 + Vector((0, 0, 0.055)), RIGHT * 0.225 + Vector((0, 0, 0.0))], 14)
    pipe(points, lambda t: 0.0165 - 0.006 * t, (0.060, 0.050, 0.050), WROUGHT, seg=8)


JOBS += [*[(f"burr{k}", lambda k=k: burr(3 + 4 * k)) for k in range(3)], ("deadLamp", dead_lamp), ("lampHook", lamp_hook)]


def render_entry(entry, out, only):
    scene.render.use_persistent_data = False
    pictures(JOBS, out, only, entry["samples"])
