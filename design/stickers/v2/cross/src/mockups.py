#!/usr/bin/env python3
"""Mockups: each sticker at true scale (6 px per mm, 1200 px = 200 mm) on a surface drawn in SVG."""

import subprocess
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path[:0] = [str(HERE / "pylib"), str(HERE)]
import make_cross as mc  # noqa: E402

PX = 6.0  # px per mm
SIZE = 1200


def scale_bar(x, y, fill):
    w = 50 * PX
    lab = mc.text_d("50 MM", 0, 0, 3.2, "start", 0.08)
    return (
        f'<g opacity="0.85"><rect x="{x}" y="{y}" width="{w}" height="3" fill="{fill}"/>'
        f'<rect x="{x}" y="{y - 9}" width="3" height="12" fill="{fill}"/>'
        f'<rect x="{x + w - 3}" y="{y - 9}" width="3" height="12" fill="{fill}"/>'
        f'<g transform="translate({x} {y + 30}) scale({PX})"><path fill="{fill}" d="{lab}"/></g></g>'
    )


def sticker(body, cut_d, cx, cy, rot, uid, shadow=0.42):
    k = PX
    return f'''
<g transform="translate({cx} {cy}) rotate({rot}) scale({k}) translate({-mc.C} {-mc.C})">
  <defs>
    <clipPath id="trim-{uid}"><path d="{cut_d}"/></clipPath>
    <filter id="sh-{uid}" x="-20%" y="-20%" width="140%" height="140%">
      <feGaussianBlur stdDeviation="0.55"/>
    </filter>
    <linearGradient id="sheen-{uid}" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#fff" stop-opacity="0.10"/>
      <stop offset="0.45" stop-color="#fff" stop-opacity="0.02"/>
      <stop offset="1" stop-color="#000" stop-opacity="0.06"/>
    </linearGradient>
  </defs>
  <path d="{cut_d}" fill="#000" opacity="{shadow}" filter="url(#sh-{uid})" transform="translate(0.25 0.45)"/>
  <path d="{cut_d}" fill="#000" opacity="0.25" transform="translate(0.05 0.12)"/>
  <g clip-path="url(#trim-{uid})">{body}<rect width="56" height="56" fill="url(#sheen-{uid})"/></g>
  <path d="{cut_d}" fill="none" stroke="#fff" stroke-opacity="0.18" stroke-width="0.12"/>
</g>'''


def laptop_silver(inner):
    return f'''<svg xmlns="http://www.w3.org/2000/svg" width="{SIZE}" height="{SIZE}" viewBox="0 0 {SIZE} {SIZE}">
<defs>
  <linearGradient id="lid" x1="0" y1="0" x2="1" y2="1">
    <stop offset="0" stop-color="#c9ccd0"/><stop offset="0.55" stop-color="#b8bbbf"/><stop offset="1" stop-color="#a9acb1"/>
  </linearGradient>
  <filter id="brush" x="0" y="0" width="100%" height="100%">
    <feTurbulence type="fractalNoise" baseFrequency="0.004 0.9" numOctaves="2" seed="3"/>
    <feColorMatrix values="0 0 0 0 0.5  0 0 0 0 0.5  0 0 0 0 0.5  0 0 0 0.09 0"/>
  </filter>
  <radialGradient id="glow" cx="0.3" cy="0.25" r="0.9">
    <stop offset="0" stop-color="#fff" stop-opacity="0.22"/><stop offset="1" stop-color="#fff" stop-opacity="0"/>
  </radialGradient>
</defs>
<rect width="{SIZE}" height="{SIZE}" fill="#2a2622"/>
<rect x="70" y="80" width="1400" height="1400" rx="66" fill="url(#lid)"/>
<rect x="70" y="80" width="1400" height="1400" rx="66" filter="url(#brush)"/>
<rect x="70" y="80" width="1400" height="1400" rx="66" fill="url(#glow)"/>
<rect x="71.5" y="81.5" width="1400" height="1400" rx="65" fill="none" stroke="#e9ebee" stroke-width="3" stroke-opacity="0.7"/>
{inner}
{scale_bar(130, 1105, "#3d4044")}
</svg>'''


