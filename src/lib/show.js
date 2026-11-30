/* Rules about one show's own data fields that the list row, the show sheet and the Mein-Plan cards share
 * (S8). No DOM, no store, no clock: tests/lib.test.mjs pins them. */
import { fold } from "./search.js";

// #98: data/shows.json writes `sold_out` only as `true` (scripts/validate_shows.py); absent means on sale.
// A sold-out show says so in the row and the sheet, and its Tickets link stays (waiting lists, resale) but
// is no longer the green call to action.
export const isSoldOut = (s) => s?.sold_out === true;

// The type tag of a row and the sheet («SOUNDSYSTEM», «FESTIVAL · 3 TAGE»), only when the show is not a
// concert (PLAN §5.2). Until S9 derives a type from the title (src/lib/types.js), it comes from the show's
// own `type` field (data/types.json), and a range entry (end_date) is always a festival. "" = a concert.
export const TAG_TYPES = ["soundsystem", "party", "festival"];
export function showType(s) {
  if (!s) return "";
  const ranged = s._end || (/^\d{4}-\d{2}-\d{2}$/.test(s.end_date || "") && s.end_date > s.date);
  if (ranged) return "festival";
  return TAG_TYPES.includes(s.type) ? s.type : "";
}

// The acts line of a row (§5.7 «mit A, B +2»): the acts not already named in the title («The Slackers
// (US)» / «The Slackers» doubled most rows), the first `shown` of them and how many more there are.
export function actsPreview(s, shown = 2) {
  const title = fold(s.title || "");
  const extra = (s.acts || []).map(String).filter((a) => a && !title.includes(fold(a)));
  return { acts: extra.slice(0, shown), more: Math.max(0, extra.length - shown) };
}
