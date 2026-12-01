#!/usr/bin/env python3
"""Generate the Jahgenda sticker print files (design/stickers/). Run: make stickers

Produces, for a 50 mm round and a 50 mm square sticker (3 mm bleed → 56 × 56 mm canvas):

  sticker-round-50.svg / sticker-square-50.svg   master artwork, viewBox in millimetres
  sticker-round-50.pdf / sticker-square-50.pdf   print PDFs (headless Chrome, page = 56 × 56 mm)
  sheet-a4.pdf                                   A4 test sheet, stickers at true size
  preview-round-50.png / preview-square-50.png   screen previews (headless Chrome)
  qr-jahgenda.txt                                QR matrix as text (cache + eyeball check)

The look is the live header (src/components/Header.svelte + header.css): the mark img/logo/jahgenda.svg,
the wordmark JAH (cream) + GENDA (gold) in the display face, the tagline REGGAE ••• DUB ••• SKA •••
SCHWEIZ with tricolour dots, and the tricolour.

Every letter is outlined into SVG paths here (HarfBuzz shapes the text as Chrome does, fontTools draws
the glyphs): the wordmark in the site's display face (Anton, public/img/fonts/jahdisplay.woff2), tagline,
claim and URL in Inter (design/stickers/fonts/), both SIL Open Font License 1.1. The SVGs and PDFs
therefore contain no fonts at all and look the same on every machine.

Needs fontTools, brotli (woff2) and uharfbuzz; the QR code comes from `segno` when importable, otherwise
the cached matrix in qr-jahgenda.txt is reused. `make stickers` installs all four into .venv-stickers.
PDFs and PNGs need Google Chrome (CHROME env var overrides the path); without Chrome only the SVGs are
written. Every run checks the layout: all type inside the 3 mm safe line, clear of the QR code.

Usage:
  python3 scripts/make_stickers.py [--slogan TEXT] [--url jahgenda.ch] [--link https://jahgenda.ch]
                                   [--bleed MM] [--no-cutline] [--guides] [--no-pdf] [--verify]
                                   [--out design/stickers]
"""

import argparse
import io
import json
import math
import os
import re
import shutil
import subprocess
import sys
import tempfile
import time
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
OUT_DEFAULT = ROOT / "design" / "stickers"
VENV = ROOT / ".venv-stickers"
LOGO = ROOT / "public" / "img" / "logo" / "jahgenda.svg"
FONT_DISPLAY = ROOT / "public" / "img" / "fonts" / "jahdisplay.woff2"  # Anton, the site's --font-display
FONT_DIR = ROOT / "design" / "stickers" / "fonts"
FONT_TEXT = FONT_DIR / "inter-600.woff2"  # Inter SemiBold: tagline (600 as on the site) and claim
FONT_URL = FONT_DIR / "inter-800.woff2"  # Inter ExtraBold: the URL

# Brand colours (src/styles/tokens.css) – the printer converts to CMYK, see README-stickers.md.
BG = "#14110e"  # --bg
CREAM = "#f3ead8"  # --text: «JAH», the cross, the claim
MUTED = "#bcae98"  # --muted: the tagline
RED = "#d8342f"
GOLD = "#f2b632"  # --gold / --gold-text: «GENDA», the URL
GREEN = "#1e8f4e"
QR_DARK = "#000000"  # pure black → K only in CMYK, no registration blur on 0.8 mm modules
QR_LIGHT = "#ffffff"
CUT = "#ff00ff"
SAFE = "#00b7ff"  # the safe line, only drawn with --guides

SHEET_FONT = "ui-sans-serif, system-ui, -apple-system, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif"

TRIM = 50.0  # mm
BLEED = 3.0  # mm on every side (--bleed), Flyerline/Printzessin 3, Onlineprinters 2
CANVAS = TRIM + 2 * BLEED  # 56 mm
C = CANVAS / 2  # centre
SAFE_MM = 3.0  # safe line: nothing important closer than this to the cut
QR_MM = 20.0  # size of the QR symbol itself (without quiet zone)
QUIET = 4  # quiet zone in modules
QR_GAP = 0.5  # type keeps at least this much air to the white QR box (mm)
LINE_GAP = 0.5  # and to the next line of type

# The header lockup in em of the wordmark (header.css): mark 1em high, then a 10 px gap – 0.17em at the
# desktop's 3.6rem, 0.26em on a 390 px phone; the sticker takes about the phone's –, letter-spacing 0.01em.
LOCKUP_GAP = 0.25
LOCKUP_TRACK = 0.01
# The tagline (header.css .tag / .tri-dots at its 13 px): letter-spacing 0.1em; around each group of three
# 4 px dots (3 px apart) 4 px of flex gap + 4 px of margin per side.
TAG_WORDS = ("REGGAE", "DUB", "SKA", "SCHWEIZ")
TAG_TRACK = 0.1
TAG_DOT = 4 / 13
TAG_DOT_GAP = 3 / 13
TAG_AROUND = 8 / 13
# The URL (not on the site): a touch of air, as the wordmark's.
URL_TRACK = 0.01

CHROME_CANDIDATES = [
    os.environ.get("CHROME", ""),
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
    "/Applications/Chromium.app/Contents/MacOS/Chromium",
    "google-chrome",
    "chromium",
    "chromium-browser",
]


def num(v):
    """Millimetres in the SVG: three decimals (1 µm), no trailing zeros."""
    s = f"{v:.3f}".rstrip("0").rstrip(".")
    return "0" if s in ("", "-0") else s


