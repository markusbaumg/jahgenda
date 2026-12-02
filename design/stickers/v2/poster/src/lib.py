"""Geometry helpers for the gig-poster stickers: Anton text as outlines (shapely, mm), shapes, SVG output.

Everything is in millimetres on a 56 x 56 mm canvas (50 mm trim + 3 mm bleed), y pointing down.
"""

import math
from pathlib import Path

import uharfbuzz as hb
from fontTools.pens.basePen import BasePen
from fontTools.ttLib import TTFont
from shapely import affinity
from shapely.geometry import MultiPolygon, Polygon, box
from shapely.geometry.polygon import orient
from shapely.ops import unary_union

HERE = Path(__file__).resolve().parent
FONT_PATH = HERE / "anton.ttf"  # Anton Regular (OFL), converted from the repo's jahdisplay.woff2

# tokens.css
BG = "#14110e"
SURFACE = "#221c17"
CREAM = "#f3ead8"
RED = "#d8342f"
GOLD = "#f2b632"
GREEN = "#1e8f4e"
BLACK = "#000000"
WHITE = "#ffffff"
CUT = "#ff00ff"

CANVAS = 56.0
C = CANVAS / 2
TRIM = 50.0

_font = TTFont(FONT_PATH)
_upm = _font["head"].unitsPerEm
_gs = _font.getGlyphSet()
_blob = hb.Blob.from_file_path(str(FONT_PATH))
_hbface = hb.Face(_blob)
_hbfont = hb.Font(_hbface)
CAP = _font["OS/2"].sCapHeight / _upm  # 0.859 em


class _PolyPen(BasePen):
    """Flattens a glyph into closed rings (font units, y up)."""

    def __init__(self, glyphset, steps=12):
        super().__init__(glyphset)
        self.rings, self.cur, self.steps = [], [], steps

    def _moveTo(self, p):
        self.cur = [p]

    def _lineTo(self, p):
        self.cur.append(p)

    def _curveToOne(self, p1, p2, p3):
        p0 = self.cur[-1]
        for i in range(1, self.steps + 1):
            t = i / self.steps
            mt = 1 - t
            x = mt**3 * p0[0] + 3 * mt * mt * t * p1[0] + 3 * mt * t * t * p2[0] + t**3 * p3[0]
            y = mt**3 * p0[1] + 3 * mt * mt * t * p1[1] + 3 * mt * t * t * p2[1] + t**3 * p3[1]
            self.cur.append((x, y))

    def _qCurveToOne(self, p1, p2):
        p0 = self.cur[-1]
        for i in range(1, self.steps + 1):
            t = i / self.steps
            mt = 1 - t
            x = mt * mt * p0[0] + 2 * mt * t * p1[0] + t * t * p2[0]
            y = mt * mt * p0[1] + 2 * mt * t * p1[1] + t * t * p2[1]
            self.cur.append((x, y))

    def _closePath(self):
        if len(self.cur) > 2:
            self.rings.append(self.cur)
        self.cur = []

    _endPath = _closePath


_glyph_cache = {}


def glyph_geom(name):
    """Glyph as a shapely (Multi)Polygon in font units, y up. Even-odd from ring nesting."""
    if name in _glyph_cache:
        return _glyph_cache[name]
    pen = _PolyPen(_gs)
    _gs[name].draw(pen)
    from shapely.geometry import LinearRing

    pos, neg = [], []
    for r in pen.rings:
        if len(r) < 3:
            continue
        ring = LinearRing(r)
        poly = Polygon(r).buffer(0)
        if poly.is_empty:
            continue
        # TrueType: outer contours clockwise (y up), counters counter-clockwise
        (neg if ring.is_ccw else pos).append(poly)
    geom = unary_union(pos).difference(unary_union(neg)) if pos else Polygon()
    _glyph_cache[name] = geom
    return geom


