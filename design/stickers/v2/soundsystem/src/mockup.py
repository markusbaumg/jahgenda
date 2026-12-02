"""Mockups: the trimmed sticker on a laptop lid at 5 px/mm (50 mm = 250 px), photo-free (SVG only)."""

import re
import subprocess
import sys
from pathlib import Path

OUT = Path(__file__).resolve().parents[1]
PX_MM = 5.0  # 1600 px = 320 mm of laptop lid
W, H = 1200, 800


def artwork(svg_path):
    s = Path(svg_path).read_text(encoding="utf-8")
    body = s[s.index("<defs>"):s.rindex("</svg>")]
    body = re.sub(r'<g id="cutline".*?</g>', "", body, flags=re.S)
    return body


def mockup(svg_path, shape, out_png, x_mm, y_mm, rot, uid):
    art = artwork(svg_path)
    size = 56 * PX_MM
    if shape == "round":
        clip = '<circle cx="28" cy="28" r="25"/>'
        edge = '<circle cx="28" cy="28" r="24.93" fill="none" stroke="#ffffff" stroke-opacity="0.10" stroke-width="0.14"/>'
        shadow_shape = '<circle cx="28" cy="28" r="25"/>'
    else:
        clip = '<rect x="3" y="3" width="50" height="50" rx="2"/>'
        edge = '<rect x="3.07" y="3.07" width="49.86" height="49.86" rx="1.95" fill="none" stroke="#ffffff" stroke-opacity="0.10" stroke-width="0.14"/>'
        shadow_shape = '<rect x="3" y="3" width="50" height="50" rx="2"/>'
    cx, cy = x_mm * PX_MM, y_mm * PX_MM
    lid_x, lid_y, lid_r = 110, 80, 70
    svg = f'''<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}">
<defs>
  <filter id="concrete" x="0" y="0" width="100%" height="100%">
    <feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves="3" seed="7" result="n"/>
    <feColorMatrix in="n" type="matrix" values="0 0 0 0 0.56  0 0 0 0 0.55  0 0 0 0 0.53  0 0 0 0.22 0" result="g"/>
    <feTurbulence type="fractalNoise" baseFrequency="0.012" numOctaves="2" seed="3" result="m"/>
    <feColorMatrix in="m" type="matrix" values="0 0 0 0 0.45  0 0 0 0 0.44  0 0 0 0 0.42  0 0 0 0.25 0" result="mm"/>
    <feMerge><feMergeNode in="mm"/><feMergeNode in="g"/></feMerge>
  </filter>
  <filter id="brushed" x="0" y="0" width="100%" height="100%">
    <feTurbulence type="fractalNoise" baseFrequency="0.0015 0.9" numOctaves="2" seed="11" result="n"/>
    <feColorMatrix in="n" type="matrix" values="0 0 0 0 1  0 0 0 0 1  0 0 0 0 1  0 0 0 0.07 0" result="c"/>
    <feComposite in="c" in2="SourceAlpha" operator="in"/>
  </filter>
  <linearGradient id="lidlight" x1="0" y1="0" x2="1" y2="1">
    <stop offset="0" stop-color="#ffffff" stop-opacity="0.10"/>
    <stop offset="0.6" stop-color="#ffffff" stop-opacity="0"/>
    <stop offset="1" stop-color="#000000" stop-opacity="0.10"/>
  </linearGradient>
  <filter id="shadow-{uid}" x="-30%" y="-30%" width="160%" height="160%">
    <feGaussianBlur stdDeviation="0.9"/>
  </filter>
  <filter id="lidshadow" x="-10%" y="-10%" width="120%" height="120%"><feGaussianBlur stdDeviation="14"/></filter>
  <clipPath id="trim-{uid}">{clip}</clipPath>
</defs>
<rect width="{W}" height="{H}" fill="#9b9893"/>
<rect width="{W}" height="{H}" filter="url(#concrete)"/>
<rect x="{lid_x + 6}" y="{lid_y + 14}" width="{W}" height="{H}" rx="{lid_r}" fill="#000" fill-opacity="0.35" filter="url(#lidshadow)"/>
<rect x="{lid_x}" y="{lid_y}" width="{W}" height="{H}" rx="{lid_r}" fill="#7b7d81"/>
<rect x="{lid_x}" y="{lid_y}" width="{W}" height="{H}" rx="{lid_r}" filter="url(#brushed)"/>
<rect x="{lid_x}" y="{lid_y}" width="{W}" height="{H}" rx="{lid_r}" fill="url(#lidlight)"/>
<rect x="{lid_x + 1}" y="{lid_y + 1}" width="{W}" height="{H}" rx="{lid_r - 1}" fill="none" stroke="#c9cacc" stroke-opacity="0.55" stroke-width="2"/>
<g transform="translate({cx:.1f} {cy:.1f}) rotate({rot}) translate({-size / 2:.1f} {-size / 2:.1f}) scale({PX_MM})">
  <g transform="translate(0.35 0.75)" filter="url(#shadow-{uid})" fill="#000" fill-opacity="0.45">{shadow_shape}</g>
  <g clip-path="url(#trim-{uid})">{art}</g>
  {edge}
</g>
<g transform="translate({W - 290} {H - 46})" fill="#2d2c2a" fill-opacity="0.75" font-family="Helvetica, Arial, sans-serif" font-size="15">
  <rect x="0" y="0" width="{50 * PX_MM:.0f}" height="3"/>
  <rect x="0" y="-6" width="2" height="9"/><rect x="{50 * PX_MM - 2:.0f}" y="-6" width="2" height="9"/>
  <text x="{25 * PX_MM:.0f}" y="-10" text-anchor="middle">50 mm</text>
</g>
</svg>'''
    tmp = OUT / "work" / (Path(out_png).stem + ".svg")
    tmp.write_text(svg, encoding="utf-8")
    subprocess.run(["rsvg-convert", "-w", str(W), "-h", str(H), "-o", str(out_png), str(tmp)], check=True)


