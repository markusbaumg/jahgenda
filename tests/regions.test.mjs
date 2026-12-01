// The 7 regions of the Wo sheet (src/lib/regions.js, PLAN §5.3, story S9): every canton, every country code
// and every nearby town of scraper/criteria.md lands in exactly one region; the town line (A9).
// Run: make test (node --test).
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  CANTONS,
  ABROAD,
  REGIONS,
  REGION_SLUGS,
  TOWNS,
  regionOf,
  regionOfCode,
  regionOfCodes,
  townLines,
  townName,
} from "../src/lib/regions.js";
import { setCurrentLocale } from "../src/i18n/core.js";

test("every canton is in exactly one region, and the regions hold nothing else", () => {
  const all = REGIONS.flatMap((r) => r.codes);
  assert.deepEqual([...all].sort(), Object.keys(CANTONS).sort());
  assert.equal(new Set(all).size, all.length);
  assert.deepEqual(REGION_SLUGS, ["zuerich", "bern", "basel", "zentral", "ost", "romandie", "tessin"]);
  for (const c of Object.keys(CANTONS)) assert.ok(REGION_SLUGS.includes(regionOfCode(c)), c);
});

test("every country code falls back to its neighbour region", () => {
  const want = { D: "basel", F: "romandie", I: "tessin", A: "ost", FL: "ost" };
  assert.deepEqual(Object.keys(want).sort(), Object.keys(ABROAD).sort());
  for (const [code, slug] of Object.entries(want)) {
    assert.equal(regionOfCode(code), slug, code);
    assert.equal(regionOf({ canton: code, city: "Irgendwo" }), slug, `${code}, unknown town`);
  }
});

// The towns of criteria.md → Nearby, read from the file, so a town added there and not here fails.
const nearby = () => {
  const md = readFileSync(new URL("../scraper/criteria.md", import.meta.url), "utf8");
  const section = md.split("## Nearby")[1].split("\n## ")[0];
  const out = [];
  for (const m of section.matchAll(/^- \*\*([A-Z]{1,2}):\*\* (.+)$/gm))
    for (const town of m[2].split(",")) out.push([m[1], town.trim()]);
  return out;
};

test("every nearby town of criteria.md has its region in TOWNS", () => {
  const towns = nearby();
  assert.ok(towns.length >= 20, "the Nearby list was read");
  for (const [code, town] of towns) {
    const slug = regionOf({ canton: code, city: town });
    assert.ok(REGION_SLUGS.includes(slug), `${town} (${code})`);
    const key = town.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
    assert.ok(key in TOWNS, `${town} is in TOWNS`);
  }
  assert.equal(Object.keys(TOWNS).length, towns.length, "no town in TOWNS that criteria.md does not list");
});

test("regionOf: PLAN §5.3's towns abroad, spelled as the data spells them", () => {
  const cases = [
    ["D", "Freiburg im Breisgau", "basel"],
    ["D", "Lörrach", "basel"],
    ["F", "Saint-Louis", "basel"],
    ["F", "Mulhouse", "basel"],
    ["D", "Konstanz", "ost"],
    ["D", "Lindau (Bodensee)", "ost"],
    ["A", "Bregenz", "ost"],
    ["FL", "Vaduz", "ost"],
    ["F", "Annecy", "romandie"],
    ["F", "Évian-les-Bains", "romandie"],
    ["I", "Aosta", "romandie"],
    ["I", "Como", "tessin"],
    ["I", "Domodossola", "tessin"],
  ];
  for (const [canton, city, slug] of cases) assert.equal(regionOf({ canton, city }), slug, city);
  assert.equal(regionOf({ canton: "SO", city: "Olten" }), "bern");
  assert.equal(regionOf({ canton: "XX", city: "Bern" }), "");
  assert.equal(regionOf(null), "");
});

test("regionOfCodes: an old canton list is a region only when every code lies in it", () => {
  assert.equal(regionOfCodes(["GE", "VD"]), "romandie");
  assert.equal(regionOfCodes(["TI", "I"]), "tessin");
  assert.equal(regionOfCodes(["ZH", "BE"]), "");
  assert.equal(regionOfCodes(["XX"]), "");
  assert.equal(regionOfCodes([]), "");
});

test("townLines: the busiest towns first, 4 at most; a region without a show names its cantons", () => {
  const s = (city, region, past = false) => ({ city, _region: region, _past: past });
  const shows = [
    s("Bern", "bern"),
    s("Bern", "bern"),
    s("Biel/Bienne", "bern"),
    s("Thun", "bern"),
    s("Olten", "bern"),
    s("Solothurn", "bern"),
    s("Burgdorf", "bern", true),
    s("Freiburg im Breisgau", "basel"),
    s("Basel", "basel"),
  ];
  const lines = townLines(shows);
  assert.equal(lines.bern, "Bern, Biel, Olten, Solothurn"); // Bern ×2, then A–Z
  assert.equal(lines.basel, "Basel, Freiburg i. Br.");
  assert.equal(lines.tessin, "Tessin");
  assert.equal(lines.zentral, "Luzern, Zug, Schwyz, Uri");
  setCurrentLocale("fr");
  try {
    assert.equal(townName("Biel/Bienne"), "Bienne");
    assert.equal(townLines([]).tessin, "Tessin");
    assert.equal(townLines([]).romandie, "Genève, Vaud, Neuchâtel, Jura");
  } finally {
    setCurrentLocale("de");
  }
});