def shape(text, tracking=0.0):
    """[(glyph name, x offset in em)] and total advance in em, kerned by HarfBuzz (GPOS)."""
    buf = hb.Buffer()
    buf.add_str(text)
    buf.guess_segment_properties()
    hb.shape(_hbfont, buf, {"kern": True, "liga": True})
    out, x = [], 0.0
    infos, poss = buf.glyph_infos, buf.glyph_positions
    for i, (info, pos) in enumerate(zip(infos, poss)):
        name = _font.getGlyphName(info.codepoint)
        out.append((name, x + pos.x_offset / _upm))
        x += pos.x_advance / _upm
        if i < len(infos) - 1:
            x += tracking
    return out, x


def text_geom(text, size, tracking=0.0):
    """Text outline at font size `size` mm, origin at baseline-left, y down (SVG)."""
    glyphs, adv = shape(text, tracking)
    parts = []
    for name, x in glyphs:
        g = glyph_geom(name)
        if g.is_empty:
            continue
        g = affinity.scale(g, xfact=size / _upm, yfact=-size / _upm, origin=(0, 0))
        g = affinity.translate(g, xoff=x * size)
        parts.append(g)
    return unary_union(parts) if parts else Polygon(), adv * size


def place(geom, x=0.0, y=0.0, anchor="start", ink=True, sx=1.0):
    """Move a text geom so its (ink) box is anchored at x (start/middle/end) on baseline y."""
    if sx != 1.0:
        geom = affinity.scale(geom, xfact=sx, yfact=1.0, origin=(0, 0))
    minx, _, maxx, _ = geom.bounds
    w = maxx - minx
    if anchor == "start":
        dx = x - minx
    elif anchor == "middle":
        dx = x - (minx + w / 2)
    else:
        dx = x - maxx
    return affinity.translate(geom, xoff=dx, yoff=y)


def fit(text, width=None, cap=None, tracking=0.0, sx=1.0):
    """Text geom whose ink width is `width` mm (or cap height `cap` mm). Returns (geom at baseline 0, size)."""
    g, _ = text_geom(text, 100.0, tracking)
    if sx != 1.0:
        g = affinity.scale(g, xfact=sx, yfact=1.0, origin=(0, 0))
    minx, miny, maxx, maxy = g.bounds
    if width is not None:
        k = width / (maxx - minx)
    else:
        k = cap / (CAP * 100.0)
    g = affinity.scale(g, xfact=k, yfact=k, origin=(0, 0))
    return g, 100.0 * k


def ink_box(g):
    return g.bounds


def text_on_arc(text, size, radius, center_deg, cx=C, cy=C, tracking=0.0, outside=True):
    """Glyphs set on a circle: baseline on `radius`, centred on `center_deg` (0 = top, clockwise).
    outside=True: letters stand on the arc reading clockwise (top arc). False: bottom arc, reading left->right."""
    glyphs, adv = shape(text, tracking)
    total = adv * size
    parts = []
    names = [n for n, _ in glyphs]
    xs = [x * size for _, x in glyphs]
    # advance of each glyph
    advs = []
    for i in range(len(glyphs)):
        nxt = xs[i + 1] if i + 1 < len(glyphs) else total
        advs.append(nxt - xs[i])
    for name, x, a in zip(names, xs, advs):
        g = glyph_geom(name)
        if g.is_empty:
            continue
        g = affinity.scale(g, xfact=size / _upm, yfact=-size / _upm, origin=(0, 0))
        mid = x + a / 2 - total / 2  # arc length from centre
        g = affinity.translate(g, xoff=-a / 2)  # glyph centre at origin, baseline y=0
        if outside:
            ang = center_deg + math.degrees(mid / radius)
            g = affinity.translate(g, yoff=-radius)
            g = affinity.rotate(g, ang, origin=(0, 0))
        else:
            ang = center_deg - math.degrees(mid / radius)
            # baseline outside the glyph: put the cap top on the inside -> glyph sits with baseline at r
            g = affinity.translate(g, yoff=radius)
            g = affinity.rotate(g, ang - 180, origin=(0, 0))
        g = affinity.translate(g, xoff=cx, yoff=cy)
        parts.append(g)
    return unary_union(parts)


