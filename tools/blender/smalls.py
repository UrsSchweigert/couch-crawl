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


def dead_lamp():
    """A miner's lamp gone out: bent bars, glass smoked black with a hole in it. Hangs from the end of its chain,
    which is the ground point."""
    chain([(0, 0, 0.0), (0, 0, -0.115)], (0.15, 0.14, 0.17), WROUGHT, 0.052, 0.034, 0.0075)
    top = -0.145
    made = lantern_cage((0, 0, top), 0.085, BLACK_IRON, WROUGHT, (0.014, 0.012, 0.020), 0.0, 6)
    # Rusted roof and foot, so that it is seen before a dark figure.
    for o in made[:2]:
        dress(o, WROUGHT, (0.120, 0.078, 0.062), 3)
    dress(cone(0.064, 0.064, 0.095, (0, 0, top - 0.115), (0.05, 0.05, 0.075), seg=12), ICE, (0.045, 0.045, 0.075))
    hole = [Vector((0.052, -0.044, top - 0.115)) + RIGHT * x + Vector((0, 0, z)) for x, z in ((-0.02, 0.03), (0.004, 0.012), (0.022, 0.034), (0.012, -0.002), (0.028, -0.026), (0.0, -0.012), (-0.018, -0.032), (-0.008, 0.0))]
    pipe(hole, 0.0045, (0.55, 0.56, 0.68), WROUGHT, seg=5, closed=True)


JOBS += [*[(f"burr{k}", lambda k=k: burr(3 + 4 * k)) for k in range(3)], ("deadLamp", dead_lamp)]


def render_entry(entry, out, only):
    scene.render.use_persistent_data = False
    pictures(JOBS, out, only, entry["samples"])
