"""Drift tests for lists that live in several files and break the PWA silently when they disagree:
the region codes (validator, src/lib/regions.js, public/img/cantons/*.svg) and the app-shell file list
(the vite-plugin-pwa precache globs in vite.config.js, src/sw.js, pages.yml, the Makefile).
Stdlib only. Run: make test"""

import fnmatch
import json
import re
import unittest
from pathlib import Path

from _scripts import load_script

ROOT = Path(__file__).resolve().parent.parent
PUBLIC = ROOT / "public"


V = load_script("validate_shows")
SW = (ROOT / "src" / "sw.js").read_text(encoding="utf-8")
REGIONS_JS = (ROOT / "src" / "lib" / "regions.js").read_text(encoding="utf-8")
MAKEFILE = (ROOT / "Makefile").read_text(encoding="utf-8")
VITE_CONFIG = (ROOT / "vite.config.js").read_text(encoding="utf-8")
PAGES = (ROOT / ".github" / "workflows" / "pages.yml").read_text(encoding="utf-8")


def js_object_keys(src, name):
    """Keys of `export const <name> = { KEY: ..., };` in src/lib/regions.js."""
    m = re.search(rf"const {name} = \{{(.*?)\n\s*\}};", src, re.S)
    assert m, f"const {name} = {{...}} not found in regions.js"
    return set(re.findall(r"^\s*([A-Z]+):", m.group(1), re.M))


def shell_files():
    """The precache globs of the shell (vite.config.js, injectManifest.globPatterns)."""
    m = re.search(r"globPatterns: \[(.*?)\]", VITE_CONFIG, re.S)
    assert m, "injectManifest.globPatterns not found in vite.config.js"
    return re.findall(r'"([^"]+)"', m.group(1))


def built_file(f):
    """Where a shell file comes from before the build: public/ (static) or the repo root (index.html)."""
    return (PUBLIC / f).is_file() or (ROOT / f).is_file()


def makefile_var(name):
    m = re.search(rf"^{name}\s*:=\s*(.+)$", MAKEFILE, re.M)
    assert m, f"{name} not found in Makefile"
    return m.group(1).split()


class Regions(unittest.TestCase):
    def test_validator_app_and_svgs_agree(self):
        # (sw.js no longer lists the flags: they are cached on first use, not precached.)
        self.assertEqual(js_object_keys(REGIONS_JS, "CANTONS"), V.CANTONS, "regions.js CANTONS vs validator")
        self.assertEqual(js_object_keys(REGIONS_JS, "ABROAD"), V.ABROAD, "regions.js ABROAD vs validator")
        svgs = {p.stem for p in (PUBLIC / "img" / "cantons").glob("*.svg")}
        self.assertEqual(svgs, V.REGIONS, "public/img/cantons/*.svg vs validator")


