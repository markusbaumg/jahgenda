// The filter state in the URL hash (src/lib/state-hash.js), the pure half of the filter store (PLAN §6,
// story S9): the Wann ranges on a fixed clock, every filter through hash and back, Art as a set of types
// (owner 2026-12-01: Konzert + Festival by default, the hash always names the Art), every old link of §6
// read into the new shape – one without art= is every type, as it always was –, and the remembered Wo and
// Was (jahStore «filters») read back from whatever storage holds. An old list link (#m=…) is no state hash
// (src/lib/hash.js dropListLink strips it, tests/lib.test.mjs). Run: make test (node --test).
import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import {
  wannRange,
  isWann,
  isStateHash,
  encodeFilters,
  decodeFilters,
  WANN_KINDS,
  Q_MAX,
  DEFAULT_ART,
  normalizeArt,
  sameArt,
  defaultWoWas,
  memoryOf,
  readMemory,
  keptStil,
  MEMORY_VERSION,
} from "../src/lib/state-hash.js";
import { TYPES } from "../src/lib/types.js";

const require = createRequire(import.meta.url);
const genres = require("../data/genres.json").genres;

const day = (s) => {
  const [y, m, d] = s.split("-").map(Number);
  return new Date(y, m - 1, d);
};
const iso = (d) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const range = (wann, today) => wannRange(wann, day(today)).map(iso);

test("wannRange: Heute, Nächste 30 Tage (A11), a month, a day; «Alle» and nonsense are no range", () => {
  assert.deepEqual(range("today", "2026-10-13"), ["2026-10-13", "2026-10-13"]);
  assert.deepEqual(range("30", "2026-11-30"), ["2026-11-30", "2026-12-29"]); // «bis Di 29. Dez.»
  assert.deepEqual(range("30", "2026-12-28"), ["2026-12-28", "2027-01-26"]); // over a year end
  assert.deepEqual(range("2026-12", "2026-11-30"), ["2026-12-01", "2026-12-31"]);
  assert.deepEqual(range("2027-02", "2026-11-30"), ["2027-02-01", "2027-02-28"]);
  assert.deepEqual(range("2026-12-05", "2026-11-30"), ["2026-12-05", "2026-12-05"]);
  for (const none of ["", "7", "tomorrow", "2026-13", "2026-02-30", "x"])
    assert.equal(wannRange(none, day("2026-11-30")), null, none);
});

test("wannRange: Dieses Wochenende on every weekday – the coming Fr–So, from Friday on it starts today", () => {
  // Mon 2026-10-12 … Sun 2026-10-18. On a Sunday it is that Sunday alone, the same day as «Heute»: the
  // control still shows the word the visitor picked (the Sunday case of #85).
  const want = {
    "2026-10-12": ["2026-10-16", "2026-10-18"], // Mo
    "2026-10-13": ["2026-10-16", "2026-10-18"], // Di
    "2026-10-14": ["2026-10-16", "2026-10-18"], // Mi
    "2026-10-15": ["2026-10-16", "2026-10-18"], // Do
    "2026-10-16": ["2026-10-16", "2026-10-18"], // Fr
    "2026-10-17": ["2026-10-17", "2026-10-18"], // Sa
    "2026-10-18": ["2026-10-18", "2026-10-18"], // So
  };
  for (const [today, expected] of Object.entries(want))
    assert.deepEqual(range("weekend", today), expected, today);
  assert.deepEqual(range("weekend", "2026-10-18"), range("today", "2026-10-18"));
});

test("isWann: the kinds, a real month, a real day", () => {
  for (const k of WANN_KINDS) assert.ok(isWann(k), k);
  assert.ok(isWann("2026-12"));
  assert.ok(isWann("2026-12-05"));
  for (const no of ["", "7", "tomorrow", "2026-13", "2026-2", "2026-02-30"]) assert.ok(!isWann(no), no);
});

test("isStateHash: filter parts only, never a list or show link", () => {
  assert.equal(isStateHash("#q=dub&stil=ska"), true);
  assert.equal(isStateHash("q=dub"), true);
  assert.equal(isStateHash("#wann=2026-10,2026-11&past=1"), true);
  assert.equal(isStateHash("#m=abc1234g"), false);
  assert.equal(isStateHash("#q=dub&m=abc1234g"), false);
  assert.equal(isStateHash("#mine=x:g"), false);
  assert.equal(isStateHash("#abc1234"), false); // a show link
  assert.equal(isStateHash(""), false);
});

