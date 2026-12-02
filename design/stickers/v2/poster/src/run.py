"""Build one or all variants: print SVG (no cut line), SVG with cut line, PDF, 1200 px preview."""

import importlib
import subprocess
import sys

sys.path.insert(0, __file__.rsplit("/", 1)[0])
from lib import *

OUT = HERE.parent / "poster"
OUT.mkdir(exist_ok=True)
PAPER = "#e4e1dc"


def trim_shape(kind):
    if kind == "round":
        return circle(C, C, TRIM / 2, res=256)
    return rect(3, 3, TRIM, TRIM)


def preview_svg(body, kind, title):
    # outside the trim: backing paper (no cut line), so the shape reads as the finished sticker
    outside = rect(0, 0, CANVAS, CANVAS).difference(trim_shape(kind))
    return svg(body + path(outside, PAPER), title)


def build(mod_name):
    mod = importlib.import_module(mod_name)
    body = mod.build()
    name, kind, title = mod.NAME, mod.KIND, mod.TITLE
    (OUT / f"{name}.svg").write_text(svg(body, title))
    (OUT / f"{name}-cutline.svg").write_text(svg(body, title + " (cut line)", cut=trim_shape(kind)))
    prev = HERE / f"{name}-preview.svg"
    prev.write_text(preview_svg(body, kind, title))
    subprocess.run(
        ["rsvg-convert", "-w", "1200", "-h", "1200", str(prev), "-o", str(OUT / f"{name}-preview.png")],
        check=True,
    )
    subprocess.run(
        ["rsvg-convert", "-f", "pdf", str(OUT / f"{name}.svg"), "-o", str(OUT / f"{name}.pdf")], check=True
    )
    subprocess.run(
        ["rsvg-convert", "-f", "pdf", str(OUT / f"{name}-cutline.svg"), "-o", str(OUT / f"{name}-cutline.pdf")],
        check=True,
    )
    print("built", name)
    return mod


if __name__ == "__main__":
    for m in sys.argv[1:]:
        build(m)
