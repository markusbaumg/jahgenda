// The boot shell in index.html (#99) draws the header and the filter line before the bundle is in, with
// copies of a few of the app's words and rules (its inline script cannot import them). These keep the
// copies in step with src/; e2e/tests/boot.spec.js checks that the two first frames are the same.
// Run: make test (node --test tests/).
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { t, setCurrentLocale, LOCALES } from "../src/i18n/core.js";
import { DATA } from "../src/lib/load.js";
import { DEFAULT_ART } from "../src/lib/state-hash.js";

const read = (rel) => fs.readFileSync(new URL(`../${rel}`, import.meta.url), "utf8");
const html = read("index.html");
const boot = html.slice(html.indexOf('<div id="boot"'), html.indexOf('<div id="app">'));

// The WORDS table of the boot script, as the object literal it is.
function bootWords() {
  const m = /const WORDS = (\{[\s\S]*?\n\s*\});/.exec(boot);
  assert.ok(m, "const WORDS = {…}; not found in the boot script");
  return new Function(`return ${m[1]}`)();
}

test("the boot shell's words are the app's, in every language", () => {
  const words = bootWords();
  assert.deepEqual(Object.keys(words).sort(), [...LOCALES].sort());
  for (const lang of LOCALES) {
    setCurrentLocale(lang);
    try {
      // The Art of a first visit as the set Was control words it (filters.svelte.js artWords, compact):
      // a concert by its label, the other types by their row tag.
      const what = DEFAULT_ART.map((x) => (x === "concert" ? t(`type.${x}`) : t(`typeTag.${x}`))).join(" · ");
      assert.deepEqual(
        words[lang],
        {
          country: t("header.country"),
          info: t("info.button"),
          when: t("filter.when"),
          where: t("filter.where"),
          what,
        },
        lang,
      );
    } finally {
      setCurrentLocale("de");
    }
  }
});

test("the boot shell's rules are the app's: the fallback slogan, the early requests, the order", () => {
  const header = read("src/components/Header.svelte");
  const fallback = /const DEFAULT = "([^"]+)";/.exec(header);
  assert.ok(fallback, "Header.svelte has no DEFAULT slogan");
  assert.ok(boot.includes(`|| "${fallback[1]}"`), "the boot script's fallback slogan is not Header.svelte's");
  // Header.svelte takes the boot shell's pick, so both say the same line.
  assert.match(header, /window\.jahBoot/);
  // The two requests the boot script starts are the agenda's first load (src/lib/load.js takes them).
  const early = /for \(const url of (\[[^\]]+\])\)/.exec(boot);
  assert.ok(early, "the boot script's early requests not found");
  assert.deepEqual(JSON.parse(early[1]), [DATA.shows, DATA.genres]);
  // jahStore is there before the boot script reads the saved language; the slogans before it picks one.
  const at = (s) => html.indexOf(s);
  assert.ok(at('<script src="store.js"></script>') > -1, "index.html loads store.js");
  assert.ok(at('<script src="store.js"></script>') < at('<div id="boot"'), "store.js after the boot shell");
  for (const id of ["slogans", "slogans-fr", "slogans-en"])
    assert.ok(at(`id="${id}"`) < at('<div id="boot"'), `#${id} after the boot shell`);
  // No ids inside the boot shell: for a moment it shares the page with the app, whose ids are the contract.
  assert.doesNotMatch(boot.slice(boot.indexOf(">") + 1), /\sid="/);
  // src/main.js swaps it for the app.
  assert.match(read("src/main.js"), /getElementById\("boot"\)\?\.remove\(\)/);
});
