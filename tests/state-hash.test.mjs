// The filter state in the URL hash (src/lib/state-hash.js), the pure half of the filter store (PLAN §6,
// story S9): the Wann ranges on a fixed clock, every filter through hash and back, and every old link of
// §6 read into the new shape. An old list link (#m=…) is no state hash (src/lib/hash.js dropListLink strips
// it, tests/lib.test.mjs). Run: make test (node --test).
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
} from "../src/lib/state-hash.js";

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
const EMPTY = { q: "", wann: "", wo: "", art: "", stil: "" };

test("encodeFilters → decodeFilters round trip, every filter, in the order q, wann, wo, art, stil", () => {
  const state = { q: "  Dub Inc ", wann: "weekend", wo: "romandie", art: "soundsystem", stil: "dub" };
  const hash = encodeFilters(state);
  assert.equal(hash, "q=Dub+Inc&wann=weekend&wo=romandie&art=soundsystem&stil=dub");
  assert.deepEqual(decode(`#${hash}`), { ...state, q: "Dub Inc" });
  for (const wann of [...WANN_KINDS, "2026-12", "2026-12-05"]) {
    assert.equal(encodeFilters({ wann }), `wann=${wann}`);
    assert.equal(decode(`wann=${wann}`).wann, wann);
  }
  for (const wo of ["zuerich", "bern", "basel", "zentral", "ost", "romandie", "tessin"])
    assert.equal(decode(`#wo=${wo}`).wo, wo);
  for (const art of ["concert", "soundsystem", "party", "festival"])
    assert.equal(decode(`#art=${art}`).art, art);
  for (const stil of ["reggae", "dub", "ska"]) assert.equal(decode(`#stil=${stil}`).stil, stil);
  assert.equal(encodeFilters({}), "");
  assert.equal(encodeFilters({ q: "   " }), "");
  assert.equal(decode("#q=%26+%3D+%23").q, "& = #"); // escapes come back
});

test("decodeFilters drops what the page does not know and caps the search", () => {
  const h = decode(`#q=${"x".repeat(200)}&wann=nonsense&wo=mars&art=rave&stil=techno`);
  assert.deepEqual(h, { ...EMPTY, q: "x".repeat(Q_MAX) });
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
    "#g=soundsystem": { art: "soundsystem" },
    "#g=ska": { stil: "ska" },
    "#g=rocksteady": { stil: "ska" },
    "#g=ska-punk": { stil: "ska" },
    "#g=festival": { art: "festival" },
    "#f=festival": { art: "festival" },
    "#g=ska&f=festival": { art: "festival", stil: "ska" },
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
    "#r=25": {},
    "#past=1": {},
    "#wo=ZH&r=25&wann=weekend&past=1": { wo: "zuerich", wann: "weekend" },
  };
  for (const [hash, want] of Object.entries(cases))
    assert.deepEqual(decode(hash), { ...EMPTY, ...want }, hash);
  // Rewritten: the store encodes what it read.
  assert.equal(encodeFilters(decode("#g=roots&wo=GE,VD&wann=7&past=1")), "wann=30&wo=romandie&stil=reggae");
});
