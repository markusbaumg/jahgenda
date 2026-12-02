#!/usr/bin/env python3
"""First-paint budget of the built page (#99), run by `make check` after the build: `python3
scripts/check_first_paint.py [dist/index.html]`.

On a slow first visit the page paints as soon as index.html itself is in – as long as nothing holds that
paint back. Before #99 a linked stylesheet did, and the header came with the bundle: 3 s of dark screen on
Slow 3G. This checks the built page:

1. nothing render-blocking: no linked stylesheet (it holds every paint until it is in) and no classic
   script with a src (it stops the parser before the boot shell);
2. the boot shell (#boot) comes before the app's mount point (#app), and the page's stylesheet is inline
   in <head> (its @font-face is there, no url() left that points next to assets/);
3. the page stays small: at most BUDGET_KB gzipped – on Slow 3G (400 kbit/s, 400 ms round trip) that is
   about 0.4 s + 0.5 s, inside the 1.5 s the issue asks for.

e2e/tests/boot.spec.js measures the paint itself in a throttled browser. Stdlib only. Exit 1 on a breach.
"""

import gzip
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
PAGE = ROOT / "dist" / "index.html"
BUDGET_KB = 24


def problems(html):
    """([what is wrong], gzipped size in bytes) for the built index.html."""
    out = []
    head = html.split("</head>", 1)[0]
    for tag in re.findall(r"<link\b[^>]*>", html):
        if re.search(r"\brel=[\"']?stylesheet\b", tag):
            out.append(f"a linked stylesheet holds back the first paint: {tag}")
    for tag in re.findall(r"<script\b[^>]*>", html):
        if re.search(r"\bsrc=", tag) and not re.search(r"\btype=[\"']?module\b", tag):
            out.append(f"a classic script with a src stops the parser: {tag}")
    boot, app = html.find('<div id="boot"'), html.find('<div id="app"')
    if boot < 0:
        out.append('no boot shell (<div id="boot">)')
    elif app < 0 or app < boot:
        out.append('the boot shell must come before <div id="app">')
    if "@font-face" not in head:
        out.append("the page's stylesheet is not inline in <head> (no @font-face there)")
    if re.search(r"url\(([\"']?)\.\.?/", html):
        out.append("a url() relative to assets/ is left in the inline stylesheet")
    size = len(gzip.compress(html.encode("utf-8")))
    if size > BUDGET_KB * 1024:
        out.append(f"index.html is {size / 1024:.1f} KB gzipped, over the {BUDGET_KB} KB budget")
    return out, size


def main(argv):
    page = Path(argv[1]) if len(argv) > 1 else PAGE
    if not page.is_file():
        print(f"first paint: {page} missing – run make build first")
        return 1
    found, size = problems(page.read_text(encoding="utf-8"))
    for p in found:
        print(f"first paint: {p}")
    if found:
        return 1
    kb = size / 1024
    print(f"first paint: {page.name} {kb:.1f} KB gzipped (budget {BUDGET_KB} KB), nothing render-blocking")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv))
