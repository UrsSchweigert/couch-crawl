"""The village round the yard of floor 0 (docs/specs/village.md): thatched huts, a low stage, lamps
that have gone out, a well, a barrow of candles (`village`); the people of the village, sculpted like
the heroes (`villagers`); and the host's figure, a villager's ghost (`hostghost`).

Huts face the yard: -Y as they are built, or +X when turned. What nobody sees from there (their far
sides) is left plain. `canvas` in the manifest says how many times the usual canvas one is rendered on;
the ground point keeps its share of it."""
include("surface.py")
include("redress.py")
include("landmarks.py")

STRAW = painted("straw", 40, None, 0.72, 1.22, 1.25, 0.6)
DAUB = painted("daub", 22, None, 0.82, 1.12, 1.15, 0.75)
CLOTHS = painted("cloths", 60, None, 0.85, 1.1, 1.3, 0.55)
THATCH = ((0.17, 0.115, 0.045), (0.27, 0.185, 0.07), (0.38, 0.27, 0.105), (0.50, 0.37, 0.16), (0.60, 0.47, 0.23))
LIME, OCHRE = (0.56, 0.50, 0.39), (0.50, 0.36, 0.20)
OAK, OLD_BOARD, PALE_BOARD = (0.13, 0.075, 0.04), (0.23, 0.14, 0.075), (0.33, 0.225, 0.13)
FOOTING = (0.33, 0.31, 0.285)
UNLIT, HOLLOW = (0.055, 0.075, 0.10), (0.02, 0.016, 0.014)
GREEN_PAINT, BLUE_PAINT, RUST = (0.10, 0.19, 0.12), (0.085, 0.16, 0.25), (0.33, 0.12, 0.06)
WAX, SOOT = (0.72, 0.64, 0.47), (0.05, 0.047, 0.05)


# ---------------------------------------------------------------- thatch
class Roof:
    """A thatched roof as a height over the ground plan: `slope` down both sides of a ridge along x,
    and from `hip` down over the ends."""

    def __init__(self, long, deep, eaves, top, over=0.19, hip=None, sag=0.05, round_=False):
        self.x, self.y, self.eaves, self.top = long / 2 + over, deep / 2 + over, eaves, top
        self.hip, self.sag, self.round = hip, sag, round_

    def height(self, x, y):
        rise = self.top - self.eaves
        if self.round:
            t = math.hypot(x / self.x, y / self.y)
            return self.top - rise * (0.12 * t * t + 0.88 * t)
        t = abs(y) / self.y
        z = self.top - rise * (0.16 * t * t + 0.84 * t) - self.sag * (1 - (x / self.x) ** 2) * (1 - t)
        if self.hip is not None:
            end = self.top + 0.02 - 1.35 * max(0.0, abs(x) - self.hip)
            k = 0.10
            h = min(1.0, max(0.0, 0.5 + 0.5 * (end - z) / k))
            z = end + (z - end) * h - k * h * (1 - h)
        return z + 0.018 * mnoise.noise(Vector((x * 2.1, y * 2.1, 3)))

    def inside(self, x, y):
        return math.hypot(x / self.x, y / self.y) <= 1 if self.round else abs(x) <= self.x and abs(y) <= self.y

    def shell(self, parent, thick=0.13):
        bm = bmesh.new()
        if self.round:
            n, m = 14, 48
            at = [[(self.x * j / n * math.cos(2 * math.pi * i / m), self.y * j / n * math.sin(2 * math.pi * i / m)) for i in range(m)]
                  for j in range(1, n + 1)]
        else:
            n, m = 26, 34
            at = [[(self.x * (2 * i / m - 1), self.y * (2 * j / n - 1)) for i in range(m + 1)] for j in range(n + 1)]
        rows = [[bm.verts.new((x, y, self.height(x, y) - 0.02)) for x, y in row] for row in at]
        low = [[bm.verts.new((x * 0.97, y * 0.97, self.height(x, y) - thick)) for x, y in row] for row in at]
        wide = len(at[0])
        for j in range(len(at) - 1):
            for i in range(wide if self.round else wide - 1):
                k = (i + 1) % wide
                bm.faces.new((rows[j][i], rows[j][k], rows[j + 1][k], rows[j + 1][i]))
                bm.faces.new((low[j][i], low[j + 1][i], low[j + 1][k], low[j][k]))
        if self.round:
            tip = bm.verts.new((0, 0, self.top))
            for i in range(wide):
                bm.faces.new((rows[0][i], tip, rows[0][(i + 1) % wide]))
                bm.faces.new((rows[-1][i], rows[-1][(i + 1) % wide], low[-1][(i + 1) % wide], low[-1][i]))
        else:
            edge = [(0, i) for i in range(wide)] + [(j, wide - 1) for j in range(1, len(at))]
            edge += [(len(at) - 1, i) for i in range(wide - 2, -1, -1)] + [(j, 0) for j in range(len(at) - 2, 0, -1)]
            for (a, b), (c, d_) in zip(edge, edge[1:] + edge[:1]):
                bm.faces.new((rows[a][b], rows[c][d_], low[c][d_], low[a][b]))
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        o = _finish(bm, "thatch", STRAW, (0, 0, 0), (0, 0, 0), parent, True)
        return dress(o, STRAW, THATCH[1])

    def straw(self, parent, seed, count, moss=0.0):
        """Straw laid down the slopes in courses, ragged at the edge, darker where a course ends."""
        rng = random.Random(seed)
        colors = THATCH + ((0.13, 0.17, 0.05), (0.21, 0.25, 0.075))
        groups = [[] for _ in colors]
        e = 0.03
        for k in range(count):
            if self.round:
                a, r = rng.uniform(0, 2 * math.pi), math.sqrt(rng.random())
                x, y = self.x * r * math.cos(a), self.y * r * math.sin(a)
            else:
                x, y = rng.uniform(-self.x, self.x), rng.uniform(-self.y, self.y)
            z = self.height(x, y)
            gx, gy = (self.height(x + e, y) - self.height(x - e, y)) / (2 * e), (self.height(x, y + e) - self.height(x, y - e)) / (2 * e)
            n = Vector((-gx, -gy, 1)).normalized()
            down = Vector((-gx, -gy, 0))
            if down.length < 1e-3:
                continue
            down = Vector((down.x, down.y, -(gx * gx + gy * gy))).normalized()
            side = down.cross(n)
            down = (down + side * rng.gauss(0, 0.10)).normalized()
            side = down.cross(n).normalized() * rng.uniform(0.006, 0.013)
            foot = Vector((x, y, z)) + n * rng.uniform(-0.012, 0.010)
            tip = foot + down * rng.uniform(0.10, 0.20) + n * rng.uniform(0.002, 0.020)
            course = ((self.top - z) / 0.24 + 0.15 * mnoise.noise(Vector((x * 3, y * 3, seed)))) % 1
            patch = mnoise.noise(Vector((x * 1.3, y * 1.3, z + seed)))
            tone = 0.42 + 0.34 * (course - 0.4) + 0.3 * patch + rng.uniform(-0.26, 0.26)
            i = min(len(THATCH) - 1, max(0, int(tone * len(THATCH))))
            if moss and mnoise.noise(Vector((x * 1.9 + 7, y * 1.9, seed))) > 0.42 - moss and rng.random() < 0.75:
                i = len(THATCH) + (rng.random() < 0.45)
            groups[i].append((foot - side, foot + side, tip + side * 0.6, tip - side * 0.6))
        for shapes, color in zip(groups, colors):
            o = quads(shapes, color, STRAW)
            if o:
                o.parent = parent

    def fringe(self, parent, seed, step_=0.0045):
        """The cut ends that hang over the edge."""
        rng = random.Random(seed)
        groups = [[] for _ in THATCH]
        if self.round:
            around_ = [(self.x * math.cos(a), self.y * math.sin(a), Vector((math.cos(a), math.sin(a), 0)))
                       for a in (2 * math.pi * i / 1300 for i in range(1300))]
        else:
            around_ = [(x, s * self.y, Vector((0, s, 0))) for s in (-1, 1) for x in (self.x * (2 * i / 700 - 1) for i in range(701))]
            around_ += [(s * self.x, y, Vector((s, 0, 0))) for s in (-1, 1) for y in (self.y * (2 * i / 600 - 1) for i in range(601))]
        for x, y, out_ in around_:
            for _ in range(3):
                top = Vector((x, y, self.height(x, y) - rng.uniform(0.0, 0.10))) - out_ * 0.02
                tip = top + out_ * rng.uniform(0.0, 0.05) + Vector((0, 0, -rng.uniform(0.05, 0.12)))
                side = Vector((-out_.y, out_.x, 0)) * rng.uniform(0.005, 0.010)
                groups[min(4, max(0, int(rng.gauss(1.7, 0.9))))].append((top - side, top + side, tip + side * 0.5, tip - side * 0.5))
        for shapes, color in zip(groups, THATCH):
            o = quads(shapes, color, STRAW)
            if o:
                o.parent = parent

    def ridge(self, parent, seed):
        """The thick band over the ridge, held down with crossed hazel rods."""
        rng = random.Random(seed)
        reach = self.x if self.hip is None else self.hip + 0.05
        wide, n, m = 0.24, 30, 10
        bm = bmesh.new()
        rows = []
        for i in range(n + 1):
            x = reach * (2 * i / n - 1)
            row = []
            for j in range(m + 1):
                y = wide * (2 * j / m - 1)
                scallop = 1 + 0.10 * abs(math.sin(math.pi * i / 3)) if j in (0, m) else 1
                row.append(bm.verts.new((x, y * scallop, self.height(x, y * scallop) + 0.045)))
            rows.append(row)
        for i in range(n):
            for j in range(m):
                bm.faces.new((rows[i][j], rows[i + 1][j], rows[i + 1][j + 1], rows[i][j + 1]))
        o = _finish(bm, "ridge", STRAW, (0, 0, 0), (0, 0, 0), parent, True)
        m_ = o.modifiers.new("t", "SOLIDIFY")
        m_.thickness, m_.offset = 0.06, -1
        dress(o, STRAW, THATCH[2], seed)
        at = lambda x, y: Vector((x, y, self.height(x, y) + 0.055))
        for s in (-1, 1):
            for y in (0.07, 0.20):
                for i in range(12):
                    a, b = (reach * (2 * k / 12 - 1) for k in (i, i + 1))
                    rod(at(a, s * y), at(b, s * y), 0.009, THATCH[0], parent=parent, seg=5)
            for i in range(10):
                a, b = (reach * (2 * k / 10 - 1) for k in (i, i + 1))
                rod(at(a, s * 0.07), at(b, s * 0.20), 0.007, THATCH[0], parent=parent, seg=5)
                rod(at(a, s * 0.20), at(b, s * 0.07), 0.007, THATCH[0], parent=parent, seg=5)
        blades = []
        for _ in range(900):
            x, y = rng.uniform(-reach, reach), rng.uniform(-wide, wide)
            p = at(x, y) - Vector((0, 0, 0.006))
            q = at(x + rng.gauss(0, 0.01), y * 1.0 + math.copysign(0.10, y))
            side = Vector((0.006, 0, 0))
            blades.append((p - side, p + side, q + side, q - side))
        quads(blades, THATCH[3], STRAW).parent = parent

    def lay(self, parent, seed, count, moss=0.0):
        self.shell(parent)
        self.straw(parent, seed, count, moss)
        self.fringe(parent, seed)
        if not self.round:
            self.ridge(parent, seed)