// The style families and each genre's family, as the agenda store reads them from data/genres.json.
const KNOWN = {
  families: [...new Set(genres.map((g) => g.family).filter(Boolean))],
  genreFamily: Object.fromEntries(genres.filter((g) => g.family).map((g) => [g.slug, g.family])),
  today: day("2026-11-30"),
};
const decode = (h) => decodeFilters(h, KNOWN);
// A link without a filter in it: every type (art [] – what a link without art= always meant).
const EMPTY = { q: "", wann: "", wo: "", art: [], stil: "" };

test("Art is a set of types in one shape: data/types.json's order, once each, [] for every type", () => {
  assert.deepEqual(DEFAULT_ART, ["concert", "festival"]); // the first visit (owner, 2026-12-01)
  assert.ok(Object.isFrozen(DEFAULT_ART));
  assert.deepEqual(normalizeArt(["festival", "concert", "festival"]), ["concert", "festival"]);
  assert.deepEqual(normalizeArt(["party", "rave", 7, null]), ["party"]);
  assert.deepEqual(normalizeArt([]), []);
  assert.deepEqual(normalizeArt([...TYPES].reverse()), [], "all four are every type");
  for (const junk of [undefined, null, "concert", { 0: "concert" }]) assert.deepEqual(normalizeArt(junk), []);
  assert.ok(sameArt(normalizeArt(["festival", "concert"]), DEFAULT_ART));
  assert.ok(!sameArt(["concert"], DEFAULT_ART));
  assert.ok(sameArt([], []));
  const d = defaultWoWas();
  assert.deepEqual(d, { wo: "", art: ["concert", "festival"], stil: "" });
  d.art.push("party"); // a copy: the defaults themselves never change
  assert.deepEqual(defaultWoWas().art, ["concert", "festival"]);
});

test("encodeFilters → decodeFilters round trip, every filter, in the order q, wann, wo, art, stil", () => {
  const state = { q: "  Dub Inc ", wann: "weekend", wo: "romandie", art: ["soundsystem"], stil: "dub" };
  const hash = encodeFilters(state);
  assert.equal(hash, "q=Dub+Inc&wann=weekend&wo=romandie&art=soundsystem&stil=dub");
  assert.deepEqual(decode(`#${hash}`), { ...state, q: "Dub Inc" });
  for (const wann of [...WANN_KINDS, "2026-12", "2026-12-05"]) {
    assert.equal(encodeFilters({ wann }), `wann=${wann}`);
    assert.equal(decode(`wann=${wann}`).wann, wann);
  }
  for (const wo of ["zuerich", "bern", "basel", "zentral", "ost", "romandie", "tessin"])
    assert.equal(decode(`#wo=${wo}`).wo, wo);
  // A single type, as the single-choice chips wrote it, is a set of one.
  for (const art of TYPES) assert.deepEqual(decode(`#art=${art}`).art, [art]);
  for (const stil of ["reggae", "dub", "ska"]) assert.equal(decode(`#stil=${stil}`).stil, stil);
  assert.equal(encodeFilters({}), "");
  assert.equal(encodeFilters({ q: "   " }), "");
  assert.equal(decode("#q=%26+%3D+%23").q, "& = #"); // escapes come back
});

