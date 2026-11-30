/* Calendar arithmetic and the formatters of the page – in the locale of the page (de-CH / fr-CH / en-GB,
 * src/i18n/core.js; German by default and in the node tests). Local calendar days throughout. */
import { pad2 } from "./text.js";
import { localeFmt, getLocale } from "../i18n/core.js";

export const monthFmt = localeFmt({ month: "long", year: "numeric" });
export const monthNameFmt = localeFmt({ month: "long" });
export const shortMonthFmt = localeFmt({ month: "short" });
const dowFmt = localeFmt({ weekday: "short" });
export const fullDayFmt = localeFmt({
  weekday: "long",
  day: "numeric",
  month: "long",
  year: "numeric",
});
export const stampFmt = localeFmt({ dateStyle: "medium", timeStyle: "short" });
// «16.10.» (de-CH, fr-CH) / «16 Oct» (en-GB: never numeric, A14 – «16/10» read as a fraction or as October
// the 16th); with the year «16.7.2026» / «16 Jul 2026».
const dayMonthNum = localeFmt({ day: "numeric", month: "numeric" });
const dayMonthShort = localeFmt({ day: "numeric", month: "short" });
const dayMonthYearNum = localeFmt({ day: "numeric", month: "numeric", year: "numeric" });
const dayMonthYearShort = localeFmt({ day: "numeric", month: "short", year: "numeric" });
const english = () => getLocale() === "en";
export const dayMonthYearFmt = {
  format: (d) => (english() ? dayMonthYearShort : dayMonthYearNum).format(d),
};
export const dm = (d) => (english() ? dayMonthShort : dayMonthNum).format(d);

// «Fr» – the short weekday without its dot.
export const dow = (d) => dowFmt.format(d).replace(".", "");

// «26. Nov.» / «26 nov.» / «26 Nov» – the day with its short month (the stamp, the sheet's «Stand …»).
export const dayDate = (d) => dayMonthShort.format(d);
// «Sa 5. Dez.» / «sam. 5 déc.» / «Sat 5 Dec» – German without the weekday's dot and the comma Intl puts in.
const weekdayDateFmt = localeFmt({ weekday: "short", day: "numeric", month: "short" });
export const weekdayDate = (d) =>
  getLocale() === "de" ? `${dow(d)} ${dayDate(d)}` : weekdayDateFmt.format(d);
// «Freitag, 4. Dezember» / «vendredi 4 décembre» / «Friday 4 December» – a day strip read in full (A13).
const dayFullFmt = localeFmt({ weekday: "long", day: "numeric", month: "long" });
export const dayFull = (d) => dayFullFmt.format(d);
// A festival's days: «Fr 4.–So 6. Dez.» / «ven. 4–dim. 6 déc.» / «Fri 4–Sun 6 Dec»; across a month
// «Mo 30. Nov. – Mi 2. Dez.».
export function rangeDate(a, b) {
  if (a.getMonth() !== b.getMonth() || a.getFullYear() !== b.getFullYear())
    return `${weekdayDate(a)} – ${weekdayDate(b)}`;
  const de = getLocale() === "de";
  const head = de ? `${dow(a)} ${a.getDate()}.` : `${dowFmt.format(a)} ${a.getDate()}`;
  return `${head}–${weekdayDate(b)}`;
}

export const todayStart = () => {
  const now = new Date();
  return new Date(now.getFullYear(), now.getMonth(), now.getDate());
};
export const addDays = (d, n) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
export const sameDay = (a, b) => a.getTime() === b.getTime();
export const monthStart = (d) => new Date(d.getFullYear(), d.getMonth(), 1);
// Sortable month key «2026-10» (the list groups) – not the histogram's unpadded «2026-10».
export const monthKeyPadded = (d) => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}`;

// The coming weekend is Fri–Sun of this week until Sunday is over (on a Saturday it is the current one).
// Only its DOWs go red, and the «Wochenende» rule is drawn once before its first day in the list.
export function weekendRange(today) {
  const dow = today.getDay(); // 0 = Sunday
  const fri = dow === 0 ? addDays(today, -2) : addDays(today, 5 - dow);
  return [fri, addDays(fri, 2)];
}

// Past and running (festival-spec.md §4): a range entry is past only after its last day, and «läuft»
// while today lies inside [date, end_date]. Computed at load and again when the tab comes back.
export function setTimeFlags(s, today) {
  s._past = (s._end || s._day) < today;
  s._now = Boolean(s._end) && s._day <= today && today <= s._end;
}

// «Fr 16.7.» / «Fri 16 Jul» for the empty-state hint.
export const dayShort = (s) => `${dow(s._day)} ${dm(s._day)}`;