# ---------------------------------------------------------------- walls
def plank(parent, size, loc, color, seed, **kw):
    _planks(parent, size, loc, color, seed, **kw)


def timber(parent, a, b, thick, seed, color=OAK):
    """A hewn beam between two places."""
    a, b = Vector(a), Vector(b)
    o = block((thick, thick, (b - a).length), (a + b) / 2, hue(random.Random(seed), color, 0.8, 1.25), seed, r=0.012, rough=0.006,
              chip=0.012, step=0.06, material=WOOD_MAT, parent=parent)
    o.rotation_euler = (b - a).to_track_quat("Z", "X").to_euler()


class Side:
    """One side of a hut: `at` turns (along it, out of it, up) into a place."""

    def __init__(self, parent, turn, out):
        self.root = empty((0, 0, 0), parent)
        self.root.rotation_euler = (0, 0, turn)
        self.out = -out  # a wall faces its own -Y

    def board(self, size, loc, color, seed, **kw):
        plank(self.root, size, (loc[0], self.out + loc[1], loc[2]), color, seed, **kw)

    def beam(self, a, b, thick, seed, color=OAK):
        timber(self.root, (a[0], self.out + a[1], a[2]), (b[0], self.out + b[1], b[2]), thick, seed, color)

    def window(self, x, z, wide, high, paint, seed, shut=False, box_=False):
        """Dark panes behind a cross of wood, with shutters; no light is on anywhere."""
        y, rng = self.out, random.Random(seed)
        box((wide, 0.03, high), (x, y - 0.012, z), UNLIT, parent=self.root, rough=0.25)
        for dx in (-wide / 2, wide / 2):
            self.board((0.05, 0.07, high + 0.09), (x + dx, -0.03, z), hue(rng, OAK), seed + 1)
        for dz in (-high / 2, high / 2):
            self.board((wide + 0.11, 0.08, 0.05), (x, -0.035, z + dz), hue(rng, OAK), seed + 2)
        self.board((0.022, 0.03, high), (x, -0.035, z), OAK, seed + 3)
        self.board((wide, 0.03, 0.022), (x, -0.035, z + 0.01), OAK, seed + 4)
        for s in (-1, 1):
            w = wide / 2 + 0.02
            for k in range(3):
                if shut:
                    at = (x + s * (w / 2) + (k - 1) * w / 3, -0.075, z)
                else:
                    at = (x + s * (wide / 2 + 0.05 + w / 2) + (k - 1) * w / 3, -0.045, z)
                self.board((w / 3 - 0.004, 0.022, high + 0.03), at, hue(rng, paint, 0.75, 1.25), seed + 10 + k)
            for dz in (-high * 0.3, high * 0.3):
                self.board((w, 0.018, 0.035), (at[0] - w / 3, at[1] - 0.018, z + dz), hue(rng, paint, 0.6, 0.8), seed + 20)
        if box_:
            self.board((wide + 0.10, 0.12, 0.09), (x, -0.10, z - high / 2 - 0.05), hue(rng, OLD_BOARD), seed + 30)
            blades = [(x + rng.uniform(-wide / 2, wide / 2), y - 0.10 + rng.uniform(-0.04, 0.04), rng.uniform(0.05, 0.12), rng.uniform(0.1, 0.7)) for _ in range(90)]
            groups = [f for a, b, h, t in blades for f in blade(a, b, h, 0.02, rng.uniform(0, 6.3), h * 0.5)]
            o = quads(groups, GREENS[1], LEAF)
            o.parent, o.location = self.root, (0, 0, z - high / 2 - 0.01)
            for a, b, h, _ in blades[:14]:
                orb(0.019, (a, b, z - high / 2 + h), rng.choice(((0.80, 0.42, 0.12), (0.85, 0.80, 0.68))), LEAF).parent = self.root

    def door(self, x, wide, high, paint, seed, z=0.0):
        rng = random.Random(seed)
        box((wide, 0.04, high), (x, self.out - 0.006, z + high / 2), HOLLOW, parent=self.root)
        n = 5
        for k in range(n):
            self.board((wide / n - 0.006, 0.035, high - 0.02), (x - wide / 2 + wide * (k + 0.5) / n, -0.035, z + high / 2), hue(rng, paint, 0.75, 1.25), seed + k)
        for dz in (0.24, high - 0.26):
            box((wide * 0.8, 0.012, 0.045), (x - wide * 0.08, self.out - 0.060, z + dz), OLD_IRON, bevel=0.004, parent=self.root, metal=0.4, rough=0.6)
        ring((x + wide * 0.32, self.out - 0.068, z + high * 0.48), 0.032, 0.007, OLD_IRON, parent=self.root)
        for s in (-1, 1):
            self.board((0.09, 0.11, high + 0.02), (x + s * (wide / 2 + 0.045), -0.03, z + high / 2), hue(rng, OAK), seed + 8 + s)
        self.board((wide + 0.24, 0.13, 0.10), (x, -0.04, z + high + 0.04), hue(rng, OAK), seed + 12)
        o = block((wide + 0.20, 0.24, 0.07), (x, self.out - 0.12, 0.03), hue(rng, FOOTING, 1.0, 1.2), seed, r=0.02)
        o.parent = self.root

    def lantern(self, x, z, arm=0.22):
        """A lamp on a bracket. It is out."""
        y = self.out - 0.03
        rod((x, y, z), (x, y - arm, z), 0.013, OLD_IRON, parent=self.root)
        rod((x, y, z - 0.12), (x, y - arm * 0.6, z), 0.010, OLD_IRON, parent=self.root)
        dead_lamp((x, y - arm, z - 0.03), self.root)