class AppShell(unittest.TestCase):
    def test_every_shell_file_exists(self):
        plain = [f for f in shell_files() if not any(c in f for c in "*{")]
        missing = [f for f in plain if not built_file(f)]
        self.assertEqual(missing, [], "precache globs name files that do not exist")
        self.assertIn("assets/**/*.{js,css}", shell_files(), "the shell must hold the bundle")
        self.assertFalse(
            [f for f in shell_files() if f.startswith("data")], "data/ is network-first, never in the shell"
        )

    def test_build_injects_the_precache(self):
        # vite-plugin-pwa replaces the injection point with the shell list (the build fails without it);
        # the worker hashes that list into its cache name, pages.yml checks the injection landed.
        self.assertEqual(SW.count("self.__WB_MANIFEST"), 1)
        self.assertIn("jahgenda-shell-${BUILD}", SW)
        self.assertIn('DATA_CACHE = "jahgenda-data"', SW)
        self.assertIn("NETWORK_TIMEOUT = 4000", SW)
        self.assertEqual(SW.count("self.skipWaiting()"), 1, "skipWaiting only on the toast's message")
        self.assertIn('strategies: "injectManifest"', VITE_CONFIG)
        self.assertIn('filename: "sw.js"', VITE_CONFIG)
        self.assertIn("__WB_MANIFEST", PAGES)
        self.assertIn("path: dist", PAGES)
        for f in ("data", "design"):
            self.assertIn(f'["{f}", "{f}"', VITE_CONFIG, f"the build no longer copies {f}/ into dist")
        # The console's Quellen tab reads scraper/sources.json from GitHub raw (the file is not in dist/).
        sources = (ROOT / "src" / "mischpult" / "sections" / "Sources.svelte").read_text(encoding="utf-8")
        self.assertIn("tryJson(`${RAW}scraper/sources.json`)", sources)
        self.assertIn(
            'path.join(outDir, "style.css"), plainStylesheet()',
            VITE_CONFIG,
            "no style.css for design/logos.html",
        )
        # …but no visitor loads it (the pages bundle assets/*.css): it is never precached.
        self.assertNotIn("style.css", shell_files())

    def test_per_show_ics_files_are_built_at_deploy_and_never_precached(self):
        # ics/<id>.ics (scripts/make_ics.py), what «In Kalender» opens on an iPhone: written into dist/ after
        # the vite build (which empties dist/), one per show and rewritten on every deploy – so never part of
        # the shell, and the worker passes them to the network (only a failed one gets its way-back page).
        self.assertFalse([f for f in shell_files() if f.startswith("ics")], "ics/ must never be precached")
        self.assertIn('ICS_PREFIX = new URL("ics/", self.location.href).pathname', SW)
        self.assertIn('if (req.mode === "navigate") event.respondWith(icsOrBack(req));', SW)
        build, ics = PAGES.find("npm run build"), PAGES.find("python3 scripts/make_ics.py dist")
        self.assertTrue(0 <= build < ics, "pages.yml must write the .ics files into dist/ after the build")

    def test_missing_page_leads_back_to_the_agenda(self):
        # public/404.html, what GitHub Pages serves for any missing address: a per-show file that is gone goes
        # straight back to the agenda (the installed app has no back button). Never precached, never indexed.
        page = (PUBLIC / "404.html").read_text(encoding="utf-8")
        self.assertIn('<meta name="robots" content="noindex" />', page)
        self.assertIn('path.lastIndexOf("/ics/")', page)
        self.assertIn("history.back()", page)
        precached = [g for g in shell_files() if fnmatch.fnmatch("404.html", g)]
        self.assertEqual(precached, [], "404.html is never precached")

    def test_deploy_waits_for_make_check(self):
        # Every commit on main must pass make check (CLAUDE.md): pages.yml deploys only after the CI
        # workflow's job «ci» (make ci) passed for that commit – never straight on push.
        ci = (ROOT / ".github" / "workflows" / "validate.yml").read_text(encoding="utf-8")
        self.assertIn("name: CI\n", ci)
        self.assertIn("\n  ci:\n", ci)
        self.assertIn("run: make ci", ci)
        on = PAGES.split("\non:\n", 1)[1].split("\npermissions:", 1)[0]
        self.assertNotIn("push:", on)
        self.assertIn("workflow_run:\n    workflows: [CI]", on)
        self.assertIn('select(.name == "ci") | .conclusion', PAGES)
        self.assertIn("needs: gate", PAGES)
        self.assertIn("ref: ${{ needs.gate.outputs.sha }}", PAGES)
        # CI runs on every push to main (the run the deploy waits for) and on pull requests – a branch
        # push of its own as well ran each PR twice and mailed each failure twice.
        ci_on = ci.split("\non:\n", 1)[1].split("\njobs:", 1)[0]
        self.assertIn("\n  push:\n    branches: [main]\n", "\n" + ci_on)
        self.assertIn("\n  pull_request:\n", "\n" + ci_on)
        self.assertIn("    branches: [main]\n", on)  # pages.yml: CI runs of main only

    def test_every_stylesheet_is_imported_once(self):
        # src/styles/index.css is the cascade order of the page; a .css file outside it would be dead or
        # imported by a component at a position the bundle decides (and dist/style.css would miss it).
        index = (ROOT / "src" / "styles" / "index.css").read_text(encoding="utf-8")
        listed = [
            (ROOT / "src" / "styles" / p).resolve() for p in re.findall(r'^@import "([^"]+)";', index, re.M)
        ]
        self.assertEqual(len(listed), len(set(listed)), "a stylesheet is imported twice")
        # The Mischpult (second entry) has its own sheet, imported by its entry right after index.css; the
        # privacy page (third entry, no script) links its own, which imports the tokens and the base.
        console_css = (ROOT / "src" / "mischpult" / "mischpult.css").resolve()
        privacy_css = (ROOT / "src" / "privacy" / "privacy.css").resolve()
        on_disk = {p.resolve() for p in (ROOT / "src").rglob("*.css")} - {
            (ROOT / "src" / "styles" / "index.css").resolve(),
            console_css,
            privacy_css,
        }
        self.assertEqual(
            sorted(map(str, on_disk - set(listed))), [], "stylesheets missing from src/styles/index.css"
        )
        self.assertEqual([p for p in listed if not p.is_file()], [], "index.css imports a missing file")
        stray = [
            p
            for p in (ROOT / "src").rglob("*.svelte")
            if re.search(r'import "[^"]+\.css"', p.read_text(encoding="utf-8"))
        ]
        self.assertEqual(stray, [], "components must not import stylesheets (the order lives in index.css)")
        self.assertIn('import "./styles/index.css";', (ROOT / "src" / "main.js").read_text(encoding="utf-8"))
        console_main = (ROOT / "src" / "mischpult" / "main.js").read_text(encoding="utf-8")
        self.assertIn('import "../styles/index.css";\nimport "./mischpult.css";', console_main)

    def test_manifest_icons_exist_and_paths_are_relative(self):
        icons = re.findall(r'src: "(img/icons/[^"]+)"', VITE_CONFIG)
        self.assertGreaterEqual(len(icons), 3)
        self.assertEqual([i for i in icons if not (PUBLIC / i).is_file()], [], "manifest icons missing")
        for key in ("id", "start_url", "scope"):
            self.assertIn(f'{key}: "./"', VITE_CONFIG, f"manifest {key} must stay relative (project page)")

    def test_makefile_knows_the_scripts(self):
        web = makefile_var("WEB_FILES")
        # Plain entries must exist; a glob (e2e/*.js) must match at least one file, or prettier gets the
        # literal pattern and fails.
        missing = [f for f in web if not (ROOT / f).exists() and not (("*" in f) and list(ROOT.glob(f)))]
        self.assertEqual(missing, [], "WEB_FILES lists missing files")
        m = re.search(r"^\tnode --check (.+)$", MAKEFILE, re.M)
        self.assertTrue(m, "node --check line not found in the lint target")
        checked = set(m.group(1).split())
        plain = {f"public/{p.name}" for p in PUBLIC.glob("*.js")}
        self.assertEqual(sorted(plain - checked), [], "plain scripts not syntax-checked by make lint")
        self.assertIn("src/sw.js", checked)
        self.assertIn("public/*.js", web, "the plain scripts in public/ must be in WEB_FILES (prettier)")


