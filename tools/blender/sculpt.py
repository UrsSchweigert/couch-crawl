"""Heroes as sculpted figures of about six heads: bodies, clothes and armour are distance fields
(numpy) turned into dense meshes with OpenVDB, bent by one skeleton with soft joints, legs placed
by where the feet stand, and cloaks, skirts and hoods hung by a small cloth simulation. Original
work in code: no third-party mesh, motion or texture. Runs in the namespace of stage.py and parts.py.

A figure faces -Y in its own space, its left is +X, it stands on z = 0 and is 1.76 high."""
import numpy as np
import openvdb
import time

from mathutils import Euler, Matrix, Quaternion

F = np.float32

# ---------------------------------------------------------------- the skeleton at rest
SIDES = (("l", 1.0), ("r", -1.0))
# Held or loose things, placed by the pose itself; their own space is their rest.
THINGS = ("weapon", "shield", "loose.1", "loose.2", "loose.3")
JOINTS = ["hips", "spine", "chest", "neck", "head"] + [
    f"{name}.{s}" for s in "lr" for name in ("upper", "lower", "hand", "thigh", "shin", "foot", "toe")] + list(THINGS)
INDEX = {name: i for i, name in enumerate(JOINTS)}
Z_HIP, Z_KNEE, Z_ANKLE, Z_SHOULDER = 0.86, 0.46, 0.10, 1.375
UPPER_ARM, FOREARM, GRIP = 0.285, 0.265, 0.075
DROP = math.radians(40)
ARM = np.array([math.cos(DROP), 0, -math.sin(DROP)])  # the left arm at rest
ARM_UP = np.array([math.sin(DROP), 0, math.cos(DROP)])


class Build:
    """The measures by which bodies differ."""

    def __init__(self, shoulder=0.20, hip=0.10, chest=(0.165, 0.115), waist=(0.13, 0.095), pelvis=0.15,
                 limb=1.0, neck=0.05, bust=0.0, head=1.0, size=1.0, bright=1.0):
        self.shoulder, self.hip, self.chest, self.waist, self.pelvis = shoulder, hip, chest, waist, pelvis
        self.limb, self.neck, self.bust, self.head, self.size = limb, neck, bust, head, size
        self.bright = bright  # of the picture, so that all heroes stand out alike in the dark
        self.rest = {"hips": (0, 0, 0.92), "spine": (0, 0.01, 1.03), "chest": (0, 0.01, 1.16), "neck": (0, 0.02, 1.44),
                     "head": (0, 0.01, 1.515)}
        for s, k in SIDES:
            at = np.array([shoulder, 0, Z_SHOULDER])
            for name, u in (("upper", 0), ("lower", UPPER_ARM), ("hand", UPPER_ARM + FOREARM)):
                q = at + ARM * u
                self.rest[f"{name}.{s}"] = (k * q[0], q[1], q[2])
            self.rest["thigh." + s] = (k * hip, 0, Z_HIP)
            self.rest["shin." + s] = (k * (hip + 0.008), -0.005, Z_KNEE)
            self.rest["foot." + s] = (k * (hip + 0.012), 0.01, Z_ANKLE)
            self.rest["toe." + s] = (k * (hip + 0.02), -0.11, 0.035)
        self.rest = {k_: np.array(v, float) for k_, v in self.rest.items()}


