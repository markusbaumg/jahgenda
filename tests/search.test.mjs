// The search (src/lib/search.js, story S9, A12): word starts over title, venue, town, canton, region, genres
// and acts; style words whole; dots, «St.» and «Sankt» folded; region names in DE / FR / EN.
// Run: make test (node --test).
import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { searchWords, styleWords, parseQuery, matchesSearch, words } from "../src/lib/search.js";
import { regionOf } from "../src/lib/regions.js";

const require = createRequire(import.meta.url);
const genres = require("../data/genres.json").genres;
const genreLabel = Object.fromEntries(genres.map((g) => [g.slug, g.label]));
const styles = styleWords(genres);

const show = (title, more = {}) => {
  const s = { title, venue: "Club", city: "Bern", canton: "BE", genres: ["reggae"], acts: [], ...more };
  return { ...s, _words: searchWords(s, { region: regionOf(s), genreLabel }) };
};
const finds = (q, s) => matchesSearch(s, parseQuery(q, styles));

const SKATALITES = show("The Skatalites", { genres: ["ska", "rocksteady"], city: "Zürich", canton: "ZH" });
const SKARRA = show("Skarra Mucci", { genres: ["reggae", "dancehall"] });
const SKA_PUNK = show("Bad Nerves", { genres: ["ska-punk"] });
const OBF = show("O.B.F Sound System", { genres: ["dub", "soundsystem"], city: "Lausanne", canton: "VD" });
const KOS = show("K.O.S Crew Dancehall Mood", { genres: ["dancehall"], city: "Basel", canton: "BS" });
const ST_GALLEN = show("Roots Night", {
  venue: "Grabenhalle",
  city: "St.Gallen",
  canton: "SG",
  genres: ["roots"],
});
const LOSONE = show("Reggae al Lago", { city: "Losone", canton: "TI" });
const FREIBURG = show("Dub Night", { city: "Freiburg im Breisgau", canton: "D", genres: ["dub"] });
const GENEVA = show("Danakil", { venue: "L’Usine", city: "Genève", canton: "GE" });

test("words: letters and digits, dots between letters and «St.» / «Sankt» folded", () => {
  assert.deepEqual(words("O.B.F Sound-System"), ["obf", "sound", "system"]);
  assert.deepEqual(words("St.Gallen"), ["st", "gallen"]);
  assert.deepEqual(words("Sankt Gallen"), ["st", "gallen"]);
  assert.deepEqual(words("St. Gallen"), ["st", "gallen"]);
  assert.deepEqual(words("L’Usine, Genève"), ["l", "usine", "geneve"]);
});

test("the style words are the genre slugs and labels", () => {
  for (const w of ["reggae", "roots", "dub", "ska", "punk", "dancehall", "soundsystem", "festival"])
    assert.ok(styles.has(w), w);
  assert.ok(!styles.has("skarra"));
});

test("genre words find their shows (A12): roots, dancehall, ska-punk", () => {
  assert.ok(finds("roots", ST_GALLEN));
  assert.ok(finds("dancehall", KOS));
  assert.ok(finds("dancehall", SKARRA), "by the genre");
  assert.ok(finds("ska-punk", SKA_PUNK));
  assert.ok(finds("ska punk", SKA_PUNK));
  assert.ok(!finds("dancehall", SKATALITES));
});

test("«ska» is a whole word: the Skatalites, not Skarra Mucci; «skar» does find Skarra", () => {
  assert.ok(finds("ska", SKATALITES));
  assert.ok(finds("ska", SKA_PUNK));
  assert.ok(!finds("ska", SKARRA));
  assert.ok(finds("skar", SKARRA));
  assert.ok(finds("skatal", SKATALITES));
});

test("dots and «St.» fold: obf, kos, St.Gallen, Sankt Gallen, St. Gallen", () => {
  assert.ok(finds("obf", OBF));
  assert.ok(finds("O.B.F", OBF));
  assert.ok(finds("kos", KOS));
  assert.ok(finds("St.Gallen", ST_GALLEN));
  assert.ok(finds("Sankt Gallen", ST_GALLEN));
  assert.ok(finds("st. gallen", ST_GALLEN));
  assert.ok(finds("gallen", ST_GALLEN));
  assert.ok(finds("saint-gall", ST_GALLEN), "the French canton name");
});

test("cantons by code and name; regions in DE / FR / EN; «Tessin»", () => {
  assert.ok(finds("sg", ST_GALLEN));
  assert.ok(!finds("sg", FREIBURG), "«sg» is no longer Freiburg im Breisgau");
  assert.ok(finds("zh", SKATALITES));
  assert.ok(finds("zurich", SKATALITES));
  assert.ok(finds("zueri", SKATALITES));
  assert.ok(finds("Tessin", LOSONE));
  assert.ok(finds("ticino", LOSONE));
  assert.ok(finds("romandie", GENEVA));
  assert.ok(finds("romandy", OBF));
  assert.ok(finds("suisse romande", GENEVA));
  assert.ok(finds("ostschweiz", ST_GALLEN));
  assert.ok(finds("eastern switzerland", ST_GALLEN));
  assert.ok(!finds("romandie", ST_GALLEN));
  assert.ok(!finds("bern", show("X", { city: "Olten", canton: "SO" })), "«bern» does not grow to Solothurn");
  assert.ok(finds("geneva", GENEVA));
  assert.ok(finds("l'usine", GENEVA), "typographic apostrophes fold");
});

test("every query word must match; an empty query matches all", () => {
  assert.ok(finds("dub freiburg", FREIBURG));
  assert.ok(!finds("dub basel", FREIBURG));
  assert.equal(parseQuery("  ", styles), null);
  assert.ok(matchesSearch(FREIBURG, null));
});
