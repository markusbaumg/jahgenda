// The message tables (src/i18n): the three stay in step, plurals and placeholders, the filter line's words
// (PLAN §5.7) and the browser's language. Run: make test (node --test tests/).
import test from "node:test";
import assert from "node:assert/strict";
import { t, setCurrentLocale, TABLES, browserLocale } from "../src/i18n/core.js";
import { regionLabel, REGION_SLUGS } from "../src/lib/regions.js";

const inLocale = (lang, fn) => {
  setCurrentLocale(lang);
  try {
    fn();
  } finally {
    setCurrentLocale("de");
  }
};

// The filter line in the three languages (PLAN §5.7, §5.3): the labels, the region names, the button.
test("the filter line's words in DE, FR and EN", () => {
  const line = () =>
    ["filter.search", "filter.when", "filter.where", "filter.what"].map((k) => t(k)).join(" · ");
  const regions = () => ["", ...REGION_SLUGS].map(regionLabel).join(" · ");
  inLocale("de", () => {
    assert.equal(line(), "Suche · Wann · Wo · Was");
    assert.equal(
      regions(),
      "Ganze Schweiz · Zürich · Bern & Solothurn · Basel & Aargau · Zentralschweiz · Ostschweiz · Romandie · Tessin",
    );
    assert.equal(t("filter.named", { name: "Wann", value: "Wochenende" }), "Wann: Wochenende");
    assert.equal(t("was.show", { n: 81 }), "81 Shows anzeigen");
    assert.equal(t("results.didReset", { n: 81 }), "81 Shows, Filter zurückgesetzt");
  });
  inLocale("fr", () => {
    assert.equal(line(), "Chercher · Quand · Où · Quoi");
    assert.equal(
      regions(),
      "Toute la Suisse · Zurich · Berne & Soleure · Bâle & Argovie · Suisse centrale · Suisse orientale · Romandie · Tessin",
    );
    assert.equal(t("was.show", { n: 81 }), "Voir 81 concerts");
    assert.equal(t("filter.named", { name: "Quand", value: "Week-end" }), "Quand\u00a0: Week-end");
  });
  inLocale("en", () => {
    assert.equal(line(), "Search · When · Where · What");
    assert.equal(
      regions(),
      "All of Switzerland · Zurich · Bern & Solothurn · Basel & Aargau · Central Switzerland · Eastern Switzerland · Romandy · Ticino",
    );
    assert.equal(t("was.show", { n: 1 }), "Show 1 show");
  });
});

// The three tables stay in step: French and English carry every German key (German is the source), and
// their only keys of their own are the canton names (region.<code>), which German takes from
// src/lib/regions.js. A missing key would silently show German; a stray key would be dead text.
test("fr and en have every de key; extras are only region.<code> names", () => {
  const de = Object.keys(TABLES.de);
  for (const lang of ["fr", "en"]) {
    const keys = new Set(Object.keys(TABLES[lang]));
    assert.deepEqual(
      de.filter((k) => !keys.has(k)),
      [],
      `${lang} lacks keys`,
    );
    const extra = [...keys].filter((k) => !TABLES.de[k] && !/^region\.[A-Z]{1,2}$/.test(k));
    assert.deepEqual(extra, [], `${lang} has keys de does not`);
  }
});

// The first visit (A16): the first of the browser's languages the page speaks wins, in the browser's order;
// none of them → German.
test("browserLocale walks navigator.languages and takes the first of de, fr or en", () => {
  assert.equal(browserLocale(["it-CH", "en-GB"]), "en");
  assert.equal(browserLocale(["it-CH"]), "de");
  assert.equal(browserLocale(["it-CH", "fr", "en"]), "fr");
  assert.equal(browserLocale(["de-CH", "fr-CH", "en"]), "de");
  assert.equal(browserLocale(["fr-CH", "de"]), "fr");
  assert.equal(browserLocale(["EN_us"]), "en");
  assert.equal(browserLocale(["es", "pt-BR", "rm"]), "de");
  assert.equal(browserLocale([]), "de");
  assert.equal(browserLocale(undefined), "de");
});
