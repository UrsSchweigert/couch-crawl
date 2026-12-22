"""Composes the Blender-rendered sprites into one mock scene per look, the way the game
client would (painter's order on a 2:1 grid), and simulates normal-map lighting in numpy."""
import os, json, math
import numpy as np
from PIL import Image, ImageDraw, ImageFont, ImageEnhance

HERE = os.path.dirname(os.path.abspath(__file__))
MAP = """
##########
#....#....#
#.f..#..bc#
#.......b.#
#..s...f..#
##...1....#
#...3...S.#
#.t...2.##
#f...S..4.#
#..c......#
""".strip("\n").split("\n")
PROPS = {"b": "barrel", "c": "crate", "t": "chest", "f": "brazier", "s": "slime0", "S": "slime1",
         "1": "hero_blue_walk_0_1", "2": "hero_yellow_walk_2_0", "3": "hero_red_walk_7_1",
         "4": "hero_purple_walk_5_3"}
RING = {"1": (60, 130, 255), "2": (255, 200, 40), "3": (240, 60, 50), "4": (170, 90, 240)}
CENTER = (4.7, 4.9)
SQ2 = math.sqrt(2)


class Scene:
    def __init__(self, W, aliased):
        self.W, self.aliased = W, aliased
        self.meta = json.load(open(f"{HERE}/out/{W}/meta.json"))
        s = W / 96
        self.w, self.h = round(960 * s), round(540 * s)
        self.cache = {}

    def spr(self, name, p):
        k = (name, p)
        if k not in self.cache:
            a = np.asarray(Image.open(f"{HERE}/out/{self.W}/{name}_{p}.png").convert("RGBA")).astype(np.float32) / 255
            self.cache[k] = a
        return self.cache[k]

    def pos(self, x, y):
        W = self.W
        return ((x - y) * W / 2 + self.w / 2 - (CENTER[0] - CENTER[1]) * W / 2,
                (x + y) * W / 4 + self.h / 2 - (CENTER[0] + CENTER[1]) * W / 4)

    def cells(self):
        for y, row in enumerate(MAP):
            for x, ch in enumerate(row):
                yield x, y, ch

    def blit(self, bufs, vals, alpha, sx, sy):
        """Alpha-over each values array (canvas-sized sprite) into its buffer at anchor sx, sy."""
        ax, ay = self.meta["anchor"]
        x0, y0 = round(sx) - ax, round(sy) - ay
        c = self.meta["canvas"]
        u0, v0 = max(0, -x0), max(0, -y0)
        u1, v1 = min(c, self.w - x0), min(c, self.h - y0)
        if u1 <= u0 or v1 <= v0:
            return
        a = alpha[v0:v1, u0:u1]
        if self.aliased:
            a = (a > 0.5).astype(np.float32)
        for buf, val in zip(bufs, vals):
            dst = buf[y0 + v0:y0 + v1, x0 + u0:x0 + u1]
            src = val[v0:v1, u0:u1] if isinstance(val, np.ndarray) and val.ndim >= 2 else val
            aa = a[..., None] if dst.ndim == 3 else a
            dst[:] = dst * (1 - aa) + src * aa

    def ellipse(self, sx, sy, rx, ry, soft):
        yy, xx = np.mgrid[0:self.h, 0:self.w]
        d = np.sqrt(((xx - sx) / rx) ** 2 + ((yy - sy) / ry) ** 2)
        return np.clip((1 - d) / soft, 0, 1) if soft else (d < 1).astype(np.float32)

    def outline(self, rgba):
        a = rgba[..., 3] > 0.5
        n = np.zeros_like(a)
        n[1:] |= a[:-1]; n[:-1] |= a[1:]; n[:, 1:] |= a[:, :-1]; n[:, :-1] |= a[:, 1:]
        edge = n & ~a
        out = rgba.copy()
        out[edge] = (0.07, 0.05, 0.10, 1)
        return out

    def build(self, color_pass, outline=False, sun_shadows=False, blob=0.4):
        W = self.W
        col = np.zeros((self.h, self.w, 3), np.float32) + np.array([0.035, 0.03, 0.055], np.float32)
        nor = np.zeros((self.h, self.w, 3), np.float32) + np.array([0.5, 0.5, 1.0], np.float32)
        yy = np.mgrid[0:self.h, 0:self.w][0].astype(np.float32)
        gy = yy.copy()                        # ground y of the surface each pixel belongs to
        unlit = np.ones((self.h, self.w), np.float32)
        shade = np.zeros((self.h, self.w), np.float32)
        ups, lights = [], []
        for x, y, ch in self.cells():
            sx, sy = self.pos(x, y)
            if ch == "#":
                ups.append((x + y, 0, f"wall{(x + y) % 2}", sx, sy, ch))
                continue
            if ch == " ":
                continue
            name = f"floor{(x * 7 + y * 13) % 4}"
            c = self.spr(name, color_pass)
            self.blit([col, nor, unlit], [c[..., :3], self.spr(name, "n")[..., :3], 0.0], c[..., 3], sx, sy)
            if ch in PROPS:
                ups.append((x + y, 1, PROPS[ch], sx, sy, ch))
        # rings, shadows
        for _, _, name, sx, sy, ch in ups:
            if ch in RING:
                ring = self.ellipse(sx, sy, W * 0.36, W * 0.18, 0) - self.ellipse(sx, sy, W * 0.36 - max(1, W / 24), W * 0.18 - max(1, W / 24) / 2, 0)
                rc = np.array(RING[ch], np.float32) / 255
                m = ring[..., None] > 0
                col[:] = np.where(m, rc, col)
                unlit[:] = np.where(ring > 0, 0.85, unlit)
            if sun_shadows:
                s = self.spr(name, "s")
                self.blit([col], [0.0], s[..., 3] * 0.55, sx, sy)
            elif ch != "#" and blob:
                r = 0.30 if ch in RING else 0.34
                shade[:] = np.maximum(shade, self.ellipse(sx, sy, W * r, W * r / 2, 0 if self.aliased else 0.6) * blob)
        ups.sort(key=lambda u: (u[0], u[1]))
        for _, _, name, sx, sy, ch in ups:
            c = self.spr(name, color_pass)
            if outline and ch != "#":
                c = self.outline(c)
            n = self.spr(name, "n")
            em = 0.4 if ch in RING or ch in "sS" else 0.0   # characters stay partly unlit for readability
            if name == "brazier":
                em = ((c[..., 0] > 0.8) & (c[..., 2] < 0.6)).astype(np.float32)
                lights.append((sx, sy, 0.95, (1.0, 0.60, 0.28), 2.4, 4.2))
            if ch == "1":
                lights.append((sx, sy, 1.3, (0.75, 0.85, 1.0), 1.0, 3.0))
            if ch == "t":
                lights.append((sx, sy, 0.6, (1.0, 0.85, 0.4), 0.7, 1.6))
            self.blit([col, nor, unlit, shade, gy], [c[..., :3], n[..., :3], em, 0.0, float(round(sy))], c[..., 3], sx, sy)
        return col, nor, gy, unlit, shade, lights

    def light(self, col, nor, gy, unlit, shade, lights, ambient):
        W = self.W
        yy, xx = np.mgrid[0:self.h, 0:self.w].astype(np.float32)
        N = nor * 2 - 1
        N /= np.linalg.norm(N, axis=2, keepdims=True) + 1e-6
        u, v = xx / (W / SQ2), -gy / (W / (2 * SQ2))
        hgt = np.maximum(0, gy - yy) / (0.866 * W / SQ2)
        acc = np.zeros_like(col) + np.array(ambient, np.float32)
        for sx, sy, lz, c, inten, rad in lights:
            L = np.stack([sx / (W / SQ2) - u, -sy / (W / (2 * SQ2)) - v, lz - hgt], axis=2)
            dist = np.linalg.norm(L, axis=2)
            ndl = np.clip((N * L).sum(axis=2) / (dist + 1e-6), 0, 1)
            att = np.clip(1 - dist / rad, 0, 1) ** 2
            acc += (ndl * att * inten)[..., None] * np.array(c, np.float32)
        lit = col * acc * (1 - shade[..., None])
        out = lit * (1 - unlit[..., None]) + col * unlit[..., None]
        # glow halos around flames (additive, like a PointLight / bloom in the engine)
        for sx, sy, lz, c, inten, rad in lights:
            if inten > 2:
                fy = sy - 0.62 * 0.866 * W / SQ2
                d = np.sqrt((xx - sx) ** 2 + (yy - fy) ** 2) / (W * 0.9)
                out += (np.clip(1 - d, 0, 1) ** 2 * 0.35)[..., None] * np.array(c, np.float32)
        return np.clip(out, 0, 1)