def extrude(geom, dx, dy, step=0.05):
    """Solid block shadow: the shape swept along (dx, dy)."""
    n = max(1, int(math.hypot(dx, dy) / step))
    return unary_union([affinity.translate(geom, dx * i / n, dy * i / n) for i in range(n + 1)])


def starburst(cx, cy, r_out, r_in, n, rot=0.0):
    pts = []
    for i in range(2 * n):
        r = r_out if i % 2 == 0 else r_in
        a = math.radians(rot + i * 180.0 / n - 90)
        pts.append((cx + r * math.cos(a), cy + r * math.sin(a)))
    return Polygon(pts)


def circle(cx, cy, r, res=128):
    from shapely.geometry import Point

    return Point(cx, cy).buffer(r, resolution=res)


def rect(x, y, w, h):
    return box(x, y, x + w, y + h)


def rot(g, deg, origin=(C, C)):
    return affinity.rotate(g, deg, origin=origin)


# ----------------------------------------------------------------------------- SVG out


def _ring_d(coords):
    pts = list(coords)
    if len(pts) > 1 and pts[0] == pts[-1]:
        pts = pts[:-1]
    s = "M" + " L".join(f"{x:.3f} {y:.3f}" for x, y in pts) + " Z"
    return s


def d_of(geom):
    if geom.is_empty:
        return ""
    polys = geom.geoms if hasattr(geom, "geoms") else [geom]
    out = []
    for p in polys:
        if p.is_empty or not isinstance(p, Polygon):
            continue
        p = orient(p)
        out.append(_ring_d(p.exterior.coords))
        for h in p.interiors:
            out.append(_ring_d(h.coords))
    return " ".join(out)


def path(geom, fill, extra=""):
    d = d_of(geom)
    if not d:
        return ""
    return f'<path fill="{fill}" fill-rule="evenodd" d="{d}"{extra}/>'


def svg(body, title, cut=None, canvas=CANVAS):
    cut_g = ""
    if cut is not None:
        cut_g = (
            f'<g id="cutline"><path d="{d_of(cut)}" fill="none" stroke="{CUT}" stroke-width="0.25" '
            'stroke-dasharray="1 0.8"/></g>'
        )
    return (
        f'<svg xmlns="http://www.w3.org/2000/svg" width="{canvas}mm" height="{canvas}mm" '
        f'viewBox="0 0 {canvas} {canvas}">\n<title>{title}</title>\n{body}\n{cut_g}\n</svg>\n'
    )


def qr_rows(link, error="m", version=None):
    import segno

    q = segno.make(link, error=error, version=version, boost_error=False)
    return [[1 if v else 0 for v in row] for row in q.matrix], q.designator


def qr_geom(rows, x, y, module):
    """Dark modules as rectangles (row runs merged), top-left at (x, y)."""
    rects = []
    for j, row in enumerate(rows):
        i = 0
        while i < len(row):
            if row[i]:
                k = i
                while k < len(row) and row[k]:
                    k += 1
                rects.append(box(x + i * module, y + j * module, x + k * module, y + (j + 1) * module))
                i = k
            else:
                i += 1
    return unary_union(rects)


def safe_overflow(geom, kind, margin=3.0):
    """How far (mm) `geom` reaches beyond the safe line (trim inset by `margin`). <= 0 is fine."""
    if geom.is_empty:
        return -99.0
    if kind == "round":
        r = TRIM / 2 - margin
        pts = []
        polys = geom.geoms if hasattr(geom, "geoms") else [geom]
        for p in polys:
            pts.extend(p.exterior.coords)
        return max(math.hypot(x - C, y - C) for x, y in pts) - r
    lo, hi = 3 + margin, 3 + TRIM - margin
    x0, y0, x1, y1 = geom.bounds
    return max(lo - x0, lo - y0, x1 - hi, y1 - hi)


def rotg(geom, deg):
    return affinity.rotate(geom, deg, origin=(C, C))
