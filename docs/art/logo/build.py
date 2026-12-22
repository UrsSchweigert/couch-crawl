"""Logo variants for Couch Crawl (issue #47). Writes the SVG files beside this script.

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


def svg(name, w, h, defs, body, title="Couch Crawl"):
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


# 1. Candle: the l of Crawl is a candle that lights the letters; the mark is a C around a candle.
def candle():
    c = "M50 5L54 21L47 22L44 14H31L22 21V43L31 51H45L57 43L52 54L42 60H24L7 47V18L22 5Z"
    wax = ramp("wax", "#fff3d2", "#cfae78") + ramp("c", GOLD, "#b07f35")
    art = f'<path d="{c}" fill="url(#c)"/><path d="M33 52V41Q38.5 38 44 41V52Z" fill="url(#wax)"/>' + flame(38.5, 40, 25)
    tiles("1-candle", FLAME + wax, art)
    for ground, near, mid, far in (("dark", "#ffeeb8", "#e2b558", "#a57c40"), ("light", "#c8741f", "#7a4a1e", "#2a1c14")):
        d, x = text(GOTHIC, "Couch Craw", 200, 10, 200, 6)
        cx = x + 27
        light = (
            f'<radialGradient id="light" gradientUnits="userSpaceOnUse" cx="{cx:.0f}" cy="70" r="700"><stop offset="0" stop-color="{near}"/>'
            f'<stop offset=".35" stop-color="{mid}"/><stop offset="1" stop-color="{far}"/></radialGradient>'
        )
        edge = "" if ground == "dark" else ' stroke="#a8481c" stroke-width="4"'
        wax2 = ramp("wax", "#fff3d2", "#c9a567") if ground == "dark" else ramp("wax", "#dba95a", "#8a5a26")
        body = (
            f'<path d="{d}" fill="url(#light)"/>\n'
            # The candle: a drip on its left side, a foot like the letter's.
            f'<path d="M{cx-12:.1f} 190V86Q{cx:.1f} 79 {cx+12:.1f} 86V187L{cx+20:.1f} 192L{cx+4:.1f} 203L{cx-12:.1f} 195Z" fill="url(#wax)"/>'
            f'<path d="M{cx-12:.1f} 85Q{cx-17:.1f} 88 {cx-17:.1f} 98V116Q{cx-14:.1f} 121 {cx-11:.1f} 116V100Z" fill="url(#wax)"/>'
            + flame(cx, 83, 66, edge)
        )
        svg(f"1-candle-wordmark-on-{ground}.svg", cx + 34, 236, FLAME + wax2 + light, body)


# 2. Window: a couch before a lit chapel window.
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
        a, xa = text(GOTHIC, "Couch", 170, 252, 121, 6)
        b, xb = text(GOTHIC, "Crawl", 170, 252, 266, 6)
        big = (
            f'<g transform="translate(-22 2) scale(4.400)">{panes}{sofa("#1a1114", "#c98a3c")}'
            f'<path d="{WINDOW}" fill="none" stroke="#1a1114" stroke-width="5"/>'
            f'<path d="{WINDOW}" fill="none" stroke="url(#brass)" stroke-width="2.6"/></g>'
        )
        words = ramp("words", top, bottom)
        svg(f"2-window-wordmark-on-{ground}.svg", max(xa, xb) + 8, 284, defs + words,
            f'{big}\n<path d="{a}" fill="url(#words)"/><path d="{b}" fill="url(#words)"/>')


# 3. Crawler: the couch itself crawls, with eyes between back and seat.
def beast(tag="", legs=BRASS):
    leg = f'fill="none" stroke="{legs}" stroke-width="3.6" stroke-linejoin="round" stroke-linecap="round"'
    return (
        f'<path d="M10 46L3.5 51L6 58M24 47L19 53L24 58M41 47L47 52L42 58M54 46L61 50L59 58" {leg}/>'
        '<path d="M9 40V20Q9 11 18 11Q25 11 32 14Q39 11 46 11Q55 11 55 20V40Z" fill="url(#cloth)"/>'
        '<path d="M12 25H52V49H12Z" fill="#140b0d"/>'
        '<circle cx="24" cy="32" r="6.2" fill="#ffe08a"/><circle cx="40" cy="32" r="6.2" fill="#ffe08a"/>'
        '<circle cx="25.5" cy="33" r="1.9" fill="#140b0d"/><circle cx="41.5" cy="33" r="1.9" fill="#140b0d"/>'
        '<path d="M12 38Q22 35.5 31.5 38V49H12ZM32.5 38Q42 35.5 52 38V49H32.5Z" fill="url(#seat)"/>'
        '<path d="M2 30Q2 24 8 24Q14 24 14 30V49H5Q2 49 2 46ZM62 30Q62 24 56 24Q50 24 50 30V49H59Q62 49 62 46Z" fill="url(#seat)"/>'
        + tag
    )


def crawler():
    defs = ramp("cloth", "#e07a3c", "#8f3d1e") + ramp("seat", "#f0954d", "#a4481f")
    tiles("3-crawler", defs, beast(), ("#3a2a33", INK))
    buttons = "".join(f'<circle cx="{x}" cy="{y}" r="1.3" fill="#5d2412"/>' for x, y in ((17, 18), (24, 17), (32, 19), (40, 17), (47, 18)))
    for ground, top, bottom in (("dark", "#fbeecb", "#cf9f4c"), ("light", "#4a2f1b", "#1c1210")):
        _, x = text(GOTHIC, "Couch Cr", 200, 10, 270, 6)
        d, end = text(GOTHIC, "Couch Crawl", 200, 10, 270, 6)
        # It walks over the low letters between the C and the l.
        body = f'<path d="{d}" fill="url(#words)"/>\n<g transform="translate({x-16:.0f} -23) scale(3.300)">{beast(buttons, "#a4481f")}</g>'
        svg(f"3-crawler-wordmark-on-{ground}.svg", end + 8, 306, defs + ramp("words", top, bottom), body)


# 4. Crown: a couch whose back is three pointed arches, each with a flame: couch, candlestick and crown.
def crown():
    def art(edge=""):
        return (
            '<path d="M13 52V39Q13 33 20 29Q26 32 26 37Q26 30 32 25Q38 30 38 37Q38 32 44 29Q51 33 51 39V52Z" fill="url(#back)"/>'
            '<path d="M26 36V50M38 36V50" stroke="#20140f" stroke-width="1.8"/>'
            '<path d="M4 43Q4 37 9.5 37Q15 37 15 43V48H49V43Q49 37 54.5 37Q60 37 60 43V57H55V61H48V57H16V61H9V57H4Z" fill="url(#arms)"/>'
            + flame(20, 30, 18, edge) + flame(32, 26, 23, edge) + flame(44, 30, 18, edge)
        )
    tiles("4-crown", FLAME + ramp("back", "#b98a40", "#7a5526") + ramp("arms", "#f3d48c", "#b9893f"), art())
    for ground, words, line, back, arms, edge in (
        ("dark", BONE, BRASS, ("#b98a40", "#7a5526"), ("#f3d48c", "#b9893f"), ""),
        ("light", "#241812", "#8a6126", ("#7f5a28", "#553817"), ("#b98a40", "#80592a"), ' stroke="#a8481c" stroke-width="5"'),
    ):
        d, end = text(SANS, "COUCH CRAWL", 120, 12, 290, 70)
        w = end + 4
        m = w / 2
        rule = "".join(
            f'<path d="M{m+s*114:.0f} 160H{m+s*(m-14):.0f}" stroke="{line}" stroke-width="3"/>'
            f'<path d="M{m+s*114:.0f} 152l8 8l-8 8l-8-8Z" fill="{line}"/>' for s in (-1, 1))
        svg(f"4-crown-wordmark-on-{ground}.svg", w, 300, FLAME + ramp("back", *back) + ramp("arms", *arms),
            f'<g transform="translate({m-99:.0f} -4) scale(3.100)">{art(edge)}</g>\n{rule}\n<path d="{d}" fill="{words}"/>')


candle()
window()
crawler()
crown()