def to_img(a):
    return Image.fromarray((np.clip(a, 0, 1) * 255 + 0.5).astype(np.uint8))


def vignette(img, k):
    a = np.asarray(img).astype(np.float32) / 255
    h, w = a.shape[:2]
    yy, xx = np.mgrid[0:h, 0:w]
    d = np.sqrt(((xx - w / 2) / (w / 2)) ** 2 + ((yy - h / 2) / (h / 2)) ** 2)
    return to_img(a * (1 - k * np.clip(d - 0.55, 0, 1) ** 1.5)[..., None])


def caption(img, text):
    d = ImageDraw.Draw(img)
    try:
        f = ImageFont.truetype("/System/Library/Fonts/Helvetica.ttc", 15)
    except Exception:
        f = ImageFont.load_default()
    d.rectangle([0, img.height - 26, img.width, img.height], fill=(0, 0, 0))
    d.text((8, img.height - 22), text, fill=(235, 235, 235), font=f)
    return img


def pop(img, sat, con):
    return ImageEnhance.Contrast(ImageEnhance.Color(img).enhance(sat)).enhance(con)


def reduce(img, n):
    """Palette built from the set of distinct colours (not their frequency), so small
    but important colours such as team colours survive."""
    a = np.asarray(img).reshape(-1, 3)
    uniq = np.unique(a // 4 * 4 + 2, axis=0)
    pal = Image.fromarray(uniq[None].astype(np.uint8)).quantize(n, method=Image.Quantize.MEDIANCUT, dither=Image.Dither.NONE)
    return img.quantize(palette=pal, dither=Image.Dither.NONE).convert("RGB")


outs = {}

# Look A: classic low-res palette pixel art (the Q2 default: 32 px tiles, 32 colours)
s = Scene(32, True)
col, *_rest = s.build("b", outline=True)
shade = _rest[3]
a = pop(to_img(col * (1 - shade[..., None])), 1.35, 1.15)
a = reduce(a, 32)
outs["A"] = caption(a.resize((960, 540), Image.NEAREST),
                    "A  Classic pixel art: 32 px tiles, 32 colours, baked light, 320x180 shown at 3x (Blender render, auto-reduced)")

# Look B: high-resolution pre-rendered 3D, soft baked sun light and shadows
s = Scene(192, False)
col, *_ = s.build("b", sun_shadows=True)
b = vignette(pop(to_img(col), 1.15, 1.05), 0.35)
b.save(f"{HERE}/mock_B_prerendered_1920.png")
outs["B"] = caption(b.resize((960, 540), Image.LANCZOS),
                    "B  Pre-rendered 3D: 192 px tiles shown at half size, soft baked sun and shadows, no palette limit")

# Look C: higher-res pixel art (48 px tiles, 2x) with normal maps and dynamic lights
s = Scene(48, True)
col, nor, gy, unlit, shade, lights = s.build("a", outline=True, blob=0.45)
q = reduce(pop(to_img(col), 1.3, 1.1), 48)
col = np.asarray(q).astype(np.float32) / 255
c = to_img(s.light(col, nor, gy, unlit, shade, lights, (0.36, 0.39, 0.56)))
to_img(nor).resize((960, 540), Image.NEAREST).save(f"{HERE}/mock_C_normals.png")
outs["C"] = caption(c.resize((960, 540), Image.NEAREST),
                    "C  Hybrid: pixel art 48 px tiles at 2x, 48-colour albedo + normal maps, lit at runtime by torches")

# Look D: pre-rendered 3D albedo + normal maps, dynamic lights
s = Scene(192, False)
col, nor, gy, unlit, shade, lights = s.build("a", blob=0.5)
col = np.asarray(pop(to_img(col), 1.25, 1.05)).astype(np.float32) / 255
dimg = vignette(to_img(s.light(col, nor, gy, unlit, shade, lights, (0.36, 0.39, 0.56))), 0.4)
dimg.save(f"{HERE}/mock_D_prerendered_lit_1920.png")
outs["D"] = caption(dimg.resize((960, 540), Image.LANCZOS),
                    "D  Pre-rendered 3D + normal maps: 192 px tiles at half size, lit at runtime by torches")

names = {"A": "mock_A_classic_pixel.png", "B": "mock_B_prerendered.png", "C": "mock_C_hybrid_pixel_lit.png",
         "D": "mock_D_prerendered_lit.png"}
for k, im in outs.items():
    im.save(f"{HERE}/{names[k]}")
sheet = Image.new("RGB", (1920 + 12, 1080 + 12), (0, 0, 0))
for i, k in enumerate("ABCD"):
    sheet.paste(outs[k], ((i % 2) * 972, (i // 2) * 552))
sheet.save(f"{HERE}/mock_comparison.png")

# hero animation contact sheets: 8 directions x 4 walk frames + 3 attack frames
for W, scale, tag in ((32, 4, "A"), (48, 3, "C"), (192, 1, "BD")):
    cs = 2 * W
    crop = (W // 2, W // 3, cs - W // 2, cs - W // 3 * 2 + W // 3)
    cw, chh = crop[2] - crop[0], crop[3] - crop[1]
    im = Image.new("RGBA", (cw * 8, chh * 5), (52, 54, 66, 255))
    for d in range(8):
        for f in range(4):
            sp = Image.open(f"{HERE}/out/{W}/hero_blue_walk_{d}_{f}_b.png").crop(crop)
            im.alpha_composite(sp, (d * cw, f * chh))
    for f in range(3):
        sp = Image.open(f"{HERE}/out/{W}/hero_blue_attack_0_{f}_b.png").crop(crop)
        im.alpha_composite(sp, (f * cw, 4 * chh))
    for i, n in enumerate(("slime0", "slime1", "barrel", "chest", "brazier")):
        im.alpha_composite(Image.open(f"{HERE}/out/{W}/{n}_b.png").crop(crop), ((3 + i) * cw, 4 * chh))
    im = im.convert("RGB")
    if scale > 1:
        im = im.resize((im.width * scale, im.height * scale), Image.NEAREST)
    im.save(f"{HERE}/sheet_hero_{tag}_{W}px.png")
print("ok")
