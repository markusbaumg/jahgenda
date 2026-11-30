// The data stamp in plain words (src/lib/stamp.js, plan S2 / A15): today, yesterday, n days, stale after
// three calendar days, offline with the real date (never «gestern»), sample data – in DE, FR and EN.
// Run: make test (node --test tests/).
import test from "node:test";
import assert from "node:assert/strict";
import { setCurrentLocale } from "../src/i18n/core.js";
import { stampOf, daysAgo, STALE_DAYS } from "../src/lib/stamp.js";

// Thursday 26 November 2026, 06:16 local time – the data of the plan's examples.
const UPDATED = new Date(2026, 10, 26, 6, 16).getTime();
const on = (day, hour = 18) => new Date(2026, 10, day, hour, 0).getTime();
const stamp = (now, extra = {}) => stampOf({ updated: UPDATED, now, ...extra });

function inLocale(l, fn) {
  setCurrentLocale(l);
  try {
    fn();
  } finally {
    setCurrentLocale("de");
  }
}

test("daysAgo counts calendar days, not 24-hour blocks", () => {
  assert.equal(daysAgo(new Date(UPDATED), new Date(on(26, 23))), 0);
  assert.equal(daysAgo(new Date(UPDATED), new Date(on(27, 0))), 1);
  assert.equal(daysAgo(new Date(UPDATED), new Date(on(29))), 3);
  assert.equal(daysAgo(new Date(2026, 2, 29, 1), new Date(2026, 2, 30, 1)), 1); // across the DST switch (a 23-hour day)
  assert.equal(daysAgo(new Date(on(27)), new Date(UPDATED)), 0); // a stamp from the future counts as today
  assert.equal(STALE_DAYS, 3);
});

test("German: heute um 06:16 · gestern · vor 3 Tagen, then stale", () => {
  setCurrentLocale("de");
  assert.deepEqual(stamp(on(26)), {
    text: "Aktualisiert heute um 06:16",
    note: "",
    stale: false,
    offline: false,
    day: "26. Nov.",
  });
  assert.equal(stamp(on(27, 5)).text, "Aktualisiert gestern");
  assert.equal(stamp(on(29)).text, "Aktualisiert vor 3 Tagen");
  assert.equal(stamp(on(29)).note, ""); // three days is not stale yet
  const stale = stamp(on(30, 7));
  assert.equal(stale.text, "Zuletzt aktualisiert am 26. Nov. – manches ist vielleicht nicht mehr aktuell");
  assert.equal(stale.note, stale.text); // the line above the first month says the same
  assert.equal(stale.stale, true);
});

test("German offline: the real date, never «gestern», in the footer and above the list", () => {
  setCurrentLocale("de");
  for (const now of [on(26), on(27), on(30)]) {
    const s = stamp(now, { online: false });
    assert.equal(s.text, "Offline – Stand vom Do 26. Nov.");
    assert.equal(s.note, s.text);
    assert.equal(s.offline, true);
    assert.doesNotMatch(s.text, /gestern|heute/);
  }
});

test("sample data and a missing stamp", () => {
  setCurrentLocale("de");
  assert.equal(stamp(on(26), { source: "mock" }).text, "Aktualisiert heute um 06:16 · Beispieldaten");
  assert.equal(stamp(on(26), { source: "scraper" }).text, "Aktualisiert heute um 06:16");
  assert.deepEqual(stampOf({ updated: 0, now: on(26) }), {
    text: "",
    note: "",
    stale: false,
    offline: false,
    day: "",
  });
  assert.equal(stampOf({ updated: "kaputt", now: on(26) }).text, "");
});

test("French: aujourd'hui à 06:16 · hier · il y a 3 jours, stale and offline", () => {
  inLocale("fr", () => {
    assert.match(stamp(on(26)).text, /^Mis à jour aujourd[’']hui à 06:16$/);
    assert.equal(stamp(on(27)).text, "Mis à jour hier");
    assert.equal(stamp(on(29)).text, "Mis à jour il y a 3 jours");
    assert.equal(
      stamp(on(30)).text,
      "Dernière mise à jour le 26 nov. – certaines infos ne sont peut-être plus à jour",
    );
    const off = stamp(on(27), { online: false });
    assert.equal(off.text, "Hors ligne – données du jeu. 26 nov.");
    assert.doesNotMatch(off.text, /hier/);
  });
});

test("English: today at 06:16 · yesterday · 3 days ago, stale and offline", () => {
  inLocale("en", () => {
    assert.equal(stamp(on(26)).text, "Updated today at 06:16");
    assert.equal(stamp(on(27)).text, "Updated yesterday");
    assert.equal(stamp(on(29)).text, "Updated 3 days ago");
    assert.equal(stamp(on(30)).text, "Last updated on 26 Nov – some details may be out of date");
    const off = stamp(on(27), { online: false });
    assert.equal(off.text, "Offline – as of Thu 26 Nov");
    assert.doesNotMatch(off.text, /yesterday/);
  });
});
