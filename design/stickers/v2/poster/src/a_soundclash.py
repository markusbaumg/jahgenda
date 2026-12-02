"""Variant A2, round ø50: a red starburst behind stacked JAH / GENDA (keyline + block shade), a gold strap
with the claim, the address under it."""

import sys

sys.path.insert(0, __file__.rsplit("/", 1)[0])
from lib import *

NAME, KIND, TITLE = "a-soundclash-round-50", "round", "Jahgenda sticker A – Soundclash (round 50 mm)"
TILT = -8.0
CLAIM = "JAH WEISS, WO'S LAUFT."


def poster_type(geom, kl=0.55, dx=1.1, dy=1.1):
    """Sign-painter stack: dark keyline around the letter and its block shade."""
    ext = extrude(geom, dx, dy)
    return ext.buffer(kl, join_style=1), ext


def rough_burst(cx, cy, n, seed=7):
    """A hand-cut starburst: spikes of slightly different length and spacing."""
    import random

    rnd = random.Random(seed)
    pts = []
    for i in range(2 * n):
        a = (i + rnd.uniform(-0.18, 0.18)) * math.pi / n - math.pi / 2
        r = rnd.uniform(20.3, 21.8) if i % 2 == 0 else rnd.uniform(18.2, 19.1)
        pts.append((cx + r * math.cos(a), cy + r * math.sin(a)))
    return Polygon(pts)


def build(report=True, W=24.0, top=9.3):
    jah, _ = fit("JAH", width=W)
    genda, _ = fit("GENDA", width=W)
    jcap = jah.bounds[3] - jah.bounds[1]
    gcap = genda.bounds[3] - genda.bounds[1]
    gap = 1.9
    jah = place(jah, C - 0.6, top + jcap, "middle")
    genda = place(genda, C - 0.6, top + jcap + gap + gcap, "middle")
    sy = top + jcap + gap + gcap + 2.5
    sh_h = 5.6
    strap = rect(-6, sy, CANVAS + 12, sh_h)
    claim, _ = fit(CLAIM, cap=3.0, tracking=0.03)
    claim = place(claim, C, sy + sh_h / 2 + 3.0 / 2, "middle")
    url, _ = fit("JAHGENDA.CH", cap=2.6, tracking=0.12)
    url = place(url, C, sy + sh_h + 1.5 + 2.6, "middle")
    jah, genda, strap, claim, url = (rotg(g, TILT) for g in (jah, genda, strap, claim, url))

    burst = rough_burst(C, C, 30)

    kj, sj = poster_type(jah)
    kg, sg = poster_type(genda)
    layers = [
        (rect(0, 0, CANVAS, CANVAS), BG),
        (burst, RED),
        (strap, GOLD),
        (claim, BG),
        (unary_union([kj, kg]), BG),
        (sj.difference(jah.buffer(0.3, join_style=2)), GREEN),
        (jah, CREAM),
        (sg.difference(genda.buffer(0.3, join_style=2)), GREEN),
        (genda, GOLD),
        (url, CREAM),
    ]
    body = "".join(path(g, c) for g, c in layers)
    if report:
        for nm, g in [("jah", jah), ("genda", genda), ("claim", claim), ("url", url), ("burst", burst)]:
            print(f"  {nm:6s} overflow {safe_overflow(g, KIND):+.2f} mm")
        print(f"  caps JAH {jcap:.1f} GENDA {gcap:.1f}")
    return body
