#!/usr/bin/env python3
"""Jahgenda sticker direction «die-cut mark» (panel work, not in the repo).

One idea in three cuts: the Swiss cross of the Jahgenda logo, filled with the red / gold / green
stripes (red top arm, gold bar, green bottom arm), with JAHGENDA.CH set across the gold bar.

  cross-diecut   the cross itself is the sticker (contour cut, cream border)
  cross-round    the same cross on a warm-black disc, ø 50 mm, «JAH WEISS, / WO'S LAUFT.» in the corners
  cross-square   the same cross on a warm-black square 50 × 50 mm, REGGAE / DUB / SKA + a tiny QR

All type is Anton (OFL, the site's display face, from public/img/fonts/jahdisplay.woff2), converted to
outlines here, so the SVGs carry no <text> at all. Canvas 56 × 56 mm (50 mm trim + 3 mm bleed), viewBox
in millimetres.

Run with the panel venv:  PYTHONPATH=work/pylib ../venv/bin/python work/make_cross.py
"""

import math
import subprocess
import sys
from pathlib import Path

import segno
import uharfbuzz as hb
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.transformPen import TransformPen
from fontTools.ttLib import TTFont

HERE = Path(__file__).resolve().parent
OUT = HERE.parent
FONT = HERE / "anton-from-repo.ttf"

# tokens.css
BG = "#14110e"
CREAM = "#f3ead8"
RED = "#d8342f"
GOLD = "#f2b632"
GREEN = "#1e8f4e"
INK = "#14110e"  # --on-gold
QR_INK = "#000000"  # K only
CUT = "#ff00ff"

CANVAS = 56.0
BLEED = 3.0
C = CANVAS / 2

# ------------------------------------------------------------------ type → outlines

_tt = TTFont(FONT)
_gs = _tt.getGlyphSet()
_order = _tt.getGlyphOrder()
_hbfont = hb.Font(hb.Face(hb.Blob.from_file_path(str(FONT))))
CAP = _tt["OS/2"].sCapHeight  # 1760 / 2048


def shape(s):
    buf = hb.Buffer()
    buf.add_str(s)
    buf.guess_segment_properties()
    hb.shape(_hbfont, buf, {"kern": True, "liga": False})
    return [(_order[i.codepoint], p.x_advance, p.x_offset, p.y_offset) for i, p in zip(buf.glyph_infos, buf.glyph_positions)]


def text_width(s, cap, track=0.0):
    """Width in mm of s at cap height `cap` mm, tracking in em."""
    k = cap / CAP
    g = shape(s)
    upm = _tt["head"].unitsPerEm
    return (sum(a for _, a, _, _ in g) + track * upm * (len(g) - 1)) * k


def text_d(s, x, baseline, cap, anchor="start", track=0.0):
    """SVG path data for s, caps `cap` mm tall, baseline at `baseline`."""
    k = cap / CAP
    upm = _tt["head"].unitsPerEm
    w = text_width(s, cap, track)
    x0 = {"start": x, "middle": x - w / 2, "end": x - w}[anchor]
    pen = SVGPathPen(_gs, ntos=lambda v: f"{v:.3f}".rstrip("0").rstrip("."))
    cur = 0.0
    for name, adv, xo, yo in shape(s):
        tp = TransformPen(pen, (k, 0, 0, -k, x0 + (cur + xo) * k, baseline - yo * k))
        _gs[name].draw(tp)
        cur += adv + track * upm
    return pen.getCommands()


def text(s, x, baseline, cap, fill, anchor="start", track=0.0):
    return f'<path fill="{fill}" d="{text_d(s, x, baseline, cap, anchor, track)}"/>'


# ------------------------------------------------------------------ geometry


def f(v):
    return f"{v:.3f}".rstrip("0").rstrip(".")


def rounded_poly(pts, radii):
    """Closed path through pts (all corners 90°), each corner rounded with its radius (0 = sharp)."""
    n = len(pts)
    d = []
    for i in range(n):
        p0, p1, p2 = pts[i - 1], pts[i], pts[(i + 1) % n]
        r = radii[i]
        din = ((p1[0] - p0[0]), (p1[1] - p0[1]))
        dout = ((p2[0] - p1[0]), (p2[1] - p1[1]))
        lin = math.hypot(*din)
        lout = math.hypot(*dout)
        din = (din[0] / lin, din[1] / lin)
        dout = (dout[0] / lout, dout[1] / lout)
        a = (p1[0] - din[0] * r, p1[1] - din[1] * r)
        b = (p1[0] + dout[0] * r, p1[1] + dout[1] * r)
        cross = din[0] * dout[1] - din[1] * dout[0]
        sweep = 1 if cross > 0 else 0
        d.append(("M" if i == 0 else "L") + f"{f(a[0])} {f(a[1])}")
        if r > 0:
            d.append(f"A{f(r)} {f(r)} 0 0 {sweep} {f(b[0])} {f(b[1])}")
    return "".join(d) + "Z"


