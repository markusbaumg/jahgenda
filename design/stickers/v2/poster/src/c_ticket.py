"""Variant C, square 50x50: «Ticket» – the sticker is a gig ticket. Stacked JAH / GENDA on the ticket,
the claim as the ticket's small print, a perforated stub that carries a small QR and the address."""

import os
import sys

sys.path.insert(0, __file__.rsplit("/", 1)[0])
from lib import *

NAME, KIND, TITLE = "c-ticket-square-50", "square", "Jahgenda sticker C – Ticket (square 50 mm)"
MAIN = os.environ.get("C_MAIN", "gold")
TILT = float(os.environ.get("C_TILT", "0"))
MODULE = 0.5  # mm per QR module (25 modules -> 12.5 mm)
QUIET = 4


def poster_type(geom, kl=0.5, dx=0.75, dy=0.75):
    ext = extrude(geom, dx, dy)
    return ext.buffer(kl, join_style=1), ext


def build(report=True):
    x0, y0, x1, y1 = 5.0, 5.0, 51.0, 51.0  # ticket outline (2 mm dark rim after the cut)
    rows, desig = qr_rows("https://jahgenda.ch", error="m")
    n = len(rows)
    qs = n * MODULE
    stub_h = qs + 2 * QUIET * MODULE  # quiet zone fits the stub exactly
    perf_y = y1 - stub_h
    notch_r = 2.0
    ticket = rect(x0, y0, x1 - x0, y1 - y0).buffer(-1.2, join_style=1).buffer(1.2, join_style=1)
    ticket = ticket.difference(circle(x0, perf_y, notch_r)).difference(circle(x1, perf_y, notch_r))
    main = ticket.intersection(rect(0, 0, CANVAS, perf_y))
    stub = ticket.intersection(rect(0, perf_y, CANVAS, CANVAS))
    # perforation: a row of small dark dashes
    perf = unary_union(
        [rect(x, perf_y - 0.2, 0.8, 0.4) for x in [x0 + notch_r + 0.8 + i * 1.5 for i in range(40)] if x + 0.8 < x1 - notch_r - 0.6]
    )

    # QR on the stub, quiet zone = stub cream, 4 modules on every side
    qx = x0 + QUIET * MODULE
    qy = perf_y + QUIET * MODULE
    qr = qr_geom(rows, qx, qy, MODULE)

    # stub text: address + a hint
    tx = qx + qs + QUIET * MODULE
    url, _ = fit("JAHGENDA.CH", width=x1 - 2.2 - tx)
    ucap = url.bounds[3] - url.bounds[1]
    url = place(url, tx, perf_y + stub_h / 2 + ucap / 2 - 1.6, "start")
    hint, _ = fit("KEI SHOW MEH VERPASSE.", cap=1.75, tracking=0.06)
    hw = hint.bounds[2] - hint.bounds[0]
    hint = place(hint, tx, perf_y + stub_h / 2 + ucap / 2 + 2.6, "start")

    # main: header, one-line JAHGENDA with tricolour block shades, the claim on a dark strap
    fi = 1.3  # inner frame inset
    head, _ = fit("REGGAE  •  DUB  •  SKA  •  SCHWIIZ", cap=2.0, tracking=0.12)
    head = place(head, (x0 + x1) / 2, y0 + 5.0, "middle")
    W = x1 - x0 - 2 * fi - 4.2
    word, _ = fit("JAHGENDA", width=W, tracking=0.0)
    wc = word.bounds[3] - word.bounds[1]
    wy = y0 + 7.4 + wc
    word = place(word, (x0 + x1) / 2 - 0.45, wy, "middle")
    # split at the J-A-H / G-E-N-D-A boundary by x (JAH is the first 3 glyphs)
    jw, _ = fit("JAH", cap=wc)
    jx1 = word.bounds[0] + (jw.bounds[2] - jw.bounds[0]) + 0.35 * wc * 0.12
    jah = word.intersection(rect(0, 0, jx1 + 0.2, CANVAS))
    genda = word.difference(rect(0, 0, jx1 + 0.2, CANVAS))
    jc = gc = wc
    sy0 = wy + 3.2
    sy1 = perf_y
    strap = rect(x0, sy0, x1 - x0, sy1 - sy0).intersection(main)
    fo = rect(x0 + fi, y0 + fi, x1 - x0 - 2 * fi, sy0 - y0 - fi + 0.5)
    frame = fo.difference(fo.buffer(-0.3, join_style=2))
    ccap = min(3.0, (sy1 - sy0) - 2.4)
    claim, _ = fit("ALLI REGGAE-SHOWS. EI SITE.", cap=ccap, tracking=0.05)
    claim = place(claim, (x0 + x1) / 2, (sy0 + sy1) / 2 + ccap / 2 - 0.3, "middle")
    small = [(claim, GOLD)]
    rules = []
    cw = 0.0

    face_main = GOLD if MAIN == "gold" else CREAM
    kj, sj = poster_type(jah)
    kg, sg = poster_type(genda)
    if MAIN == "gold":
        jah_face, jah_sh, genda_face, genda_sh = BG, RED, BG, GREEN
    else:
        jah_face, jah_sh, genda_face, genda_sh = RED, BG, GOLD, GREEN
    layers = [
        (rect(0, 0, CANVAS, CANVAS), BG),
        (main, face_main),
        (stub, CREAM),

        (head, BG),
    ]
    layers += [(frame, BG), (strap, BG)]
    layers += [
        (sj.difference(jah.buffer(0.32, join_style=2)), jah_sh),
        (jah, jah_face),
        (sg.difference(genda.buffer(0.32, join_style=2)), genda_sh),
        (genda, genda_face),
    ]
    layers += small
    slots = unary_union([rect(x, perf_y - 0.95, 0.8, 0.35) for x in [x0 + notch_r + 0.9 + i * 1.5 for i in range(40)] if x + 0.8 < x1 - notch_r - 0.7])
    layers += [(slots, GOLD)]
    layers += [(qr, BLACK), (url, BG), (hint, BG)]
    body = "".join(path(rotg(g, TILT) if TILT else g, c) for g, c in layers)
    if report:
        print(f"  QR {desig} {n}x{n}, module {MODULE} mm, symbol {qs:.1f} mm, stub {stub_h:.1f} mm")
        print(f"  W {W:.1f} caps JAH {jc:.1f} GENDA {gc:.1f}  claim col {cw:.1f} mm")
        for nm, g in [("jah", jah), ("genda", genda), ("url", url), ("hint", hint), ("qr", qr), ("head", head)]:
            print(f"  {nm:6s} overflow {safe_overflow(rotg(g, TILT), KIND):+.2f} mm")
        for g, _ in small:
            print(f"  small overflow {safe_overflow(g, KIND):+.2f} width {g.bounds[2]-g.bounds[0]:.1f}")
    return body
