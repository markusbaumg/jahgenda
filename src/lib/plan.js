/* Mein Plan (PLAN §5.1, story S8), the pure half: what counts as planned, what the tab lists, the countdown
 * and when a planned id is pruned. No DOM, no store, no clock of its own (the caller passes «today»):
 * tests/plan.test.mjs pins it. src/stores/plan.svelte.js keeps the state in jahStore.
 *
 * Storage (§6): the key `marks` = { showId: value }. Any stored value counts as planned – the stars of the
 * old build stored "interested" or "going" – and new entries are written as "interested", so a rollback
 * to the old build still reads them. The sibling key `marks.missing` = { showId: "YYYY-MM-DD" } remembers
 * since when a planned id is missing from the data. */

/** A new entry: the value the old build also reads (its loader kept only interested / going). */
export const PLANNED = "interested";
/** A past show leaves the tab on its day and the storage this many days after its (last) day. */
export const KEEP_PAST_DAYS = 30;
/** An id missing from the data is kept this many days (a show the scraper dropped for a night comes back). */
export const KEEP_MISSING_DAYS = 30;

const DAY = 86_400_000;
const pad = (n) => String(n).padStart(2, "0");
/** Local calendar day as YYYY-MM-DD. */
export const isoDay = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const fromIso = (s) => {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(s || ""));
  return m ? new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])) : null;
};
/** Whole calendar days from `a` to `b` (local midnights; a DST day still counts as one). */
export const daysBetween = (a, b) =>
  Math.round(
    (new Date(b.getFullYear(), b.getMonth(), b.getDate()) -
      new Date(a.getFullYear(), a.getMonth(), a.getDate())) /
      DAY,
  );

/** The stored plan, cleaned: every id with a non-empty value counts (anything else in storage is dropped). */
export function readPlan(raw) {
  const out = {};
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return out;
  for (const [id, v] of Object.entries(raw))
    if (id && v !== null && v !== undefined && v !== "" && v !== false) out[id] = v;
  return out;
}

/** The stored «missing since» map, cleaned: only well-formed days. */
export function readMissing(raw) {
  const out = {};
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return out;
  for (const [id, v] of Object.entries(raw)) if (id && fromIso(v)) out[id] = v;
  return out;
}

/**
 * Prune the plan after a good load (the caller makes sure: online, real data, at least one show).
 * - A planned show that is in the data stays until KEEP_PAST_DAYS after its (last) day; it leaves `missing`.
 * - A planned id that is not in the data is remembered as missing from today; after KEEP_MISSING_DAYS it goes.
 * - `missing` keeps only ids that are still planned.
 * shows: [{ id, _day, _end }]; today: a Date. Returns { marks, missing, changed }.
 */
export function prunePlan(marks, missing, shows, today) {
  const byId = new Map(shows.map((s) => [s.id, s]));
  const nextMarks = {};
  const nextMissing = {};
  const todayIso = isoDay(today);
  for (const [id, v] of Object.entries(marks)) {
    const s = byId.get(id);
    if (s) {
      if (daysBetween(s._end || s._day, today) > KEEP_PAST_DAYS) continue;
      nextMarks[id] = v;
      continue;
    }
    const since = fromIso(missing[id]) ? missing[id] : todayIso;
    if (daysBetween(fromIso(since), today) >= KEEP_MISSING_DAYS) continue;
    nextMarks[id] = v;
    nextMissing[id] = since;
  }
  const same = (a, b) => {
    const ka = Object.keys(a);
    return ka.length === Object.keys(b).length && ka.every((k) => a[k] === b[k]);
  };
  return {
    marks: nextMarks,
    missing: nextMissing,
    changed: !same(marks, nextMarks) || !same(missing, nextMissing),
  };
}

/** The shows of the tab: planned and not past (a running festival stays), in the order of `shows`. */
export const upcomingPlanned = (marks, shows) => shows.filter((s) => marks[s.id] && !s._past);

/**
 * The countdown of a card: { kind: "now" } while a festival runs, else { kind: "today" | "tomorrow" |
 * "days", n } – n calendar days from today to the show's (first) day.
 */
export function countdown(s, today) {
  if (s._now) return { kind: "now", n: 0 };
  const n = Math.max(0, daysBetween(today, s._day));
  return { kind: n === 0 ? "today" : n === 1 ? "tomorrow" : "days", n };
}