def dead_lamp(top, parent, big=1.0):
    """A lantern without its light, hanging from `top`: smoked glass in an iron frame."""
    x, y, z = top
    b = big
    rod((x, y, z + 0.03), (x, y, z - 0.02 * b), 0.005 * b, OLD_IRON, parent=parent, seg=5)
    cone(0.075 * b, 0.014 * b, 0.055 * b, (x, y, z - 0.07 * b), OLD_IRON, seg=6, parent=parent, metal=0.4, rough=0.5)
    cone(0.050 * b, 0.058 * b, 0.115 * b, (x, y, z - 0.185 * b), (0.10, 0.12, 0.13), seg=6, parent=parent, rough=0.2)
    cone(0.066 * b, 0.066 * b, 0.018 * b, (x, y, z - 0.203 * b), OLD_IRON, seg=6, parent=parent, metal=0.4, rough=0.5)
    for i in range(6):
        a = i * math.pi / 3
        c, s = math.cos(a), math.sin(a)
        rod((x + 0.052 * b * c, y + 0.052 * b * s, z - 0.19 * b), (x + 0.061 * b * c, y + 0.061 * b * s, z - 0.07 * b), 0.0055 * b, OLD_IRON, parent=parent, seg=5)


def footing(parent, long, deep, seed, high=0.17):
    """A foot of field stones on the two sides that are seen, whichever way the hut stands."""
    rng = random.Random(seed)
    for (ax, ay, n, turn) in ((1, 0, long, 0), (0, 1, deep, math.pi / 2)):
        for s in (-1, 1):
            at = -n / 2
            while at < n / 2 - 0.02:
                w = min(n / 2 - at, rng.uniform(0.16, 0.30))
                x, y = (at + w / 2, s * deep / 2) if ax else (s * long / 2, at + w / 2)
                o = block((w - 0.012, 0.16, high + rng.uniform(-0.03, 0.03)), (x, y, high / 2), hue(rng, FOOTING, 0.85, 1.2), rng.randrange(9999),
                          r=0.035, rough=0.014, chip=0.02, step=0.045, moss=rng.choice((0.02, 0.10, 0.18)), rot=(0, 0, turn), parent=parent)
                at += w


def gable(parent, roof, long, deep, low, color, seed, boards=None):
    """The wall under the roof at both ends: boards or daub, cut to the slope."""
    rng = random.Random(seed)
    for s in (-1, 1):
        x = s * long / 2
        n = 14
        for k in range(n):
            y0, y1 = -deep / 2 + deep * k / n, -deep / 2 + deep * (k + 1) / n
            y = (y0 + y1) / 2
            top = min(roof.height(x, y0), roof.height(x, y1), roof.height(x, y)) - 0.04
            if top <= low + 0.02:
                continue
            if boards:
                plank(parent, (0.05, deep / n - 0.006, top - low), (x, y, (top + low) / 2), hue(rng, boards, 0.75, 1.25), seed + k)
            else:
                dress(box((0.06, deep / n + 0.002, top - low), (x, y, (top + low) / 2), color, parent=parent), DAUB, color)
        timber(parent, (x + s * 0.03, -deep / 2 - 0.02, low), (x + s * 0.03, deep / 2 + 0.02, low), 0.10, seed + 30)
        timber(parent, (x + s * 0.035, 0, low), (x + s * 0.035, 0, roof.height(x, 0) - 0.08), 0.085, seed + 31)
        for t in (-1, 1):
            y = t * deep * 0.28
            timber(parent, (x + s * 0.035, y, low), (x + s * 0.035, t * 0.03, low + (roof.height(x, y) - low) * 0.85), 0.065, seed + 33 + t)


def core(parent, long, deep, high, color, inset=0.02):
    dress(box((long - inset, deep - inset, high + 0.08), (0, 0, high / 2 + 0.04), color, parent=parent), DAUB, color)


def framed(side, long, z0, z1, seed, posts, braces=()):
    """A timber frame on a side: sill, plate, posts, and braces from (x, z share) to (x, z share)."""
    for z in (z0, z1):
        side.beam((-long / 2 - 0.02, -0.01, z), (long / 2 + 0.02, -0.01, z), 0.10, seed + int(z * 10))
    for k, x in enumerate(posts):
        side.beam((x, -0.01, z0), (x, -0.01, z1), 0.09, seed + 20 + k)
    for k, (x0, a, x1, b) in enumerate(braces):
        side.beam((x0, -0.004, mix(z0, z1, a)), (x1, -0.004, mix(z0, z1, b)), 0.065, seed + 40 + k)


