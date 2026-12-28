"""The Supper bell, which Old Clapper lets down on a hero (docs/specs/ailments.md): a heavy old
bell of the same casting as he is, but warm bronze, gone green where water ran, with gold bands, a
patch over an old wound, a crack that glows and iron teeth round its mouth. Its iron yoke hangs from
a chain. `bellSwing0` to `bellSwing4` swing from the left to the right and a little towards the
viewer, the clapper late; `bellDown` stands on the floor; `bellChain` is a piece of the chain, whose
ends meet. The game turns the pictures about the eye of the yoke (EYE; apps/game/src/bellMotion.ts)."""
from mathutils import Quaternion

include("redress.py")
include("regalia.py")

CAST = tinted("cast-bronze", 16, None, 0.55, 1.35, 1.9, 0.30, 0.22, 0.5, (1.0, 0.90, 0.70))
GILT = painted("gilt", 20, None, 0.55, 1.35, 1.8, 0.35, 0.45, 0.35, (1.0, 0.92, 0.75))
WROUGHT = painted("wrought", 26, None, 0.65, 1.3, 1.8, 0.4, 0.35, 0.5, (0.85, 0.9, 1.0))
BRONZE_, GREEN, SOOT = (0.235, 0.105, 0.028), (0.035, 0.125, 0.10), (0.035, 0.022, 0.016)
GOLD_, IRON = (0.42, 0.245, 0.05), (0.085, 0.08, 0.10)
FIRE = (1.0, 0.20, 0.015)
# Height above the lip and radius, from the mouth up to the crown.
SIDE = [(0.0, 0.445), (0.035, 0.455), (0.085, 0.425), (0.17, 0.365), (0.30, 0.315), (0.46, 0.288), (0.59, 0.265), (0.68, 0.215),
        (0.73, 0.135), (0.745, 0.04)]
EYE = 1.0  # of the yoke, above the lip; as in bellMotion.ts
HANGS = 1.25  # height of the eye in the pictures in which it swings
ANGLES = (-32, -16, 0, 16, 32)
RIGHT, NEAR = Vector((1, 1, 0)).normalized(), Vector((1, -1, 0)).normalized()  # on the screen, and to the viewer
WAY = (RIGHT * math.cos(math.radians(28)) + NEAR * math.sin(math.radians(28))).normalized()
FRONT = -45  # degrees that face the viewer


def on(a, z, off=0.0):
    k = next((i for i in range(len(SIDE) - 1) if z < SIDE[i + 1][0]), len(SIDE) - 2)
    (z0, r0), (z1, r1) = SIDE[k], SIDE[k + 1]
    r = mix(r0, r1, (z - z0) / (z1 - z0)) + off
    a = math.radians(a + FRONT)
    return Vector((r * math.cos(a), r * math.sin(a), z))


def cast_body():
    """Turned from SIDE, coloured face by face: green runs down from the bands and the crown."""
    seg, line = 120, curve([(r, 0, z) for z, r in SIDE], 66)
    bm = bmesh.new()
    rows = []
    for p in line:
        ring_ = []
        for i in range(seg):
            a = 2 * math.pi * i / seg
            way = Vector((math.cos(a), math.sin(a), 0))
            at = way * p.x + Vector((0, 0, p.z))
            dent = 0.010 * mnoise.noise(at * 5 + Vector((3, 1, 7))) + 0.004 * mnoise.noise(at * 14)
            ring_.append(bm.verts.new(at + way * dent))
        rows.append(ring_)
    colors = []
    for j, (lo, hi) in enumerate(zip(rows, rows[1:])):
        for i in range(seg):
            bm.faces.new((lo[i], lo[(i + 1) % seg], hi[(i + 1) % seg], hi[i]))
            z, a = line[j].z, 2 * math.pi * i / seg
            run = 0.5 + 0.5 * mnoise.noise(Vector((math.cos(a) * 7, math.sin(a) * 7, z * 1.1 + 4)))
            under = max(ease(1 - (0.60 - z) / 0.22) if z < 0.60 else 0.75, ease(1 - (0.15 - z) / 0.12) if z < 0.15 else 0)
            green = ease((run + 0.42 * under - 0.62) / 0.30) * 0.85
            c = Vector(BRONZE_).lerp(Vector(GREEN), green)
            c = c.lerp(Vector(SOOT), 0.55 * ease((0.05 - z) / 0.05))
            colors.append(tuple(c))
    o = made_of(bm, CAST, seed=3)
    tint_faces(o, colors)
    return o