class Slogans(unittest.TestCase):
    """The tagline list is inline in index.html (picked by the header before the first paint) and in
    data/slogans.json (stickers, validator): the two must stay the same list."""

    def test_inline_slogans_equal_the_data_file(self):
        import json

        html = (ROOT / "index.html").read_text(encoding="utf-8")
        m = re.search(r'<script type="application/json" id="slogans">(.*?)</script>', html, re.S)
        self.assertIsNotNone(m, "index.html has no inline slogans block")
        inline = json.loads(m.group(1))
        data = json.loads((ROOT / "data" / "slogans.json").read_text(encoding="utf-8"))["slogans"]
        self.assertEqual(inline, data, "index.html #slogans vs data/slogans.json")
        header = (ROOT / "src" / "components" / "Header.svelte").read_text(encoding="utf-8")
        d = re.search(r'const DEFAULT = "([^"]+)"', header)
        self.assertIsNotNone(d, "Header.svelte has no DEFAULT slogan")
        # The fallback is one of the slogans, but not the first: that one repeats the tagline and the
        # header skips it (plan S2).
        self.assertIn(d.group(1), inline[1:], "the default slogan is one of the list, not the first")

    def test_inline_translations_equal_the_data_file(self):
        # Story #48: the French and English lines sit inline too (#slogans-fr / #slogans-en).
        import json

        html = (ROOT / "index.html").read_text(encoding="utf-8")
        data = json.loads((ROOT / "data" / "slogans.json").read_text(encoding="utf-8"))
        for lang in ("fr", "en"):
            m = re.search(rf'<script type="application/json" id="slogans-{lang}">(.*?)</script>', html, re.S)
            self.assertIsNotNone(m, f"index.html has no inline slogans-{lang} block")
            self.assertEqual(
                json.loads(m.group(1)), data[lang], f"index.html #slogans-{lang} vs data/slogans.json"
            )
            self.assertTrue(8 <= len(data[lang]) <= 15, f"{lang}: 8–15 taglines")