def esc(s):
    return s.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;")


# --------------------------------------------------------------------------- type


def need_type_tools():
    try:
        import brotli  # noqa: F401  (fontTools needs it to read woff2)
        import uharfbuzz  # noqa: F401
        from fontTools.ttLib import TTFont  # noqa: F401
    except ImportError as exc:
        sys.exit(
            f"{exc.name} is missing: the stickers outline their type with fontTools + brotli + uharfbuzz. "
            "Run `make stickers` (creates .venv-stickers) or `pip install fonttools brotli uharfbuzz segno`."
        )


class Face:
    """One font file: HarfBuzz shapes the text (kerning as in Chrome), fontTools draws the outlines."""

    def __init__(self, path):
        import uharfbuzz as hb
        from fontTools.ttLib import TTFont

        tt = TTFont(path)
        tt.flavor = None  # woff2 → plain sfnt bytes for HarfBuzz
        buf = io.BytesIO()
        tt.save(buf)
        self.hb = hb
        self.font = hb.Font(hb.Face(buf.getvalue()))
        self.glyphs = tt.getGlyphSet()
        self.order = tt.getGlyphOrder()
        self.cmap = tt.getBestCmap()
        self.upm = tt["head"].unitsPerEm
        self.cap = tt["OS/2"].sCapHeight / self.upm
        self.ascent = tt["hhea"].ascent / self.upm
        self.descent = -tt["hhea"].descent / self.upm
        self.name = tt["name"].getDebugName(4)

    def shape(self, text, tracking=0.0):
        """[(glyph name, x, y, advance)] in em and the width – without the tracking after the last glyph.
        tracking is in em, as CSS letter-spacing. A character the font lacks stops the run: it would be
        shaped to .notdef, which has no outline here, and print as a gap."""
        hb = self.hb
        buf = hb.Buffer()
        buf.add_str(text)
        buf.guess_segment_properties()
        hb.shape(self.font, buf)
        if any(info.codepoint == 0 for info in buf.glyph_infos):
            missing = sorted({ch for ch in text if self.cmap.get(ord(ch), ".notdef") == ".notdef"})
            names = ", ".join(f"«{ch}» (U+{ord(ch):04X})" for ch in missing) or "a character"
            sys.exit(
                f"{self.name} has no glyph for {names} in {text!r}: it would print as a gap. "
                "Use another character, or rebuild the subset with it (README-stickers «Type»)."
            )
        out, x = [], 0.0
        for info, pos in zip(buf.glyph_infos, buf.glyph_positions):
            adv = pos.x_advance / self.upm
            out.append(
                (self.order[info.codepoint], x + pos.x_offset / self.upm, pos.y_offset / self.upm, adv)
            )
            x += adv + tracking
        return out, (x - tracking if out else 0.0)


class Line:
    """One line of type along a baseline: glyphs and dots at u (mm along the line) and v (mm above it).
    Rendered straight or on an arc by a frame (see straight / arc_top / arc_bottom)."""

    def __init__(self, label):
        self.label = label
        self.glyphs = []  # (face, glyph, u start, v, advance, size, fill)
        self.dots = []  # (u centre, v centre, radius, fill)
        self.width = 0.0

    def text(self, face, text, size, fill, tracking=0.0):
        """Append `text` at `size` mm; tracking in em (CSS letter-spacing), none after the last glyph."""
        shaped, width = face.shape(text, tracking)
        for name, gx, gy, adv in shaped:
            self.glyphs.append((face, name, self.width + gx * size, gy * size, adv * size, size, fill))
        self.width += width * size
        return self

    def space(self, mm):
        self.width += mm
        return self

    def dot(self, diameter, v, fill):
        self.dots.append((self.width + diameter / 2, v, diameter / 2, fill))
        self.width += diameter
        return self

    def vertical(self):
        """(highest, lowest) v of the outlines in mm (lowest < 0 below the baseline), dots included."""
        from fontTools.pens.boundsPen import BoundsPen

        hi, lo = 0.0, 0.0
        for face, name, _u, v, _adv, size, _fill in self.glyphs:
            pen = BoundsPen(face.glyphs)
            face.glyphs[name].draw(pen)
            if pen.bounds:
                hi = max(hi, v + pen.bounds[3] * size / face.upm)
                lo = min(lo, v + pen.bounds[1] * size / face.upm)
        for _u, v, r, _fill in self.dots:
            hi, lo = max(hi, v + r), min(lo, v - r)
        return hi, lo

    def render(self, frame):
        """frame(u) → (x, y, ax, ay): the baseline point at u and the unit reading direction there; «up»
        is the reading direction turned 90° to the left. Returns (svg, every outline point in mm)."""
        from fontTools.pens.basePen import BasePen
        from fontTools.pens.svgPathPen import SVGPathPen
        from fontTools.pens.teePen import TeePen
        from fontTools.pens.transformPen import TransformPen

        class Points(BasePen):  # every on- and off-curve point: the outline lies inside their hull
            def __init__(self, glyphset):
                super().__init__(glyphset)
                self.pts = []

            def _moveTo(self, p):
                self.pts.append(p)

            def _lineTo(self, p):
                self.pts.append(p)

            def _curveToOne(self, a, b, c):
                self.pts += [a, b, c]

            def _qCurveToOne(self, a, b):
                self.pts += [a, b]

        paths, pts = {}, []
        for face, name, u, v, adv, size, fill in self.glyphs:
            # Each glyph turns as a whole around the middle of its advance, as SVG textPath does.
            mid = u + adv / 2
            px, py, ax, ay = frame(mid)
            upx, upy = ay, -ax
            s = size / face.upm
            a = u - mid
            t = (s * ax, s * ay, s * upx, s * upy, px + a * ax + v * upx, py + a * ay + v * upy)
            svg_pen = SVGPathPen(face.glyphs, ntos=num)
            point_pen = Points(face.glyphs)
            face.glyphs[name].draw(TransformPen(TeePen(svg_pen, point_pen), t))
            paths.setdefault(fill, []).append(svg_pen.getCommands())
            pts += point_pen.pts
        out = [f'<path fill="{fill}" d="{"".join(d)}"/>' for fill, d in paths.items()]
        for u, v, r, fill in self.dots:
            px, py, ax, ay = frame(u)
            cx, cy = px + v * ay, py - v * ax
            out.append(f'<circle cx="{num(cx)}" cy="{num(cy)}" r="{num(r)}" fill="{fill}"/>')
            pts += [
                (cx + r * math.cos(k * math.pi / 8), cy + r * math.sin(k * math.pi / 8)) for k in range(16)
            ]
        return f'<g id="{self.label}">{"".join(out)}</g>', pts


