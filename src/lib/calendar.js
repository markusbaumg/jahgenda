/* Calendar export (.ics, Google Calendar), festival line-up text and the date text of share messages.
 * Everything that varies (the show's page URL, the clock) is an argument, so tests/lib.test.mjs can pin
 * the exact output. */
import { pad2, parseDay, venueKey, safeUrl } from "./text.js";
import { dow, dm as dayMonth, dayMonthYearFmt } from "./dates.js";
import { t } from "../i18n/core.js";

// How long a timed show's calendar entry lasts (#97). The data has a start `time` but no end, so a rule:
// - an all-night show – one that starts at 22:00 or later, whose `type` (data/types.json) is soundsystem
//   or party, or whose `genres` (data/genres.json) include soundsystem (also without a type) – ends at 04:00
//   the next morning;
// - a show that starts after midnight (00:00–03:59) is already in its night: start + 3 h, whatever its type
//   (04:00 «the next morning» would be a day later);
// - every other show: start + 3 h. A show without a time stays all-day, a festival spans its days.
// The same rule as scripts/make_ics.py show_span (the feeds and ics/<id>.ics); tests/test_make_ics.py
// checks that both give the same entry.
const SHOW_HOURS = 3;
const NIGHT_FROM = 22; // a start at this hour or later is an all-night show
const NIGHT_END = 4; // an all-night show ends at this hour the next morning
const NIGHT_TYPES = ["soundsystem", "party"]; // types that run all night, whenever they start
const NIGHT_GENRES = ["soundsystem"]; // genres that run all night, whenever they start (owner, 2026-11-30)

// Europe/Zurich with its EU summer-time rules, as in the subscription feed (scripts/make_ics.py):
// a timed show carries DTSTART;TZID=…, so a phone set to another zone still shows the Swiss hour.
const TZID = "Europe/Zurich";
const VTIMEZONE = [
  "BEGIN:VTIMEZONE",
  `TZID:${TZID}`,
  "BEGIN:STANDARD",
  "DTSTART:19701025T030000",
  "RRULE:FREQ=YEARLY;BYMONTH=10;BYDAY=-1SU",
  "TZOFFSETFROM:+0200",
  "TZOFFSETTO:+0100",
  "END:STANDARD",
  "BEGIN:DAYLIGHT",
  "DTSTART:19700329T020000",
  "RRULE:FREQ=YEARLY;BYMONTH=3;BYDAY=-1SU",
  "TZOFFSETFROM:+0100",
  "TZOFFSETTO:+0200",
  "END:DAYLIGHT",
  "END:VTIMEZONE",
];
// Zurich wall-clock stamp YYYYMMDDTHHMM00 (used with TZID, see vevent).
const localStamp = (x) =>
  `${x.getFullYear()}${pad2(x.getMonth() + 1)}${pad2(x.getDate())}T${pad2(x.getHours())}${pad2(x.getMinutes())}00`;

// [start, end] of a timed show in wall-clock time (the rule above SHOW_HOURS).
const showSpan = (show) => {
  const day = parseDay(show.date);
  const [h, m] = show.time.split(":").map(Number);
  const [y, mo, d] = [day.getFullYear(), day.getMonth(), day.getDate()];
  const nightly =
    NIGHT_TYPES.includes(show.type) || (show.genres || []).some((g) => NIGHT_GENRES.includes(g));
  const allNight = h >= NIGHT_END && (h >= NIGHT_FROM || nightly);
  const end = allNight ? new Date(y, mo, d + 1, NIGHT_END, 0) : new Date(y, mo, d, h + SHOW_HOURS, m);
  return [new Date(y, mo, d, h, m), end];
};

// RFC 5545 text escaping; a bare CR would end the content line, so it is dropped.
const icsEscape = (t) =>
  String(t)
    .replace(/\r/g, "")
    .replace(/\\/g, "\\\\")
    .replace(/;/g, "\\;")
    .replace(/,/g, "\\,")
    .replace(/\n/g, "\\n");

// ---- Festivals (design/festival-spec.md) ------------------------------------------------------
// A show with `end_date` is a range entry. Its line-up as text lines: one per day from `days`
// («Fr 16.7.: Dub Inc, Mellow Mood»), then the acts without a day («Tag offen: …»); without days the
// flat list. Empty without acts. Used by the calendar export (.ics, Google) and the share text.
// In the locale of the page (German in the tests): «Fr 16.7.», «Fri 16/7».
const dowShort = dow;
const dm = dayMonth;
export function lineupLines(show) {
  const acts = (show.acts || []).map(String);
  const days = show.days && typeof show.days === "object" ? show.days : {};
  const keys = Object.keys(days).sort();
  if (!acts.length && !keys.length) return [];
  if (!keys.length) return [acts.join(", ")];
  const placed = new Set();
  const out = [];
  for (const key of keys) {
    const list = (days[key] || []).map(String);
    const d = parseDay(key);
    out.push(`${dowShort(d)} ${dm(d)}: ${list.join(", ")}`);
    for (const a of list) placed.add(venueKey(a)); // the validator's artist_key rule
  }
  const rest = acts.filter((a) => !placed.has(venueKey(a)));
  if (rest.length) out.push(`${t("lineup.open")}: ${rest.join(", ")}`);
  return out;
}

