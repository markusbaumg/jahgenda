"""Soundsystem / vinyl sticker variants. Writes SVG + 1200 px PNG previews (+ optional cut line)."""

import math
import subprocess
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from jahlib import *  # noqa: F401,F403

OUT = Path(__file__).resolve().parents[1]


def mix(c1, c2, t):
    """Opaque colour t of the way from c2 to c1 (pre-flattened 'opacity', so the PDF has no transparency)."""
    h = lambda c: [int(c[i:i + 2], 16) for i in (1, 3, 5)]
    a, b = h(c1), h(c2)
    return "#" + "".join(f"{round(y + (x - y) * t):02x}" for x, y in zip(a, b))


def grooves(r0, r1, pitch, width, colour, cx=None, cy=None, skip=()):
    out = []
    r = r0
    while r <= r1 + 1e-6:
        if not any(a <= r <= b for a, b in skip):
            out.append(
                f'<circle cx="{C if cx is None else cx}" cy="{C if cy is None else cy}" r="{r:.3f}" fill="none" '
                f'stroke="{colour}" stroke-width="{width}"/>'
            )
        r += pitch
    return "".join(out)


def sheen(r_in, r_out, centre_deg, half_width_deg, peak, colour=None, steps=40, cx=None, cy=None, base=None):
    """A soft light reflection on vinyl: thin opaque sectors, cosine falloff from `base` towards `colour`."""
    colour = colour or CREAM
    base = base or BG
    out = []
    for i in range(steps):
        a0 = centre_deg - half_width_deg + 2 * half_width_deg * i / steps
        a1 = a0 + 2 * half_width_deg / steps + 0.08
        t = (a0 + a1) / 2 - centre_deg
        op = peak * (0.5 + 0.5 * math.cos(math.pi * t / half_width_deg))
        out.append(sector(r_in, r_out, a0, a1, mix(colour, base, op), cx, cy))
    return "".join(out)


def tri_dots(r, deg, dot=0.62, gap=0.5, cx=None, cy=None):
    """The site's ••• separator (red, gold, green) set along a circle at angle `deg`."""
    out = []
    step = math.degrees((dot + gap) / r)
    for i, col in enumerate((RED, GOLD, GREEN)):
        x, y = polar(r, deg + (i - 1) * step, cx, cy)
        out.append(f'<circle cx="{x:.4f}" cy="{y:.4f}" r="{dot / 2:.4f}" fill="{col}"/>')
    return "".join(out)


def single(label=GOLD, ink=BG, ink2=None, slogan="ALLI REGGAE-SHOWS. EI SITE.", r_label=15.8,
           sheen_op=0.14, small="REGGAE • DUB • SKA • SCHWEIZ"):
    ink2 = ink2 or ink
    p = []
    p.append(f'<circle cx="{C}" cy="{C}" r="{C}" fill="{BG}"/>')
    R = r_label
    p.append(sheen(R + 1.9, 28, -38, 15, sheen_op))
    p.append(sheen(R + 1.9, 28, 142, 15, sheen_op))
    p.append(grooves(R + 2.4, 27.8, 0.42, 0.11, SURFACE2, skip=[(18.9, 22.7)]))
    w, g = 0.42, 0.22
    r = R + 0.35
    for col in (RED, GOLD, GREEN):
        p.append(ring(r, r + w, col))
        r += w + g
    p.append(f'<circle cx="{C}" cy="{C}" r="{R}" fill="{label}"/>')
    cap = 5.3
    t, wd = text(C, C - 3.9, cap, "JAHGENDA", ink, tracking=0.01, colors=[(3, 8, ink2)])
    p.append(t)
    # spindle at the true centre: the mark as a disc with a dark collar
    p.append(f'<circle cx="{C}" cy="{C}" r="2.75" fill="{BG}"/>')
    p.append(logo_disc(C, C, 2.32, "a"))
    if small:
        # under the spindle, like artist / title on a label: the site's tagline, straight
        t, w1 = text(C, C + 7.0, 1.75, "REGGAE • DUB • SKA", ink, tracking=0.16)
        p.append(t)
        t, w2 = text(C, C + 9.6, 1.25, "SCHWEIZ", ink, tracking=0.32)
        p.append(t)
    t, span = arc_text(slogan, 19.4, 0, 2.25, CREAM, where="top", tracking=0.085)
    p.append(t)
    t, span2 = arc_text("JAHGENDA.CH", 21.75, 180, 2.7, GOLD, where="bottom", tracking=0.08)
    p.append(t)
    print(f"single: wordmark {wd:.1f} mm, slogan span {span:.0f}°, url span {span2:.0f}°")
    return "\n".join(p)