def straight(x, baseline, width, anchor="middle"):
    x0 = {"start": x, "middle": x - width / 2, "end": x - width}[anchor]
    return lambda u: (x0 + u, baseline, 1.0, 0.0)


def arc_top(r, width):
    """Baseline on a circle of radius r around the centre, centred at 12 o'clock, glyphs outside it."""

    def frame(u):
        a = (u - width / 2) / r
        return C + r * math.sin(a), C - r * math.cos(a), math.cos(a), math.sin(a)

    return frame


def arc_bottom(r, width):
    """Baseline on a circle of radius r, centred at 6 o'clock, read left to right, glyphs inside it."""

    def frame(u):
        a = (width / 2 - u) / r
        return C - r * math.sin(a), C + r * math.cos(a), math.cos(a), math.sin(a)

    return frame


def tagline_line(face, size):
    """REGGAE ••• DUB ••• SKA ••• SCHWEIZ: caps, tracked 0.1em, red/gold/green dots centred on the caps."""
    line = Line("tagline")
    for i, word in enumerate(TAG_WORDS):
        if i:
            line.space((TAG_TRACK + TAG_AROUND) * size)  # the tracking after the word's last letter + gap
            for k, fill in enumerate((RED, GOLD, GREEN)):
                if k:
                    line.space(TAG_DOT_GAP * size)
                line.dot(TAG_DOT * size, face.cap * size / 2, fill)
            line.space(TAG_AROUND * size)
        line.text(face, word, size, MUTED, tracking=TAG_TRACK)
    return line


# --------------------------------------------------------------------------- QR code


def qr_matrix(link, cache):
    """Return (rows, designator) – rows as lists of 0/1, no border. segno if available, else cache."""
    try:
        import segno
    except ImportError:
        segno = None
    if segno is not None:
        qr = segno.make(link, error="q")  # 25 % error correction; version 2 (25×25) for this URL
        rows = [[1 if v else 0 for v in row] for row in qr.matrix]
        designator = qr.designator
        lines = [f"# {link}  segno {designator}  {len(rows)}x{len(rows)} modules (no quiet zone)"]
        lines += ["".join("#" if v else "." for v in row) for row in rows]
        cache.write_text("\n".join(lines) + "\n", encoding="utf-8")
        return rows, designator
    if not cache.exists():
        sys.exit(
            f"segno is not installed and {cache} does not exist. "
            "Run `make stickers` (creates .venv-stickers) or `pip install segno`."
        )
    head, *body = cache.read_text(encoding="utf-8").splitlines()
    if link not in head.split():
        sys.exit(f"{cache} was generated for a different link ({head!r}); install segno to regenerate.")
    rows = [[1 if ch == "#" else 0 for ch in line] for line in body if line]
    print(f"note: segno not importable, using cached QR matrix from {cache.name}")
    return rows, head.split()[3] if len(head.split()) > 3 else "?"


def qr_box_size(rows):
    return (len(rows) + 2 * QUIET) * QR_MM / len(rows)


def qr_svg(rows, x, y):
    """White quiet-zone box + one <path> of dark modules; x,y = top-left of the box in mm."""
    n = len(rows)
    module = QR_MM / n
    box = qr_box_size(rows)
    d = []
    for r, row in enumerate(rows):
        c = 0
        while c < n:  # merge horizontal runs into one rect each → smaller path
            if row[c]:
                start = c
                while c < n and row[c]:
                    c += 1
                d.append(f"M{start} {r}h{c - start}v1h-{c - start}z")
            else:
                c += 1
    return (
        f'<g id="qr" aria-label="QR code">'
        f'<rect x="{x:.3f}" y="{y:.3f}" width="{box:.3f}" height="{box:.3f}" rx="1.2" fill="{QR_LIGHT}"/>'
        f'<path transform="translate({x + QUIET * module:.4f} {y + QUIET * module:.4f}) scale({module:.5f})" '
        f'fill="{QR_DARK}" shape-rendering="crispEdges" d="{"".join(d)}"/></g>'
    )


# --------------------------------------------------------------------------- the mark and the lockup