def hoop(z, off, thick, color=GOLD_, material=None):
    r = on(0, z, off).to_2d().length
    return dress(ring((0, 0, z), r, thick, color, rot=(0, 0, 0)), material or GILT, color)


def bell_body(teeth=1.0):
    made = [cast_body()]
    # Dark within, seen between the teeth and when it swings up.
    made.append(loft([(0.012, 0, 0, 0.40, 0.40), (0.12, 0, 0, 0.30, 0.30)], (0.02, 0.015, 0.015), DULL, caps=True, seg=40))
    made += [hoop(0.045, 0.004, 0.026), hoop(0.155, 0.004, 0.013), hoop(0.60, 0.004, 0.017), hoop(0.545, 0.003, 0.009)]
    # Iron teeth round the mouth, every second one short.
    for i in range(18):
        a = 20 * i + 10
        long = (0.19 if i % 2 else 0.12) * teeth
        made.append(spike(on(a, 0.03, -0.018), on(a, 0.0, -0.045) - Vector((0, 0, long)), 0.050, tuple(1.5 * c for c in IRON), WROUGHT, i, tip=0.004, seg=7))
        made.append(studs([(on(a, 0.045, 0.026), on(a, 0.045, 0.026) - Vector((0, 0, 0.045)))], 0.017, IRON, WROUGHT))
    # Between two rows of beads, panels that end in a point.
    made.append(studs([(on(9 * i, 0.195, 0.004), on(9 * i, 0.2) - Vector((0, 0, 0.1))) for i in range(40)], 0.0135, GOLD_, GILT))
    for a in range(-150, 210, 40):
        if a == 50:  # behind the patch
            continue
        line = [on(a + dx, z, 0.004) for dx, z in ((-14, 0.25), (14, 0.25), (14, 0.40), (0, 0.505), (-14, 0.40))]
        made.append(pipe(line + [line[0]], 0.0095, tuple(1.15 * c for c in BRONZE_), GILT, seg=6))
        made.append(pipe([on(a, 0.29, 0.006), on(a, 0.41, 0.006)], 0.011, GOLD_, GILT, seg=6))
        made.append(studs([(on(a, 0.445, 0.004), on(a, 0.45) - Vector((0, 0, 0.3)))], 0.018, GOLD_, GILT))
    patch = lambda u, v, off: on(u, v, off)
    made.append(shell(patch, 36, 64, 0.42, 0.24, 0.018, lambda u, v: tuple(1.5 * c for c in IRON)))
    made.append(studs([patch(u, v, 0.020) for u in (39, 50, 61) for v in (0.262, 0.398)] + [patch(u, 0.33, 0.020) for u in (39, 61)], 0.014, GOLD_, GILT))
    for line in (((-20, 0.52), (-13, 0.46), (-21, 0.40), (-11, 0.32), (-16, 0.24), (-7, 0.16), (-9, 0.07)),
                 ((-13, 0.46), (-4, 0.43), (0, 0.38)), ((-11, 0.32), (0, 0.28), (4, 0.23)), ((-16, 0.24), (-25, 0.20))):
        points = [on(a, z, 0.004) for a, z in line]
        made.append(pipe(points, lambda t: 0.034 * (1 - 0.6 * t), SOOT, DULL, seg=6))
        made.append(pipe([p + Vector((p.x, p.y, 0)) * 0.075 for p in points], lambda t: 0.013 * (1 - 0.6 * t), FIRE, mat(FIRE, emit=1.5), seg=6))
    # The loops it was cast with, and the yoke strapped to them: a beam of black iron with a hook at each end.
    side = WAY.cross(Vector((0, 0, 1)))
    turn = math.atan2(side.y, side.x)
    for k in (-1, 1):
        foot, out = side * (0.095 * k), side * (0.12 * k)
        made.append(pipe(curve([foot + Vector((0, 0, 0.71)), out + Vector((0, 0, 0.80)), out * 0.8 + Vector((0, 0, 0.87))], 10), 0.032, BRONZE_, GILT, seg=9))
    made.append(slab((0.56, 0.12, 0.105), (0, 0, 0.865), IRON, WROUGHT, 4, (0, 0, turn), r=0.035, chip=0.02))
    for k in (-1, 1):
        made.append(slab((0.05, 0.14, 0.125), side * (0.13 * k) + Vector((0, 0, 0.865)), GOLD_, GILT, 6 + k, (0, 0, turn), r=0.012))
        tip = [side * (d * k) + Vector((0, 0, z)) for d, z in ((0.26, 0.865), (0.36, 0.86), (0.40, 0.92), (0.355, 0.965))]
        made.append(pipe(curve(tip, 10), lambda t: 0.040 * (1 - 0.8 * t), IRON, WROUGHT, seg=8))
    made.append(dress(ring((0, 0, EYE - 0.025), 0.058, 0.021, IRON, rot=(math.pi / 2, 0, turn)), WROUGHT, tuple(1.4 * c for c in IRON)))
    return made