def screw(x, y, r=0.85):
    """Cabinet screw with a cross slot (a tiny Swiss cross)."""
    a, t = r * 1.15, r * 0.36
    return (
        f'<circle cx="{x:.3f}" cy="{y:.3f}" r="{r}" fill="{SURFACE2}"/>'
        f'<circle cx="{x:.3f}" cy="{y:.3f}" r="{r}" fill="none" stroke="{LINE_SOFT}" stroke-width="0.12"/>'
        f'<rect x="{x - t / 2:.3f}" y="{y - a / 2:.3f}" width="{t:.3f}" height="{a:.3f}" fill="{BG}"/>'
        f'<rect x="{x - a / 2:.3f}" y="{y - t / 2:.3f}" width="{a:.3f}" height="{t:.3f}" fill="{BG}"/>'
    )


def arc_stroke(r, a0, a1, colour, width, cx, cy):
    x0, y0 = polar(r, a0, cx, cy)
    x1, y1 = polar(r, a1, cx, cy)
    return (f'<path d="M{x0:.3f} {y0:.3f}A{r} {r} 0 0 1 {x1:.3f} {y1:.3f}" fill="none" stroke="{colour}" '
            f'stroke-width="{width}" stroke-linecap="round"/>')


def box(claim=("EI SITE.", "ALLI BÄSSE.")):
    p = []
    p.append(f'<rect width="{CANVAS}" height="{CANVAS}" fill="{BG}"/>')
    # baffle: very fine vertical grain, tone on tone (texture up close only)
    grain = mix(SURFACE, BG, 0.55)
    p.append("".join(f'<rect x="{i * 0.4:.2f}" y="0" width="0.09" height="{CANVAS}" fill="{grain}"/>'
                     for i in range(140)))
    for x, y in ((7.6, 7.6), (48.4, 7.6), (7.6, 48.4), (48.4, 48.4)):
        p.append(screw(x, y))
    # painted name on top, exactly the site lockup colours
    cap = 6.0
    base = 13.4
    t, wd = text(C, base, cap, "JAHGENDA", CREAM, tracking=0.01, colors=[(3, 8, GOLD)])
    p.append(t)
    # the domain painted at the bottom
    t, wu = text(C, 49.7, 2.55, "JAHGENDA.CH", GOLD, tracking=0.12)
    p.append(t)
    # woofer between the two
    R = 13.7
    rim = R + 1.15
    cx, cy = C, (base + 1.75 + rim + (49.7 - 2.55 - 1.75 - rim)) / 2
    p.append(
        f'<defs><radialGradient id="cone" cx="0.5" cy="0.5" r="0.5">'
        f'<stop offset="0.4" stop-color="{SURFACE2}"/><stop offset="1" stop-color="{BG}"/></radialGradient></defs>'
    )
    p.append(f'<circle cx="{cx:.3f}" cy="{cy:.3f}" r="{rim}" fill="{SURFACE2}"/>')
    p.append(ring(rim - 0.2, rim, LINE_SOFT, cx, cy))
    for k in range(8):
        x, y = polar(R + 0.55, 22.5 + k * 45, cx, cy)
        p.append(f'<circle cx="{x:.3f}" cy="{y:.3f}" r="0.32" fill="{BG}"/>')
    r_roll_in = R - 2.5
    p.append(ring(r_roll_in, R, SURFACE, cx, cy))
    p.append(ring(r_roll_in, r_roll_in + 0.18, "#0a0806", cx, cy))
    p.append(ring(R - 0.18, R, "#0a0806", cx, cy))
    rm = (r_roll_in + R) / 2
    p.append(arc_stroke(rm - 0.1, -118, -14, mix(CREAM, SURFACE, 0.34), 0.8, cx, cy))
    p.append(arc_stroke(rm + 0.1, 62, 168, "#0a0806", 1.25, cx, cy))
    p.append(f'<circle cx="{cx:.3f}" cy="{cy:.3f}" r="{r_roll_in}" fill="url(#cone)"/>')
    r = r_roll_in - 0.3
    w, g = 0.42, 0.2
    for col in (GREEN, GOLD, RED):
        p.append(ring(r - w, r, col, cx, cy))
        r -= w + g
    # dust cap = the mark
    p.append(f'<circle cx="{cx:.3f}" cy="{cy + 0.2:.3f}" r="5.6" fill="#0a0806"/>')
    p.append(logo_disc(cx, cy, 5.1, "b"))
    p.append(arc_stroke(4.05, -78, -22, mix("#ffffff", RED, 0.45), 0.42, cx, cy))
    # the claim printed on the cone, split over the top and bottom arc
    t, sp = arc_text(claim[0], 6.4, 0, 1.9, CREAM, where="top", tracking=0.14, cx=cx, cy=cy)
    p.append(t)
    t, sp2 = arc_text(claim[1], 8.45, 180, 1.9, CREAM, where="bottom", tracking=0.14, cx=cx, cy=cy)
    p.append(t)
    print(f"box: wordmark {wd:.1f} mm, url {wu:.1f} mm, woofer ø{2 * rim:.1f} at y {cy:.2f}, claim spans {sp:.0f}/{sp2:.0f}°, cone ring inner r {r:.2f}")
    return "\n".join(p)