def logo_svg(x, y, size, uid):
    """img/logo/jahgenda.svg itself (64-unit grid, its ids made unique), scaled to `size` mm at (x, y)."""
    src = LOGO.read_text(encoding="utf-8")
    m = re.search(r"<svg\b[^>]*viewBox=\"0 0 64 64\"[^>]*>(.*)</svg>", src, re.S)
    if not m:
        sys.exit(f"{LOGO} no longer has a 0 0 64 64 viewBox – update logo_svg()")
    inner = re.sub(r"<!--.*?-->", "", m[1], flags=re.S)
    inner = re.sub(r'id="([^"]+)"', rf'id="{uid}-\1"', inner)
    inner = re.sub(r"url\(#([^)]+)\)", rf"url(#{uid}-\1)", inner)
    inner = re.sub(r">\s+<", "><", inner.strip())
    return f'<g id="mark-{uid}" transform="translate({num(x)} {num(y)}) scale({size / 64:.5f})">{inner}</g>'


def lockup(display, cx, baseline, em, uid):
    """The header lockup: mark (1em, centred on the wordmark's 1em line box as in .logo-link) + gap +
    JAH (cream) + GENDA (gold). Returns (svg, outline points)."""
    word = Line(f"wordmark-{uid}")
    word.text(display, "JAH", em, CREAM, tracking=LOCKUP_TRACK).space(LOCKUP_TRACK * em)
    word.text(display, "GENDA", em, GOLD, tracking=LOCKUP_TRACK)
    total = em * (1 + LOCKUP_GAP) + word.width
    left = cx - total / 2
    # line-height 1: the 1em box around the text puts the baseline (ascent − descent + 1) / 2 em below its top
    top = baseline - em * (display.ascent - display.descent + 1) / 2
    svg_word, pts = word.render(straight(left + em * (1 + LOCKUP_GAP), baseline, word.width, "start"))
    rc = em * 12 / 64  # the mark's corner radius (rx 12 on the 64 grid)
    for cx_, cy_, a0 in (
        (left + rc, top + rc, 180),
        (left + em - rc, top + rc, 270),
        (left + em - rc, top + em - rc, 0),
        (left + rc, top + em - rc, 90),
    ):
        pts += [
            (cx_ + rc * math.cos(math.radians(a0 + k * 10)), cy_ + rc * math.sin(math.radians(a0 + k * 10)))
            for k in range(10)
        ]
    return logo_svg(left, top, em, uid) + svg_word, pts


# --------------------------------------------------------------------------- the two layouts


def svg_doc(title, body, cutline, cut_shape, safe_shape, guides):
    cut = (
        f'<g id="cutline" fill="none" stroke="{CUT}" stroke-width="0.25" stroke-dasharray="1 0.75">'
        f"<title>Cut line – 50 mm trim, 3 mm bleed outside</title>{cut_shape}</g>"
        if cutline
        else ""
    )
    # The safe line is a hidden guide in the master SVG (a layer to switch on in Inkscape/Illustrator);
    # it is drawn only with --guides, never in the files for the printer.
    hidden = "" if guides else ' display="none"'
    safe = (
        f'<g id="safeline"{hidden} fill="none" stroke="{SAFE}" stroke-width="0.2" stroke-dasharray="0.4 0.4">'
        f"<title>Safe line – 3 mm inside the cut, all type stays inside</title>{safe_shape}</g>"
    )
    return (
        '<?xml version="1.0" encoding="UTF-8"?>\n'
        f'<svg xmlns="http://www.w3.org/2000/svg" width="{CANVAS}mm" height="{CANVAS}mm" '
        f'viewBox="0 0 {CANVAS} {CANVAS}">\n'
        f"<title>{esc(title)}</title>\n"
        f"<desc>Jahgenda sticker, 50 mm trim + 3 mm bleed; units are millimetres; all type outlined. "
        f"Generated by scripts/make_stickers.py – edit the script, not this file.</desc>\n"
        f'<g id="artwork">\n{body}\n</g>\n{cut}\n{safe}\n</svg>\n'
    )


def ring_sector(r_in, r_out, a0, a1, fill):
    """Annular sector from angle a0 to a1 (clockwise, degrees from 12 o'clock), span < 180°."""

    def polar(r, deg):
        a = math.radians(deg)
        return C + r * math.sin(a), C - r * math.cos(a)

    x0, y0 = polar(r_out, a0)
    x1, y1 = polar(r_out, a1)
    x2, y2 = polar(r_in, a1)
    x3, y3 = polar(r_in, a0)
    return (
        f'<path fill="{fill}" d="M{x0:.3f} {y0:.3f}A{r_out} {r_out} 0 0 1 {x1:.3f} {y1:.3f}'
        f'L{x2:.3f} {y2:.3f}A{r_in} {r_in} 0 0 0 {x3:.3f} {y3:.3f}Z"/>'
    )


def fitted(build, size, max_width, label):
    """build(size) → Line; shrinks the size until the line is at most max_width wide (claim lines vary)."""
    line = build(size)
    if line.width > max_width:
        size *= max_width / line.width
        line = build(size)
        if size < 1.5:
            sys.exit(
                f"{label} would need {size:.2f} mm type (at least 1.5) to fit {max_width:.1f} mm – shorten it"
            )
        print(f"note: {label} set at {size:.2f} mm to fit {max_width:.1f} mm")
    return line, size


