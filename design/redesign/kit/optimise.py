"""Shrink the rendered mocks for the repo: 256-colour palette PNGs (no pngquant / oxipng needed); a
picture that stays above 250 KB as a palette PNG (the map, with its OSM tiles) becomes a JPEG at quality 80.

    python3 design/redesign/kit/optimise.py <raw dir> design/redesign

Uses Pillow's libimagequant when it is built in (what pngquant uses), else its median-cut quantizer.
"""

import sys
from pathlib import Path

from PIL import Image, features

src, dst = Path(sys.argv[1]), Path(sys.argv[2])
method = Image.Quantize.LIBIMAGEQUANT if features.check("libimagequant") else Image.Quantize.MEDIANCUT
total = 0
for f in sorted(src.glob("*.png")):
    im = Image.open(f).convert("RGB")
    out = dst / f.name
    im.quantize(colors=256, method=method, dither=Image.Dither.FLOYDSTEINBERG).save(out, optimize=True)
    if out.stat().st_size > 250 * 1024:
        out.unlink()
        out = out.with_suffix(".jpg")
        im.save(out, quality=80, optimize=True, progressive=True)
    size = out.stat().st_size
    total += size
    print(f"{out.name:32} {f.stat().st_size // 1024:5} KB -> {size // 1024:4} KB")
print(f"total {total / 1024 / 1024:.2f} MB ({method.name})")