def tongue():
    """From where it hangs in the bell down to a ball that shows under the lip."""
    return [spike((0, 0, 0), (0, 0, -0.70), 0.03, IRON, WROUGHT, tip=0.036), orb(0.13, (0, 0, -0.74), IRON, WROUGHT, (1, 1, 1.1)),
            dress(ring((0, 0, -0.74), 0.128, 0.016, IRON, rot=(0, 0, 0)), WROUGHT, tuple(1.5 * c for c in IRON)),
            spike((0, 0, -0.83), (0, 0, -1.0), 0.065, IRON, WROUGHT, tip=0.012)]


def swinging(degrees):
    joint = empty((0, 0, HANGS))
    joint.rotation_mode = "QUATERNION"
    axis = Vector((0, 0, 1)).cross(WAY)
    # A turn about this axis moves what hangs below against WAY.
    joint.rotation_quaternion = Quaternion(axis, -math.radians(degrees))
    for o in bell_body():
        o.location = o.location - Vector((0, 0, EYE))
        o.parent = joint
    inner = empty((0, 0, 0.62 - EYE), joint)
    inner.rotation_mode = "QUATERNION"
    inner.rotation_quaternion = Quaternion(axis, math.radians(0.62 * degrees))
    for o in tongue():
        o.parent = inner


def standing():
    """The teeth have gone into the floor, all but their roots, and it leans a little."""
    joint = empty((0, 0, 0.03))
    joint.rotation_euler = (0.03, 0.05, 0)
    for o in bell_body(0.25):
        o.parent = joint


def piece():
    """Two pairs of links; over and under it follows the same again."""
    long = 0.16 - 2.2 * 0.022
    chain([(0, 0, 0.0), (0, 0, 6 * long)], tuple(1.5 * c for c in IRON), WROUGHT, 0.16, 0.115, 0.022)


def render_entry(entry, out, only):
    scene.render.use_persistent_data = False
    jobs = [(f"bellSwing{i}", lambda a=a: swinging(a)) for i, a in enumerate(ANGLES)]
    pictures([*jobs, ("bellDown", standing), ("bellChain", piece)], out, only, entry["samples"])
