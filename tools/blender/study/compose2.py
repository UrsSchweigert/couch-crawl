from lib import *

class S(Scene):
    def __init__(self, style):
        super().__init__(192, False)
        self.style = style
    def spr(self, name, p):
        return super().spr(name, "b" if p == "n" else p)

def make(style, bg, sat, cap, vig=0.3):
    s = S(style)
    col, *_ = s.build("b", sun_shadows=True)
    m = np.all(col <= np.array([0.035, 0.03, 0.055], np.float32) + 1e-4, axis=2)
    col[m] = bg
    im = vignette(pop(to_img(col), sat, 1.08), vig)
    im.save(f"{HERE}/mock_{cap[0]}_{style}_1920.png")
    im = caption(im.resize((960, 540), Image.LANCZOS), cap)
    im.save(f"{HERE}/mock_{cap[0]}_{style}.png")
    return im

e = make("clay", (0.10, 0.11, 0.17), 1.3, "E  Clay / toy diorama: smooth pre-rendered 3D, bright soft daylight, saturated colours")
f = make("toon", (0.09, 0.08, 0.15), 1.0, "F  Toon: cel-shaded bands with ink outlines, vivid colours")
g = make("flat", (0.17, 0.22, 0.33), 1.0, "G  Flat illustrative: pastel, three flat tones per shape, no outlines, hard shadows", 0.15)
d = Image.open(f"{HERE}/mock_D_prerendered_lit.png")
sheet = Image.new("RGB", (1932, 1092), (0, 0, 0))
for i, im in enumerate((d, e, f, g)):
    sheet.paste(im, ((i % 2) * 972, (i // 2) * 552))
sheet.save(f"{HERE}/mock_comparison_nonpixel.png")