def boarded(side, long, z0, z1, color, seed, skip=()):
    """Upright boards; `skip` are the (from, to) left free for a door."""
    rng = random.Random(seed)
    x = -long / 2
    while x < long / 2 - 0.02:
        w = min(long / 2 - x, rng.uniform(0.10, 0.16))
        if not any(a < x + w / 2 < b for a, b in skip):
            side.board((w - 0.007, 0.045, z1 - z0 - rng.uniform(0, 0.02)), (x + w / 2, -0.012, (z0 + z1) / 2), hue(rng, color, 0.75, 1.3), rng.randrange(9999))
        x += w


def logs(parent, long, deep, z0, z1, seed, color=OLD_BOARD):
    """Round logs, laid crosswise at the corners."""
    rng = random.Random(seed)
    n = max(1, round((z1 - z0) / 0.155))
    r = (z1 - z0) / n / 2
    for k in range(n):
        for along, wide, reach in (("x", deep / 2, long / 2), ("y", long / 2, deep / 2)):
            z = z0 + r * (2 * k + 1) + (r if along == "y" else 0)
            if z > z1:
                continue
            for s in (-1, 1):
                out_ = reach + rng.uniform(0.10, 0.16)
                a, b = ((-out_, s * wide, z), (out_, s * wide, z)) if along == "x" else ((s * wide, -out_, z), (s * wide, out_, z))
                o = rod(a, b, r * 1.04, color, parent=parent, seg=14)
                dress(o, WOOD_MAT, hue(rng, color, 0.75, 1.25), rng.randrange(999))
                o.parent = parent
                for p, q in ((a, b), (b, a)):  # pale cut ends
                    d_ = (Vector(p) - Vector(q)).normalized() * 0.004
                    end = rod(Vector(p), Vector(p) + d_, r * 0.93, PALE_BOARD, parent=parent, seg=14)
                    dress(end, WOOD_MAT, hue(rng, PALE_BOARD, 0.8, 1.1), k)
                    end.parent = parent


def chimney(parent, x, y, z0, z1, seed):
    rng = random.Random(seed)
    n = round((z1 - z0) / 0.13)
    for k in range(n):
        z = z0 + (z1 - z0) * (k + 0.5) / n
        for s in (-1, 1):
            size = (0.16, 0.30, 0.125) if k % 2 else (0.30, 0.16, 0.125)
            at = (x + s * 0.08, y, z) if k % 2 else (x, y + s * 0.08, z)
            block(size, at, hue(rng, FOOTING, 0.8, 1.2), rng.randrange(9999), r=0.028, rough=0.012, chip=0.02, moss=0.08, parent=parent)
    block((0.38, 0.38, 0.06), (x, y, z1 + 0.02), hue(rng, FOOTING, 0.9, 1.0), seed, r=0.02, parent=parent)
    box((0.17, 0.17, 0.02), (x, y, z1 + 0.05), HOLLOW, parent=parent)


# ---------------------------------------------------------------- things by the huts
def log_pile(parent, x, y, turn, seed, wide=5, high=4):
    root = empty((x, y, 0), parent)
    root.rotation_euler = (0, 0, turn)
    rng = random.Random(seed)
    for k in range(high):
        for i in range(wide - k % 2):
            r = rng.uniform(0.042, 0.054)
            at = (-0.05 * wide + 0.104 * (i + 0.5 * (k % 2)) + 0.05, 0, 0.052 + 0.092 * k)
            o = rod((at[0], -0.15 + rng.uniform(-0.02, 0.02), at[2]), (at[0], 0.13, at[2]), r, OLD_BOARD, seg=10)
            dress(o, WOOD_MAT, hue(rng, OAK, 0.9, 1.6), rng.randrange(999)).parent = root
            end = cone(r * 0.9, r * 0.9, 0.006, (at[0], -0.155, at[2]), PALE_BOARD, seg=10, rot=(math.pi / 2, 0, 0))
            dress(end, WOOD_MAT, hue(rng, PALE_BOARD, 0.9, 1.3), k).parent = root


def bench(parent, x, y, turn, long, seed):
    root = empty((x, y, 0), parent)
    root.rotation_euler = (0, 0, turn)
    rng = random.Random(seed)
    for dy in (-0.05, 0.05):
        plank(root, (long, 0.095, 0.04), (0, dy, 0.25), hue(rng, PALE_BOARD, 0.8, 1.1), seed + int(dy * 100))
    for dx in (-long * 0.38, long * 0.38):
        plank(root, (0.06, 0.17, 0.23), (dx, 0, 0.115), hue(rng, OLD_BOARD), seed + int(dx * 10))


def wheel(parent, at, r, turn, seed, tilt=0.0):
    """A cartwheel that leans on something."""
    root = empty(at, parent)
    root.rotation_euler = (tilt, 0, turn)
    ring((0, 0, 0), r, 0.030, OLD_BOARD, parent=root)
    dress(objs[-1], WOOD_MAT, OLD_BOARD, seed).parent = root
    ring((0, 0.0, 0), r + 0.022, 0.013, OLD_IRON, parent=root)
    for k in range(8):
        a = k * math.pi / 4
        o = rod((0, 0, 0), (r * math.cos(a), 0, r * math.sin(a)), 0.017, OLD_BOARD, seg=6)
        dress(o, WOOD_MAT, hue(random.Random(k), OLD_BOARD), k).parent = root
    o = cone(0.055, 0.055, 0.10, (0, 0.05, 0), OAK, seg=12, rot=(math.pi / 2, 0, 0))
    dress(o, WOOD_MAT, OAK).parent = root


def tub(parent, x, y, r, high, color, seed):
    n = 13
    for k in range(n):
        a = 2 * math.pi * k / n
        plank(parent, (2 * math.pi * r / n - 0.004, 0.026, high), (x + r * math.cos(a), y + r * math.sin(a), high / 2), hue(random.Random(seed + k), color),
              seed + k, rot=(0, 0, a + math.pi / 2))
    cone(r - 0.012, r - 0.012, 0.012, (x, y, high * 0.78), (0.05, 0.065, 0.075), parent=parent, rough=0.1)
    for z in (high * 0.22, high * 0.76):
        ring((x, y, z), r + 0.014, 0.008, OLD_IRON, rot=(0, 0, 0), parent=parent)


def yard_grass(parent, long, deep, seed, count=520):
    """Grass at the foot of the walls."""
    rng = random.Random(seed)
    blades = []
    for _ in range(count):
        t = rng.uniform(-0.5, 0.5)
        off = 0.09 + abs(rng.gauss(0, 0.05))
        s = rng.choice((-1, 1))
        x, y = (t * long, s * (deep / 2 + off)) if rng.random() < long / (long + deep) else (s * (long / 2 + off), t * deep)
        blades.append((x, y, rng.uniform(0.05, 0.16), rng.uniform(0.05, 0.75)))
    before = len(objs)
    grass(blades, rng=rng)
    for o in objs[before:]:
        o.parent = parent


# ---------------------------------------------------------------- the huts
def placed(turn):
    """Built with the front to -Y; turned, it looks to +X."""
    ground()
    root = empty()
    root.rotation_euler = (0, 0, math.pi / 2 if turn else 0)
    return root