def cross_pts(cx, cy, T, w):
    L, h = T / 2, w / 2
    rel = [(-h, -L), (h, -L), (h, -h), (L, -h), (L, h), (h, h), (h, L), (-h, L), (-h, h), (-L, h), (-L, -h), (-h, -h)]
    return [(cx + x, cy + y) for x, y in rel]


CONVEX = [1, 1, 0, 1, 1, 0, 1, 1, 0, 1, 1, 0]


def cross_d(cx, cy, T, w, r_out=0.0, r_in=0.0):
    return rounded_poly(cross_pts(cx, cy, T, w), [r_out if c else r_in for c in CONVEX])


def striped_cross(cx, cy, T, w, r=0.0, uid="x"):
    """Red top arm, gold bar, green bottom arm. Stripe edges = bar edges. Overlaps 0.3 mm under gold (trap)."""
    L, h = T / 2, w / 2
    return (
        f'<clipPath id="cl-{uid}"><path d="{cross_d(cx, cy, T, w, r, 0)}"/></clipPath>'
        f'<g clip-path="url(#cl-{uid})">'
        f'<rect x="{f(cx - L)}" y="{f(cy - L)}" width="{f(T)}" height="{f(L - h + 0.3)}" fill="{RED}"/>'
        f'<rect x="{f(cx - L)}" y="{f(cy + h - 0.3)}" width="{f(T)}" height="{f(L - h + 0.3)}" fill="{GREEN}"/>'
        f'<rect x="{f(cx - L)}" y="{f(cy - h)}" width="{f(T)}" height="{f(w)}" fill="{GOLD}"/>'
        f"</g>"
    )


def svg(body, title, defs=""):
    return (
        f'<svg xmlns="http://www.w3.org/2000/svg" width="{f(CANVAS)}mm" height="{f(CANVAS)}mm" '
        f'viewBox="0 0 {f(CANVAS)} {f(CANVAS)}"><title>{title}</title>{defs}{body}</svg>\n'
    )


def cutline(d):
    return (
        f'<g id="cutline"><path d="{d}" fill="none" stroke="{CUT}" stroke-width="0.25" '
        f'stroke-dasharray="1 0.6"/></g>'
    )


# ------------------------------------------------------------------ variants

URL = "JAHGENDA.CH"
TRACK = 0.01  # the site's letter-spacing on the wordmark


def bands(clip, red_bottom, green_top, uid):
    """Red / gold / green bands across the whole canvas, clipped. The gold band is red_bottom..green_top."""
    return (
        f'<clipPath id="bk-{uid}">{clip}</clipPath><g clip-path="url(#bk-{uid})">'
        f'<rect width="{CANVAS}" height="{f(red_bottom + 0.3)}" fill="{RED}"/>'
        f'<rect y="{f(green_top - 0.3)}" width="{CANVAS}" height="{f(CANVAS - green_top + 0.3)}" fill="{GREEN}"/>'
        f'<rect y="{f(red_bottom)}" width="{CANVAS}" height="{f(green_top - red_bottom)}" fill="{GOLD}"/></g>'
    )


def url_on_bar(T, pad, cap_max):
    cap = min(cap_max, (T - 2 * pad) / text_width(URL, 1.0, TRACK))
    return text(URL, C, C + cap / 2, cap, INK, "middle", TRACK), cap


def corner_words(words, w, cap, fill, gap):
    """Four words in the inner corners of a cross of arm width w: TL, TR (on top of the bar), BL, BR."""
    g = w / 2 + gap
    tl, tr, bl, br = words
    return "".join([
        text(tl, C - g, C - g, cap, fill, "end", 0.02),
        text(tr, C + g, C - g, cap, fill, "start", 0.02),
        text(bl, C - g, C + g + cap, cap, fill, "end", 0.02),
        text(br, C + g, C + g + cap, cap, fill, "start", 0.02),
    ])


def diecut():
    """The cross is the sticker: the cream Swiss cross of the logo (official proportions) inside a 4 mm
    tricolour frame – red top, gold band behind the bar, green bottom – and the cut follows the frame."""
    Ti, wi, frame = 42.0, 12.6, 4.0
    T, w = Ti + 2 * frame, wi + 2 * frame  # 50 x 20.6
    halo = frame
    bleed_d = cross_d(C, C, T + 2 * BLEED, w + 2 * BLEED, 2.0 + BLEED, 0.0)
    body = [bands(f'<path d="{bleed_d}"/>', C - wi / 2 - halo, C + wi / 2 + halo, "d")]
    body.append(f'<path d="{cross_d(C, C, Ti, wi, 0.0, 0.0)}" fill="{CREAM}"/>')
    t, cap = url_on_bar(Ti, 2.3, 7.0)
    body.append(t)
    cut_d = cross_d(C, C, T, w, 2.0, 1.5)
    return "".join(body), cut_d, {"cap": round(cap, 2), "cut": f"{T} x {w} mm", "inner": f"{Ti} x {wi}"}