class TypesJson(unittest.TestCase):
    """data/types.json (PLAN S5 §5.2): the event types of the optional show field `type`, in the shape of
    data/genres.json. Its slugs are the `art=` values of the filter hash (PLAN §6) and the order of the Was
    sheet (S9): they must equal TYPES in src/lib/types.js and the i18n keys type.<slug>, whose German labels
    are the file's labels. The style families of data/genres.json are the `stil=` values and the i18n keys
    family.<slug>."""

    TYPES = json.loads((ROOT / "data" / "types.json").read_text(encoding="utf-8"))
    GENRES = json.loads((ROOT / "data" / "genres.json").read_text(encoding="utf-8"))

    def test_same_shape_as_genres_json(self):
        self.assertEqual(V.check_types_file(self.TYPES), [])
        self.assertEqual(sorted(self.TYPES), ["note", "types"])
        self.assertEqual(sorted(self.GENRES), ["genres", "note"])
        for t in self.TYPES["types"]:
            self.assertEqual(sorted(t), ["label", "maps", "slug"], t)
            self.assertTrue(t["maps"].strip(), t)

    def test_the_four_types_in_filter_order(self):
        self.assertEqual(
            [(t["slug"], t["label"]) for t in self.TYPES["types"]],
            [
                ("concert", "Konzert"),
                ("soundsystem", "Soundsystem & DJ"),
                ("party", "Party"),
                ("festival", "Festival"),
            ],
        )
        self.assertIn(V.FESTIVAL, V.allowed_types(), "a range entry's type must be a known slug")

    def test_genre_families_are_the_three_styles(self):
        # The `stil=` values of the filter hash (PLAN §6): Reggae · Dub · Ska, each a genre of the file.
        families = [g.get("family") for g in self.GENRES["genres"]]
        self.assertEqual(sorted({f for f in families if f}), ["dub", "reggae", "ska"])
        self.assertEqual([g["slug"] for g in self.GENRES["genres"] if "family" not in g], ["festival"])

    def test_types_js_and_i18n_agree(self):
        # The page's own list (src/lib/types.js TYPES) and its words (type.<slug> in de / fr / en) follow
        # the file; the German words are its labels.
        types_js = (ROOT / "src" / "lib" / "types.js").read_text(encoding="utf-8")
        m = re.search(r"export const TYPES = \[(.*?)\];", types_js, re.S)
        self.assertIsNotNone(m, "TYPES not found in src/lib/types.js")
        slugs = [t["slug"] for t in self.TYPES["types"]]
        self.assertEqual(re.findall(r'"([a-z]+)"', m.group(1)), slugs, "types.js TYPES vs data/types.json")
        families = sorted({g["family"] for g in self.GENRES["genres"] if g.get("family")})
        for lang in ("de", "fr", "en"):
            table = (ROOT / "src" / "i18n" / f"{lang}.js").read_text(encoding="utf-8")
            keys = dict(re.findall(r'^\s*"((?:type|family)\.[a-z]+)": "([^"]*)"', table, re.M))
            self.assertEqual(
                sorted(k[5:] for k in keys if k.startswith("type.")), sorted(slugs), f"{lang}.js type.<slug>"
            )
            self.assertEqual(
                sorted(k[7:] for k in keys if k.startswith("family.")), families, f"{lang}.js family.<slug>"
            )
            if lang == "de":
                self.assertEqual(
                    [keys[f"type.{t['slug']}"] for t in self.TYPES["types"]],
                    [t["label"] for t in self.TYPES["types"]],
                    "the German type words are the labels of data/types.json",
                )