def round_sticker(faces, rows, slogan, url, cutline, guides):
    """ø 50 mm: tricolour ring; the tagline on the top arc; lockup and claim; QR; the URL on the bottom
    arc. Everything typeset is inside the safe circle (r = 22 mm) and clear of the QR box."""
    display, text, url_face = faces
    r_bleed = CANVAS / 2
    r_trim = TRIM / 2
    r_safe = r_trim - SAFE_MM
    r_ring = 23.8  # ring inner edge → 1.2 mm ring visible after the cut
    parts = [f'<circle cx="{num(C)}" cy="{num(C)}" r="{num(r_bleed)}" fill="{BG}"/>']
    # Tricolour ring: red on top, gold lower right, green lower left (logo order, clockwise).
    parts += [
        ring_sector(r_ring, r_bleed, -60, 60, RED),
        ring_sector(r_ring, r_bleed, 60, 180, GOLD),
        ring_sector(r_ring, r_bleed, 180, 300, GREEN),
    ]
    box = qr_box_size(rows)
    qr_top = C - 9.3  # the box sits a little low: its bottom corners stay inside the safe circle
    # Tagline on the top arc (caps and dots only: nothing hangs below the baseline), cap tops inside.
    tag = tagline_line(text, 1.75)
    tag_r = r_safe - 0.2 - tag.vertical()[0]
    elements = [("tagline (top arc)", "arc") + tag.render(arc_top(tag_r, tag.width))]
    # Claim right above the QR box, the lockup above it, both inside the tagline's arc: the claim's top
    # (about 3.1 mm above the box) may be as wide as the arc's chord there, less 0.6 mm at each end.
    claim, claim_size = fitted(
        lambda size: Line("claim").text(text, slogan, size, CREAM),
        1.9,
        2 * math.sqrt((tag_r - 0.6) ** 2 - (C - qr_top + 3.1) ** 2),
        "claim (round)",
    )
    claim_base = qr_top - 1.0 + claim.vertical()[1]
    em = 4.0
    mark_below = em * (1 - (display.ascent - display.descent + 1) / 2)  # the mark ends below the baseline
    lock_base = claim_base - text.cap * claim_size - 0.95 - mark_below
    elements.append(("lockup", "straight") + lockup(display, C, lock_base, em, "r"))
    elements.append(("claim", "straight") + claim.render(straight(C, claim_base, claim.width)))
    # URL on the bottom arc: its descenders (j, g) stay inside the safe circle.
    link = Line("url").text(url_face, url, 2.6, GOLD, tracking=URL_TRACK)
    url_r = r_safe - 0.15 + link.vertical()[1]
    elements.append(("url (bottom arc)", "arc") + link.render(arc_bottom(url_r, link.width)))
    parts += [e[2] for e in elements]
    parts.append(qr_svg(rows, C - box / 2, qr_top))
    cut = f'<circle cx="{num(C)}" cy="{num(C)}" r="{num(r_trim)}"/>'
    safe = f'<circle cx="{num(C)}" cy="{num(C)}" r="{num(r_safe)}"/>'
    geometry = {"shape": "round", "r_safe": r_safe, "qr": (C - box / 2, qr_top, C + box / 2, qr_top + box)}
    doc = svg_doc("Jahgenda sticker, round 50 mm", "\n".join(parts), cutline, cut, safe, guides)
    return doc, elements, geometry


def square_sticker(faces, rows, slogan, url, cutline, guides):
    """50 × 50 mm: tricolour stripes top and bottom (as on the site), lockup, tagline, claim, QR, URL."""
    display, text, url_face = faces
    parts = [f'<rect width="{num(CANVAS)}" height="{num(CANVAS)}" fill="{BG}"/>']
    # Tricolour stripes red | gold | green side by side, into the bleed; 1.6 mm of each remain after the cut.
    third = CANVAS / 3
    for y, h in ((0, BLEED + 1.6), (BLEED + TRIM - 1.6, BLEED + 1.6)):
        for i, col in enumerate((RED, GOLD, GREEN)):
            x, w = num(i * third), num(third)
            parts.append(f'<rect x="{x}" y="{num(y)}" width="{w}" height="{num(h)}" fill="{col}"/>')
    safe_top, safe_bottom = BLEED + SAFE_MM, BLEED + TRIM - SAFE_MM
    box = qr_box_size(rows)
    # From the bottom up: the URL on the safe line, the QR box above it.
    link = Line("url").text(url_face, url, 3.15, GOLD, tracking=URL_TRACK)
    url_hi, url_lo = link.vertical()
    url_base = safe_bottom - 0.1 + url_lo
    qr_bottom = url_base - url_hi - 1.05
    qr_top = qr_bottom - box
    # From the top down: lockup, tagline, and the claim centred in the room left above the QR box.
    em = 5.6
    lock_top = safe_top + 0.35
    lock_base = lock_top + em * (display.ascent - display.descent + 1) / 2
    elements = [("lockup", "straight") + lockup(display, C, lock_base, em, "s")]
    tag = tagline_line(text, 1.8)
    tag_base = lock_top + em + 1.45 + tag.vertical()[0]
    elements.append(("tagline", "straight") + tag.render(straight(C, tag_base, tag.width)))
    claim, _ = fitted(
        lambda size: Line("claim").text(text, slogan, size, CREAM),
        2.15,
        TRIM - 2 * SAFE_MM - 1,
        "claim (square)",
    )
    claim_hi, claim_lo = claim.vertical()
    claim_base = (tag_base + qr_top) / 2 + (claim_hi + claim_lo) / 2
    elements.append(("claim", "straight") + claim.render(straight(C, claim_base, claim.width)))
    elements.append(("url", "straight") + link.render(straight(C, url_base, link.width)))
    parts += [e[2] for e in elements]
    parts.append(qr_svg(rows, C - box / 2, qr_top))
    cut = f'<rect x="{num(BLEED)}" y="{num(BLEED)}" width="{num(TRIM)}" height="{num(TRIM)}" rx="2"/>'
    s0, s1 = BLEED + SAFE_MM, TRIM - 2 * SAFE_MM
    safe = f'<rect x="{num(s0)}" y="{num(s0)}" width="{num(s1)}" height="{num(s1)}"/>'
    geometry = {
        "shape": "square",
        "safe": (s0, s0, s0 + s1, s0 + s1),
        "qr": (C - box / 2, qr_top, C + box / 2, qr_bottom),
    }
    doc = svg_doc("Jahgenda sticker, square 50 mm", "\n".join(parts), cutline, cut, safe, guides)
    return doc, elements, geometry


