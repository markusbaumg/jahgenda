"""Tests for scripts/check_first_paint.py (the first-paint budget of the built page, #99). Run: make test"""

import random
import string
import unittest

from _scripts import ROOT, load_script

F = load_script("check_first_paint")

GOOD = """<!doctype html><html><head>
<style>@font-face{font-family:JahDisplay;src:url(img/fonts/jahdisplay.woff2)}</style>
<script type="module" crossorigin src="./assets/index-abc.js"></script>
<link rel="modulepreload" crossorigin href="./assets/load-abc.js">
<link rel="preload" href="img/fonts/jahdisplay.woff2" as="font" type="font/woff2" crossorigin />
<script>window.jahStore = {};</script>
</head><body>
<script type="application/json" id="slogans">[]</script>
<div id="boot" hidden></div><script>/* boot */</script>
<div id="app"></div>
</body></html>"""


class FirstPaint(unittest.TestCase):
    def test_a_page_that_paints_at_once_passes(self):
        found, size = F.problems(GOOD)
        self.assertEqual(found, [])
        self.assertGreater(size, 0)

    def test_what_holds_the_paint_back_is_named(self):
        cases = {
            "a linked stylesheet": GOOD.replace(
                "</head>", '<link rel="stylesheet" crossorigin href="./assets/index-abc.css"></head>'
            ),
            "a classic script": GOOD.replace(
                "<script>window.jahStore = {};</script>", '<script src="store.js"></script>'
            ),
            "no boot shell": GOOD.replace('<div id="boot" hidden></div>', ""),
            "before <div": GOOD.replace('<div id="boot" hidden></div>', "").replace(
                "</body>", '<div id="boot" hidden></div></body>'
            ),
            "not inline": GOOD.replace("@font-face", "@media"),
            "relative to assets": GOOD.replace("url(img/", "url(../img/"),
        }
        for what, html in cases.items():
            with self.subTest(what):
                found, _ = F.problems(html)
                self.assertTrue(any(what in p for p in found), found)

    def test_the_size_budget(self):
        noise = "".join(random.Random(99).choices(string.ascii_letters, k=F.BUDGET_KB * 1500))
        found, size = F.problems(GOOD.replace("/* boot */", noise))
        self.assertGreater(size, F.BUDGET_KB * 1024)
        self.assertTrue(any("budget" in p for p in found), found)

    def test_make_check_runs_it_after_the_build(self):
        makefile = (ROOT / "Makefile").read_text(encoding="utf-8")
        check = next(line for line in makefile.splitlines() if line.startswith("check:"))
        deps = check.split(":", 1)[1].split("##")[0].split()
        self.assertIn("first-paint", deps)
        self.assertLess(deps.index("build"), deps.index("first-paint"))
        self.assertIn("python3 scripts/check_first_paint.py", makefile)


if __name__ == "__main__":
    unittest.main()
