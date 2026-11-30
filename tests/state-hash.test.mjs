// The filter state in the URL hash (src/lib/state-hash.js), the pure half of the filter store: quick picks
// on a fixed clock and every filter dimension through hash and back. An old list link (#m=…) is no state
// hash (src/lib/hash.js dropListLink strips it, tests/lib.test.mjs). Run: make test (node --test).
import test from "node:test";
import assert from "node:assert/strict";
import {
  quickRange,
  isStateHash,
  encodeFilters,
  decodeFilters,
  QUICK_KINDS,
  Q_MAX,
} from "../src/lib/state-hash.js";

const day = (s) => {
  const [y, m, d] = s.split("-").map(Number);
  return new Date(y, m - 1, d);
};
const iso = (d) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const range = (kind, today) => quickRange(kind, day(today)).map(iso);

test("quickRange: Heute, Morgen and 7 Tage", () => {
  assert.deepEqual(range("today", "2026-10-13"), ["2026-10-13", "2026-10-13"]);
  assert.deepEqual(range("tomorrow", "2026-10-31"), ["2026-11-01", "2026-11-01"]); // over a month end
  assert.deepEqual(range("7", "2026-12-28"), ["2026-12-28", "2027-01-03"]); // over a year end
});

test("quickRange: Wochenende on every weekday is the coming (or running) Fri–Sun", () => {
  // Mon 2026-10-12 … Sun 2026-10-18: Monday to Thursday look ahead, Friday and Saturday start today,
  // Sunday is that Sunday alone.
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
});

test("isStateHash: filter parts only, never a list or show link", () => {
  assert.equal(isStateHash("#q=dub&g=ska"), true);
  assert.equal(isStateHash("q=dub"), true);
  assert.equal(isStateHash("#wann=2026-10,2026-11&past=1"), true);
  assert.equal(isStateHash("#m=abc1234g"), false);
  assert.equal(isStateHash("#q=dub&m=abc1234g"), false);
  assert.equal(isStateHash("#mine=x:g"), false);
  assert.equal(isStateHash("#abc1234"), false); // a show link
  assert.equal(isStateHash(""), false);
});

const KNOWN = {
  genres: ["reggae", "ska", "dub"],
  formats: ["festival", "soundsystem"],
  isRegion: (c) => ["ZH", "BE", "LU", "D", "F"].includes(c),
  monthKeys: ["2026-10", "2026-11", "2026-12"],
};

test("encodeFilters → decodeFilters round trip, every dimension", () => {
  const state = {
    q: "  Dub Inc ",
    genre: "ska",
    format: "festival",
    cantons: new Set(["ZH", "D"]),
    months: ["2026-10", "2026-12"],
    quick: "weekend", // the months win
    past: true,
  };
  const hash = encodeFilters(state);
  assert.equal(hash, "q=Dub+Inc&g=ska&f=festival&wo=ZH,D&wann=2026-10,2026-12&past=1");
  assert.deepEqual(decodeFilters(`#${hash}`, KNOWN), {
    q: "Dub Inc",
    genre: "ska",
    format: "festival",
    cantons: ["ZH", "D"],
    quick: "",
    months: ["2026-10", "2026-12"],
    past: true,
  });
  for (const quick of QUICK_KINDS) {
    const h = encodeFilters({ quick });
    assert.equal(h, `wann=${quick}`);
    assert.equal(decodeFilters(h, KNOWN).quick, quick);
    assert.deepEqual(decodeFilters(h, KNOWN).months, []);
  }
  assert.equal(encodeFilters({}), "");
  assert.equal(encodeFilters({ q: "   " }), "");
  assert.equal(encodeFilters({ radius: 25, here: true }), ""); // the distance radius is gone (S4)
  assert.equal(decodeFilters("#q=%26+%3D+%23", KNOWN).q, "& = #"); // escapes come back
});

test("decodeFilters drops what the page does not know and caps the search", () => {
  const h = decodeFilters(
    `#q=${"x".repeat(200)}&g=techno&f=rave&wo=ZH,XX,,be,F&r=30&wann=2025-01,2026-11,nonsense`,
    KNOWN,
  );
  assert.equal(h.q.length, Q_MAX);
  assert.equal(h.genre, "");
  assert.equal(h.format, "");
  assert.deepEqual(h.cantons, ["ZH", "F"]); // codes are case-sensitive, unknown ones go
  assert.ok(!("radius" in h));
  assert.deepEqual(h.months, ["2026-11"]);
  assert.equal(h.past, false);
  assert.equal(decodeFilters("#past=yes", KNOWN).past, false);
  assert.equal(decodeFilters("#m=abc1234g", KNOWN), null);
  assert.equal(decodeFilters("#abc1234", KNOWN), null);
});

// Distance and train are gone (S4): an old link with the radius r= still opens, without it.
test("an old distance radius (#r=25) is dropped silently", () => {
  assert.ok(isStateHash("#r=25"));
  assert.deepEqual(decodeFilters("#r=25", KNOWN), {
    q: "",
    genre: "",
    format: "",
    cantons: [],
    quick: "",
    months: [],
    past: false,
  });
  const h = decodeFilters("#wo=ZH&r=25&wann=weekend", KNOWN);
  assert.deepEqual(h.cantons, ["ZH"]);
  assert.equal(h.quick, "weekend");
  assert.equal(encodeFilters(h), "wo=ZH&wann=weekend");
});
