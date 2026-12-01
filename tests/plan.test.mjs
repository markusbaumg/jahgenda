// src/lib/plan.js: Mein Plan's pure rules (PLAN §5.1) – any stored value counts as planned, the tab lists
// the upcoming ones, the countdown, and when a planned id is pruned. Run: make test.
import test from "node:test";
import assert from "node:assert/strict";
import {
  PLANNED,
  KEEP_MISSING_DAYS,
  KEEP_PAST_DAYS,
  readPlan,
  readMissing,
  prunePlan,
  upcomingPlanned,
  countdown,
  isoDay,
  daysBetween,
} from "../src/lib/plan.js";

const day = (y, m, d) => new Date(y, m - 1, d);
const TODAY = day(2026, 12, 1);
const show = (id, date, extra = {}) => {
  const [y, m, d] = date.split("-").map(Number);
  return { id, _day: day(y, m, d), _end: null, _past: day(y, m, d) < TODAY, _now: false, ...extra };
};

test("new entries are written the way the old build reads them", () => {
  assert.equal(PLANNED, "interested");
});

test("readPlan: any non-empty value counts as planned, the old states included", () => {
  assert.deepEqual(readPlan({ a: "going", b: "interested", c: "yes", d: true, e: 1 }), {
    a: "going",
    b: "interested",
    c: "yes",
    d: true,
    e: 1,
  });
  assert.deepEqual(readPlan({ a: "", b: null, c: false }), {});
  for (const junk of [null, undefined, "x", 3, ["a"]]) assert.deepEqual(readPlan(junk), {});
});

test("readMissing keeps only well-formed days", () => {
  assert.deepEqual(readMissing({ a: "2026-11-30", b: "gestern", c: 5 }), { a: "2026-11-30" });
  assert.deepEqual(readMissing(null), {});
});

test("upcomingPlanned: planned and not past, in the order of the shows", () => {
  const shows = [
    show("past", "2026-11-20"),
    show("today", "2026-12-01"),
    show("fest", "2026-11-28", { _end: day(2026, 12, 3), _past: false, _now: true }),
    show("later", "2026-12-24"),
    show("other", "2026-12-25"),
  ];
  const marks = {
    past: "going",
    today: "interested",
    fest: "interested",
    later: "going",
    gone: "interested",
  };
  assert.deepEqual(
    upcomingPlanned(marks, shows).map((s) => s.id),
    ["today", "fest", "later"],
  );
});

test("countdown: Heute, Morgen, in n Tagen, Läuft", () => {
  assert.deepEqual(countdown(show("a", "2026-12-01"), TODAY), { kind: "today", n: 0 });
  assert.deepEqual(countdown(show("a", "2026-12-02"), TODAY), { kind: "tomorrow", n: 1 });
  assert.deepEqual(countdown(show("a", "2026-12-06"), TODAY), { kind: "days", n: 5 });
  assert.deepEqual(countdown(show("a", "2026-11-29", { _now: true }), TODAY), { kind: "now", n: 0 });
  // Across the switch to summer time (a 23-hour day) it is still whole days.
  assert.equal(countdown(show("a", "2027-03-29"), day(2027, 3, 27)).n, 2);
});

test("prunePlan: a missing id is remembered from today and survives the next loads", () => {
  const shows = [show("here", "2026-12-10")];
  const first = prunePlan({ here: "interested", gone: "going" }, {}, shows, TODAY);
  assert.deepEqual(first.marks, { here: "interested", gone: "going" });
  assert.deepEqual(first.missing, { gone: "2026-12-01" });
  assert.equal(first.changed, true);
  // A load 29 days later: still kept, the first missing day stays.
  const later = prunePlan(first.marks, first.missing, shows, day(2026, 12, 30));
  assert.deepEqual(later.marks, first.marks);
  assert.deepEqual(later.missing, { gone: "2026-12-01" });
  assert.equal(later.changed, false);
  // 30 days after it went missing it goes.
  const gone = prunePlan(first.marks, first.missing, shows, day(2026, 12, 31));
  assert.deepEqual(gone.marks, { here: "interested" });
  assert.deepEqual(gone.missing, {});
  assert.equal(KEEP_MISSING_DAYS, 30);
});

test("prunePlan: an id that comes back leaves the missing list", () => {
  const r = prunePlan({ back: "interested" }, { back: "2026-11-25" }, [show("back", "2026-12-12")], TODAY);
  assert.deepEqual(r.marks, { back: "interested" });
  assert.deepEqual(r.missing, {});
  assert.equal(r.changed, true);
});

test("prunePlan: a past show is kept 30 days after its last day, then pruned", () => {
  const shows = [
    show("old", "2026-10-31"), // 31 days ago
    show("recent", "2026-11-01"), // 30 days ago
    show("fest", "2026-10-20", { _end: day(2026, 11, 2) }), // ended 29 days ago
  ];
  const r = prunePlan({ old: "going", recent: "interested", fest: "interested" }, {}, shows, TODAY);
  assert.deepEqual(r.marks, { recent: "interested", fest: "interested" });
  assert.equal(KEEP_PAST_DAYS, 30);
});

test("prunePlan: missing entries of ids that are no longer planned go", () => {
  const r = prunePlan({}, { stray: "2026-11-30" }, [], TODAY);
  assert.deepEqual(r, { marks: {}, missing: {}, changed: true });
  assert.deepEqual(prunePlan({}, {}, [], TODAY), { marks: {}, missing: {}, changed: false });
});

test("isoDay and daysBetween use local calendar days", () => {
  assert.equal(isoDay(day(2026, 3, 9)), "2026-03-09");
  assert.equal(daysBetween(day(2026, 10, 24), day(2026, 10, 26)), 2); // across the switch to winter time
  assert.equal(daysBetween(day(2026, 12, 2), day(2026, 12, 1)), -1);
});
