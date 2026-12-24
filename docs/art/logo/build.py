"""The logo of Wickwardens: the owner's choice of #47, with the new name (#88). Writes the SVG files
beside this script; the pages use copies of the mark and of the wordmark for dark ground.

    python3 docs/art/logo/build.py        needs fonttools and brotli

All shapes are written by hand here. The lettering is Grenze Gotisch 600 (SIL Open Font License, a
font of the game), turned into paths: the SVG files need no font. There are the wordmark for dark and for light ground, the mark (browser tab, rounded
corners) and the icon (app icon: full square, the stores cut the corners themselves).
"""
from pathlib import Path
from fontTools.ttLib import TTFont
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.transformPen import TransformPen

HERE = Path(__file__).parent
APPS = HERE.parents[2] / "apps"
GOTHIC = TTFont(APPS / "game/src/theme/grenze-gotisch-latin-600.woff2")

INK, STONE = "#0c0a0d", "#231c1f"


def text(font, s, size, x, y, track=0):
    """One path for the words, and the x where the next letter would start. Tracking is in 1/1000."""
    glyphs, cmap, k = font.getGlyphSet(), font.getBestCmap(), size / font["head"].unitsPerEm
    pen = SVGPathPen(glyphs, ntos=lambda v: f"{v:.1f}".rstrip("0").rstrip("."))
    for ch in s:
        name = cmap[ord(ch)]
        glyphs[name].draw(TransformPen(pen, (k, 0, 0, -k, x, y)))
        x += (glyphs[name].width + track) * k
    return pen.getCommands(), x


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


# Window: a couch before a lit chapel window.
WINDOW = "M8 60V30C8 17 20 8 32 3C44 8 56 17 56 30V60Z"


def sofa(fill, line):
    return (
        f'<path d="M18 50V36Q18 30 24 30H40Q46 30 46 36V50Z" fill="{fill}"/>'
        f'<path d="M11 52V42Q11 38 15.5 38Q20 38 20 42V44H44V42Q44 38 48.5 38Q53 38 53 42V52H49V56H45V52H19V56H15V52Z" fill="{fill}"/>'
        f'<path d="M21 44H43M32 32V43" stroke="{line}" stroke-width="1.2"/>'
    )


def window():
    defs = glow("glass", "#fff0b8", "#d8762f", 0.62, 0.42) + ramp("brass", "#f0cd84", "#a87a36")
    art = (
        f'<path d="{WINDOW}" fill="url(#glass)"/>' + sofa("#1a1114", "#c98a3c")
        + f'<path d="{WINDOW}" fill="none" stroke="url(#brass)" stroke-width="4.5" stroke-linejoin="round"/>'
    )
    tiles("2-window", defs, art, (STONE, INK))
    # The big window has leaded panes: amber in the middle, the blue and violet of the game outside.
    panes = (
        '<clipPath id="in"><path d="' + WINDOW + '"/></clipPath><g clip-path="url(#in)">'
        '<path d="M0 0H64V64H0Z" fill="url(#glass)"/>'
        '<path d="M0 0H20V64H0Z" fill="#3f6f9e" opacity=".85"/><path d="M44 0H64V64H44Z" fill="#7a539c" opacity=".85"/>'
        '<path d="M20 0L32 14L44 0Z" fill="#d8602f" opacity=".75"/>'
        '<path d="M20 0V64M44 0V64M20 1L32 14L44 1M8 27H20M44 27H56M8 44H20M44 44H56M32 14L20 27M32 14L44 27" fill="none" stroke="#1a1114" stroke-width="1.1"/>'
        "</g>"
    )
    for ground, top, bottom in (("dark", "#fbeecb", "#cf9f4c"), ("light", "#4a2f1b", "#1c1210")):
        # In one line, or it reads as two words; the window is as high as the line allows.
        d, end = text(GOTHIC, "Wickwardens", 128, 148, 121, 6)
        big = (
            f'<g transform="translate(-13 -1) scale(2.480)">{panes}{sofa("#1a1114", "#c98a3c")}'
            f'<path d="{WINDOW}" fill="none" stroke="#1a1114" stroke-width="5"/>'
            f'<path d="{WINDOW}" fill="none" stroke="url(#brass)" stroke-width="2.6"/></g>'
        )
        words = ramp("words", top, bottom)
        svg(f"2-window-wordmark-on-{ground}.svg", end + 6, 154, defs + words,
            f'{big}\n<path d="{d}" fill="url(#words)"/>')


window()