def sides(root, long, deep):
    """Front, back, and the ends at -x and +x."""
    return (Side(root, 0, deep / 2), Side(root, math.pi, deep / 2), Side(root, -math.pi / 2, long / 2), Side(root, math.pi / 2, long / 2))


def hut_long():
    """The mayor's: long and low, white daub in a dark frame, green shutters."""
    root, long, deep, high = placed(False), 2.90, 1.75, 1.12
    front, _, _, end = sides(root, long, deep)
    core(root, long, deep, high, LIME)
    footing(root, long, deep, 1)
    framed(front, long, 0.20, high, 10, (-1.40, -0.62, -0.02, 0.62, 1.40), ((-1.36, 0.0, -1.05, 0.95), (1.36, 0.0, 1.05, 0.95)))
    front.door(-0.32, 0.50, 0.96, GREEN_PAINT, 50)
    front.window(-1.02, 0.70, 0.34, 0.36, GREEN_PAINT, 60)
    front.window(0.32, 0.70, 0.30, 0.36, GREEN_PAINT, 70, box_=True)
    front.window(1.01, 0.70, 0.30, 0.36, GREEN_PAINT, 80, box_=True)
    front.lantern(-0.72, 1.0)
    framed(end, deep, 0.20, high, 90, (-0.82, 0.82), ((-0.78, 0.0, -0.45, 0.95), (0.78, 0.0, 0.45, 0.95)))
    end.window(0.0, 0.70, 0.32, 0.36, GREEN_PAINT, 95)
    roof = Roof(long, deep, high + 0.03, 2.12, hip=1.15)
    gable(root, roof, long, deep, high, LIME, 120)
    roof.lay(root, 3, 15000, 0.05)
    chimney(root, 0.75, 0.35, 1.45, 2.42, 5)
    bench(root, 0.68, -deep / 2 - 0.20, 0, 0.62, 7)
    yard_grass(root, long, deep, 8)


def hut_inn():
    """The inn: two floors, the upper one wider, a sign with a soup bowl."""
    root, long, deep, high = placed(False), 2.40, 1.80, 1.02
    front, _, _, end = sides(root, long, deep)
    core(root, long, deep, high, OCHRE)
    footing(root, long, deep, 11)
    boarded(front, long, 0.17, high, OLD_BOARD, 12, ((-0.30, 0.30),))
    boarded(end, deep, 0.17, high, OLD_BOARD, 13)
    front.door(0.0, 0.54, 0.90, RUST, 14)
    front.window(-0.74, 0.60, 0.36, 0.34, RUST, 15)
    front.window(0.74, 0.60, 0.36, 0.34, RUST, 16)
    end.window(0.0, 0.60, 0.36, 0.34, RUST, 17)
    # The upper floor sticks out on the ends of its beams.
    up, wide, far = 1.78, long + 0.22, deep + 0.22
    dress(box((wide - 0.02, far - 0.02, up - high), (0, 0, (up + high) / 2), LIME, parent=root), DAUB, LIME)
    upper, _, _, upper_end = sides(root, wide, far)
    for k in range(9):
        front.beam((-1.14 + 0.285 * k, 0.05, high - 0.02), (-1.14 + 0.285 * k, -0.16, high - 0.02), 0.085, 300 + k)
        if k < 7:
            end.beam((-0.84 + 0.28 * k, 0.05, high - 0.02), (-0.84 + 0.28 * k, -0.16, high - 0.02), 0.085, 320 + k)
    framed(upper, wide, high + 0.06, up, 18, (-1.27, -0.45, 0.45, 1.27), ((-1.23, 0, -0.95, 0.95), (1.23, 0, 0.95, 0.95), (-0.41, 0.95, -0.24, 0.05), (0.41, 0.95, 0.24, 0.05)))
    framed(upper_end, far, high + 0.06, up, 19, (-0.96, 0.96), ((-0.92, 0, -0.60, 0.95), (0.92, 0, 0.60, 0.95)))
    upper.window(-0.0, 1.43, 0.34, 0.34, RUST, 20, box_=True)
    upper.window(-0.80, 1.43, 0.24, 0.30, RUST, 21)
    upper.window(0.80, 1.43, 0.24, 0.30, RUST, 22)
    upper_end.window(0.0, 1.43, 0.34, 0.34, RUST, 23)
    roof = Roof(wide, far, up + 0.03, 2.76, hip=0.92, over=0.20)
    gable(root, roof, wide, far, up, LIME, 24)
    roof.lay(root, 25, 15000, 0.0)
    chimney(root, -0.62, 0.30, 2.0, 3.02, 26)
    # The sign, on an arm at the corner to the viewer.
    y = -deep / 2 - 0.11
    rod((1.12, y, 1.10), (1.12, y - 0.44, 1.10), 0.016, OLD_IRON, parent=root)
    rod((1.12, y, 0.92), (1.12, y - 0.26, 1.10), 0.011, OLD_IRON, parent=root)
    board = empty((1.12, y - 0.27, 0.90), root)
    plank(board, (0.035, 0.32, 0.26), (0, 0, 0), PALE_BOARD, 27)
    for dy in (-0.11, 0.11):
        rod((0, dy, 0.13), (0, dy, 0.20), 0.006, OLD_IRON, parent=board, seg=5)
    for s in (-1, 1):
        ball(0.075, (s * 0.018, 0, -0.01), WAX, scale=(0.25, 1.15, 0.75), parent=board)
        box((0.012, 0.19, 0.035), (s * 0.026, 0, 0.025), RUST, bevel=0.004, parent=board)
        for i in (-1, 0, 1):
            rod((s * 0.024, i * 0.045, 0.05), (s * 0.024, i * 0.045 + 0.012, 0.095), 0.006, WAX, parent=board, seg=5)
    front.lantern(-0.36, 0.92, 0.18)
    tub(root, -1.0, -deep / 2 - 0.20, 0.13, 0.26, OLD_BOARD, 28)
    yard_grass(root, long, deep, 29)


def hut_gable():
    """The gardener's, turned to the east: its gable looks at the yard, over a wall of logs."""
    root, long, deep, high = placed(True), 1.95, 2.10, 1.08
    # The ridge runs away from the yard, so the roof is laid on a frame turned once more.
    front, _, end, _ = sides(root, long, deep)
    core(root, long, deep, high, OLD_BOARD, 0.10)
    footing(root, long, deep, 31, 0.13)
    logs(root, long, deep, 0.12, high, 32)
    turned_ = empty((0, 0, 0), root)
    turned_.rotation_euler = (0, 0, math.pi / 2)
    roof = Roof(deep, long, high + 0.03, 2.22, over=0.21, sag=0.06)
    gable(turned_, roof, deep, long, high, LIME, 33, boards=PALE_BOARD)
    roof.lay(turned_, 34, 14000, 0.22)
    # Door and windows sit in frames before the logs.
    front, end = Side(root, 0, deep / 2 + 0.075), Side(root, -math.pi / 2, long / 2 + 0.075)
    front.door(-0.22, 0.50, 0.94, BLUE_PAINT, 35)
    front.window(0.46, 0.66, 0.30, 0.32, BLUE_PAINT, 36, box_=True)
    box((0.26, 0.02, 0.26), (0.0, -deep / 2 - 0.028, 1.46), UNLIT, parent=root, rough=0.25)
    for s in (-1, 1):
        front.board((0.045, 0.05, 0.32), (s * 0.13, -0.05, 1.46), OAK, 37)
        front.board((0.31, 0.05, 0.045), (0, -0.05, 1.46 + s * 0.14), OAK, 38)
    end.window(0.1, 0.66, 0.30, 0.32, BLUE_PAINT, 39)
    front.lantern(0.14, 1.02, 0.18)
    # A climbing plant round the corner that is seen.
    rng = random.Random(40)
    lumps = [(-long / 2 - 0.04 + rng.uniform(-0.03, 0.10), -deep / 2 - 0.04 + rng.uniform(-0.04, 0.12), 0.06 + 0.13 * k, rng.uniform(0.09, 0.14)) for k in range(8)]
    before = len(objs)
    foliage(lumps, CANOPY, 41, 1100, 0.04)
    for o in objs[before:]:
        o.parent = root
    yard_grass(root, long, deep, 42)