def check_layout(name, elements, geometry):
    """Every outline point inside the safe line, outside the QR box (+ QR_GAP) and apart from the other
    lines (+ LINE_GAP). Points are the glyphs' control points – a hull around the real outline. Two lines
    are apart when their boxes are; on the round, a straight line keeps inside an arc's inner radius."""
    lines, ok = [], True
    qx0, qy0, qx1, qy1 = geometry["qr"]

    def box(pts):
        xs, ys = [p[0] for p in pts], [p[1] for p in pts]
        return min(xs), min(ys), max(xs), max(ys)

    def apart(a, b):
        (_, ka, _, pa), (_, kb, _, pb) = a, b
        if ka == kb:  # two straight lines, or the top and the bottom arc: their boxes
            ax0, ay0, ax1, ay1 = box(pa)
            bx0, by0, bx1, by1 = box(pb)
            return max(bx0 - ax1, ax0 - bx1, by0 - ay1, ay0 - by1)
        arc, flat = (pa, pb) if ka == "arc" else (pb, pa)
        top = sum(y for _, y in arc) / len(arc) < C
        near = [p for p in flat if (p[1] < C) == top] or [(C, C)]
        return min(math.hypot(x - C, y - C) for x, y in arc) - max(math.hypot(x - C, y - C) for x, y in near)

    for el in elements:
        label, _, _, pts = el
        if geometry["shape"] == "round":
            safe_margin = min(geometry["r_safe"] - math.hypot(x - C, y - C) for x, y in pts)
        else:
            sx0, sy0, sx1, sy1 = geometry["safe"]
            safe_margin = min(min(x - sx0, sx1 - x, y - sy0, sy1 - y) for x, y in pts)
        qr_margin = min(max(qx0 - x, x - qx1, qy0 - y, y - qy1) for x, y in pts)
        others = [apart(el, other) for other in elements if other is not el]
        gap = min(others) if others else 99.0
        good = safe_margin >= 0 and qr_margin >= QR_GAP and gap >= LINE_GAP
        ok = ok and good
        lines.append(
            f"layout: {name:<6} {label:<17} {'ok ' if good else 'BAD'} {safe_margin:5.2f} mm inside the safe "
            f"line, {qr_margin:5.2f} mm from the QR box, {gap:5.2f} mm from the next line"
        )
    # The white QR box (corners rounded 1.2 mm) inside the safe line as well.
    if geometry["shape"] == "round":
        corners = [(x, y) for x in (qx0 + 1.2, qx1 - 1.2) for y in (qy0 + 1.2, qy1 - 1.2)]
        box_margin = geometry["r_safe"] - max(math.hypot(x - C, y - C) for x, y in corners) - 1.2
    else:
        sx0, sy0, sx1, sy1 = geometry["safe"]
        box_margin = min(qx0 - sx0, sx1 - qx1, qy0 - sy0, sy1 - qy1)
    ok = ok and box_margin >= 0
    verdict = "ok " if box_margin >= 0 else "BAD"
    lines.append(f"layout: {name:<6} {'QR box':<17} {verdict} {box_margin:5.2f} mm inside the safe line")
    return lines, ok


# --------------------------------------------------------------------------- Chrome


def find_chrome():
    for cand in CHROME_CANDIDATES:
        if not cand:
            continue
        if os.path.isfile(cand) and os.access(cand, os.X_OK):
            return cand
        found = shutil.which(cand)
        if found:
            return found
    return None


