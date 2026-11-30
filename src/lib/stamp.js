/* The data stamp in plain words (plan S2, point 10): «Aktualisiert heute um 06:16», «… gestern»,
 * «… vor 3 Tagen» – relative wording from Intl.RelativeTimeFormat in the page's locale (de-CH / fr-CH /
 * en-GB). Older than three calendar days, it says so: «Zuletzt aktualisiert am 26. Nov. – manches ist
 * vielleicht nicht mehr aktuell». Offline it names the real date of the copy, never «gestern»:
 * «Offline – Stand vom Do 26. Nov.» (A15). Sample data adds « · Beispieldaten».
 *
 * `text` is the footer's one stamp line; `note` is the line above the first month – only while the data is
 * stale or the page is offline, empty otherwise. Pure (tested in tests/stamp.test.mjs). */
import { t, getLocale, INTL, localeFmt } from "../i18n/core.js";
import { dow } from "./dates.js";

/** Up to this many calendar days the stamp is relative; one more and the data counts as stale. */
export const STALE_DAYS = 3;

const DAY = 86_400_000;
const midnight = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
/** Calendar days between `then` and `now` (0 = the same day; a stamp from the future counts as today). */
export const daysAgo = (then, now) => Math.max(0, Math.round((midnight(now) - midnight(then)) / DAY));

const relFmts = new Map();
const rel = (n) => {
  const tag = INTL[getLocale()];
  if (!relFmts.has(tag)) relFmts.set(tag, new Intl.RelativeTimeFormat(tag, { numeric: "auto" }));
  return relFmts.get(tag).format(-n, "day");
};
const timeFmt = localeFmt({ hour: "2-digit", minute: "2-digit" });
const dayMonthFmt = localeFmt({ day: "numeric", month: "short" });
const weekdayFmt = localeFmt({ weekday: "short", day: "numeric", month: "short" });

// «26. Nov.» / «26 nov.» / «26 Nov».
const dayLabel = (d) => dayMonthFmt.format(d);
// «Do 26. Nov.» / «jeu. 26 nov.» / «Thu 26 Nov» – German without the weekday's dot and the comma Intl puts in.
const weekdayLabel = (d) => (getLocale() === "de" ? `${dow(d)} ${dayLabel(d)}` : weekdayFmt.format(d));

/**
 * The stamp of data written at `updated` (ms or a Date), read at `now`.
 * @returns {{ text: string, note: string, stale: boolean, offline: boolean }}
 */
export function stampOf({ updated, now = Date.now(), online = true, source = "" }) {
  const at = updated ? new Date(updated) : null;
  if (!at || Number.isNaN(at.getTime())) return { text: "", note: "", stale: false, offline: !online };
  const days = daysAgo(at, new Date(now));
  const stale = days > STALE_DAYS;
  const mock = source === "mock" ? t("foot.mock") : "";
  let text;
  if (!online) text = t("stamp.offline", { date: weekdayLabel(at) });
  else if (stale) text = t("stamp.stale", { date: dayLabel(at) });
  else if (days === 0) text = t("stamp.today", { day: rel(0), time: timeFmt.format(at) });
  else text = t("stamp.ago", { day: rel(days) });
  text += mock;
  return { text, note: !online || stale ? text : "", stale, offline: !online };
}