test("the hash always names the Art: a list, art=all for every type; no art= at all is every type", () => {
  // The default view's link says what it shows, so it means the same to everyone who opens it.
  assert.equal(encodeFilters({ art: [...DEFAULT_ART] }), "art=concert,festival");
  assert.equal(encodeFilters({ art: ["festival", "concert"] }), "art=concert,festival");
  assert.equal(encodeFilters({ art: [] }), "art=all");
  assert.equal(encodeFilters({ art: [...TYPES] }), "art=all");
  assert.equal(encodeFilters({ wo: "bern", art: ["party", "soundsystem"] }), "wo=bern&art=soundsystem,party");
  assert.deepEqual(decode("#art=concert,festival").art, ["concert", "festival"]);
  assert.deepEqual(decode("#art=festival,concert,concert").art, ["concert", "festival"]);
  assert.deepEqual(decode("#art=all").art, []);
  assert.deepEqual(decode("#art=concert,soundsystem,party,festival").art, []);
  assert.deepEqual(decode("#art=concert%2Cparty").art, ["concert", "party"]); // an escaped comma
  // Old links had no art= unless a type was chosen: every type, as they always meant.
  for (const old of ["#wo=bern", "#q=dub", "#wann=today", "#stil=ska", "#wo=ZH,BE", "#wann=7&r=25"])
    assert.deepEqual(decode(old).art, [], old);
  // A hash that names no filter carries no filter state – the tab alone, an old radius or «past»: the page
  // starts from the remembered filters (null, as for a show link).
  for (const none of ["#view=map", "#view=calendar", "#r=25", "#past=1", "#r=25&past=1&view=list"])
    assert.equal(decode(none), null, none);
  // Round trip of every set the chips can make.
  for (let mask = 0; mask < 1 << TYPES.length; mask++) {
    const art = TYPES.filter((_, i) => mask & (1 << i));
    assert.deepEqual(decode(`#${encodeFilters({ art })}`).art, normalizeArt(art), art.join());
  }
});

test("decodeFilters drops what the page does not know and caps the search", () => {
  const h = decode(`#q=${"x".repeat(200)}&wann=nonsense&wo=mars&art=rave&stil=techno`);
  assert.deepEqual(h, { ...EMPTY, q: "x".repeat(Q_MAX) });
  assert.deepEqual(decode("#art=rave,party,").art, ["party"]); // the known ones stay
  assert.deepEqual(decode("#art=").art, []);
  assert.equal(decode("#m=abc1234g"), null);
  assert.equal(decode("#abc1234"), null);
  assert.equal(decode(""), null);
});

// Every old link of PLAN §6: normalised once on load (the store writes it back with replaceState).
test("old links (PLAN §6): g=, f=, canton lists, wann=7 / tomorrow / month lists, r=, past=", () => {
  const cases = {
    "#g=reggae": { stil: "reggae" },
    "#g=roots": { stil: "reggae" },
    "#g=dancehall": { stil: "reggae" },
    "#g=nyabinghi": { stil: "reggae" },
    "#g=dub": { stil: "dub" },
    "#g=soundsystem": { art: ["soundsystem"] },
    "#g=ska": { stil: "ska" },
    "#g=rocksteady": { stil: "ska" },
    "#g=ska-punk": { stil: "ska" },
    "#g=festival": { art: ["festival"] },
    "#f=festival": { art: ["festival"] },
    "#g=ska&f=festival": { art: ["festival"], stil: "ska" },
    "#art=party&g=soundsystem": { art: ["party"] }, // art= wins over the old chip
    "#wo=ZH": { wo: "zuerich" },
    "#wo=GE,VD": { wo: "romandie" },
    "#wo=BE,SO": { wo: "bern" },
    "#wo=TI,I": { wo: "tessin" },
    "#wo=D": { wo: "basel" },
    "#wo=ZH,BE": {}, // two regions: dropped
    "#wo=XX": {},
    "#wann=today": { wann: "today" },
    "#wann=weekend": { wann: "weekend" },
    "#wann=7": { wann: "30" }, // A11
    "#wann=tomorrow": { wann: "2026-12-01" },
    "#wann=2026-12,2027-01": { wann: "2026-12" },
    "#wann=2026-10,2027-1": { wann: "2027-01" }, // the first month that is not over, padded
    "#wann=2026-11": { wann: "2026-11" }, // the running month
    "#wann=2026-10": {}, // over
    "#wann=2026-11-29": {}, // a day that is over
    "#wo=ZH&r=25&wann=weekend&past=1": { wo: "zuerich", wann: "weekend" },
  };
  for (const [hash, want] of Object.entries(cases))
    assert.deepEqual(decode(hash), { ...EMPTY, ...want }, hash);
  // Nothing but r= or past=: no filter left, so no filter link (the remembered filters, else the defaults).
  assert.equal(decode("#r=25"), null);
  assert.equal(decode("#past=1"), null);
  // Rewritten: the store encodes what it read – with the Art named, every type for an old link.
  assert.equal(
    encodeFilters(decode("#g=roots&wo=GE,VD&wann=7&past=1")),
    "wann=30&wo=romandie&art=all&stil=reggae",
  );
  assert.equal(encodeFilters(decode("#g=soundsystem")), "art=soundsystem");
  assert.equal(encodeFilters(decode("#art=concert&stil=ska")), "art=concert&stil=ska");
});