# ---------------------------------------------------------------- distance fields; p is [x, y, z]
def step(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def bump(x, wide):
    return np.exp(-(x / wide) ** 2)


def join(a, b, k=0.03):
    h = np.clip(0.5 + 0.5 * (b - a) / k, 0, 1)
    return b + (a - b) * h - k * h * (1 - h)


def cut(a, b, k=0.0):
    """What lies inside both."""
    return np.maximum(a, b) if k == 0 else -join(-a, -b, k)


def joined(k, *parts):
    out = parts[0]
    for part in parts[1:]:
        out = join(out, part, k)
    return out


def ell(p, c, r, rot=None):
    q = [p[i] - c[i] for i in range(3)]
    if rot is not None:
        m = np.array(Euler(rot).to_matrix().transposed())
        q = [m[i][0] * q[0] + m[i][1] * q[1] + m[i][2] * q[2] for i in range(3)]
    k0 = np.sqrt(sum((q[i] / r[i]) ** 2 for i in range(3)))
    k1 = np.sqrt(sum((q[i] / r[i] ** 2) ** 2 for i in range(3)))
    return k0 * (k0 - 1) / np.maximum(k1, 1e-6)


def cap(p, a, b, ra, rb=None):
    rb = ra if rb is None else rb
    d = [b[i] - a[i] for i in range(3)]
    q = [p[i] - a[i] for i in range(3)]
    t = np.clip(sum(q[i] * d[i] for i in range(3)) / max(1e-9, sum(v * v for v in d)), 0, 1)
    return np.sqrt(sum((q[i] - t * d[i]) ** 2 for i in range(3))) - (ra + (rb - ra) * t)


def brick(p, c, half, r=0.008, rot=None):
    q = [p[i] - c[i] for i in range(3)]
    if rot is not None:
        m = np.array(Euler(rot).to_matrix().transposed())
        q = [m[i][0] * q[0] + m[i][1] * q[1] + m[i][2] * q[2] for i in range(3)]
    q = [np.abs(q[i]) - half[i] + r for i in range(3)]
    return (np.sqrt(sum(np.maximum(v, 0) ** 2 for v in q)) + np.minimum(np.maximum(np.maximum(q[0], q[1]), q[2]), 0)) - r


def between(v, lo, hi):
    return np.maximum(lo - v, v - hi)


def tube(p, c, rx, ry):
    """Signed distance (nearly) to an upright oval pipe whose radii may be fields."""
    x, y = p[0] - c[0], p[1] - c[1]
    k = np.sqrt((x / rx) ** 2 + (y / ry) ** 2)
    return (k - 1) * np.sqrt(x * x + y * y) / np.maximum(k, 1e-6)


def crease(s, angle, amp, freq, seed=0.0):
    """Wrinkles across a limb: soft hollows between sharp ridges, never quite in step."""
    a = s * freq + 1.1 * np.sin(angle * 2 + seed) + 0.7 * np.sin(angle * 3 + s * freq * 0.37 + seed * 2)
    return amp * (1 - np.abs(np.sin(a))) ** 2


def mirrored(p):
    return [np.abs(p[0]), p[1], p[2]]


def in_arm(p, b):
    """Along the arm from the shoulder, front to back, and away from the body; use mirrored p."""
    x, z = p[0] - b.shoulder, p[2] - Z_SHOULDER
    return [x * ARM[0] + z * ARM[2], p[1], x * ARM_UP[0] + z * ARM_UP[2]]


def torso(p, b):
    d = ell(p, (0, 0.005, 1.245), (b.chest[0], b.chest[1], 0.175))
    d = join(d, ell(p, (0.07, -0.055 - 0.02 * b.bust, 1.275 - 0.02 * b.bust), (0.075, 0.055 + 0.022 * b.bust, 0.06)), 0.03)
    d = join(d, ell(p, (b.chest[0] * 0.62, 0.04, 1.22), (0.07, 0.065, 0.13)), 0.04)
    d = join(d, cap(p, (0, 0.035, 1.455), (b.shoulder - 0.04, 0.02, 1.385), 0.045, 0.04), 0.05)
    d = join(d, ell(p, (0, 0.0, 1.07), (b.waist[0], b.waist[1], 0.15)), 0.06)
    d = join(d, ell(p, (0, 0.01, 0.92), (b.pelvis, 0.112, 0.10)), 0.05)
    d = join(d, ell(p, (0.07, 0.06, 0.885), (0.08, 0.075, 0.08)), 0.03)
    return join(d, cap(p, (0, 0.025, 1.41), (0, 0.005, 1.53), b.neck * 1.1, b.neck), 0.03)


def arms(p, b):
    q, m = in_arm(p, b), b.limb
    d = cap(q, (0, 0, 0), (UPPER_ARM, 0, 0), 0.052 * m, 0.040 * m)
    d = join(d, ell(q, (0.035, 0, 0.004), (0.085, 0.066 * m, 0.064 * m)), 0.03)
    d = join(d, ell(q, (0.16, -0.017, 0.0), (0.075, 0.042 * m, 0.045 * m)), 0.03)
    d = join(d, ell(q, (0.15, 0.02, 0.0), (0.08, 0.036 * m, 0.045 * m)), 0.03)
    d = join(d, cap(q, (UPPER_ARM, 0, 0), (UPPER_ARM + FOREARM, 0, 0), 0.041 * m, 0.027 * m), 0.02)
    return join(d, ell(q, (UPPER_ARM + 0.075, -0.004, 0.0), (0.09, 0.047 * m, 0.043 * m)), 0.03)


def legs(p, b):
    h, m = b.hip, b.limb
    d = cap(p, (h, 0.0, Z_HIP), (h + 0.008, -0.005, Z_KNEE), 0.088 * m, 0.052 * m)
    d = join(d, ell(p, (h + 0.004, -0.022, 0.69), (0.072 * m, 0.066 * m, 0.16)), 0.03)
    d = join(d, ell(p, (h + 0.008, -0.022, Z_KNEE), (0.046 * m, 0.045 * m, 0.055)), 0.02)
    d = join(d, cap(p, (h + 0.008, -0.002, Z_KNEE), (h + 0.012, 0.012, Z_ANKLE), 0.048 * m, 0.033 * m), 0.02)
    return join(d, ell(p, (h + 0.012, 0.03, 0.35), (0.047 * m, 0.048 * m, 0.10)), 0.03)


def feet(p, b, wide=1.0):
    h = b.hip + 0.012
    d = cap(p, (h, 0.045, 0.045), (h + 0.006, -0.09, 0.036), 0.036 * wide, 0.040 * wide)
    d = join(d, ell(p, (h + 0.004, -0.130, 0.028), (0.038 * wide, 0.066, 0.030)), 0.03)
    d = join(d, cap(p, (h, 0.02, 0.07), (h, 0.012, 0.17), 0.042 * wide, 0.040 * wide), 0.04)
    d = join(d, cap(p, (h, -0.01, 0.10), (h + 0.006, -0.09, 0.055), 0.034 * wide, 0.034 * wide), 0.03)
    return cut(d, -p[2], 0.008)


def fist(q, big=1.1):
    """A hand round a grip that runs front to back; q in arm space, scaled about the wrist."""
    w = UPPER_ARM + FOREARM
    q = [(q[0] - w) / big, q[1] / big, q[2] / big]
    d = join(brick(q, (0.045, 0, 0.018), (0.040, 0.040, 0.016), 0.014), cap(q, (-0.02, 0, 0), (0.02, 0, 0.012), 0.027, 0.026), 0.02)
    for i in range(4):
        y = -0.034 + 0.0225 * i
        long = (0.0, 0.004, 0.002, -0.005)[i]
        chain = ((0.080 + long, y, 0.021), (0.104 + long, y, -0.002), (0.084, y, -0.026), (0.058, y, -0.022))
        for a, b in zip(chain, chain[1:]):
            d = join(d, cap(q, a, b, 0.0122, 0.0115), 0.004)
    thumb = ((0.015, -0.034, 0.010), (0.045, -0.055, -0.006), (0.072, -0.044, -0.030))
    for a, b in zip(thumb, thumb[1:]):
        d = join(d, cap(q, a, b, 0.0145, 0.0125), 0.006)
    return d * big


def open_hand(q, big=1.05):
    w = UPPER_ARM + FOREARM
    q = [(q[0] - w) / big, q[1] / big, q[2] / big]
    d = join(brick(q, (0.045, 0, 0.006), (0.042, 0.038, 0.014), 0.013), cap(q, (-0.02, 0, 0), (0.02, 0, 0.004), 0.025, 0.025), 0.02)
    for i in range(4):
        y = -0.033 + 0.022 * i
        n = (0.072, 0.082, 0.076, 0.058)[i]
        chain = ((0.082, y, 0.006), (0.082 + n * 0.5, y * 1.12, -0.004), (0.082 + n * 0.9, y * 1.15, -0.026))
        for a, b in zip(chain, chain[1:]):
            d = join(d, cap(q, a, b, 0.0112, 0.0098), 0.004)
    thumb = ((0.015, -0.032, 0.0), (0.050, -0.062, -0.012), (0.082, -0.070, -0.022))
    for a, b in zip(thumb, thumb[1:]):
        d = join(d, cap(q, a, b, 0.0135, 0.0110), 0.006)
    return d * big


def skull(p, soft=0.0, jaw=1.0):
    """The head; `soft` 0 is a rugged face, 1 a fine one. Eyes, brows and lips are parts of their own."""
    d = ell(p, (0, 0.018, 1.655), (0.086, 0.106, 0.102))
    d = join(d, ell(p, (0, -0.030, 1.570), (0.066 * jaw, 0.074, 0.092)), 0.03)
    d = join(d, ell(p, (0.045 * jaw, -0.012, 1.530), (0.026, 0.040, 0.026)), 0.035)
    d = join(d, ell(p, (0, -0.088, 1.492), (0.034 * jaw - 0.006 * soft, 0.024, 0.020)), 0.03)
    d = join(d, ell(p, (0.046, -0.078, 1.578), (0.024, 0.022, 0.018)), 0.02)
    d = join(d, cap(p, (0.012, -0.106, 1.637), (0.056, -0.083, 1.637), 0.013 - 0.004 * soft, 0.011 - 0.003 * soft), 0.016)
    d = cut(d, -ell(p, (0.034, -0.115, 1.610), (0.023, 0.018, 0.0155)), 0.012)
    d = join(d, cap(p, (0, -0.104, 1.632), (0, -0.136 + 0.010 * soft, 1.572 + 0.004 * soft), 0.0085, 0.0120 - 0.0045 * soft), 0.010)
    d = join(d, ell(p, (0.0115 - 0.002 * soft, -0.122, 1.566), (0.0085, 0.012, 0.0085)), 0.007)
    d = join(d, ell(p, (0, -0.099 + 0.006 * soft, 1.530), (0.027, 0.016, 0.015)), 0.014)
    d = join(d, ell(p, (0.036, -0.066, 1.545), (0.030, 0.030, 0.034)), 0.03)
    ear = join(ell(p, (0.090, 0.012, 1.600), (0.010, 0.020, 0.031), (0.15, 0.25, 0)), ell(p, (0.088, 0.004, 1.578), (0.008, 0.010, 0.012)), 0.01)
    return join(d, ear, 0.008)


# ---------------------------------------------------------------- weights
def auto(v, b):
    """How much each joint moves a point of the body or of what is worn close to it."""
    w = np.zeros((len(v), len(JOINTS)), F)
    x, y, z = v.T
    left = (x > 0)[:, None]
    q = in_arm([np.abs(x), y, z], b)
    away = np.hypot(q[1], q[2])
    arm = step(-0.05, 0.06, q[0]) * step(0.17, 0.105, away) * (z > 0.7)
    arm = np.where((q[0] > 0.14) & (away < 0.22), 1.0, arm)
    low, hand = step(-0.035, 0.035, q[0] - UPPER_ARM), step(-0.02, 0.015, q[0] - UPPER_ARM - FOREARM)
    leg = step(0.93, 0.78, z) * (1 - arm)
    knee, foot = step(Z_KNEE + 0.05, Z_KNEE - 0.045, z), step(Z_ANKLE + 0.045, Z_ANKLE - 0.02, z)
    toe = step(-0.085, -0.125, y) * foot
    split = step(-0.035, 0.035, x)
    for s, k in SIDES:
        side = left[:, 0] if k > 0 else ~left[:, 0]
        a = arm * side
        w[:, INDEX["upper." + s]] = a * (1 - low)
        w[:, INDEX["lower." + s]] = a * low * (1 - hand)
        w[:, INDEX["hand." + s]] = a * low * hand
        g = leg * (split if k > 0 else 1 - split)
        w[:, INDEX["thigh." + s]] = g * (1 - knee)
        w[:, INDEX["shin." + s]] = g * knee * (1 - foot)
        w[:, INDEX["foot." + s]] = g * knee * (foot - toe)
        w[:, INDEX["toe." + s]] = g * knee * toe
    rest = (1 - arm) * (1 - leg)
    a, c, n, h = step(0.96, 1.07, z), step(1.08, 1.21, z), step(1.40, 1.475, z), step(1.475, 1.525, z)
    w[:, INDEX["hips"]] = rest * (1 - a)
    w[:, INDEX["spine"]] = rest * a * (1 - c)
    w[:, INDEX["chest"]] = rest * c * (1 - n)
    w[:, INDEX["neck"]] = rest * n * (1 - h)
    w[:, INDEX["head"]] = rest * n * h
    return w


def rigid(v, names):
    """Fixed to one joint; a name without a side goes with the side the point lies on."""
    w = np.zeros((len(v), len(JOINTS)), F)
    if names in INDEX:
        w[:, INDEX[names]] = 1
    else:
        w[:, INDEX[names + ".l"]] = v[:, 0] > 0
        w[:, INDEX[names + ".r"]] = v[:, 0] <= 0
    return w


# ---------------------------------------------------------------- materials
def stuff(name, kind, rough=0.6, metal=0.0, lo=0.75, hi=1.15, grain=30.0, streak=None, bump_=0.2, worn=1.3, dirt=0.45,
          sheen=0.0, glow=0.0, skin=0.0):
    """Paint of a figure. The pattern hangs on the rest shape, so it does not swim as the body bends."""
    n = Nodes(name)
    n.at = n.new("ShaderNodeAttribute", attribute_name="rest").outputs["Vector"]
    geo = n.new("ShaderNodeNewGeometry")
    point = geo.outputs["Pointiness"]
    fine = n.noise(grain, 3, streak)
    k = n.math("MULTIPLY", n.ramp(n.noise(7, 4), 0.3, 0.7, lo, hi), n.ramp(fine, 0.3, 0.7, 0.82, 1.14))
    height = fine
    if kind == "mail":
        # rows of rings, every other row shifted by half a ring
        xyz = n.new("ShaderNodeSeparateXYZ")
        n.put(xyz.inputs[0], n.at)
        flat = n.math("ADD", n.math("MULTIPLY", xyz.outputs[0], 175.0), n.math("MULTIPLY", xyz.outputs[1], 175.0))
        rows = n.math("MULTIPLY", xyz.outputs[2], 190.0)
        height = n.math("MULTIPLY", n.math("SINE", n.math("ADD", flat, rows), 0), n.math("SINE", n.math("SUBTRACT", flat, rows), 0))
        k = n.math("MULTIPLY", k, n.ramp(height, -0.6, 0.7, 0.55, 1.3))
    if kind == "hide":
        cells = n.new("ShaderNodeTexVoronoi", feature="DISTANCE_TO_EDGE")
        n.put(cells.inputs["Vector"], n.at)
        cells.inputs["Scale"].default_value = 75
        height = n.math("ADD", n.math("MULTIPLY", fine, 0.7), n.ramp(cells.outputs["Distance"], 0.0, 0.12, 0, 0.4))
    hollow, edge = n.ramp(point, 0.40, 0.50, 1.0, 0.0), n.ramp(point, 0.515, 0.60, 0.0, 1.0)
    color = n.vector("SCALE", n.color(), k)
    color = n.mix(n.math("MULTIPLY", hollow, dirt), color, (0.035, 0.024, 0.017, 1))
    color = n.mix(n.math("MULTIPLY", edge, 0.75), color, n.vector("SCALE", color, worn))
    if kind == "metal":
        scratch = n.noise(60, 2, (1, 1, 0.12))
        height = n.math("ADD", n.math("MULTIPLY", n.noise(11, 3), 1.6), n.math("MULTIPLY", scratch, 0.35))
        n.put(n.out.inputs["Roughness"], n.math("ADD", n.ramp(n.noise(18, 4), 0.35, 0.7, rough - 0.08, rough + 0.14),
                                               n.math("MULTIPLY", hollow, 0.3)))
        n.put(n.out.inputs["Metallic"], n.math("SUBTRACT", metal, n.math("MULTIPLY", hollow, 0.5 * metal)))
    else:
        n.out.inputs["Roughness"].default_value = rough
        n.out.inputs["Metallic"].default_value = metal
    if sheen:
        n.out.inputs["Sheen Weight"].default_value = sheen
        n.out.inputs["Sheen Roughness"].default_value = 0.4
    if skin:
        n.out.inputs["Subsurface Weight"].default_value = skin
        n.out.inputs["Subsurface Radius"].default_value = (0.02, 0.008, 0.004)
        n.out.inputs["Subsurface Scale"].default_value = 0.6
    if glow:
        n.put(n.out.inputs["Emission Color"], n.color())
        n.out.inputs["Emission Strength"].default_value = glow
    if bump_:
        relief = n.new("ShaderNodeBump")
        relief.inputs["Strength"].default_value = bump_
        relief.inputs["Distance"].default_value = 0.01
        n.put(relief.inputs["Height"], height)
        n.put(n.out.inputs["Normal"], relief.outputs[0])
    n.put(n.out.inputs["Base Color"], color)
    return n.material


# Steel under light is mostly what it mirrors, so its own colour is brighter than painted steel was.
PLATE = stuff("plate", "metal", 0.36, 0.9, 0.8, 1.1, 40, bump_=0.22, worn=1.7, dirt=0.85)
GILT = stuff("gilt", "metal", 0.34, 0.85, 0.8, 1.12, 40, bump_=0.18, worn=1.5, dirt=0.85)
MAIL = stuff("mail", "mail", 0.45, 0.6, bump_=0.7, worn=1.2, dirt=0.4)
HIDE = stuff("hide", "hide", 0.55, 0.0, 0.65, 1.25, 26, bump_=0.45, worn=1.9, dirt=0.75)
WEAVE = stuff("weave", "cloth", 0.85, 0.0, 0.80, 1.1, 85, bump_=0.3, worn=1.3, dirt=0.5, sheen=0.08)
DYED = stuff("dyed", "cloth", 0.8, 0.0, 0.80, 1.08, 85, bump_=0.3, worn=1.3, dirt=0.5, sheen=0.05)
FLESH = stuff("flesh", "skin", 0.62, 0.0, 0.92, 1.06, 60, bump_=0.05, worn=1.08, dirt=0.25, skin=0.2)
LOCKS = stuff("locks", "hair", 0.42, 0.0, 0.7, 1.3, 75, (1, 1, 0.10), bump_=0.5, worn=1.6, dirt=0.6)
TIMBER = stuff("timber", "wood", 0.5, 0.0, 0.75, 1.2, 60, (1, 1, 0.08), bump_=0.35, worn=1.5, dirt=0.6)
PLAIN = stuff("plain", "plain", 0.35, 0.0, 0.95, 1.05, 30, bump_=0.0, worn=1.0, dirt=0.0)
LIGHT = stuff("light", "plain", 0.5, 0.0, 0.95, 1.05, 30, bump_=0.0, worn=1.0, dirt=0.0, glow=1.1)
# Grey on the figure, so that no white fringe shows round the tinted cloth; white by itself.
CLOTH_GREY, CLOTH_WHITE = (0.20, 0.20, 0.20), (0.38, 0.38, 0.38)


# ---------------------------------------------------------------- the figure
class Figure:
    def __init__(self, build, turner):
        self.b, self.turner = build, turner
        self.parts, self.drapes, self.sheets = [], [], []
        # What is made while this is set is a piece of gear, rendered as a layer of its own.
        self.layer = None

    # ------------------------------------------------ making parts
    def mesh(self, points, faces, color, material, skin="auto", cloth=False, smooth=True):
        points = np.asarray(points, F)
        me = bpy.data.meshes.new("part")
        me.from_pydata([tuple(map(float, p)) for p in points] if len(points) < 500 else points, [], faces)
        me.polygons.foreach_set("use_smooth", np.full(len(me.polygons), smooth))
        me.attributes.new("rest", "FLOAT_VECTOR", "POINT").data.foreach_set("vector", points.ravel())
        me.materials.append(DYED if cloth else material)
        o = bpy.data.objects.new("part", me)
        o.parent = self.turner
        o.color = (*(CLOTH_GREY if cloth else color), 1)
        if cloth:
            o["cloth"] = True
        if self.layer:
            o["layer"] = self.layer
            # Elsewhere (site.py) a hero carries the plain weapon and nothing more.
            o.hide_render = self.layer != "w0"
        scene.collection.objects.link(o)
        objs.append(o)
        weights = auto(points, self.b) if skin == "auto" else skin(points) if callable(skin) else rigid(points, skin)
        self.parts.append([o, points, weights, skin if isinstance(skin, str) else ""])
        return o

    def sculpt(self, field, lo, hi, color, material, skin="auto", cloth=False, voxel=0.0085, both=True):
        """The solid where `field` is below 0. With `both`, `field` sees mirrored points and the box is
        given for the left side only."""
        lo, hi = np.array(lo, float), np.array(hi, float)
        n = np.ceil((hi - lo) / voxel).astype(int) + 1
        axes = [(lo[i] + voxel * np.arange(n[i])).astype(F) for i in range(3)]
        if both and lo[0] <= 0:
            count = int(np.ceil(hi[0] / voxel)) + 1
            axes[0] = (voxel * (np.arange(2 * count) - count + 0.5)).astype(F)
        p = np.meshgrid(*axes, indexing="ij", copy=False)
        d = np.ascontiguousarray(field(mirrored(p) if both else list(p)), dtype=F)
        grid = openvdb.FloatGrid(1.0)
        grid.copyFromArray(d)
        points, quads = grid.convertToQuads(0.0)
        if not len(points):
            raise ValueError("nothing there")
        points = points * voxel + np.array([a[0] for a in axes], F)
        if both and lo[0] > 0:
            mirror = points * np.array([-1, 1, 1], F)
            quads = np.concatenate([quads, quads[:, ::-1] + len(points)])
            points = np.concatenate([points, mirror])
        return self.mesh(points, quads, color, material, skin, cloth)

    def strands(self, roots, ways, long, thick, color, material, skin, cloth=False, bend=(0, 0, -0.3), seed=1, steps=5):
        """Tufts of fur, feathers or horsehair: many thin bent cones in one mesh."""
        r = np.random.default_rng(seed)
        points, faces = [], []
        for i, (root, way_) in enumerate(zip(roots, ways)):
            way_ = np.array(way_, float) / np.linalg.norm(way_)
            side = np.cross(way_, (0.31, 0.2, 0.93))
            side /= np.linalg.norm(side)
            up = np.cross(way_, side)
            n, t0 = long * r.uniform(0.7, 1.2), thick * r.uniform(0.7, 1.25)
            curl = np.array(bend) * n + r.normal(0, 0.12, 3) * n
            base = len(points)
            for j in range(steps):
                t = j / (steps - 1)
                at = np.array(root) + way_ * n * t + curl * t * t
                w = t0 * (1 - t) ** 0.7 + 0.0008
                points += [at + w * (math.cos(a) * side + math.sin(a) * up) for a in (0, 2.094, 4.189)]
            for j in range(steps - 1):
                for k in range(3):
                    a, c = base + 3 * j + k, base + 3 * j + (k + 1) % 3
                    faces.append((a, c, c + 3, a + 3))
        return self.mesh(np.array(points), faces, color, material, skin, cloth)

    def cords(self, curves, radius, color, material, skin, cloth=False, seg=6, flat=1.0, up=(0.0, 0.0, 1.0)):
        """Tubes along curves (arrays of points); `radius(t)` along each, `flat` squeezes them along `up`."""
        points, faces = [], []
        for curve in curves:
            curve = np.asarray(curve, float)
            n, base = len(curve), len(points)
            for j, at in enumerate(curve):
                along = curve[min(n - 1, j + 1)] - curve[max(0, j - 1)]
                side = np.cross(along, up)
                side /= max(1e-9, np.linalg.norm(side))
                over = np.cross(side, along)
                over /= max(1e-9, np.linalg.norm(over))
                w = radius(j / (n - 1))
                points += [at + w * (math.cos(a) * side + flat * math.sin(a) * over) for a in np.arange(seg) * 2 * math.pi / seg]
            faces += [(base + j * seg + k, base + j * seg + (k + 1) % seg, base + (j + 1) * seg + (k + 1) % seg, base + (j + 1) * seg + k)
                      for j in range(n - 1) for k in range(seg)]
            faces += [tuple(base + k for k in range(seg))[::-1], tuple(base + (n - 1) * seg + k for k in range(seg))]
        return self.mesh(np.array(points), faces, color, material, skin, cloth)

    def lathe(self, rows, color, material, skin, seg=48, wave=None, cloth=False):
        """A round thing about local +Z: rows of (z, radius); `wave(angle)` scales the radius."""
        a = np.linspace(0, 2 * np.pi, seg, endpoint=False)
        k = np.ones(seg) if wave is None else wave(a)
        points = np.concatenate([np.stack([r * k * np.cos(a), r * k * np.sin(a), np.full(seg, z)], 1) for z, r in rows])
        faces = [(j * seg + i, j * seg + (i + 1) % seg, (j + 1) * seg + (i + 1) % seg, (j + 1) * seg + i)
                 for j in range(len(rows) - 1) for i in range(seg)]
        return self.mesh(points, faces, color, material, skin, cloth)

    # ------------------------------------------------ moving them
    def solve(self, pose_):
        """Matrices (3 by 4, from rest to posed) of all joints from a pose; see `still` for its keys."""
        b, rest, out, at = self.b, self.b.rest, {}, {}

        def put(name, turn, where):
            m = np.array(turn.to_matrix())
            at[name] = (m, np.array(where, float))
            out[name] = np.column_stack([m, where - m @ rest[name]])

        def carried(parent, point):
            m, where = at[parent]
            return where + m @ (point - rest[parent])

        pelvis = turned(*pose_["pelvis"])
        spine = pelvis @ turned(*pose_["spine"])
        chest = spine @ turned(*pose_["chest"])
        neck = chest @ turned(*[v * 0.5 for v in pose_["head"]])
        put("hips", pelvis, rest["hips"] + np.array(pose_["root"], float))
        put("spine", spine, carried("hips", rest["spine"]))
        put("chest", chest, carried("spine", rest["chest"]))
        put("neck", neck, carried("chest", rest["neck"]))
        put("head", neck @ turned(*[v * 0.5 for v in pose_["head"]]), carried("neck", rest["head"]))
        for s, k in SIDES:
            upper, lower, held = pose_["arm." + s]
            if callable(upper):
                # the hand goes to a place: `upper` finds it, `lower` is where the elbow points
                goal = np.array(upper(lambda s_, offset=(0, 0, 0): self.grip(at, s_, offset), carried), float)
                upper, lower = bent(goal - carried("chest", rest["upper." + s]), UPPER_ARM, FOREARM + 0.06, lower)
            u, l = Vector(upper).normalized(), Vector(lower).normalized()
            a0 = Vector((k * ARM[0], 0, ARM[2]))
            f0 = Vector((0, -1, 0))
            ahead = Vector((0, -0.8, 0.6)) if u.z < 0.3 else Vector((0, -0.3, -0.9))
            hinge = u.cross(l) + 0.12 * u.cross(ahead)
            if hinge.length < 1e-4:
                hinge = u.cross(ahead)
            q_u = basis(u, hinge) @ basis(a0, a0.cross(f0)).inverted()
            q_l = basis(l, hinge) @ basis(a0, a0.cross(f0)).inverted()
            q_h = q_l
            if held is not None:
                g = Vector(held).normalized()
                q_h = basis(g, l) @ basis(f0, a0).inverted()
            put("upper." + s, q_u.to_quaternion(), carried("chest", rest["upper." + s]))
            put("lower." + s, q_l.to_quaternion(), carried("upper." + s, rest["lower." + s]))
            put("hand." + s, q_h.to_quaternion(), carried("lower." + s, rest["hand." + s]))
            ankle, pitch, yaw, bend = pose_["leg." + s]
            hip = carried("hips", rest["thigh." + s])
            ankle = np.array([k * ankle[0], ankle[1], ankle[2]], float)
            n1 = np.linalg.norm(rest["shin." + s] - rest["thigh." + s])
            n2 = np.linalg.norm(rest["foot." + s] - rest["shin." + s])
            way_ = Vector(ankle - hip).normalized()
            pole = Vector((k * math.sin(yaw) + 0.06 * k, -math.cos(yaw), 0.15))
            thigh, shin = bent(ankle - hip, n1, n2, pole)
            pole = (pole - pole.dot(way_) * way_).normalized()
            side = way_.cross(pole)
            rest_t = Vector(rest["shin." + s] - rest["thigh." + s]).normalized()
            rest_s = Vector(rest["foot." + s] - rest["shin." + s]).normalized()
            flat = Vector((0, -1, 0))
            put("thigh." + s, (basis(thigh, side) @ basis(rest_t, rest_t.cross(flat)).inverted()).to_quaternion(), hip)
            put("shin." + s, (basis(shin, side) @ basis(rest_s, rest_s.cross(flat)).inverted()).to_quaternion(),
                carried("thigh." + s, rest["shin." + s]))
            foot = turned(z=k * yaw) @ turned(x=pitch)
            put("foot." + s, foot, carried("shin." + s, rest["foot." + s]))
            put("toe." + s, foot @ turned(x=-bend), carried("foot." + s, rest["toe." + s]))
        gone = np.column_stack([np.eye(3) * 1e-5, (0, 0, 1.0)])
        placed = pose_["things"](lambda s_, offset=(0, 0, 0): self.grip(at, s_, offset), carried) if "things" in pose_ else {}
        for name in THINGS:
            out[name] = placed.get(name, gone)
        self.at = at
        return np.stack([out[name] for name in JOINTS]).astype(F)

    def grip(self, at, s, offset=(0, 0, 0)):
        """Where the closed hand holds, in the figure's space; `offset` along the arm, front, up."""
        k = 1 if s == "l" else -1
        m, where = at["hand." + s]
        u = ARM * (GRIP * 1.1 + offset[0]) + ARM_UP * (-0.004 + offset[2]) + np.array([0, offset[1], 0])
        return where + m @ (u * np.array([k, 1, 1]))

    def apply(self, joints, drapes=None, only=None):
        flat = joints.reshape(len(JOINTS), 12)
        for o, points, weights, name in self.parts:
            if only and name not in only:
                continue
            m = (weights @ flat).reshape(-1, 3, 4)
            moved = np.einsum("nij,nj->ni", m[:, :, :3], points) + m[:, :, 3]
            o.data.vertices.foreach_set("co", moved.astype(F).ravel())
            o.data.update()
        if drapes is not None:
            for sheet_ in self.sheets:
                sheet_.shape(drapes)

    def drape(self, *args, **kw):
        self.drapes.append(Drape(self, *args, **kw))
        return self.drapes[-1]

    def sheet(self, *args, **kw):
        self.sheets.append(Sheet(self, *args, **kw))
        return self.sheets[-1]


def bent(way_, n1, n2, pole):
    """Directions of the two bones of a limb that ends at `way_`, its joint pushed out along `pole`."""
    way_ = Vector(way_)
    reach = min(way_.length, (n1 + n2) * 0.998)
    way_.normalize()
    pole = Vector(pole)
    pole = (pole - pole.dot(way_) * way_).normalized()
    c = min(1.0, (n1 * n1 + reach * reach - n2 * n2) / (2 * n1 * reach))
    first = way_ * c + pole * math.sqrt(max(0.0, 1 - c * c))
    return first, (way_ * reach - first * n1).normalized()


def placed_at(turn, where, size=1.0):
    """The matrix of a held thing."""
    return np.column_stack([np.array(turn.to_matrix() if isinstance(turn, Quaternion) else turn) * size, np.array(where, float)])


def basis(a, b_):
    a = a.normalized()
    b_ = (b_ - b_.dot(a) * a).normalized()
    m = Matrix((a, b_, a.cross(b_)))
    return m.transposed()


# ---------------------------------------------------------------- the face
def face(f, b, skin_color, soft, jaw, iris=(0.10, 0.06, 0.03), lip=(0.40, 0.14, 0.11), brow=None):
    """Skin of head and neck, with eyes, lids, brows and lips."""
    f.sculpt(lambda p: join(skull(p, soft, jaw), cap(p, (0, 0.028, 1.40), (0, 0.008, 1.54), b.neck * 1.05, b.neck * 0.95), 0.03),
             (0, -0.17, 1.40), (0.12, 0.15, 1.78), skin_color, FLESH, voxel=0.0042)
    f.sculpt(lambda p: ell(p, (0.034, -0.0865, 1.609), (0.0165, 0.0165, 0.0145)), (0.01, -0.12, 1.58), (0.06, -0.06, 1.64),
             (0.75, 0.72, 0.68), PLAIN, "head", voxel=0.0025)
    f.sculpt(lambda p: ell(p, (0.033, -0.0985, 1.609), (0.0085, 0.0065, 0.0095)), (0.01, -0.12, 1.58), (0.06, -0.06, 1.64),
             iris, PLAIN, "head", voxel=0.002)
    f.sculpt(lambda p: joined(0.004, cap(p, (0.015, -0.1015, 1.616), (0.034, -0.1055, 1.6225), 0.0038),
                              cap(p, (0.034, -0.1055, 1.6225), (0.055, -0.092, 1.614), 0.0042, 0.003)),
             (0.005, -0.13, 1.59), (0.075, -0.07, 1.65), (0.045, 0.02, 0.012), PLAIN, "head", voxel=0.0025)
    f.sculpt(lambda p: join(ell(p, (0, -0.1130 + 0.006 * soft, 1.5325), (0.019, 0.006, 0.0042)), ell(p, (0, -0.1120 + 0.006 * soft, 1.5250), (0.015, 0.006, 0.0045)), 0.002),
             (0, -0.14, 1.50), (0.035, -0.09, 1.55), lip, FLESH, "head", voxel=0.0025)
    if brow:
        f.sculpt(lambda p: joined(0.004, cap(p, (0.013, -0.1165, 1.6440), (0.036, -0.112, 1.649), 0.0055 - 0.002 * soft),
                                  cap(p, (0.036, -0.112, 1.649), (0.060, -0.088, 1.640), 0.005 - 0.002 * soft, 0.0025)),
                 (0, -0.14, 1.61), (0.08, -0.06, 1.67), brow, LOCKS, "head", voxel=0.0028)


# ---------------------------------------------------------------- cloth
class Drape:
    """A sheet of cloth, rows by columns, hung from the skeleton: points on threads that keep their
    length, under weight, drag and wind, kept out of the body. `shape` (rows, columns, 3) is how it
    is cut and folded; `hold` (rows, columns) from 0 free to 1 fixed to the joints."""

    def __init__(self, figure, shape, hold, skin="auto", closed=False, body=1.0, drag=2.2, stiff=0.5, weight=9.0, wind=1.0, around=False):
        self.figure, self.shape, self.closed = figure, np.asarray(shape, float), closed
        rows, cols = self.shape.shape[:2]
        self.rows, self.cols = rows, cols
        self.hold = np.asarray(hold, float).reshape(-1)
        flat = self.shape.reshape(-1, 3).astype(F)
        self.weights = auto(flat, figure.b) if skin == "auto" else skin(flat) if callable(skin) else rigid(flat, skin)
        self.body, self.drag, self.weight, self.wind, self.around = body, drag, weight, wind, around
        self.batches = []
        at = lambda j, i: j * cols + (i % cols if closed else i)
        links = []
        for dj, di, k in ((0, 1, 1.0), (1, 0, 1.0), (1, 1, 0.6), (1, -1, 0.6), (0, 2, stiff), (2, 0, stiff), (0, 4, stiff * 0.6)):
            groups = {}
            for j in range(rows - dj):
                for i in range(cols):
                    if not closed and not 0 <= i + di < cols:
                        continue
                    key = (j // max(1, dj)) % 2 if dj else (i // di) % 2 if not closed or i < cols - cols % (2 * di) else 2 + i % di
                    if dj and di:
                        key = j % 2
                    groups.setdefault(key, []).append((at(j, i), at(j + dj, i + di)))
            links += [(np.array(g), k) for g in groups.values()]
        free = 1 - np.clip(self.hold * 1.0, 0, 1)
        for g, k in links:
            a, c = g.T
            n = np.linalg.norm(flat[a] - flat[c], axis=1)
            wa, wc = free[a], free[c]
            total = np.maximum(wa + wc, 1e-6)
            self.batches.append((a, c, n, (k * wa / total)[:, None], (k * wc / total)[:, None]))

    def target(self, joints):
        m = (self.weights @ joints.reshape(len(JOINTS), 12)).reshape(-1, 3, 4)
        return np.einsum("nij,nj->ni", m[:, :, :3], self.shape.reshape(-1, 3)) + m[:, :, 3]

    def target_way(self, joints):
        """Away from the middle of the body, level, as each point was cut."""
        flat = self.shape.reshape(-1, 3) * np.array([1, 1, 0])
        flat = flat / np.maximum(np.linalg.norm(flat, axis=1, keepdims=True), 1e-9)
        return flat @ joints[INDEX["hips"], :, :3].astype(float).T

    def advance(self, dt, joints, wind, rounds=10):
        goal = self.target(joints)
        x, old = self.x, self.old
        v = (x - old) / dt
        v += dt * (np.array([0, 0, -self.weight]) + self.drag * (wind * self.wind - v))
        speed = np.linalg.norm(v, axis=1, keepdims=True)
        v *= np.minimum(1, 6.0 / np.maximum(speed, 1e-6))
        self.old = x.copy()
        x = x + v * dt
        fixed = self.hold >= 0.999
        # a skirt is pushed out from between the legs, never to the far side of one
        outward = self.target_way(joints) if self.around else None
        soft = (self.hold * 0.5)[:, None]
        walls = self.figure.walls(joints)
        for i in range(rounds):
            for a, c, n, wa, wc in self.batches:
                d = x[c] - x[a]
                now = np.maximum(np.linalg.norm(d, axis=1), 1e-9)
                d *= ((now - n) / now)[:, None]
                x[a] += wa * d
                x[c] -= wc * d
            x += soft * (goal - x)
            x[fixed] = goal[fixed]
            if i % 3 == 2 or i == rounds - 1:
                for a, d, dd, ra, rb in walls:
                    t = np.clip((x - a) @ d / dd, 0, 1)
                    away = x - a - t[:, None] * d
                    n = np.maximum(np.linalg.norm(away, axis=1), 1e-9)
                    push = np.maximum(0, (ra + (rb - ra) * t) * self.body + 0.012 - n) / n
                    push[fixed] = 0
                    if self.around:
                        hit = (push > 0) & (np.einsum("ij,ij->i", away, outward) < 0.5 * n)
                        x[hit] += outward[hit] * (push * n + 0.3 * n)[hit, None]
                        push[hit] = 0
                    x += push[:, None] * away
                low = x[:, 2] < 0.014
                x[low, 2] = 0.014
                x[low, :2] = self.old[low, :2] * 0.6 + x[low, :2] * 0.4
        self.x = x

    def start(self, joints):
        self.x = self.target(joints)
        self.old = self.x.copy()


def normals_of(x, closed):
    du = np.roll(x, -1, 1) - np.roll(x, 1, 1) if closed else np.gradient(x, axis=1)
    n = np.cross(du, np.gradient(x, axis=0))
    return n / np.maximum(np.linalg.norm(n, axis=2, keepdims=True), 1e-9)


class Sheet:
    """What is seen of a drape: some of its rows and columns, a little off its middle, as cloth of a
    thickness. Several sheets on one drape make hems, borders and stripes."""

    def __init__(self, figure, drape, color, material, cloth=False, rows=None, cols=None, off=0.0, thick=0.010, flip=False):
        self.drape, self.off = figure.drapes.index(drape), off
        self.r = rows or (0, drape.rows)
        self.c = cols or (0, drape.cols)
        self.whole = drape.closed and cols is None
        self.closed, self.flip = drape.closed, flip
        n, m = self.r[1] - self.r[0], self.c[1] - self.c[0]
        faces = [(j * m + i, j * m + (i + 1) % m, (j + 1) * m + (i + 1) % m, (j + 1) * m + i)
                 for j in range(n - 1) for i in range(m if self.whole else m - 1)]
        rest = self.pick(drape.shape).reshape(-1, 3)
        self.o = figure.mesh(rest, faces, color, material, "hips", cloth)
        figure.parts.pop()
        for kind in ("SUBSURF", "SOLIDIFY"):
            mod = self.o.modifiers.new(kind, kind)
            if kind == "SUBSURF":
                mod.levels = mod.render_levels = 1
            else:
                mod.thickness, mod.offset = thick, 0

    def pick(self, x):
        i = np.arange(*self.c) % x.shape[1]
        return x[self.r[0]:self.r[1]][:, i]

    def shape(self, drapes):
        x = drapes[self.drape]
        x = x + self.off * (-1 if self.flip else 1) * normals_of(x, self.closed)
        self.o.data.vertices.foreach_set("co", self.pick(x).astype(F).ravel())
        self.o.data.update()


def body_walls(self, joints):
    """The body as thick lines, for cloth to lie on: from, along, length squared, radii."""
    b, m = self.b, self.b.limb * self.bulk
    lines = [("chest", (-0.08, 0.01, 1.27), (0.08, 0.01, 1.27), 0.125 * self.bulk, None),
             ("spine", (-0.04, 0.0, 1.10), (0.04, 0.0, 1.10), 0.115 * self.bulk, None),
             ("hips", (-0.06, 0.02, 0.93), (0.06, 0.02, 0.93), 0.120 * self.bulk, None),
             ("chest", (-b.shoulder, 0, 1.37), (b.shoulder, 0, 1.37), 0.075 * self.bulk, None),
             ("head", (0, 0.01, 1.56), (0, 0.02, 1.66), 0.105, 0.115)]
    for s, k in SIDES:
        rest = b.rest
        end = rest["hand." + s] + (rest["hand." + s] - rest["lower." + s]) * 0.4
        lines += [("upper." + s, rest["upper." + s], rest["lower." + s], 0.066 * m, 0.052 * m),
                  ("lower." + s, rest["lower." + s], end, 0.054 * m, 0.046 * m),
                  ("thigh." + s, rest["thigh." + s], rest["shin." + s], 0.098 * m, 0.066 * m),
                  ("shin." + s, rest["shin." + s], rest["foot." + s], 0.066 * m, 0.052 * m),
                  ("foot." + s, (k * 0.115, 0.04, 0.05), (k * 0.12, -0.15, 0.045), 0.060, 0.058)]
    out = []
    for name, a, c, ra, rb in lines:
        j = joints[INDEX[name]].astype(float)
        a, c = j[:, :3] @ np.asarray(a, float) + j[:, 3], j[:, :3] @ np.asarray(c, float) + j[:, 3]
        out.append((a, c - a, max(1e-9, (c - a) @ (c - a)), ra, ra if rb is None else rb))
    return out


Figure.walls, Figure.bulk = body_walls, 1.0


# ---------------------------------------------------------------- poses
def way(x, y, z):
    return Vector((x, y, z)).normalized()


def level(degrees, z):
    """A direction at an angle from straight ahead, growing from the figure's right to its left."""
    a = math.radians(degrees)
    return way(math.sin(a), -math.cos(a), z)


def still(b, wide=0.03, ahead=0.05):
    """Standing at ease: weight on the right leg, the left foot a little ahead and turned out."""
    x = b.hip + 0.012
    return {"root": (-0.012, 0.0, -0.022), "pelvis": (0.0, 0.03, 0.06), "spine": (0.02, -0.02, 0.0), "chest": (0.02, -0.02, 0.0),
            "head": (0.02, 0.0, 0.0),
            "leg.l": ((x + wide, 0.01 - ahead, Z_ANKLE), 0.0, 0.38, 0.0), "leg.r": ((x + wide * 0.6, 0.03, Z_ANKLE), 0.0, 0.20, 0.0),
            "arm.l": (way(0.35, 0.0, -0.9), way(0.2, -0.5, -0.8), None), "arm.r": (way(-0.35, 0.0, -0.9), way(-0.2, -0.5, -0.8), None)}


def smooth_table(rows, u, loop=False):
    """A smooth curve (Catmull-Rom) through rows of numbers, at `u` rows from the start."""
    rows = np.asarray(rows, float)
    n = len(rows)
    i = int(math.floor(u))
    f = u - i
    pick = (lambda k: rows[k % n]) if loop else (lambda k: rows[min(n - 1, max(0, k))])
    a, b_, c, d_ = pick(i - 1), pick(i), pick(i + 1), pick(i + 2)
    return b_ + 0.5 * f * (c - a + f * (2 * a - 5 * b_ + 4 * c - d_ + f * (3 * (b_ - c) + d_ - a)))


# One leg through a stride, from the heel's touch: how far ahead, height of the ankle, pitch of
# the foot (toes down is positive) and bend of the toes.
STRIDE = ((0.30, 0.118, -0.28, 0.0), (0.09, 0.100, 0.02, 0.0), (-0.15, 0.112, 0.22, 0.20), (-0.38, 0.200, 0.85, 0.55),
          (-0.42, 0.390, 1.25, 0.15), (-0.13, 0.440, 0.85, 0.0), (0.18, 0.370, 0.25, 0.0), (0.37, 0.220, -0.22, 0.0))


def running(pose_, b, t, reach=1.0, lift=1.0, lean=0.20, twist=0.20, bob=0.035):
    turn = 2 * math.pi * t
    for s, shift in (("l", 0.0), ("r", 0.5)):
        f, z, pitch, bend = smooth_table(STRIDE, ((t + shift) % 1) * 8, True)
        pose_["leg." + s] = ((b.hip - 0.02, -f * reach, Z_ANKLE + (z - Z_ANKLE) * lift), pitch * (0.4 + 0.6 * lift), 0.08, bend)
    c = math.cos(turn + 0.35)
    pose_.update(root=(0, -0.02, -0.045 - bob * math.cos(2 * turn - 1.1)), pelvis=(lean * 0.5, 0.05 * math.sin(turn), -twist * 0.6 * c),
                 spine=(lean * 0.3, -0.03 * math.sin(turn), twist * 0.7 * c), chest=(lean * 0.4, -0.04 * math.sin(turn), twist * 0.8 * c),
                 head=(-lean * 0.8, 0.0, -twist * 0.8 * c))
    return c


def kneeling(pose_, b, k):
    """Down on the right knee, bent over the left."""
    x = b.hip + 0.03
    e = ease(k)
    pose_.update(root=(0, 0.03 * e, -0.022 - 0.40 * e), pelvis=(0.18 * e, 0.0, 0.06), spine=(0.26 * e, 0.03 * e, 0.0), chest=(0.26 * e, 0.0, 0.0),
                 head=(0.30 * e + 0.02, 0.0, 0.10 * e))
    pose_["leg.l"] = ((x + 0.03, mix(-0.04, -0.23, e), Z_ANKLE + 0.05 * math.sin(math.pi * e)), 0.0, 0.25, 0.0)
    pose_["leg.r"] = ((x, mix(0.03, 0.34, e), mix(Z_ANKLE, 0.115, e)), 1.15 * e, 0.12, 0.95 * e)


# ---------------------------------------------------------------- light and pictures
def studio():
    """A dim warm hall for steel to mirror, a key light from the top left, a rim light from behind
    on the right. Turned off again by `strike`, because all other sprites use a plain white sky."""
    nodes, links = world.node_tree.nodes, world.node_tree.links
    where = nodes.new("ShaderNodeTexCoord")

    def lobe(direction, a, b_, low, high):
        dot = nodes.new("ShaderNodeVectorMath")
        dot.operation = "DOT_PRODUCT"
        dot.inputs[1].default_value = Vector(direction).normalized()
        links.new(where.outputs["Generated"], dot.inputs[0])
        ramp = nodes.new("ShaderNodeMapRange")
        ramp.interpolation_type = "SMOOTHSTEP"
        links.new(dot.outputs["Value"], ramp.inputs["Value"])
        for key, x in (("From Min", a), ("From Max", b_), ("To Min", low), ("To Max", high)):
            ramp.inputs[key].default_value = x
        return ramp.outputs["Result"]

    def add(a, c):
        node = nodes.new("ShaderNodeMath")
        node.operation = "ADD"
        links.new(a, node.inputs[0])
        links.new(c, node.inputs[1])
        return node.outputs[0]

    sky = lobe((0, 0, 1), -0.7, 0.9, 0.28, 1.06)
    window = lobe((-0.55, -0.75, 0.75), 0.80, 0.93, 0.0, 2.1)
    slit = lobe((0.75, 0.35, 0.45), 0.86, 0.95, 0.0, 1.0)
    links.new(add(add(sky, window), slit), bg.inputs[1])
    bg.inputs[0].default_value = (1.0, 0.965, 0.92, 1)
    lamps = []
    for way_, energy, color, soft in (((-0.75, -0.95, 1.25), 3.4, (1.0, 0.94, 0.84), 0.30),
                                      ((0.35, 0.95, 0.55), 3.2, (0.86, 0.93, 1.0), 0.15)):
        data = bpy.data.lights.new("lamp", "SUN")
        data.energy, data.color, data.angle = energy, color, soft
        lamp = bpy.data.objects.new("lamp", data)
        lamp.rotation_euler = Vector(way_).to_track_quat("Z", "Y").to_euler()
        scene.collection.objects.link(lamp)
        lamps.append(lamp)
    return lamps


def strike(lamps):
    for link in list(world.node_tree.links):
        if link.to_node == bg:
            world.node_tree.links.remove(link)
    set_world((1, 1, 1), 1.0)
    bpy.data.batch_remove(lamps)


# How long a clip lasts in the game, for the cloth; run is walked round until it repeats.
LASTS = {"idle": 1.6, "run": 0.62, "swing": 0.42, "down": 0.55}


def simulate(figure, pose_at, clip, count):
    """Positions of all drapes for each frame of a clip."""
    if not figure.drapes:
        return [[] for _ in range(count)]
    loop = clip in ("idle", "run")
    span = 1 / count if loop else 1 / (count - 1)
    per = max(5, round(LASTS[clip] * span / 0.011))
    dt = LASTS[clip] * span / per
    wind = np.array([0, 3.0, 0.15]) if clip == "run" else np.zeros(3)
    first = figure.solve(pose_at(clip, 0.0))
    for d_ in figure.drapes:
        d_.start(first)
        for i in range(70):
            d_.advance(0.012, first, wind * min(1, i / 40), 8)
    frames = [[d_.x.reshape(d_.rows, d_.cols, 3).copy() for d_ in figure.drapes]]
    for turn in range(4 if clip == "run" else 2 if loop else 1):
        if loop:
            frames = []
        for f in range(count if loop else count - 1):
            if loop:
                frames.append([d_.x.reshape(d_.rows, d_.cols, 3).copy() for d_ in figure.drapes])
            for i in range(per):
                t = (f + (i + 1) / per) * span
                joints = figure.solve(pose_at(clip, t % 1 if loop else t))
                gust = wind * (1 + 0.25 * math.sin(4 * math.pi * t)) if clip == "run" else \
                    np.array([0.12, 0.25, 0]) * math.sin(2 * math.pi * t) if clip == "idle" else wind
                for d_ in figure.drapes:
                    d_.advance(dt, joints, gust)
            if not loop:
                if clip == "down" and f == count - 2:
                    for i in range(40):
                        for d_ in figure.drapes:
                            d_.advance(0.012, joints, wind)
                frames.append([d_.x.reshape(d_.rows, d_.cols, 3).copy() for d_ in figure.drapes])
    return frames


def arm_share(share):
    """Weights of what sits on the shoulders: this much goes with the upper arm, the rest with the chest."""
    def weights(v):
        w = np.zeros((len(v), len(JOINTS)), F)
        for s, k in SIDES:
            side = v[:, 0] * k > 0
            w[side, INDEX["upper." + s]] = share
            w[side, INDEX["chest"]] = 1 - share
        return w
    return weights


# Gear by rarity (M1-33), shared by the heroes: blackened blue steel with bright edges and pale blue
# light for fine and rare, gilt with a burning core for epic and legendary.
NIGHT_STEEL, BRIGHT = (0.035, 0.055, 0.12), (0.78, 0.82, 0.88)
ICE, ICE_GLOW = (0.45, 0.72, 0.95), (0.10, 0.55, 1.0)
SUN, EMBER = (0.95, 0.60, 0.07), (1.0, 0.09, 0.0)


def on_arm(b, k, u, front, up):
    """A place by the shoulder in arm space, on the side `k`."""
    at = np.array([b.shoulder, 0, Z_SHOULDER]) + ARM * u + ARM_UP * up + np.array([0, front, 0])
    return at * np.array([k, 1, 1])


def dome(f, b, color, material, rim, rim_material, radius, centre, share=0.6):
    """A large shell over each shoulder with a thick raised edge."""
    cu, cup = centre

    def shell(p, off):
        q = in_arm(p, b)
        d = np.abs(ell(q, (cu, 0.0, cup), (radius * 1.08, radius, radius * 0.92))) - 0.009 - off
        return d, q

    def body_(p):
        d, q = shell(p, 0)
        return np.maximum(d, np.maximum(between(q[0], cu - 0.10, cu + 0.13 - 0.10 * np.abs(q[1]) / radius), cup - 0.015 - q[2]))

    def edge(p):
        d, q = shell(p, 0.010)
        low = cup - 0.015 - q[2]
        side = q[0] - (cu + 0.13 - 0.10 * np.abs(q[1]) / radius)
        band_ = np.minimum(np.abs(low + 0.013) - 0.015, np.abs(side + 0.013) - 0.015)
        return np.maximum.reduce([d, band_, low, side, cu - 0.10 - q[0]])
    box_ = ((b.shoulder - 0.152, -radius - 0.045, 1.10), (b.shoulder + 0.348, radius + 0.045, 1.66))
    f.sculpt(body_, *box_, color, material, arm_share(share), voxel=0.0065)
    f.sculpt(edge, *box_, rim, rim_material, arm_share(share), voxel=0.0055)


def spikes(f, b, curves, thick, color, material, share=0.6):
    """Tapering spikes on the shoulders, each a list of places in arm space."""
    for k in (1, -1):
        f.cords([np.array([on_arm(b, k, *q) for q in curve]) for curve in curves],
                lambda t: thick * (1 - t) ** 0.8 + 0.002, color, material, arm_share(share), seg=8, up=(0, 1, 0))


class Reach:
    """Where a layer's surface lies in the picture: spots spread evenly over its faces."""

    def __init__(self, pieces, spots=9000):
        self.pieces, self.picks = pieces, []
        r = np.random.default_rng(1)
        areas = []
        for o in pieces:
            o.data.calc_loop_triangles()
            n = len(o.data.loop_triangles)
            corners, area = np.zeros(n * 3, np.int32), np.zeros(n, F)
            o.data.loop_triangles.foreach_get("vertices", corners)
            o.data.loop_triangles.foreach_get("area", area)
            areas.append((corners.reshape(-1, 3), area))
        whole = sum(float(a.sum()) for _, a in areas) or 1.0
        for corners, area in areas:
            count = max(60, int(spots * float(area.sum()) / whole))
            pick = r.choice(len(area), count, p=area.astype(float) / float(area.astype(float).sum()))
            self.picks.append((corners[pick], r.dirichlet((1, 1, 1), count)))

    def depths(self, cells):
        """For each of `cells` by `cells` parts of the canvas the depth of the nearest spot (infinite
        where there is none), and the share of the spots that lie outside the canvas."""
        bpy.context.view_layer.update()
        camera = scene.camera
        view = np.array(camera.matrix_world.normalized().inverted())
        size = camera.data.ortho_scale
        grid, outside, count = np.full((cells, cells), np.inf), 0, 0
        for o, (corners, shares) in zip(self.pieces, self.picks):
            co = np.zeros(len(o.data.vertices) * 3, F)
            o.data.vertices.foreach_get("co", co)
            m = view @ np.array(o.matrix_world)
            at = np.einsum("nc,ncj->nj", shares, co.reshape(-1, 3)[corners])
            if np.ptp(at, axis=0).max() < 1e-3:  # a loose thing that is not there in this pose
                continue
            at = at @ m[:3, :3].T + m[:3, 3]
            x = np.floor((at[:, 0] / size - camera.data.shift_x + 0.5) * cells).astype(int)
            y = np.floor((at[:, 1] / size - camera.data.shift_y + 0.5) * cells).astype(int)
            inside = (x >= 0) & (x < cells) & (y >= 0) & (y < cells)
            outside, count = outside + int((~inside).sum()), count + len(x)
            np.minimum.at(grid, (y[inside], x[inside]), -at[inside, 2])
        return grid, outside / max(1, count)


def overlaps(reach, cells=96):
    """Which added armour hides which weapon in this pose: the layers are drawn whole, one over the
    other, so the larger part decides. {weapon: {armour: [parts in front, parts behind]}}"""
    seen = {layer: r.depths(cells) for layer, r in reach.items()}
    order = {}
    for w in (k for k in seen if k[0] == "w"):
        order[w] = {}
        for a in (k for k in seen if k[0] == "a"):
            both = np.isfinite(seen[w][0]) & np.isfinite(seen[a][0])
            front = int((seen[a][0][both] < seen[w][0][both]).sum())
            order[w][a] = [front, int(both.sum()) - front]
    return order, {layer: round(cut_, 4) for layer, (_, cut_) in seen.items() if cut_ > 0}


def render_figure(entry, out, only, make):
    """Colour, normals and dyed cloth of every frame; the entry's `sharp` is how many pixels a side
    stand for one of the other sprites'.

    The entry's `layers` name the pieces of gear: weapons (`w0` to `w2`) and added armour (`a1`,
    `a2`). The figure is rendered without any of them, then each by itself with the figure as a
    hole, so that the game can lay it over the figure: `<id>_<layer>_<clip>_<direction>_<frame>`.
    `<frame>.json` says which armour hides which weapon.
    DIRS=0,1 renders only these directions, so that one figure can be split between processes."""
    sharp = entry["sharp"]
    turner = empty()
    figure, pose_at = make(turner)
    turner.scale = (entry["scale"] * figure.b.size,) * 3
    meshes = [o for o in objs if o.type == "MESH"]
    layers = entry.get("layers", [])
    assert {o["layer"] for o in meshes if o.get("layer")} == set(layers), "the entry's layers are not the model's"
    worn = {name: [o for o in meshes if o.get("layer") == name] for name in layers}
    body = [o for o in meshes if not o.get("layer")]
    dyed = [o for o in body if o.get("cloth")]
    others = [o for o in body if not o.get("cloth")]
    for o in meshes:
        o.hide_render = bool(o.get("layer"))
    directions = [int(d) for d in os.environ["DIRS"].split(",")] if os.environ.get("DIRS") else range(entry["directions"])
    reach = {name: Reach(pieces) for name, pieces in worn.items()}
    lamps = studio()
    # Kept data can leave stale copies of moved parts on the graphics chip (redress.py).
    scene.render.use_persistent_data = False
    scene.render.resolution_percentage = 100 * sharp
    try:
        for clip, count in entry["animations"].items():
            names = [[f"{entry['id']}_{clip}_{d_}_{i:02d}" for d_ in range(entry["directions"])] for i in range(count)]
            if only and not any(only.fullmatch(n) for row in names for n in row):
                continue
            began = time.time()
            frames = simulate(figure, pose_at, clip, count)
            print("CLOTH", clip, round(time.time() - began, 1), "s", flush=True)
            for i in range(count):
                t = i / (count if clip in ("idle", "run") else count - 1)
                shaped = False
                for d_ in directions:
                    name = names[i][d_]
                    if only and not only.fullmatch(name):
                        continue
                    turner.rotation_euler = (0, 0, math.radians(45 + 45 * d_))
                    camera = turned(z=-math.radians(45 + 45 * d_)) @ Vector(VIEW)
                    figure.apply(figure.solve(pose_at(clip, t, camera)), frames[i], THINGS if shaped else None)
                    shaped = True
                    scene.view_settings.exposure = math.log2(figure.b.bright)
                    colour_shot(os.path.join(out, name + ".png"), entry["samples"])
                    scene.view_settings.exposure = 0
                    normal_shot(os.path.join(out, name + "_n.png"), 8)
                    for o in dyed:
                        o.color = (*CLOTH_WHITE, 1)
                    for o in others:
                        o.is_holdout = True
                    scene.view_settings.exposure = math.log2(figure.b.bright)
                    colour_shot(os.path.join(out, name + "_c.png"), entry["samples"])
                    scene.view_settings.exposure = 0
                    for o in dyed:
                        o.color = (*CLOTH_GREY, 1)
                    for o in others:
                        o.is_holdout = False
                    if not layers:
                        continue
                    order, outside = overlaps(reach)
                    with open(os.path.join(out, name + ".json"), "w") as file:
                        json.dump(order, file)
                    if outside:
                        print("OUTSIDE", name, outside, flush=True)
                    for o in body:
                        o.is_holdout = True
                    for layer, pieces in worn.items():
                        for o in pieces:
                            o.hide_render = False
                        piece = os.path.join(out, name.replace(entry["id"], f"{entry['id']}_{layer}", 1))
                        scene.view_settings.exposure = math.log2(figure.b.bright)
                        colour_shot(piece + ".png", entry["samples"])
                        scene.view_settings.exposure = 0
                        normal_shot(piece + "_n.png", 8)
                        for o in pieces:
                            o.hide_render = True
                    for o in body:
                        o.is_holdout = False
    finally:
        strike(lamps)
        scene.render.resolution_percentage = 100
