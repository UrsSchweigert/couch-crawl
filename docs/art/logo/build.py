"""Logo variants for Wickwardens (#88). Writes the SVG files beside this script; `use.mjs` makes
the PNG icon of each and puts one variant into the pages.

    python3 docs/art/logo/build.py        needs fonttools and brotli

All shapes are written by hand here. The lettering is Grenze Gotisch 600 and Alegreya Sans 700
(SIL Open Font License, the fonts of the game), turned into paths: the SVG files need no font.
For each variant: the wordmark for dark and for light ground, the mark (browser tab, rounded
corners) and the icon (app icon: full square, the stores cut the corners themselves).
"""
from pathlib import Path
from fontTools.ttLib import TTFont
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.transformPen import TransformPen

HERE = Path(__file__).parent
APPS = HERE.parents[2] / "apps"
GOTHIC = TTFont(APPS / "game/src/theme/grenze-gotisch-latin-600.woff2")
SANS = TTFont(APPS / "admin/src/theme/alegreya-sans-latin-700.woff2")

INK, STONE, BONE, BRASS, GOLD, EMBER = "#0c0a0d", "#231c1f", "#ece0c6", "#c79a4a", "#f0c766", "#d8602f"


def text(font, s, size, x, y, track=0):
    """One path for the words, and the x where the next letter would start. Tracking is in 1/1000."""
    glyphs, cmap, k = font.getGlyphSet(), font.getBestCmap(), size / font["head"].unitsPerEm
    pen = SVGPathPen(glyphs, ntos=lambda v: f"{v:.1f}".rstrip("0").rstrip("."))
    for ch in s:
        name = cmap[ord(ch)]
        glyphs[name].draw(TransformPen(pen, (k, 0, 0, -k, x, y)))
        x += (glyphs[name].width + track) * k
    return pen.getCommands(), x


def flame(x, y, h, edge=""):
    """A flame of height h that stands on (x, y)."""
    k = h / 100
    return (
        f'<g transform="translate({x:g} {y:g}) scale({k:.4g})">'
        f'<path d="M0 0C-24 0-34-17-31-35C-28-54-8-64 3-100C10-76 34-60 33-32C32-12 20 0 0 0Z" fill="url(#flame)"{edge}/>'
        '<path d="M1-5C-12-5-17-15-15-26C-13-37-3-43 3-60C8-46 18-38 17-24C16-12 11-5 1-5Z" fill="#fff6d8"/></g>'
    )


FLAME = (
    '<linearGradient id="flame" x1="0" y1="1" x2="0" y2="0"><stop offset="0" stop-color="#ffd873"/>'
    f'<stop offset=".5" stop-color="#f5a93a"/><stop offset="1" stop-color="{EMBER}"/></linearGradient>'
)


def ramp(name, top, bottom):
    return (
        f'<linearGradient id="{name}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="{top}"/>'
        f'<stop offset="1" stop-color="{bottom}"/></linearGradient>'
    )


def glow(name, inner, outer, r=0.6, cy=0.45):
    return (
        f'<radialGradient id="{name}" cx=".5" cy="{cy}" r="{r}"><stop offset="0" stop-color="{inner}"/>'
        f'<stop offset="1" stop-color="{outer}"/></radialGradient>'
    )


def svg(name, w, h, defs, body, title="Wickwardens"):
    (HERE / name).write_text(
        f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {w:g} {h:g}" role="img" aria-label="{title}">\n'
        f"<defs>{defs}</defs>\n{body}\n</svg>\n"
    )


def tiles(n, defs, art, ground=("#4a2c1a", INK)):
    """The mark and the app icon from the same drawing in a 64 by 64 field."""
    defs += glow("ground", *ground)
    svg(f"{n}-mark.svg", 64, 64, defs, f'<rect width="64" height="64" rx="12" fill="url(#ground)"/>\n{art}')
    svg(f"{n}-icon.svg", 64, 64, defs,
        f'<rect width="64" height="64" fill="url(#ground)"/>\n<g transform="translate(6.4 6.4) scale(.8)">{art}</g>')



def letters(ground):
    return ramp("words", *(("#fbeecb", "#cf9f4c") if ground == "dark" else ("#4a2f1b", "#1c1210")))


def two_lines(x, size=158, top=118, bottom=262):
    """"Wick" over "wardens", and where the longer line ends."""
    a, xa = text(GOTHIC, "Wick", size, x, top, 6)
    b, xb = text(GOTHIC, "wardens", size, x, bottom, 6)
    return f'<path d="{a}" fill="url(#words)"/><path d="{b}" fill="url(#words)"/>', max(xa, xb)