def chrome(chrome_bin, args, tmp, output, timeout=90):
    """Run headless Chrome until `output` is completely written, then stop it.

    Chrome on macOS sometimes keeps running after --screenshot/--print-to-pdf has finished
    (updater/crash-handler children), so instead of waiting for the exit code we wait for a
    complete file (PNG IEND / PDF %%EOF trailer) and terminate the process ourselves.
    """
    cmd = [
        chrome_bin,
        "--headless=new",
        "--disable-gpu",
        "--hide-scrollbars",
        "--no-first-run",
        "--no-default-browser-check",
        "--disable-background-networking",
        "--disable-component-update",
        f"--user-data-dir={tmp / 'chrome-profile'}",
        *args,
    ]
    output = Path(output)
    if output.exists():
        output.unlink()
    trailer = b"IEND\xaeB`\x82" if output.suffix == ".png" else b"%%EOF"
    proc = subprocess.Popen(cmd, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    try:
        deadline = time.monotonic() + timeout
        while time.monotonic() < deadline:
            if output.exists() and output.stat().st_size > 0:
                with output.open("rb") as fh:
                    fh.seek(-64, os.SEEK_END) if output.stat().st_size > 64 else None
                    tail = fh.read()
                if trailer in tail:
                    time.sleep(0.3)  # let Chrome close the file handle
                    return
            if proc.poll() is not None:
                break
            time.sleep(0.2)
        if not (output.exists() and output.stat().st_size > 0):
            sys.exit(f"Chrome did not produce {output.name} (exit code {proc.poll()})")
    finally:
        if proc.poll() is None:
            proc.terminate()
            try:
                proc.wait(timeout=5)
            except subprocess.TimeoutExpired:
                proc.kill()


def wrap_sticker_html(svg):
    """One sticker per PDF page. Chrome rounds page sizes to 1/60 inch (56 mm → 56.13 mm), so the
    56 mm artwork is centred on the page: the 0.07 mm on each side disappears in the bleed."""
    return (
        "<!doctype html><html><head><meta charset='utf-8'><style>"
        f"@page{{size:{CANVAS}mm {CANVAS}mm;margin:0}}html,body{{margin:0;padding:0;background:#fff}}"
        "body{width:100vw;height:100vh;display:grid;place-items:center;overflow:hidden}"
        f"svg{{display:block;width:{CANVAS}mm;height:{CANVAS}mm}}"
        f"</style></head><body>{svg}</body></html>"
    )


def wrap_preview_html(svg, px):
    return (
        "<!doctype html><html><head><meta charset='utf-8'><style>"
        f"html,body{{margin:0;padding:0;background:#e8e2d6;width:{px}px;height:{px}px;overflow:hidden}}"
        f"svg{{display:block;width:{px}px;height:{px}px}}"
        f"</style></head><body>{svg}</body></html>"
    )


def sheet_html(svg_round, svg_square, slogan):
    """A4 portrait test sheet: 3 × 5 stickers at true size (8 round, 7 square), each shown with the
    cut line and 1 mm of bleed, plus a 100 mm scale bar. 24 stickers would not fit on A4 at 50 mm."""
    cols, rows_n, gap = 3, 5, 3.0
    cell = TRIM + 2  # 1 mm of bleed visible around the cut line
    crop = (CANVAS - cell) / 2
    grid_w = cols * cell + (cols - 1) * gap
    grid_h = rows_n * cell + (rows_n - 1) * gap
    left = (210 - grid_w) / 2
    top = 12.0
    cells = []
    for i in range(cols * rows_n):
        r, c = divmod(i, cols)
        svg = svg_round if i % 2 == 0 else svg_square
        cells.append(
            f'<div class="cell" style="left:{left + c * (cell + gap):.2f}mm;'
            f'top:{top + r * (cell + gap):.2f}mm">{svg}</div>'
        )
    foot_y = top + grid_h + 3
    return (
        "<!doctype html><html><head><meta charset='utf-8'><style>"
        "@page{size:A4 portrait;margin:0}html,body{margin:0;padding:0;background:#fff;"
        f"font-family:{SHEET_FONT};color:#333;overflow:hidden}}"
        ".page{position:relative;width:210mm;height:296mm;overflow:hidden}"
        f".cell{{position:absolute;width:{cell}mm;height:{cell}mm;overflow:hidden}}"
        f".cell svg{{position:absolute;left:-{crop}mm;top:-{crop}mm;width:{CANVAS}mm;height:{CANVAS}mm}}"
        ".cap{position:absolute;left:0;right:0;text-align:center;font-size:8pt}"
        ".ruler{position:absolute;height:3mm;width:100mm;border:0.3mm solid #333;border-top:0;"
        "background:repeating-linear-gradient(to right,#333 0,#333 0.3mm,transparent 0.3mm,transparent 10mm)}"
        "</style></head><body><div class='page'>"
        "<div class='cap' style='top:5mm'><b>Jahgenda sticker test sheet</b> – 50 mm round / square "
        f"at true size, dashed line = cut. Print at 100 % (no “fit to page”). Slogan: {esc(slogan)}</div>"
        f"{''.join(cells)}"
        f"<div class='ruler' style='left:{left:.2f}mm;top:{foot_y:.2f}mm'></div>"
        f"<div class='cap' style='top:{foot_y + 0.5:.2f}mm;left:{left + 103:.2f}mm;"
        "right:auto;text-align:left'>"
        "← 100 mm scale bar (10 mm ticks): measure it to check that the printer did not scale the page</div>"
        "</div></body></html>"
    )


# --------------------------------------------------------------------------- verification


def verify(out, tmp):
    """Decode the preview PNGs with a tiny Swift/Vision tool (macOS only, compiled into .venv-stickers)."""
    src = ROOT / "scripts" / "qr_decode.swift"
    binary = VENV / "qrdecode"
    if sys.platform != "darwin" or not shutil.which("swiftc"):
        print(
            "verify: needs macOS with swiftc (Xcode command line tools); "
            "skipped – scan the printed sheet with a phone"
        )
        return None
    if not binary.exists() or binary.stat().st_mtime < src.stat().st_mtime:
        VENV.mkdir(exist_ok=True)
        print("verify: compiling scripts/qr_decode.swift (first time takes a minute) …")
        subprocess.run(["swiftc", "-O", "-o", str(binary), str(src)], check=True, timeout=600)
    ok = True
    for name in ("preview-round-50.png", "preview-square-50.png"):
        res = subprocess.run([str(binary), str(out / name)], capture_output=True, text=True, timeout=60)
        line = (res.stdout or res.stderr).strip()
        print(f"verify: {name}: {line}")
        ok = ok and res.returncode == 0
    return ok


# --------------------------------------------------------------------------- main


def main():
    global BLEED, CANVAS, C
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--slogan", default="Alli Reggae-Shows. Ei Site.", help="one line from data/slogans.json")
    ap.add_argument("--url", default="jahgenda.ch", help="the URL printed in gold")
    ap.add_argument("--link", default="https://jahgenda.ch", help="what the QR code encodes")
    ap.add_argument("--bleed", type=float, default=3.0, help="bleed in mm on every side (default 3)")
    ap.add_argument(
        "--no-cutline", action="store_true", help="omit the magenta cut line (for printers that want none)"
    )
    ap.add_argument(
        "--guides",
        action="store_true",
        help="draw the safe line (cyan) for checking – review only, use with --out elsewhere",
    )
    ap.add_argument("--no-pdf", action="store_true", help="SVGs only, do not run Chrome")
    ap.add_argument(
        "--verify", action="store_true", help="decode the QR in the PNG previews (macOS, Swift/Vision)"
    )
    ap.add_argument("--out", type=Path, default=OUT_DEFAULT)
    args = ap.parse_args()
    BLEED = args.bleed
    CANVAS = TRIM + 2 * BLEED
    C = CANVAS / 2
    if args.guides and args.out.resolve() == OUT_DEFAULT.resolve():
        sys.exit(
            "--guides draws the safe line into the files: write them elsewhere (--out /tmp/stickers-guides)"
        )

    slogans = json.loads((ROOT / "data" / "slogans.json").read_text(encoding="utf-8"))["slogans"]
    if args.slogan not in slogans:
        print(f"warning: slogan {args.slogan!r} is not in data/slogans.json", file=sys.stderr)

    need_type_tools()
    faces = (Face(FONT_DISPLAY), Face(FONT_TEXT), Face(FONT_URL))
    print("type (outlined):", ", ".join(f.name for f in faces))

    out = args.out
    out.mkdir(parents=True, exist_ok=True)
    rows, designator = qr_matrix(args.link, out / "qr-jahgenda.txt")
    module = QR_MM / len(rows)
    print(
        f"QR {designator}: {len(rows)}×{len(rows)} modules, {module:.2f} mm/module, symbol {QR_MM} mm, "
        f"box {qr_box_size(rows):.1f} mm incl. {QUIET}-module quiet zone"
    )
    if module < 0.5:
        sys.exit("QR modules would be smaller than 0.5 mm – shorten the link")

    cutline = not args.no_cutline
    svg_round, elements_round, geo_round = round_sticker(
        faces, rows, args.slogan, args.url, cutline, args.guides
    )
    svg_square, elements_square, geo_square = square_sticker(
        faces, rows, args.slogan, args.url, cutline, args.guides
    )
    report_r, ok_r = check_layout("round", elements_round, geo_round)
    report_s, ok_s = check_layout("square", elements_square, geo_square)
    print("\n".join(report_r + report_s))
    if not (ok_r and ok_s):
        sys.exit(
            "layout check failed: type outside the safe line, too close to the QR code or to another line"
        )
    (out / "sticker-round-50.svg").write_text(svg_round, encoding="utf-8")
    (out / "sticker-square-50.svg").write_text(svg_square, encoding="utf-8")
    written = ["sticker-round-50.svg", "sticker-square-50.svg", "qr-jahgenda.txt"]

    if args.no_pdf:
        print("written:", ", ".join(written))
        return
    chrome_bin = find_chrome()
    if not chrome_bin:
        print(
            "Chrome not found (set CHROME=/path/to/chrome) – SVGs written, PDFs/PNGs skipped", file=sys.stderr
        )
        return

    with tempfile.TemporaryDirectory(prefix="jahgenda-stickers-") as td:
        tmp = Path(td)
        inline_round = svg_round.split("?>\n", 1)[1]  # drop the XML prolog for inline use
        inline_square = svg_square.split("?>\n", 1)[1]
        jobs = {
            "sticker-round-50.pdf": wrap_sticker_html(inline_round),
            "sticker-square-50.pdf": wrap_sticker_html(inline_square),
            "sheet-a4.pdf": sheet_html(inline_round, inline_square, args.slogan),
        }
        for name, html in jobs.items():
            page = tmp / (name + ".html")
            page.write_text(html, encoding="utf-8")
            chrome(
                chrome_bin,
                ["--no-pdf-header-footer", f"--print-to-pdf={out / name}", page.as_uri()],
                tmp,
                out / name,
            )
            written.append(name)
        px = 600
        for name, svg in (("preview-round-50.png", inline_round), ("preview-square-50.png", inline_square)):
            page = tmp / (name + ".html")
            page.write_text(wrap_preview_html(svg, px), encoding="utf-8")
            chrome(
                chrome_bin,
                [f"--window-size={px},{px}", f"--screenshot={out / name}", page.as_uri()],
                tmp,
                out / name,
            )
            written.append(name)
        print("written:", ", ".join(written))
        if args.verify and verify(out, tmp) is False:
            sys.exit("QR verification failed")


if __name__ == "__main__":
    main()