// The remembered Wo and Was (jahStore «filters», public/store.js): Suche and Wann never go in, and whatever
// storage holds – an old version, a hand edit, another app's junk – never breaks the page.
test("memoryOf: Wo and Was, versioned; never the search or Wann", () => {
  const m = memoryOf({ q: "dub", wann: "today", wo: "bern", art: ["festival", "concert"], stil: "ska" });
  assert.deepEqual(m, { v: MEMORY_VERSION, wo: "bern", art: ["concert", "festival"], stil: "ska" });
  assert.equal(MEMORY_VERSION, 1);
  assert.deepEqual(memoryOf({ wo: "", art: [...TYPES], stil: "" }), { v: 1, wo: "", art: [], stil: "" });
  // Through JSON (what jahStore does) and back.
  const back = readMemory(JSON.parse(JSON.stringify(m)), KNOWN);
  assert.deepEqual(back, { wo: "bern", art: ["concert", "festival"], stil: "ska" });
});

test("readMemory: junk is nothing remembered (null → the defaults), unknown parts fall back one by one", () => {
  for (const junk of [
    null,
    undefined,
    "",
    0,
    1,
    true,
    "filters",
    [],
    [1, 2],
    { wo: "bern" },
    { v: 2, wo: "bern" },
  ])
    assert.equal(readMemory(junk, KNOWN), null, JSON.stringify(junk));
  assert.deepEqual(readMemory({ v: 1 }, KNOWN), defaultWoWas());
  // An unknown region or style is «all»; an Art that is no list, or names no known type, the defaults.
  assert.deepEqual(readMemory({ v: 1, wo: "mars", art: ["party"], stil: "techno" }, KNOWN), {
    wo: "",
    art: ["party"],
    stil: "",
  });
  assert.deepEqual(readMemory({ v: 1, wo: "ZH", art: "party", stil: 7 }, KNOWN), defaultWoWas());
  assert.deepEqual(readMemory({ v: 1, art: ["rave", "techno"] }, KNOWN).art, ["concert", "festival"]);
  assert.deepEqual(readMemory({ v: 1, art: ["rave", "party"] }, KNOWN).art, ["party"]);
  // [] is a choice: every type (the «Alle» chip, «Zeigen»).
  assert.deepEqual(readMemory({ v: 1, art: [] }, KNOWN).art, []);
  // Without data/genres.json (optional for the page) no style is known.
  assert.equal(readMemory({ v: 1, stil: "ska" }).stil, "");
});

// While the shows load the style families are not known yet (genres.json comes with them): a remembered or
// linked style is kept as it is, so a Wo or Was change made meanwhile writes it back instead of "" (the
// filter store checks it once the data is in).
test("families not known yet (null): a slug-shaped style is kept, anything else is still dropped", () => {
  assert.equal(readMemory({ v: 1, wo: "bern", art: [], stil: "dub" }, { families: null }).stil, "dub");
  for (const junk of [7, "", "Dub", "<b>", "dub ", "__proto__", "-dub"])
    assert.equal(readMemory({ v: 1, stil: junk }, { families: null }).stil, "", JSON.stringify(junk));
  assert.equal(keptStil("ska", null), "ska");
  assert.equal(keptStil("ska", []), "");
  assert.equal(keptStil("ska", ["reggae", "ska"]), "ska");
  assert.equal(keptStil("techno", ["reggae", "ska"]), "");
  assert.equal(decodeFilters("#wo=bern&stil=dub", { families: null }).stil, "dub");
  assert.equal(decodeFilters("#stil=%3Cb%3E", { families: null }).stil, "");
  // The old genre chip needs data/genres.json either way.
  assert.equal(decodeFilters("#g=roots", { families: null }).stil, "");
  // A memory written back during loading (memoryOf) round-trips the kept style.
  const loading = readMemory({ v: 1, wo: "bern", art: [], stil: "dub" }, { families: null });
  const m = memoryOf({ ...loading, wo: "zuerich" }); // Wo → Zürich picked while the shows load
  assert.deepEqual(readMemory(m, KNOWN), { wo: "zuerich", art: [], stil: "dub" });
});