class ReadmeLayout(unittest.TestCase):
    """README «Layout of the repo» must name every page, script, data file, scraper file and workflow."""

    def test_every_repo_file_is_in_the_layout_block(self):
        readme = (ROOT / "README.md").read_text(encoding="utf-8")
        m = re.search(r"## Layout of the repo\n\n```\n(.*?)```", readme, re.S)
        self.assertIsNotNone(m, "README has no «Layout of the repo» block")
        block = m.group(1)
        patterns = [
            "*.html",
            "*.js",
            "public/*.html",
            "public/*.js",
            "public/*.webmanifest",
            "src/*.js",
            "src/*.svelte",
            "src/*/*.js",
            "src/*/*.svelte",
            "scripts/*.py",
            "scripts/*.sh",
            "data/*.json",
            "scraper/*",
            ".github/workflows/*.yml",
        ]
        files = [p for pat in patterns for p in ROOT.glob(pat) if p.is_file()]
        missing = sorted(
            str(p.relative_to(ROOT))
            for p in files
            if p.name not in block and str(p.relative_to(ROOT)) not in block
        )
        self.assertEqual(missing, [], f"add these to the README layout block: {missing}")


class SmokeCoverage(unittest.TestCase):
    """scripts/smoke.sh must load every public page of the build, or a new page ships untested."""

    def test_every_root_page_is_smoke_tested(self):
        smoke = (ROOT / "scripts" / "smoke.sh").read_text(encoding="utf-8")
        m = re.search(r"^for page in (.+?); do$", smoke, re.M)
        self.assertIsNotNone(m, "smoke.sh has no `for page in … ; do` loop")
        tested = set(m.group(1).split())
        pages = {p.name for p in ROOT.glob("*.html")} | {p.name for p in PUBLIC.glob("*.html")}
        self.assertEqual(
            sorted(pages - tested), [], f"add these pages to the smoke loop: {sorted(pages - tested)}"
        )
        # The console and the two old pages that now redirect into it stay in the loop.
        self.assertTrue({"index.html", "mischpult.html", "log.html", "review.html"} <= tested)


