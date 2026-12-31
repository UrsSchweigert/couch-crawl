"""The floorkeeper by the stairs down: the old caretaker of the dungeon, with his broom, his keys and a
map rolled up under his belt. Made like the people of the village and breathes as they do:
`keeper<frame>`, one direction."""
include("villagers.py")

DUST, SLATE, FELT = (0.200, 0.150, 0.095), (0.085, 0.095, 0.105), (0.095, 0.075, 0.055)
STRAW, PAPER, BRASS_KEY = (0.42, 0.29, 0.11), (0.58, 0.47, 0.29), (0.42, 0.27, 0.08)


def broom(f, long=1.62):
    """In the right hand, its straw on the floor."""
    pole_(f, long, WOOD)
    low = -long * 0.55
    rng = random.Random(41)
    straws = []
    for k in range(64):
        x, y = rng.uniform(-1, 1), rng.uniform(-1, 1)
        end = low - rng.uniform(0.0, 0.05)
        straws.append(np.array([(0.022 * x, 0.018 * y, low + 0.30), (0.062 * x, 0.030 * y, low + 0.20), (0.098 * x, 0.042 * y, low + 0.09), (0.112 * x + rng.uniform(-0.012, 0.012), 0.052 * y, end)]))
    for shade in range(3):
        f.cords(straws[shade::3], lambda t: 0.0085 * (1 - 0.35 * t), tuple(c * (0.75, 1.0, 1.25)[shade] for c in STRAW), WEAVE, "weapon", seg=6)
    for z, r in ((low + 0.285, 0.034), (low + 0.262, 0.040), (low + 0.170, 0.068)):
        ring = [np.array([(r * math.cos(a), r * 0.62 * math.sin(a), z) for a in np.linspace(0, 2 * math.pi, 20)])]
        f.cords(ring, lambda t: 0.0085, RUSSET, WEAVE, "weapon", seg=6)


def keys(f):
    """A ring of old keys at his left hip."""
    at = np.array((0.150, -0.135, 0.930))
    f.cords([np.array([at + (0.036 * math.cos(a), 0.012 * math.cos(a), 0.044 * math.sin(a)) for a in np.linspace(0, 2 * math.pi, 22)])], lambda t: 0.0065, IRON, PLATE, "hips", seg=8)
    for k, (dx, long) in enumerate(((-0.030, 0.105), (0.002, 0.135), (0.032, 0.115))):
        top_ = at + (dx * 0.7, -0.012 - 0.006 * k, -0.036)
        end = top_ + (dx * 0.55, -0.004, -long)
        color = (BRASS_KEY, IRON, BRASS_KEY)[k]
        bow = [np.array([top_ + (0.016 * math.cos(a), 0, 0.016 * math.sin(a)) for a in np.linspace(0, 2 * math.pi, 14)])]
        f.cords(bow, lambda t: 0.0055, color, PLATE, "hips", seg=6)
        f.cords([np.array([top_ + (0, 0, -0.014), end])], lambda t: 0.0060, color, PLATE, "hips", seg=6)
        f.cords([np.array([end + (0, 0, 0.010 + 0.018 * j), end + (0.026, 0, 0.010 + 0.018 * j)]) for j in range(2)], lambda t: 0.0055, color, PLATE, "hips", seg=6)


def rolled_map(f):
    """Under the belt on his other side: a sheet rolled up tight, open at the ends, with a ribbon round it."""
    a, b = np.array((-0.190, -0.135, 0.865)), np.array((-0.075, -0.225, 1.215))
    long = np.linalg.norm(b - a)
    along = (b - a) / long

    def roll(p, r):
        t = sum((p[i] - a[i]) * along[i] for i in range(3))
        d = np.sqrt(np.maximum(sum((p[i] - a[i]) ** 2 for i in range(3)) - t ** 2, 0))
        return d - r, t, d
    box_ = ((-0.27, -0.30, 0.80), (0.01, -0.06, 1.29))

    def sheet(p):
        side, t, d = roll(p, 0.034)
        # Hollow at both ends, with one turn of the sheet left inside.
        end = np.minimum(t, long - t)
        hollow = np.maximum(np.abs(d - 0.020) - 0.007, end - 0.05)
        return np.maximum.reduce([side, -end, -hollow])
    f.sculpt(sheet, *box_, PAPER, WEAVE, "hips", voxel=0.0045, both=False)

    def ribbon(p):
        side, t, _ = roll(p, 0.0385)
        return np.maximum(side, np.abs(t - long * 0.74) - 0.013)
    f.sculpt(ribbon, *box_, WINE, DYED, "hips", voxel=0.0045, both=False)


def keeper(root):
    b = Build(shoulder=0.186, hip=0.098, chest=(0.156, 0.118), waist=(0.148, 0.118), pelvis=0.156, limb=0.94, neck=0.048, size=0.94, bright=1.28)
    f = Figure(b, root)
    kind_face(f, b, SKIN_WARM, 0.1, 1.02, iris=(0.06, 0.09, 0.08), lip=(0.38, 0.14, 0.11), brow=GREY_HAIR)
    short_hair(f, GREY_HAIR, 1.52)
    moustache(f, WHITE_HAIR, 0.050)
    beard_(f, GREY_HAIR, 0.015, 0.068)
    top(f, b, DUST, SKIN_WARM, belly=0.030, material=DYED)
    coat_tails(f, b, DUST, 0.50, FELT, 0.030, 0.045)
    trousers(f, b, SLATE, high_boot=0.36)
    belt(f, b, belly=0.030)
    scarf(f, WINE, False)
    # A flat cap with its peak.
    hat(f, ((-0.02, 0.106), (-0.015, 0.122), (0.022, 0.134), (0.052, 0.128), (0.074, 0.090), (0.082, 0.0)), FELT, WEAVE,
        (((-0.026, 0.110), (-0.026, 0.127), (-0.004, 0.131), (0.0, 0.118)), SLATE), tilt=(-0.10, 0.06, 0), at=(0, 0.018, 1.722))
    f.sculpt(lambda p: np.maximum(np.abs(ell(p, (0, -0.075, 1.690), (0.088, 0.105, 0.040))) - 0.006, np.maximum(p[1] + 0.085, 1.686 + 0.16 * (p[1] + 0.085) - p[2])),
             (0, -0.20, 1.64), (0.10, -0.07, 1.75), FELT, HIDE, "head", voxel=0.0046)
    keys(f)
    rolled_map(f)
    holding(f, b, SKIN_WARM)
    broom(f)
    return f, standing(b, ON_HIP_L, POLE_R, 0.9, head=(0.06, 0.02, 0.05), aim=(-0.10, -0.06, 1.0), wide=0.03, late=1.5)


PEOPLE = {"keeper": (keeper, 6)}


def render_entry(entry, out, only):
    render_people(entry, out, only)
