"""Shared helpers for the soundsystem sticker variants: Anton glyphs as vector outlines (no font needed
to print), straight and circular text, QR matrix, rings and grooves. Units: millimetres."""

import io
import math
from functools import lru_cache
from pathlib import Path

import uharfbuzz as hb
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.transformPen import TransformPen
from fontTools.ttLib import TTFont

REPO = Path(
    "<repo>"
)
FONT_PATH = REPO / "public/img/fonts/jahdisplay.woff2"  # Anton, OFL 1.1

# tokens (src/styles/tokens.css)
BG = "#14110e"
SURFACE = "#221c17"
SURFACE2 = "#2a2219"
LINE_SOFT = "#2e2822"
LINE = "#766759"
FAINT = "#7d7060"
MUTED = "#bcae98"
CREAM = "#f3ead8"
RED = "#d8342f"
GOLD = "#f2b632"
GREEN = "#1e8f4e"
CUT = "#ff00ff"

TRIM = 50.0
BLEED = 3.0
CANVAS = TRIM + 2 * BLEED
C = CANVAS / 2


@lru_cache(maxsize=1)
def _font():
    tt = TTFont(str(FONT_PATH))
    tt.flavor = None
    buf = io.BytesIO()
    tt.save(buf)
    data = buf.getvalue()
    tt = TTFont(io.BytesIO(data))
    face = hb.Face(data)
    font = hb.Font(face)
    upem = tt["head"].unitsPerEm
    cap = tt["OS/2"].sCapHeight
    return tt, font, upem, cap


def shape(text, tracking=0.0):
    """Return [(glyph_name, x_advance_em, x_offset_em)] and total width in em (tracking in em)."""
    tt, font, upem, _ = _font()
    buf = hb.Buffer()
    buf.add_str(text)
    buf.guess_segment_properties()
    hb.shape(font, buf, {"kern": True, "liga": True})
    order = tt.getGlyphOrder()
    out = []
    for info, pos in zip(buf.glyph_infos, buf.glyph_positions):
        out.append((order[info.codepoint], pos.x_advance / upem + tracking, pos.x_offset / upem))
    width = sum(a for _, a, _ in out) - (tracking if out else 0)
    return out, width


@lru_cache(maxsize=512)
def glyph_d(name):
    """SVG path data of one glyph in font units, y flipped (y down), origin at baseline-left."""
    tt, _, _, _ = _font()
    gs = tt.getGlyphSet()
    pen = SVGPathPen(gs)
    tpen = TransformPen(pen, (1, 0, 0, -1, 0, 0))
    gs[name].draw(tpen)
    return pen.getCommands()


def em_for_cap(cap_mm):
    _, _, upem, cap = _font()
    return cap_mm * upem / cap


def text_width(text, cap_mm, tracking=0.0):
    _, w = shape(text, tracking)
    return w * em_for_cap(cap_mm)


def text(x, baseline, cap_mm, s, fill, anchor="middle", tracking=0.0, colors=None, extra=""):
    """Straight text as outlines. `colors`: optional list of (start_index, end_index, fill) overrides."""
    _, _, upem, _ = _font()
    em = em_for_cap(cap_mm)
    glyphs, w = shape(s, tracking)
    x0 = x - (w * em / 2 if anchor == "middle" else w * em if anchor == "end" else 0)
    sc = em / upem
    parts = []
    pen_x = 0.0
    for i, (name, adv, off) in enumerate(glyphs):
        d = glyph_d(name)
        f = fill
        if colors:
            for a, b, col in colors:
                if a <= i < b:
                    f = col
        if d:
            gx = x0 + (pen_x + off) * em
            parts.append(
                f'<path fill="{f}" transform="translate({gx:.4f} {baseline:.4f}) scale({sc:.6f})" d="{d}"/>'
            )
        pen_x += adv
    return f'<g {extra}>{"".join(parts)}</g>', w * em


def polar(r, deg, cx=None, cy=None):
    cx = C if cx is None else cx
    cy = C if cy is None else cy
    a = math.radians(deg)
    return cx + r * math.sin(a), cy - r * math.cos(a)


def arc_text(s, r, centre_deg, cap_mm, fill, where="top", tracking=0.0, cx=None, cy=None, colors=None):
    """Text on a circle. top: baseline on radius r, glyphs point outward, reads clockwise.
    bottom: baseline on radius r, glyph tops point to the centre, reads left to right (counter-clockwise).
    Spacing is measured on the mid-cap radius so the letters look evenly set."""
    _, _, upem, _ = _font()
    em = em_for_cap(cap_mm)
    glyphs, w = shape(s, tracking)
    sc = em / upem
    r_mid = r + cap_mm / 2 if where == "top" else r - cap_mm / 2
    total = w * em
    span = math.degrees(total / r_mid)
    parts = []
    pen = 0.0
    for i, (name, adv, off) in enumerate(glyphs):
        d = glyph_d(name)
        gw = adv * em
        f = fill
        if colors:
            for a, b, col in colors:
                if a <= i < b:
                    f = col
        if d:
            mid = (pen + off) * em + (adv - (tracking if True else 0)) * em / 2
            frac = math.degrees(mid / r_mid)
            if where == "top":
                ang = centre_deg - span / 2 + frac
                px, py = polar(r, ang, cx, cy)
                rot = ang
            else:
                ang = centre_deg + span / 2 - frac
                px, py = polar(r, ang, cx, cy)
                rot = ang - 180
            half = (adv - tracking) * em / 2
            parts.append(
                f'<path fill="{f}" transform="translate({px:.4f} {py:.4f}) rotate({rot:.3f}) '
                f'translate({-half:.4f} 0) scale({sc:.6f})" d="{d}"/>'
            )
        pen += adv
    return "".join(parts), span