class DomContract(unittest.TestCase):
    """The stores reach into component markup (focus, scrolling, panel sizing, the star echo) only through
    src/lib/dom.js – and every id / class listed there is still rendered by a component."""

    DOM = (ROOT / "src" / "lib" / "dom.js").read_text(encoding="utf-8")
    SVELTE = "\n".join(
        p.read_text(encoding="utf-8") for p in (ROOT / "src").rglob("*.svelte") if "mischpult" not in p.parts
    )
    STORES = sorted((ROOT / "src" / "stores").glob("*.js"))

    def block(self, name):
        m = re.search(rf"export const {name} = \{{(.*?)\n\}};", self.DOM, re.S)
        self.assertIsNotNone(m, f"{name} not found in src/lib/dom.js")
        return re.findall(r'^\s*\w+: "([^"]+)",', m.group(1), re.M)

    def test_every_id_is_rendered(self):
        ids = self.block("ID")
        self.assertGreater(len(ids), 10)
        missing = [i for i in ids if f'id="{i}"' not in self.SVELTE]
        self.assertEqual(missing, [], "src/lib/dom.js names ids no component renders")

    def test_every_class_is_rendered(self):
        classes = self.block("CLASS")
        rendered = set()
        for attr in re.findall(r'class="([^"]*)"', self.SVELTE):
            rendered.update(re.findall(r"[\w-]+", re.sub(r"\{[^}]*\}", " ", attr)))
        self.assertEqual([c for c in classes if c not in rendered], [], "classes no component renders")

    def test_the_footer_count_is_gone(self):
        """Plan S2: the footer bar shows one stamp line; the count + month span (#results-text) went – the
        count lives in the results row and #results-live."""
        self.assertNotIn("results-text", self.DOM)
        self.assertNotIn('id="results-text"', self.SVELTE)
        self.assertIn('id="results-live"', self.SVELTE)

    def test_stores_use_the_contract_and_never_import_components(self):
        for p in self.STORES:
            src = p.read_text(encoding="utf-8")
            self.assertNotRegex(
                src, r'getElementById\("', f"{p.name}: a literal id – add it to src/lib/dom.js"
            )
            self.assertNotRegex(src, r'\bel\("', f"{p.name}: a literal id – add it to src/lib/dom.js")
            self.assertNotRegex(
                src, r'from "[^"]*/components/', f"{p.name}: a store imports from components/"
            )


class Mischpult(unittest.TestCase):
    """The owners' console (story #55): a second Vite entry, hidden; log/review redirect to it."""

    def test_second_vite_entry(self):
        self.assertTrue((ROOT / "mischpult.html").is_file())
        self.assertFalse((PUBLIC / "mischpult.html").exists(), "a public/ copy would clash with the entry")
        self.assertRegex(VITE_CONFIG, r'input: \{ index: "index\.html", mischpult: "mischpult\.html"[, }]')
        html = (ROOT / "mischpult.html").read_text(encoding="utf-8")
        self.assertIn('<meta name="robots" content="noindex, nofollow" />', html)
        self.assertIn('src="/src/mischpult/main.js"', html)

    def test_hidden(self):
        self.assertNotIn("mischpult", (PUBLIC / "robots.txt").read_text(encoding="utf-8").lower())
        self.assertNotIn("mischpult", (ROOT / "index.html").read_text(encoding="utf-8").lower())
        self.assertFalse([f for f in shell_files() if "mischpult" in f], "never precache the console")
        self.assertIn('"mischpult.html"', VITE_CONFIG.split("globIgnores")[1].split("]")[0])
        self.assertIn('"assets/mischpult-*"', VITE_CONFIG.split("globIgnores")[1].split("]")[0])
        public_src = [p for p in (ROOT / "src").rglob("*") if p.is_file() and "mischpult" not in p.parts]
        leaks = [
            str(p.relative_to(ROOT)) for p in public_src if "mischpult.html" in p.read_text(encoding="utf-8")
        ]
        self.assertEqual(leaks, [], "the agenda's source must not link the console")

    def test_old_pages_redirect_to_their_tab(self):
        for page, tab in (("log.html", "laeufe"), ("review.html", "aussortiert")):
            html = (PUBLIC / page).read_text(encoding="utf-8")
            self.assertIn(f'content="0; url=mischpult.html#{tab}"', html, page)
            self.assertIn(f'location.replace("mischpult.html#{tab}")', html, page)
            self.assertIn("noindex", html, page)


if __name__ == "__main__":
    unittest.main()