# 1. Shield: a warden's shield whose emblem is a burning wick.
SHIELD = "M32 4Q44 11 57 11V30Q57 50 32 61Q7 50 7 30V11Q20 11 32 4Z"


def shield():
    defs = (FLAME + ramp("rim", "#f0cd84", "#a87a36") + ramp("wax", "#fff3d2", "#cfae78")
            + glow("field", "#8a4a22", "#1d1216", 0.6, 0.5))
    art = (
        f'<path d="{SHIELD}" fill="url(#field)" stroke="url(#rim)" stroke-width="4.4" stroke-linejoin="round"/>'
        '<path d="M26 53V37Q32 33.500 38 37V53L32 56Z" fill="url(#wax)"/>'
        '<path d="M32 36V31" stroke="#1a1114" stroke-width="1.800"/>' + flame(32, 34, 23)
    )
    tiles("1-shield", defs, art, (STONE, INK))
    for ground in ("dark", "light"):
        words, end = two_lines(262)
        svg(f"1-shield-wordmark-on-{ground}.svg", end + 6, 284, defs + letters(ground),
            f'<g transform="translate(-18 4) scale(4.300)">{art}</g>\n{words}')


# 2. Lantern: the pointed window of the site as a watchman's lantern.
def lantern():
    defs = FLAME + ramp("brass", "#f0cd84", "#a87a36") + glow("glass", "#fff0b8", "#d8762f", 0.62, 0.55)
    pane = "M15 54V31C15 21 24 15 32 11C40 15 49 21 49 31V54Z"

    def art(line="#1a1114"):
        return (
            f'<circle cx="32" cy="6.500" r="4" fill="none" stroke="url(#brass)" stroke-width="2.600"/>'
            f'<path d="{pane}" fill="url(#glass)"/>'
            f'<path d="M23 54V22M41 54V22M15 36H23M41 36H49" stroke="{line}" stroke-width="1.500" fill="none"/>'
            '<path d="M28 54V44Q32 41.500 36 44V54Z" fill="#fff3d2"/>' + flame(32, 43, 19, f' stroke="{line}" stroke-width="5"')
            + f'<path d="{pane}" fill="none" stroke="url(#brass)" stroke-width="4" stroke-linejoin="round"/>'
            '<path d="M10 53H54L51 61H13Z" fill="url(#brass)"/>'
        )

    tiles("2-lantern", defs, art(), (STONE, INK))
    for ground in ("dark", "light"):
        words, end = two_lines(238)
        svg(f"2-lantern-wordmark-on-{ground}.svg", end + 6, 284, defs + letters(ground),
            f'<g transform="translate(-34 -4) scale(4.500)">{art()}</g>\n{words}')


# 3. Candelabrum: a W whose three tips burn, over the name in one line.
def candelabrum():
    defs = FLAME + ramp("brass", "#f7dc9c", "#a87a36") + ramp("wax", "#fff3d2", "#cfae78")

    def art(edge="", foot=True):
        cups = "".join(f'<path d="M{x-6} {y}H{x+6}L{x+3.5} {y+4.5}H{x-3.5}Z" fill="url(#brass)"/>'
                       f'<path d="M{x-3} {y}V{y-8}Q{x} {y-10} {x+3} {y-8}V{y}Z" fill="url(#wax)"/>'
                       for x, y in ((10, 29), (32, 25), (54, 29)))
        return (
            '<path d="M10 32Q10 50 20 50Q32 50 32 28Q32 50 44 50Q54 50 54 32" fill="none" stroke="url(#brass)" '
            'stroke-width="6" stroke-linejoin="round"/>'
            + ('<path d="M22 60Q32 57 32 48Q32 57 42 60Z" fill="url(#brass)"/>' if foot else "")
            + cups + flame(10, 21, 17, edge) + flame(32, 17, 17, edge) + flame(54, 21, 17, edge)
        )

    tiles("3-candelabrum", defs, art())
    for ground in ("dark", "light"):
        edge = "" if ground == "dark" else ' stroke="#a8481c" stroke-width="5"'
        d, end = text(GOTHIC, "Wickwardens", 128, 6, 268, 6)
        svg(f"3-candelabrum-wordmark-on-{ground}.svg", end + 6, 284, defs + letters(ground),
            f'<g transform="translate({end/2-88:.0f} 6) scale(2.750)">{art(edge)}</g>\n<path d="{d}" fill="url(#words)"/>')


shield()
lantern()
candelabrum()