def hut_round():
    """The ice cutter's: round, of wattle and daub under a tall cone of thatch."""
    root, r, high = placed(False), 0.98, 1.14
    o = cone(r - 0.02, r - 0.05, high, (0, 0, 0.02), OCHRE, seg=48, parent=root)
    dress(o, DAUB, OCHRE)
    rng = random.Random(51)
    n = 30
    for k in range(n):
        a = 2 * math.pi * k / n
        o = block((0.21, 0.15, 0.19 + rng.uniform(-0.03, 0.03)), ((r - 0.02) * math.cos(a), (r - 0.02) * math.sin(a), 0.09), hue(rng, FOOTING, 0.85, 1.2),
                  rng.randrange(9999), r=0.035, rough=0.014, chip=0.02, moss=rng.choice((0.02, 0.15)), rot=(0, 0, a + math.pi / 2), parent=root)
    for k in range(12):
        a = 2 * math.pi * (k + 0.5) / 12 + math.radians(-45)
        c, s = math.cos(a), math.sin(a)
        timber(root, ((r - 0.005) * c, (r - 0.005) * s, 0.10), ((r - 0.035) * c, (r - 0.035) * s, high + 0.05), 0.075, 52 + k)
    for a, b in ((0.42, 0.012), (0.80, 0.010)):
        ring((0, 0, a), r - 0.005, 0.022, OAK, rot=(0, 0, 0), parent=root)
        dress(objs[-1], WOOD_MAT, OAK).parent = root
    # The door looks at the viewer.
    face_ = Side(root, math.radians(45), r - 0.03)
    face_.door(0, 0.50, 0.92, OLD_BOARD, 60)
    for turn, seed in ((-12, 70), (102, 80)):
        Side(root, math.radians(turn), r - 0.045).window(0, 0.66, 0.26, 0.28, OLD_BOARD, seed)
    roof = Roof(2 * r, 2 * r, high + 0.06, 2.45, over=0.20, round_=True)
    roof.lay(root, 53, 15000, 0.10)
    o = cone(0.17, 0.05, 0.20, (0, 0, 2.34), THATCH[2], seg=20, parent=root)
    dress(o, STRAW, THATCH[1])
    ring((0, 0, 2.37), 0.155, 0.016, OAK, rot=(0, 0, 0), parent=root)
    # A sledge stands on end by the door: it has not been needed for a while.
    sledge = empty((0.97, -0.42, 0), root)
    sledge.rotation_euler = (0.0, -0.20, math.radians(-22))
    for y in (-0.15, 0.15):
        timber(sledge, (0.06, y, 0), (0.06, y, 0.85), 0.045, 54, RUST)
        rod((0.06, y, 0.85), (0.15, y, 0.97), 0.022, RUST, parent=sledge)
    for k in range(5):
        plank(sledge, (0.03, 0.38, 0.09), (0.03, 0, 0.14 + 0.15 * k), hue(rng, PALE_BOARD), 55 + k)
    root_ = empty((0, 0, 0), root)
    yard_grass(root_, 1.5, 1.5, 56, 300)


def hut_lamps():
    """The lamp maker's, turned to the east, with an open front: rows of lamps, none of them lit."""
    root, long, deep, high = placed(True), 2.55, 1.70, 1.20
    front, _, end, _ = sides(root, long, deep)
    split = -0.20  # closed to the left of it, open to the right
    dress(box((long / 2 + split, deep - 0.02, high), ((-long / 2 + split) / 2, 0, high / 2), LIME, parent=root), DAUB, LIME)
    box((long - 0.02, 0.05, high), (0, deep / 2 - 0.03, high / 2), HOLLOW, parent=root)
    box((0.05, deep - 0.02, high), (long / 2 - 0.03, 0, high / 2), HOLLOW, parent=root)
    box((long - 0.02, deep - 0.02, 0.03), (0, 0, 0.02), (0.07, 0.05, 0.035), parent=root)
    footing(root, long, deep, 91, 0.13)
    closed = long / 2 + split
    for z in (0.17, high):
        front.beam((-long / 2, -0.01, z), (split if z < 1 else long / 2, -0.01, z), 0.10, 92)
    for k, x in enumerate((-long / 2 + 0.03, split, long / 2 - 0.05)):
        front.beam((x, -0.01, 0.0), (x, -0.01, high), 0.10, 94 + k)
    front.beam((-long / 2 + 0.08, 0, 0.2), (-long / 2 + 0.42, 0, high), 0.065, 98)
    front.window(-long / 2 + closed * 0.55, 0.68, 0.34, 0.36, BLUE_PAINT, 99, shut=True)
    framed(end, deep, 0.17, high, 101, (-0.80, 0.0, 0.80), ((-0.76, 0, -0.10, 0.95), (0.76, 0, 0.10, 0.95)))
    # The workbench across the open part, and what is on it.
    middle, wide = (split + long / 2) / 2, long / 2 - split - 0.12
    front.board((wide, 0.34, 0.06), (middle, 0.02, 0.52), PALE_BOARD, 102)
    for k in range(9):
        front.board((wide / 9 - 0.006, 0.04, 0.48), (split + 0.07 + wide * (k + 0.5) / 9, 0.0, 0.25), hue(random.Random(k), OLD_BOARD, 0.75, 1.25), 103 + k)
    for x in (-0.38, 0.30):
        dead_lamp((middle + x, -deep / 2 + 0.04, 0.755), root, 1.0)
    for k in range(5):
        x = split + 0.16 + k * (wide - 0.16) / 4
        drop = 0.16 + 0.07 * (k % 2)
        rod((x, -deep / 2 - 0.16, high + 0.02), (x, -deep / 2 - 0.16, high - drop), 0.006, OLD_IRON, parent=root, seg=5)
        dead_lamp((x, -deep / 2 - 0.16, high - drop - 0.02), root, 0.95)
    roof = Roof(long, deep, high + 0.03, 2.14, hip=1.02, over=0.20)
    gable(root, roof, long, deep, high, LIME, 110)
    roof.lay(root, 111, 15000, 0.08)
    # The long ladder of the lamplighter.
    ladder = empty((-0.86, -deep / 2 - 0.34, 0), root)
    ladder.rotation_euler = (-0.17, 0, 0)
    for x in (-0.11, 0.11):
        timber(ladder, (x, 0, 0), (x, 0, 1.46), 0.036, 112, PALE_BOARD)
    for k in range(7):
        rod((-0.11, 0, 0.15 + 0.20 * k), (0.11, 0, 0.15 + 0.20 * k), 0.014, PALE_BOARD, parent=ladder)
    yard_grass(root, long, deep, 113)