// «Fr 16.7.2026» for a show, «Fr 16.7. – So 18.7.2027» for a range entry.
export function dateText(show) {
  const a = parseDay(show.date);
  if (!show.end_date) return `${dowShort(a)} ${dayMonthYearFmt.format(a)}`;
  const b = parseDay(show.end_date);
  return `${dowShort(a)} ${dm(a)} – ${dowShort(b)} ${dayMonthYearFmt.format(b)}`;
}

// The day after a calendar day as YYYYMMDD (exclusive DTEND of an all-day event).
const nextDayStamp = (s) => {
  const day = parseDay(s);
  return localStamp(new Date(day.getFullYear(), day.getMonth(), day.getDate() + 1)).slice(0, 8);
};

const description = (show, url) =>
  [...(show.end_date ? lineupLines(show) : []), safeUrl(show.url) || "", url].filter(Boolean).join("\n");

// One VEVENT (as lines) for a show. opts: { url: the show's page on Jahgenda, now: Date for DTSTAMP }.
export function vevent(show, opts) {
  const { url = "", now = new Date() } = opts || {};
  let when;
  if (show.end_date) {
    // A festival is one all-day event over the whole range; its door time is not a start time.
    when = `DTSTART;VALUE=DATE:${show.date.replace(/-/g, "")}\r\nDTEND;VALUE=DATE:${nextDayStamp(show.end_date)}`;
  } else if (show.time) {
    const [start, end] = showSpan(show);
    when = `DTSTART;TZID=${TZID}:${localStamp(start)}\r\nDTEND;TZID=${TZID}:${localStamp(end)}`;
  } else {
    when = `DTSTART;VALUE=DATE:${show.date.replace(/-/g, "")}`;
  }
  return [
    "BEGIN:VEVENT",
    `UID:${show.id}@jahgenda`,
    `DTSTAMP:${now.toISOString().replace(/[-:]|\.\d+/g, "")}`,
    when,
    `SUMMARY:${icsEscape(show.title)}`,
    `LOCATION:${icsEscape(`${show.venue}, ${show.city}`)}`,
    `DESCRIPTION:${icsEscape(description(show, url))}`,
    `URL:${url}`,
    "END:VEVENT",
  ];
}

export const icsWrap = (events) =>
  [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Jahgenda//DE",
    `X-WR-TIMEZONE:${TZID}`,
    ...VTIMEZONE,
    ...events,
    "END:VCALENDAR",
    "",
  ].join("\r\n");

// The .ics file for one show; opts as for vevent.
export const icsFor = (show, opts) => icsWrap(vevent(show, opts));

// The subscription feeds (scripts/make_ics.py) sit next to the page, so their address follows the page's
// own: https://jahgenda.ch/jahgenda.ics, or the old github.io address while that one still served the page.
// region: a canton/country code for jahgenda-ZH.ics, or "" for all shows. page: the page's URL (location.href).
export const feedUrl = (region, page) =>
  new URL(region ? `jahgenda-${region}.ics` : "jahgenda.ics", page).href;
// The same feed for Apple Calendar & co.: webcal:// makes the phone offer the subscription.
export const webcalUrl = (region, page) => feedUrl(region, page).replace(/^https?:/, "webcal:");

// One show's own .ics file, also next to the page: ics/<id>.ics, written for every show at deploy by
// scripts/make_ics.py. «In meinen Kalender» opens it on an iPhone or iPad (src/lib/actions.js saveIcs).
export const icsFileUrl = (id, page) => new URL(`ics/${encodeURIComponent(id)}.ics`, page).href;

// An iPhone, iPad or iPod – also an iPad that asks for desktop pages and says «Macintosh» (only it has a
// touch screen). There a blob download is unreliable in the installed app, so «In meinen Kalender» opens
// the show's real file instead; a Mac downloads the blob fine. nav: navigator ({ userAgent, maxTouchPoints }).
export const iosDevice = (nav) => {
  const ua = String((nav && nav.userAgent) || "");
  return /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && Number(nav.maxTouchPoints) > 1);
};
// An Apple device – iPhone, iPad or Mac: «In meinen Kalender» gives it the .ics (its own calendar opens it);
// everything else gets Google Calendar (src/lib/actions.js).
export const appleDevice = (nav) => iosDevice(nav) || /Macintosh/.test(String((nav && nav.userAgent) || ""));

// "Add to Google Calendar" link (works in the Google Calendar app and on the web). opts: { url }.
export function gcalUrl(show, opts) {
  const { url = "" } = opts || {};
  let dates;
  if (show.end_date) {
    dates = `${show.date.replace(/-/g, "")}/${nextDayStamp(show.end_date)}`;
  } else if (show.time) {
    const [start, end] = showSpan(show);
    dates = `${localStamp(start)}/${localStamp(end)}`;
  } else {
    dates = `${show.date.replace(/-/g, "")}/${nextDayStamp(show.date)}`;
  }
  const p = new URLSearchParams({
    action: "TEMPLATE",
    text: show.title,
    dates,
    ctz: "Europe/Zurich",
    location: `${show.venue}, ${show.city}`,
    details: description(show, url),
  });
  return `https://calendar.google.com/calendar/render?${p}`;
}
