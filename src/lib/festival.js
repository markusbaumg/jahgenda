/* Festivals (design/festival-spec.md): a show with `end_date` is a range entry – a card of its own in the
 * list («FESTIVAL · 3 TAGE»), its line-up by day in the show sheet. The pure rules live here (no DOM, no
 * store), so the list, the sheet, the calendar and the tests share them; tests/festival.test.mjs pins them. */
import { venueKey, parseDay } from "./text.js";
import { addDays } from "./dates.js";
import { t } from "../i18n/core.js";

// Number of days of a range entry («FESTIVAL · 3 TAGE», §3.7); 0 for a normal show.
export const dayCount = (s) => (s._end ? Math.round((s._end - s._day) / 864e5) + 1 : 0);

// Every calendar day a show is on: a festival is on the calendar grid on each of its days.
export function daysOf(s) {
  const out = [];
  for (let d = s._day; d <= (s._end || s._day); d = addDays(d, 1)) out.push(d);
  return out;
}

// The line-up by day: the valid, non-empty day keys in order and the acts that sit in no day («Tag
// offen»). Acts are compared like the validator's artist_key (venueKey is the same rule), so «DUB INC.»
// in days matches «Dub Inc» in acts.
export function lineupDays(s) {
  const days = s.days && typeof s.days === "object" ? s.days : {};
  const keys = Object.keys(days)
    .filter((k) => /^\d{4}-\d{2}-\d{2}$/.test(k) && Array.isArray(days[k]) && days[k].length)
    .sort();
  const placed = new Set();
  for (const k of keys) for (const a of days[k]) placed.add(venueKey(String(a)));
  const rest = keys.length ? (s.acts || []).filter((a) => !placed.has(venueKey(a))) : [];
  return {
    days: keys.map((k) => ({ key: k, day: parseDay(k), acts: days[k].map(String) })),
    rest,
  };
}

// The genre word of the empty-state headline with an active format: «Kein Festival», «Kein Dub-Festival».
export const formatWord = (genreWord, formatLabel) =>
  formatLabel
    ? genreWord
      ? t("empty.genreFormat", { genre: genreWord, format: formatLabel })
      : formatLabel
    : genreWord;