def hut_back(turn):
    """What is seen of the huts on the near sides: their backs, plain, with firewood and washing."""
    seed = 200 if turn else 130
    root, long, deep, high = placed(turn), 2.50, 1.70, 1.08
    front, _, left, right = sides(root, long, deep)
    end = left if turn else right
    color = OCHRE if turn else LIME
    core(root, long, deep, high, color)
    footing(root, long, deep, seed)
    if turn:
        boarded(front, long, 0.17, high, OLD_BOARD, seed + 1)
        framed(front, long, 0.19, high, seed + 2, (-1.2, 1.2))
    else:
        framed(front, long, 0.20, high, seed + 1, (-1.2, -0.4, 0.4, 1.2), ((-1.16, 0, -0.80, 0.95), (1.16, 0, 0.80, 0.95)))
    framed(end, deep, 0.20, high, seed + 3, (-0.8, 0.8), ((-0.76, 0, -0.42, 0.95), (0.76, 0, 0.42, 0.95)))
    front.window(0.0 if not turn else 0.45, 0.70, 0.28, 0.28, OLD_BOARD, seed + 4, shut=turn)
    end.window(0.0, 0.70, 0.28, 0.28, OLD_BOARD, seed + 5)
    roof = Roof(long, deep, high + 0.03, 2.0 if turn else 2.12, hip=0.98 if turn else None, over=0.20)
    gable(root, roof, long, deep, high, color, seed + 6)
    roof.lay(root, seed + 7, 14500, 0.18 if turn else 0.10)
    y = -deep / 2 - 0.20
    if turn:
        log_pile(root, -0.55, y, 0, seed + 8, 7, 5)
        tub(root, 1.0, y - 0.02, 0.14, 0.30, OLD_BOARD, seed + 9)
    else:
        wheel(root, (0.80, y + 0.05, 0.31), 0.27, 0, seed + 10, 0.20)
        log_pile(root, -0.80, y, 0, seed + 11, 5, 3)
        chimney(root, -0.70, 0.30, 1.45, 2.40, seed + 12)
    yard_grass(root, long, deep, seed + 13)


# ---------------------------------------------------------------- the yard's own things
STAGE_HALF, STAGE_HIGH = 1.0, 0.15


def stage_():
    """A low stage of planks, 4 cells each way, to walk on: nothing stands up on it."""
    ground()
    rng = random.Random(150)
    n = 11
    for k in range(n):
        x = -STAGE_HALF + 2 * STAGE_HALF * (k + 0.5) / n
        plank(None, (2 * STAGE_HALF / n - 0.010, 2 * STAGE_HALF + rng.uniform(-0.02, 0.02), 0.045), (x, 0, STAGE_HIGH - 0.0225), hue(rng, PALE_BOARD, 0.8, 1.2), 151 + k)
    box((2 * STAGE_HALF - 0.10, 2 * STAGE_HALF - 0.10, STAGE_HIGH - 0.05), (0, 0, (STAGE_HIGH - 0.05) / 2), HOLLOW)
    for along in "xy":
        for s in (-1, 1):
            size = (2 * STAGE_HALF, 0.05, 0.09) if along == "x" else (0.05, 2 * STAGE_HALF, 0.09)
            at = (0, s * (STAGE_HALF - 0.03), 0.055) if along == "x" else (s * (STAGE_HALF - 0.03), 0, 0.055)
            plank(None, size, at, hue(rng, OLD_BOARD), 170 + s)
    for x in (-1, 1):
        for y in (-1, 1):
            block((0.13, 0.13, STAGE_HIGH + 0.03), (x * (STAGE_HALF - 0.03), y * (STAGE_HALF - 0.03), (STAGE_HIGH + 0.03) / 2), OAK, 180 + x + 2 * y, material=WOOD_MAT)
    # A worn round rug in the middle, where whoever speaks stands.
    for r, color, z in ((0.62, (0.30, 0.10, 0.07), 0.004), (0.55, (0.48, 0.36, 0.17), 0.007), (0.50, (0.22, 0.085, 0.07), 0.010), (0.24, (0.48, 0.36, 0.17), 0.013), (0.19, (0.10, 0.17, 0.22), 0.016)):
        dress(cone(r, r, 0.004, (0, 0, STAGE_HIGH + z - 0.004), color, seg=64), CLOTHS, color)
    # Two steps, on the sides from which people come.
    plank(None, (0.62, 0.20, 0.07), (0, -STAGE_HALF - 0.11, 0.035), hue(rng, OLD_BOARD), 190)
    plank(None, (0.20, 0.62, 0.07), (STAGE_HALF + 0.11, 0, 0.035), hue(rng, OLD_BOARD), 191)


def lamp_post():
    """One of the town's lamps, out. Stands on one cell."""
    ground()
    rng = random.Random(160)
    block((0.30, 0.30, 0.13), (0, 0, 0.065), hue(rng, FOOTING), 161, r=0.03, moss=0.1)
    timber(None, (0, 0, 0.10), (0, 0, 1.62), 0.085, 162)
    arm = Vector((SQ2 / 2, -SQ2 / 2, 0))  # to the viewer's right
    arm = Vector((SQ2 / 2, SQ2 / 2, 0))
    for s in (1, -1):
        rod((0, 0, 1.52), Vector((0, 0, 1.52)) + arm * 0.27 * s, 0.018, OLD_IRON)
        rod((0, 0, 1.34), Vector((0, 0, 1.52)) + arm * 0.17 * s, 0.012, OLD_IRON)
        dead_lamp(Vector((0, 0, 1.49)) + arm * 0.25 * s, None, 1.35)
    cone(0.06, 0.02, 0.07, (0, 0, 1.62), OLD_IRON, seg=8)
    grass([(math.cos(a) * r, math.sin(a) * r, rng.uniform(0.04, 0.12), rng.uniform(0.1, 0.7)) for a, r in
           ((rng.uniform(0, 6.3), rng.uniform(0.17, 0.26)) for _ in range(70))], rng=rng)