class Privacy(unittest.TestCase):
    """The privacy page (Datenschutz, 2026-12-01): a third Vite entry, static (no script), precached, linked
    from the Info sheet and the list end; and the agenda reaches out to no other host before the map opens."""

    PAGE = (ROOT / "datenschutz.html").read_text(encoding="utf-8")

    def test_third_vite_entry_rendered_at_build(self):
        self.assertFalse((PUBLIC / "datenschutz.html").exists(), "a public/ copy would clash with the entry")
        self.assertIn('datenschutz: "datenschutz.html"', VITE_CONFIG)
        for slot in ("<!-- jahgenda:langs -->", "<!-- jahgenda:policy -->"):
            self.assertEqual(self.PAGE.count(slot), 1, slot)
            self.assertIn(f'"{slot}"', VITE_CONFIG, f"the plugin does not fill {slot}")
        self.assertIn('<link rel="stylesheet" href="/src/privacy/privacy.css" />', self.PAGE)
        css = (ROOT / "src" / "privacy" / "privacy.css").read_text(encoding="utf-8")
        self.assertIn('@import "../styles/tokens.css";\n@import "../styles/base.css";', css)

    def test_readable_without_js_and_indexable(self):
        self.assertNotIn("<script", self.PAGE, "the page reads without JS: no script at all")
        self.assertNotIn("noindex", self.PAGE)
        self.assertIn('<html lang="de-CH">', self.PAGE)
        self.assertNotIn("mischpult", self.PAGE.lower())

    def test_precached_never_ignored(self):
        self.assertIn("datenschutz.html", shell_files())
        self.assertNotIn("datenschutz", VITE_CONFIG.split("globIgnores")[1].split("]")[0])

    def test_linked_from_the_info_sheet_and_the_list_end(self):
        for part in ("info/InfoSheet.svelte", "ListEnd.svelte"):
            src = (ROOT / "src" / "components" / part).read_text(encoding="utf-8")
            self.assertIn("href={privacyHref(i18n.locale)}", src, part)
            self.assertIn('{t("privacy.link")}', src, part)

    def test_no_third_party_hints_on_the_agenda(self):
        # A <link rel=preconnect> to the map's hosts opened a connection on every load (datenschutz.html:
        # «Solange du die Karte nicht öffnest, kontaktiert die Seite keinen von ihnen»).
        for page in ("index.html", "datenschutz.html"):
            html = (ROOT / page).read_text(encoding="utf-8")
            rel = r'rel="(?:preconnect|dns-prefetch|prefetch|preload|modulepreload)"'
            hints = re.findall(rf"<link[^>]+{rel}[^>]*>", html)
            self.assertEqual([h for h in hints if re.search(r'href="(https?:)?//', h)], [], page)


class Watchdog(unittest.TestCase):
    """The freshness limit lives in four places on purpose (the workflow, the script's default, make watchdog,
    the Mischpult's mirror in src/lib/health.js); they must say the same number, or the console and the
    watchdog disagree about «stale»."""

    def test_max_age_hours_agree(self):
        watchdog = (ROOT / ".github" / "workflows" / "watchdog.yml").read_text(encoding="utf-8")
        health = (ROOT / "src" / "lib" / "health.js").read_text(encoding="utf-8")
        script = (ROOT / "scripts" / "check_freshness.py").read_text(encoding="utf-8")
        found = {
            "watchdog.yml": re.search(r'MAX_AGE_HOURS:\s*"?(\d+)"?', watchdog),
            "health.js": re.search(r"export const MAX_AGE_H = (\d+);", health),
            "check_freshness.py": re.search(r"max_h = (\d+)\.0", script),
            "Makefile": re.search(r"check_freshness\.py --max-age-hours (\d+)", MAKEFILE),
        }
        for name, m in found.items():
            self.assertIsNotNone(m, f"{name}: no max-age setting found")
        values = {name: int(m.group(1)) for name, m in found.items()}
        self.assertEqual(len(set(values.values())), 1, f"max-age differs: {values}")