def dubplate(slogan="ALLI REGGAE-SHOWS. EI SITE.", link="https://jahgenda.ch", module=0.6, r_label=13.1):
    rows, des = qr_rows(link, "q")
    n = len(rows)
    q = n * module
    p = []
    p.append(f'<circle cx="{C}" cy="{C}" r="{C}" fill="{BG}"/>')
    R = r_label
    p.append(sheen(R + 1.9, 28, -38, 15, 0.14))
    p.append(sheen(R + 1.9, 28, 142, 15, 0.14))
    p.append(grooves(R + 2.4, 27.8, 0.42, 0.11, SURFACE2, skip=[(16.9, 22.8)]))
    w, g = 0.42, 0.22
    r = R + 0.35
    for col in (RED, GOLD, GREEN):
        p.append(ring(r, r + w, col))
        r += w + g
    r_rings = r
    p.append(f'<circle cx="{C}" cy="{C}" r="{R}" fill="{GOLD}"/>')
    p.append(qr_path(rows, C - q / 2, C - q / 2, module, "#000000"))
    # rim: wordmark + domain on top (two-tone like the site), slogan at the bottom
    t, span = arc_text("JAHGENDA.CH", r_rings + 1.05, 0, 3.9, CREAM, where="top", tracking=0.06,
                       colors=[(3, 8, GOLD)])
    p.append(t)
    t, span2 = arc_text(slogan, 21.75, 180, 1.95, CREAM, where="bottom", tracking=0.09)
    p.append(t)
    # the site's ••• separators, set radially so they read horizontally like in the header
    for deg in (90, 270):
        for i, col in enumerate((GREEN, GOLD, RED) if deg == 270 else (RED, GOLD, GREEN)):
            x, y = polar(19.25 + (i - 1) * 1.25, deg)
            p.append(f'<circle cx="{x:.3f}" cy="{y:.3f}" r="0.4" fill="{col}"/>')
    print(f"dubplate: QR {des} {n}x{n} @ {module} mm = {q:.1f} mm, label r {R}, top text r {r_rings + 1.05:.2f}..{r_rings + 1.05 + 3.9:.2f}, spans {span:.0f}/{span2:.0f}°")
    return "\n".join(p)


def write(name, body, shape, title):
    cut = (
        f'<circle cx="{C}" cy="{C}" r="{TRIM / 2}"/>'
        if shape == "round"
        else f'<rect x="{BLEED}" y="{BLEED}" width="{TRIM}" height="{TRIM}" rx="2"/>'
    )
    svg = svg_doc(title, body)
    svg_cut = svg_doc(title, body, cut_shape=cut)
    (OUT / f"{name}.svg").write_text(svg, encoding="utf-8")
    (OUT / "work" / f"{Path(name).name}-cut.svg").write_text(svg_cut, encoding="utf-8")
    png = OUT / f"{name}.png"
    subprocess.run(["rsvg-convert", "-b", "#e8e2d6", "-w", "1200", "-h", "1200", "-o", str(png), str(OUT / f"{name}.svg")], check=True)
    subprocess.run(
        ["rsvg-convert", "-w", "1200", "-h", "1200", "-o", str(OUT / "work" / f"{Path(name).name}-cut.png"),
         str(OUT / "work" / f"{Path(name).name}-cut.svg")],
        check=True,
    )
    return png


if __name__ == "__main__":
    which = sys.argv[1:] or ["single"]
    if "single" in which:
        write("A-single-round-50", single(), "round", "Jahgenda sticker A – Single, round 50 mm")
    if "box" in which:
        write("B-box-square-50", box(), "square", "Jahgenda sticker B – Box, square 50 mm")
    if "dubplate" in which:
        write("C-dubplate-round-50-qr", dubplate(), "round", "Jahgenda sticker C – Dubplate with QR, round 50 mm")
    if "labels" in which:
        write("work/try-gold", single(), "round", "t")
        write("work/try-red", single(label=RED, ink=CREAM, ink2=GOLD), "round", "t")
        write("work/try-cream", single(label=CREAM, ink=BG, ink2=RED), "round", "t")
        write("work/try-green", single(label=GREEN, ink=CREAM, ink2=GOLD), "round", "t")