def _main():
    jobs = [
        ("A-single-round-50", "round", 128, 86, -8),
        ("B-box-square-50", "square", 128, 86, 5),
        ("C-dubplate-round-50-qr", "round", 128, 86, 12),
    ]
    for i, (name, shape, x, y, rot) in enumerate(jobs):
        if len(sys.argv) > 1 and name[0] not in sys.argv[1:]:
            continue
        mockup(OUT / f"{name}.svg", shape, OUT / f"{name}-mockup.png", x, y, rot, f"m{i}")
        print("mockup", name)


def family(out_png):
    """All three on one lid, for comparing them as a set (same 5 px/mm)."""
    import re as _re
    items = [("A-single-round-50", "round", 52, 70, -8), ("B-box-square-50", "square", 118, 66, 4),
             ("C-dubplate-round-50-qr", "round", 184, 72, 10)]
    parts = []
    for i, (name, shape, x, y, rot) in enumerate(items):
        tmp = OUT / "work" / f"_one{i}.svg"
        mockup(OUT / f"{name}.svg", shape, OUT / "work" / f"_one{i}.png", x, y, rot, f"f{i}")
        s = tmp.read_text(encoding="utf-8")
        g = s[s.index('<g transform="translate(', s.index("lidlight\"/>") if False else s.index('rx="69"')):]
        g = g[:g.index('<g transform="translate({}'.format(W - 290))] if False else g[:g.rindex('<g transform="translate(')]
        parts.append(g)
    base = (OUT / "work" / "_one0.svg").read_text(encoding="utf-8")
    head = base[:base.index('<g transform="translate(', base.index('rx="69"'))]
    defs = "".join(_re.findall(r'<filter id="shadow-f\d".*?</filter>|<clipPath id="trim-f\d">.*?</clipPath>',
                               "".join((OUT / "work" / f"_one{i}.svg").read_text(encoding="utf-8") for i in range(3)), _re.S))
    head = head.replace("</defs>", defs + "</defs>", 1)
    tail = base[base.rindex('<g transform="translate('):]
    svg = head + "".join(parts) + tail
    (OUT / "work" / "family.svg").write_text(svg, encoding="utf-8")
    subprocess.run(["rsvg-convert", "-w", str(W), "-h", str(H), "-o", str(out_png), str(OUT / "work" / "family.svg")], check=True)


if __name__ == "__main__":
    if sys.argv[1:] == ["family"]:
        family(OUT / "family-mockup.png")
    else:
        _main()