def well():
    """The village well under a little roof of its own: 2 cells each way."""
    ground()
    rng = random.Random(165)
    for j in range(3):
        for k in range(12):
            a = 2 * math.pi * (k + 0.5 * (j % 2)) / 12
            block((0.215, 0.15, 0.155), (0.37 * math.cos(a), 0.37 * math.sin(a), 0.08 + 0.15 * j), hue(rng, FOOTING, 0.85, 1.25), rng.randrange(9999),
                  r=0.03, rough=0.012, chip=0.02, moss=0.12 if j == 0 else 0.03, rot=(0, 0, a + math.pi / 2))
    cone(0.31, 0.31, 0.02, (0, 0, 0.30), (0.03, 0.045, 0.055), seg=30, rough=0.1)
    for s in (-1, 1):
        timber(None, (s * 0.40, 0, 0.0), (s * 0.40, 0, 1.18), 0.075, 166 + s)
    o = rod((-0.40, 0, 0.88), (0.40, 0, 0.88), 0.045, OLD_BOARD, seg=12)
    dress(o, WOOD_MAT, OLD_BOARD)
    for k in range(6):
        ring((-0.10 + 0.036 * k, 0, 0.88), 0.052, 0.012, PALE_BOARD, rot=(0, math.pi / 2, 0))
    rod((0.0, -0.05, 0.88), (0.0, -0.05, 0.62), 0.008, PALE_BOARD, seg=5)
    pail = empty((0.0, -0.05, 0.43))
    tub(pail, 0, 0, 0.085, 0.17, OLD_BOARD, 167)
    roof = Roof(0.86, 0.50, 1.10, 1.50, over=0.10, sag=0.01)
    roof.shell(None, 0.07)
    roof.straw(None, 168, 4200)
    roof.fringe(None, 169)
    yard_grass(None, 0.62, 0.62, 170, 160)


def barrow():
    """Mrs. Tallow's barrow of candles: 2 cells along x, 1 along y. The wheel is at the right."""
    ground()
    rng = random.Random(175)
    for y in (-0.19, 0.19):
        timber(None, (-0.52, y * 1.25, 0.36), (0.34, y * 0.55, 0.25), 0.045, 176)
        timber(None, (-0.18, y, 0.30), (-0.18, y, 0.0), 0.045, 177)
    for k in range(5):
        plank(None, (0.60, 0.085, 0.03), (0.0, -0.18 + 0.09 * k, 0.33), hue(rng, OLD_BOARD, 0.8, 1.2), 178 + k)
    for s in (-1, 1):
        plank(None, (0.62, 0.03, 0.15), (0.0, s * 0.235, 0.41), hue(rng, GREEN_PAINT, 0.9, 1.3), 185 + s)
        plank(None, (0.03, 0.46, 0.15), (s * 0.31, 0, 0.41), hue(rng, GREEN_PAINT, 0.9, 1.3), 187 + s)
    wheel(None, (0.42, 0.0, 0.17), 0.13, 0, 188)
    for k in range(34):  # candles, thick and thin
        x, y = rng.uniform(-0.25, 0.25), rng.uniform(-0.18, 0.18)
        r, h = rng.uniform(0.018, 0.034), rng.uniform(0.12, 0.27) + 0.10 * (y > 0)
        o = cone(r, r * 0.94, h, (x, y, 0.35), WAX, seg=12)
        dress(o, CLOTHS, hue(rng, rng.choice((WAX, WAX, (0.70, 0.52, 0.28), (0.62, 0.42, 0.34))), 0.85, 1.1), k)
        rod((x, y, 0.35 + h), (x + 0.004, y, 0.375 + h), 0.004, SOOT, seg=4)
    # And her soup, in a pot at the end.
    cone(0.085, 0.10, 0.12, (-0.20, -0.10, 0.48), SOOT, seg=20, metal=0.3, rough=0.5)
    cone(0.088, 0.088, 0.01, (-0.20, -0.10, 0.592), (0.42, 0.20, 0.06), seg=20)


def fence(along):
    """A piece of wattle fence, two cells long, between the huts."""
    root = placed(along == "y")
    rng = random.Random(190)
    for k in range(5):
        x = -0.44 + 0.22 * k
        o = rod((x, 0, 0), (x + rng.uniform(-0.01, 0.01), 0, 0.56 + rng.uniform(-0.04, 0.06)), 0.020, OAK, seg=8)
        dress(o, WOOD_MAT, hue(rng, OAK, 1.0, 1.5), k).parent = root
    for j in range(9):
        z = 0.07 + 0.050 * j
        points = [Vector((-0.5 + i / 20, 0.026 * math.sin(math.pi * (i / 20 - 0.06) / 0.22 + math.pi * j), z + rng.uniform(-0.004, 0.004))) for i in range(21)]
        color = hue(rng, OLD_BOARD, 0.8, 1.4)
        for a, b in zip(points, points[1:]):
            dress(rod(a, b, 0.017, color, seg=6), WOOD_MAT, color, j).parent = root
    yard_grass(root, 0.95, 0.02, 191, 130)


def washing():
    """A line with washing between two posts: 4 cells along x, 1 along y."""
    ground()
    rng = random.Random(195)
    for x in (-0.95, 0.95):
        timber(None, (x, 0, 0), (x, 0, 1.12), 0.06, 196)
        rod((x, -0.14, 1.05), (x, 0.14, 1.05), 0.018, OAK)
    line = lambda x: 1.06 - 0.10 * (1 - (x / 0.95) ** 2)
    for k in range(16):
        a, b = -0.95 + 1.9 * k / 16, -0.95 + 1.9 * (k + 1) / 16
        rod((a, 0, line(a)), (b, 0, line(b)), 0.006, PALE_BOARD, seg=5)
    for k, (x, wide, long, color) in enumerate(((-0.62, 0.36, 0.56, (0.62, 0.58, 0.50)), (-0.20, 0.26, 0.34, (0.10, 0.17, 0.26)), (0.17, 0.30, 0.44, (0.50, 0.36, 0.16)), (0.60, 0.40, 0.62, (0.60, 0.56, 0.50)))):
        bm = bmesh.new()
        n, m = 12, 12
        rows = [[bm.verts.new((x - wide / 2 + wide * i / n, 0.05 * (j / m) * math.sin(i * 1.3 + k + j * 0.12) - 0.03 * j / m, line(x - wide / 2 + wide * i / n) - long * j / m))
                 for i in range(n + 1)] for j in range(m + 1)]
        for j in range(m):
            for i in range(n):
                bm.faces.new((rows[j][i], rows[j][i + 1], rows[j + 1][i + 1], rows[j + 1][i]))
        o = _finish(bm, "cloth", CLOTHS, (0, 0, 0), (0, 0, 0), None, True)
        o.modifiers.new("t", "SOLIDIFY").thickness = 0.012
        dress(o, CLOTHS, color, k)


VILLAGE = [("hutLong", hut_long), ("hutInn", hut_inn), ("hutGable", hut_gable), ("hutRound", hut_round), ("hutLamps", hut_lamps),
           ("hutBackx", lambda: hut_back(False)), ("hutBacky", lambda: hut_back(True)), ("stage", stage_), ("lampPost", lamp_post),
           ("well", well), ("barrow", barrow), ("fencex", lambda: fence("x")), ("fencey", lambda: fence("y")), ("washing", washing)]


def large(times):
    """The camera for a canvas this many times the usual one, the ground point at the same share."""
    cam_data.ortho_scale = 2 * SQ2 * times
    cam.location = Vector((0, 0, AIM_Z * times)) + Vector(VIEW) * 20
    scene.render.resolution_x = scene.render.resolution_y = 2 * W * times


def render_entry(entry, out, only):
    if entry["id"] != "village":
        include("villagers.py")
        render_people(entry, out, only)
        return
    large(entry["canvas"])
    try:
        def whole(build):
            build()
            above_ground()
        pictures([(name, lambda build=build: whole(build)) for name, build in VILLAGE], out, only, 96)
    finally:
        large(1)