def roundv(words=("JAH", "WEISS,", "WO'S", "LAUFT.")):
    T, w = 40.0, 12.0
    halo = 4.2  # gold visible above / below the bar, like the logo (4.5 / 64 of the mark)
    body = [bands(f'<circle cx="{C}" cy="{C}" r="{25 + BLEED}"/>', C - w / 2 - halo, C + w / 2 + halo, "r")]
    body.append(f'<path d="{cross_d(C, C, T, w)}" fill="{CREAM}"/>')
    t, cap = url_on_bar(T, 2.2, 6.6)
    body.append(t)
    meta = {"cap": round(cap, 2)}
    if words:
        wc, gx, gy = 2.9, w / 2 + 1.5, w / 2 + halo + 1.5
        tl, tr, bl, br = words
        body.append(text(tl, C - gx, C - gy, wc, CREAM, "end", 0.03))
        body.append(text(tr, C + gx, C - gy, wc, CREAM, "start", 0.03))
        body.append(text(bl, C - gx, C + gy + wc, wc, CREAM, "end", 0.03))
        body.append(text(br, C + gx, C + gy + wc, wc, CREAM, "start", 0.03))
        meta["word_cap"] = wc
    cut_d = f"M{C - 25} {C}a25 25 0 1 0 50 0a25 25 0 1 0 -50 0Z"
    return "".join(body), cut_d, meta


def qr_tile(x, y, size, link, quiet_mm, rx=0.8):
    q = segno.make(link, error="q", micro=False)
    m = [[1 if v else 0 for v in row] for row in q.matrix]
    n = len(m)
    mod = (size - 2 * quiet_mm) / n
    d = []
    for r, row in enumerate(m):
        c = 0
        while c < n:
            if row[c]:
                s = c
                while c < n and row[c]:
                    c += 1
                d.append(f"M{f(x + quiet_mm + s * mod)} {f(y + quiet_mm + r * mod)}h{f((c - s) * mod)}v{f(mod)}h{f(-(c - s) * mod)}z")
            else:
                c += 1
    tile = f'<rect x="{f(x)}" y="{f(y)}" width="{f(size)}" height="{f(size)}" rx="{rx}" fill="{CREAM}"/>'
    return tile + f'<path fill="{QR_INK}" d="{"".join(d)}"/>', q.designator, n, mod


def squarev(with_qr=False):
    T, w = 42.0, 12.6
    halo = 4.4
    body = [bands(f'<rect width="{CANVAS}" height="{CANVAS}"/>', C - w / 2 - halo, C + w / 2 + halo, "s")]
    body.append(f'<path d="{cross_d(C, C, T, w)}" fill="{CREAM}"/>')
    t, cap = url_on_bar(T, 2.4, 7.0)
    body.append(t)
    meta = {"cap": round(cap, 2)}
    if with_qr:
        size = 15.0
        x0 = C + w / 2 + 1.3  # 1.3 mm off the cross, symbol inside the 3 mm safe line
        tile, des, n, mod = qr_tile(x0, x0, size, "https://jahgenda.ch", 1.25)
        body.append(tile)
        meta.update(qr=des, modules=n, module_mm=round(mod, 3), tile_mm=size)
    cut_d = "M3 3H53V53H3Z"
    return "".join(body), cut_d, meta


# ------------------------------------------------------------------ output


def render(svg_path, png_path, px, bg=None):
    args = ["rsvg-convert", "-w", str(px), "-h", str(px), "-o", str(png_path)]
    if bg:
        args += ["-b", bg]
    subprocess.run(args + [str(svg_path)], check=True)


def main():
    variants = {
        "cross-diecut": diecut(),
        "cross-round": roundv(),
        "cross-round-plain": roundv(None),
        "cross-square": squarev(False),
        "cross-square-qr": squarev(True),
    }
    for name, (body, cut_d, meta) in variants.items():
        title = f"Jahgenda sticker {name}"
        (OUT / f"{name}.svg").write_text(svg(body, title))
        (OUT / f"{name}-cutline.svg").write_text(svg(body + cutline(cut_d), title + " (with cut line)"))
        (HERE / f"{name}.cut.txt").write_text(cut_d)
        veil = (f'<path fill-rule="evenodd" fill="#e7e3dd" fill-opacity="0.72" '
                f'd="M0 0H{CANVAS}V{CANVAS}H0Z{cut_d}"/>')
        (HERE / f"{name}.preview.svg").write_text(svg(body + veil, title + " (preview, bleed faded)"))
        render(HERE / f"{name}.preview.svg", OUT / f"preview-{name}.png", 1200, "#e7e3dd")
        print(name, meta)


if __name__ == "__main__":
    main()
