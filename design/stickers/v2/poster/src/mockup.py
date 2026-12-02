"""Mockup: the sticker at true scale on a mid-grey laptop lid (all SVG, no photos)."""

import importlib
import subprocess
import sys

sys.path.insert(0, __file__.rsplit("/", 1)[0])
from lib import *

OUT = HERE.parent / "poster"
PX_PER_MM = 7.5
VW, VH = 180.0, 120.0  # mm shown


def scene(mod):
    body = mod.build(report=False)
    if mod.KIND == "round":
        clip = '<circle cx="28" cy="28" r="25"/>'
        shadow_shape = '<circle cx="28" cy="28" r="25"/>'
    else:
        clip = '<rect x="3" y="3" width="50" height="50" rx="1.2"/>'
        shadow_shape = clip
    sx, sy, rot = 92.0, 34.0, -7.0
    return f'''<svg xmlns="http://www.w3.org/2000/svg" width="{VW * PX_PER_MM:.0f}" height="{VH * PX_PER_MM:.0f}" viewBox="0 0 {VW} {VH}">
<defs>
  <filter id="grain" x="0" y="0" width="100%" height="100%">
    <feTurbulence type="fractalNoise" baseFrequency="2.2" numOctaves="2" seed="4" result="n"/>
    <feColorMatrix in="n" type="matrix" values="0 0 0 0 0.5  0 0 0 0 0.5  0 0 0 0 0.5  0 0 0 0.10 0"/>
  </filter>
  <filter id="concrete" x="0" y="0" width="100%" height="100%">
    <feTurbulence type="fractalNoise" baseFrequency="0.35" numOctaves="4" seed="11" result="n"/>
    <feColorMatrix in="n" type="matrix" values="0 0 0 0 0.25  0 0 0 0 0.25  0 0 0 0 0.24  0 0 0 0.55 0"/>
  </filter>
  <linearGradient id="lid" x1="0" y1="0" x2="1" y2="1">
    <stop offset="0" stop-color="#9a9c9f"/><stop offset="0.55" stop-color="#8b8d90"/><stop offset="1" stop-color="#7f8184"/>
  </linearGradient>
  <linearGradient id="sheen" x1="0" y1="0" x2="1" y2="1">
    <stop offset="0" stop-color="#fff" stop-opacity="0.07"/><stop offset="0.5" stop-color="#fff" stop-opacity="0"/>
    <stop offset="1" stop-color="#000" stop-opacity="0.05"/>
  </linearGradient>
  <filter id="soft" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="0.9"/></filter>
  <clipPath id="trim">{clip}</clipPath>
</defs>
<rect width="{VW}" height="{VH}" fill="#4a4a48"/>
<rect width="{VW}" height="{VH}" filter="url(#concrete)"/>
<!-- laptop lid, its top-left corner in view -->
<rect x="14" y="12" width="300" height="220" rx="11" fill="#3b3c3e"/>
<rect x="14" y="10.6" width="300" height="220" rx="11" fill="url(#lid)"/>
<rect x="14" y="10.6" width="300" height="220" rx="11" filter="url(#grain)"/>
<rect x="14.3" y="10.9" width="300" height="220" rx="10.7" fill="none" stroke="#c4c6c8" stroke-width="0.5" opacity="0.7"/>
<!-- sticker: shadow, art clipped to the die cut, matte sheen -->
<g transform="translate({sx} {sy}) rotate({rot} 28 28)">
  <g transform="translate(0.5 0.9)" opacity="0.35" filter="url(#soft)">{shadow_shape.replace("/>", ' fill="#000"/>')}</g>
  <g clip-path="url(#trim)">{body}</g>
  <g clip-path="url(#trim)"><rect width="56" height="56" fill="url(#sheen)"/></g>
</g>
<!-- scale bar: 50 mm -->
<g transform="translate(26 108)" fill="#d9d9d6" font-family="Helvetica, Arial, sans-serif" font-size="3.4">
  <rect x="0" y="0" width="50" height="0.6"/><rect x="0" y="-2" width="0.6" height="4.6"/><rect x="49.4" y="-2" width="0.6" height="4.6"/>
  <text x="25" y="-2.2" text-anchor="middle">50 mm</text>
</g>
</svg>
'''


if __name__ == "__main__":
    for m in sys.argv[1:]:
        mod = importlib.import_module(m)
        p = HERE / f"{mod.NAME}-mockup.svg"
        p.write_text(scene(mod))
        subprocess.run(["rsvg-convert", str(p), "-o", str(OUT / f"{mod.NAME}-mockup.png")], check=True)
        print("mockup", mod.NAME)
