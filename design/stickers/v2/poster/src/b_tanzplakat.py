"""Variant B, square 50x50: «Tanzplakat» – a dance poster in miniature. Flat tricolour blocks, the site
lockup stacked (mark + JAH / GENDA) at full width with sign-painter shades, the claim on a red head band,
the address on a green foot band."""

import sys

sys.path.insert(0, __file__.rsplit("/", 1)[0])
from lib import *

NAME, KIND, TITLE = "b-tanzplakat-square-50", "square", "Jahgenda sticker B – Tanzplakat (square 50 mm)"
CLAIM = "ALLI REGGAE-SHOWS. EI SITE."


def logo_mark(x, y, s):
    """The site's logo #10 (64-unit grid): tricolour stripes, cream Swiss cross, rounded square."""
    k = s / 64.0
    clip = rect(x, y, s, s).buffer(-12 * k, join_style=1).buffer(12 * k, join_style=1)
    red = rect(x, y, s, 22 * k).intersection(clip)
    gold = rect(x, y + 21 * k, s, 22 * k).intersection(clip)
    green = rect(x, y + 43 * k, s, 21 * k).intersection(clip)
    cross = unary_union([rect(x + 26 * k, y + 12 * k, 12 * k, 40 * k), rect(x + 12 * k, y + 26 * k, 40 * k, 12 * k)])
    return clip, [(red, RED), (gold, GOLD), (green, GREEN), (cross, CREAM)]


def poster_type(geom, kl=0.55, dx=1.0, dy=1.0):
    ext = extrude(geom, dx, dy)
    return ext.buffer(kl, join_style=1), ext


def build(report=True):
    L, R = 6.0, 50.0  # safe area
    head_h = 11.0  # red band from the top edge (bleed) to here
    foot_y = 42.6  # green band from here into the bleed
    # lockup: line 1 = mark + JAH, line 2 = GENDA, same cap height, both lines the same width
    cap = 13.0
    genda, _ = fit("GENDA", cap=cap)
    Wt = genda.bounds[2] - genda.bounds[0]
    L = C - Wt / 2 - 0.5
    jah, _ = fit("JAH", cap=cap)
    jw = jah.bounds[2] - jah.bounds[0]
    gap_x = 1.6
    ms = Wt - jw - gap_x  # mark size
    gap_y = 2.2
    block_h = cap + gap_y + cap
    top = head_h + (foot_y - head_h - block_h - 1.0) / 2
    genda = place(genda, L, top + cap + gap_y + cap, "start")
    jah = place(jah, L + Wt, top + cap, "end")
    mark_clip, mark_layers = logo_mark(L, top + cap - ms, ms)

    claim, _ = fit(CLAIM, cap=2.6, tracking=0.05)
    claim = place(claim, C, 8.62, "middle")
    url, _ = fit("JAHGENDA.CH", cap=3.6, tracking=0.08)
    url = place(url, C, 49.4, "middle")

    kj, sj = poster_type(jah)
    kg, sg = poster_type(genda)
    km, sm = poster_type(mark_clip, kl=0.55)
    layers = [
        (rect(0, 0, CANVAS, CANVAS), BG),
        (rect(0, 0, CANVAS, head_h), RED),
        (rect(0, foot_y, CANVAS, CANVAS - foot_y), GREEN),
        (claim, CREAM),
        (url, CREAM),
        (unary_union([kj, kg, km]), BG),
        (sj.difference(jah.buffer(0.3, join_style=2)), RED),
        (sg.difference(genda.buffer(0.3, join_style=2)), GREEN),
        (sm.difference(mark_clip.buffer(0.3, join_style=2)), GOLD),
        (jah, CREAM),
        (genda, GOLD),
    ] + mark_layers
    body = "".join(path(g, c) for g, c in layers)
    if report:
        for nm, g in [("jah", jah), ("genda", genda), ("claim", claim), ("url", url), ("mark", mark_clip)]:
            print(f"  {nm:6s} overflow {safe_overflow(g, KIND):+.2f} mm")
        print(f"  cap {cap:.1f}  mark {ms:.1f}")
    return body