def concrete(inner):
    return f'''<svg xmlns="http://www.w3.org/2000/svg" width="{SIZE}" height="{SIZE}" viewBox="0 0 {SIZE} {SIZE}">
<defs>
  <filter id="grain" x="0" y="0" width="100%" height="100%">
    <feTurbulence type="fractalNoise" baseFrequency="0.85" numOctaves="3" seed="7"/>
    <feColorMatrix values="0 0 0 0 0.25  0 0 0 0 0.24  0 0 0 0 0.23  0 0 0 0.22 0"/>
  </filter>
  <filter id="blotch" x="0" y="0" width="100%" height="100%">
    <feTurbulence type="fractalNoise" baseFrequency="0.006" numOctaves="3" seed="11"/>
    <feColorMatrix values="0 0 0 0 0.98  0 0 0 0 0.97  0 0 0 0 0.95  0 0 0 0.7 -0.25"/>
  </filter>
  <filter id="pores" x="0" y="0" width="100%" height="100%">
    <feTurbulence type="fractalNoise" baseFrequency="0.35" numOctaves="1" seed="5"/>
    <feColorMatrix values="0 0 0 0 0.22  0 0 0 0 0.21  0 0 0 0 0.2  5 0 0 0 -3.3"/>
    <feComponentTransfer><feFuncA type="discrete" tableValues="0 0 0 0 0 0 0.45 0.6"/></feComponentTransfer>
  </filter>
</defs>
<rect width="{SIZE}" height="{SIZE}" fill="#8e8b85"/>
<rect width="{SIZE}" height="{SIZE}" filter="url(#blotch)" opacity="0.35"/>
<rect width="{SIZE}" height="{SIZE}" filter="url(#grain)" opacity="0.8"/>
<rect width="{SIZE}" height="{SIZE}" filter="url(#pores)"/>
<rect y="760" width="{SIZE}" height="2" fill="#6f6c67" opacity="0.6"/>
<rect y="762" width="{SIZE}" height="2" fill="#a9a6a0" opacity="0.5"/>
{inner}
{scale_bar(130, 1105, "#2c2a27")}
</svg>'''


def laptop_dark(inner):
    return f'''<svg xmlns="http://www.w3.org/2000/svg" width="{SIZE}" height="{SIZE}" viewBox="0 0 {SIZE} {SIZE}">
<defs>
  <linearGradient id="lid" x1="0" y1="0" x2="1" y2="1">
    <stop offset="0" stop-color="#6b6e73"/><stop offset="0.6" stop-color="#5d6065"/><stop offset="1" stop-color="#53565b"/>
  </linearGradient>
  <filter id="fine" x="0" y="0" width="100%" height="100%">
    <feTurbulence type="fractalNoise" baseFrequency="0.7" numOctaves="2" seed="9"/>
    <feColorMatrix values="0 0 0 0 0.5  0 0 0 0 0.5  0 0 0 0 0.5  0 0 0 0.07 0"/>
  </filter>
  <radialGradient id="glow" cx="0.75" cy="0.2" r="0.9">
    <stop offset="0" stop-color="#fff" stop-opacity="0.16"/><stop offset="1" stop-color="#fff" stop-opacity="0"/>
  </radialGradient>
</defs>
<rect width="{SIZE}" height="{SIZE}" fill="#c9c3b9"/>
<rect x="-300" y="-300" width="1420" height="1420" rx="66" fill="url(#lid)"/>
<rect x="-300" y="-300" width="1420" height="1420" rx="66" filter="url(#fine)"/>
<rect x="-300" y="-300" width="1420" height="1420" rx="66" fill="url(#glow)"/>
<rect x="-301.5" y="-301.5" width="1420" height="1420" rx="67" fill="none" stroke="#8d9095" stroke-width="3"/>
{inner}
{scale_bar(130, 1040, "#e7e3dd")}
</svg>'''


def main():
    out = mc.OUT
    jobs = [
        ("cross-diecut", mc.diecut(), laptop_silver, 560, 520, -7),
        ("cross-round", mc.roundv(), concrete, 600, 520, 4),
        ("cross-square", mc.squarev(False), laptop_dark, 610, 500, -3),
        ("cross-square-qr", mc.squarev(True), laptop_dark, 610, 500, -3),
    ]
    for name, (body, cut_d, _), surface, x, y, rot in jobs:
        svgf = HERE / f"mockup-{name}.svg"
        svgf.write_text(surface(sticker(body, cut_d, x, y, rot, name)))
        png = out / f"mockup-{name}.png"
        subprocess.run(["rsvg-convert", "-w", str(SIZE), "-h", str(SIZE), "-o", str(png), str(svgf)], check=True)
        print(png)


if __name__ == "__main__":
    main()