def ring(r_in, r_out, fill, cx=None, cy=None, extra=""):
    cx = C if cx is None else cx
    cy = C if cy is None else cy
    rm = (r_in + r_out) / 2
    return (
        f'<circle cx="{cx:.4f}" cy="{cy:.4f}" r="{rm:.4f}" fill="none" stroke="{fill}" '
        f'stroke-width="{r_out - r_in:.4f}" {extra}/>'
    )


def sector(r_in, r_out, a0, a1, fill, cx=None, cy=None, extra=""):
    x0, y0 = polar(r_out, a0, cx, cy)
    x1, y1 = polar(r_out, a1, cx, cy)
    x2, y2 = polar(r_in, a1, cx, cy)
    x3, y3 = polar(r_in, a0, cx, cy)
    large = 1 if (a1 - a0) % 360 > 180 else 0
    return (
        f'<path fill="{fill}" {extra} d="M{x0:.4f} {y0:.4f}A{r_out} {r_out} 0 {large} 1 {x1:.4f} {y1:.4f}'
        f'L{x2:.4f} {y2:.4f}A{r_in} {r_in} 0 {large} 0 {x3:.4f} {y3:.4f}Z"/>'
    )


def qr_rows(link="https://jahgenda.ch", error="q"):
    import segno

    q = segno.make(link, error=error, micro=False)
    return [[1 if v else 0 for v in row] for row in q.matrix], q.designator


def qr_path(rows, x, y, module, fill, rounded=False):
    """Dark modules as one path; x,y = top-left of the symbol (no quiet zone)."""
    n = len(rows)
    d = []
    for r, row in enumerate(rows):
        c = 0
        while c < n:
            if row[c]:
                s = c
                while c < n and row[c]:
                    c += 1
                d.append(f"M{s} {r}h{c - s}v1h-{c - s}z")
            else:
                c += 1
    return (
        f'<path transform="translate({x:.4f} {y:.4f}) scale({module:.5f})" fill="{fill}" '
        f'shape-rendering="crispEdges" d="{"".join(d)}"/>'
    )


def logo_mark(x, y, size, uid, rounded=True, cross=CREAM):
    s = size / 64
    rx = 12 if rounded else 0
    return (
        f'<g transform="translate({x:.4f} {y:.4f}) scale({s:.6f})">'
        f'<defs><clipPath id="lm-{uid}"><rect width="64" height="64" rx="{rx}"/></clipPath></defs>'
        f'<g clip-path="url(#lm-{uid})">'
        f'<rect width="64" height="22" fill="{RED}"/><rect y="21" width="64" height="22" fill="{GOLD}"/>'
        f'<rect y="43" width="64" height="21" fill="{GREEN}"/></g>'
        f'<rect x="26" y="12" width="12" height="40" fill="{cross}"/>'
        f'<rect x="12" y="26" width="40" height="12" fill="{cross}"/></g>'
    )


def logo_disc(cx, cy, r, uid, cross=CREAM, cross_scale=0.62):
    """The mark as a disc: red/gold/green bands clipped to a circle, cream Swiss cross."""
    top = cy - r
    h = 2 * r / 3
    arm = 2 * r * cross_scale  # cross length
    th = arm * 12 / 40  # arm thickness, logo proportion 12:40
    return (
        f'<g><defs><clipPath id="ld-{uid}"><circle cx="{cx:.4f}" cy="{cy:.4f}" r="{r:.4f}"/></clipPath></defs>'
        f'<g clip-path="url(#ld-{uid})">'
        f'<rect x="{cx - r:.4f}" y="{top:.4f}" width="{2 * r:.4f}" height="{h + 0.05:.4f}" fill="{RED}"/>'
        f'<rect x="{cx - r:.4f}" y="{top + h:.4f}" width="{2 * r:.4f}" height="{h + 0.05:.4f}" fill="{GOLD}"/>'
        f'<rect x="{cx - r:.4f}" y="{top + 2 * h:.4f}" width="{2 * r:.4f}" height="{h:.4f}" fill="{GREEN}"/></g>'
        f'<rect x="{cx - th / 2:.4f}" y="{cy - arm / 2:.4f}" width="{th:.4f}" height="{arm:.4f}" fill="{cross}"/>'
        f'<rect x="{cx - arm / 2:.4f}" y="{cy - th / 2:.4f}" width="{arm:.4f}" height="{th:.4f}" fill="{cross}"/></g>'
    )


def svg_doc(title, body, cut_shape=None, defs=""):
    cut = (
        f'<g id="cutline" fill="none" stroke="{CUT}" stroke-width="0.25" stroke-dasharray="1 0.75">'
        f"{cut_shape}</g>"
        if cut_shape
        else ""
    )
    return (
        '<?xml version="1.0" encoding="UTF-8"?>\n'
        f'<svg xmlns="http://www.w3.org/2000/svg" width="{CANVAS}mm" height="{CANVAS}mm" '
        f'viewBox="0 0 {CANVAS} {CANVAS}">\n<title>{title}</title>\n'
        f"<desc>Jahgenda sticker, 50 mm trim + 3 mm bleed (56 mm canvas), units mm. All text is Anton "
        f"(SIL OFL 1.1) converted to outlines.</desc>\n<defs>{defs}</defs>\n"
        f'<g id="artwork">\n{body}\n</g>\n{cut}\n</svg>\n'
    )
