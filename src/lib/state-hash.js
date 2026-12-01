/* The pure halves of the filter state in the URL hash (PLAN §6, story S9), split out of the stores so
 * tests/state-hash.test.mjs can pin them with node --test, a fixed clock and no DOM:
 *   - wannRange: a Wann choice as [from, to] – Heute · Dieses Wochenende · Nächste 30 Tage · a month · a day;
 *   - isStateHash / encodeFilters / decodeFilters: #q=…&wann=…&wo=…&art=…&stil=… (the view is the filter
 *     store's), and every old link of §6 read into it: g= → stil= / art=, f=festival → art=festival,
 *     canton lists → a region, wann=7 → 30, wann=tomorrow → that day, a month list → its first month;
 *     r=, past= and the rest are dropped.
 * The filter store (src/stores/filters.svelte.js) applies the results and writes the hash back with
 * replaceState, so an old link is rewritten once. Old list links (#m=…) are no state hash; src/lib/hash.js
 * dropListLink strips them (sharing is cut, 2026-11-30). */
import { todayStart, addDays } from "./dates.js";
import { pad2 } from "./text.js";
import { REGION_SLUGS, regionOfCodes } from "./regions.js";
import { TYPES } from "./types.js";

// The Wann choices with a word of their own, in the hash as wann=<kind>; a month is wann=YYYY-MM and a
// single day (only from old links: «Morgen» is gone) wann=YYYY-MM-DD.
export const WANN_KINDS = ["today", "weekend", "30"];
// A search term from a URL is cut here; longer input is not a search but a pasted text.
export const Q_MAX = 80;

const MONTH = /^(\d{4})-(\d{2})$/;
const DAY = /^(\d{4})-(\d{2})-(\d{2})$/;
export const isoDay = (d) => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
export const isoMonth = (d) => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}`;
// A real calendar day / month («2026-02-30» and «2026-13» are not).
function parseDay(s) {
  const m = DAY.exec(s || "");
  if (!m) return null;
  const d = new Date(+m[1], +m[2] - 1, +m[3]);
  return isoDay(d) === s ? d : null;
}
function parseMonth(s) {
  const m = MONTH.exec(s || "");
  if (!m || +m[2] < 1 || +m[2] > 12) return null;
  return new Date(+m[1], +m[2] - 1, 1);
}

/** Whether `wann` is a value the page knows: a kind, a month or a day. */
export const isWann = (wann) => WANN_KINDS.includes(wann) || Boolean(parseMonth(wann) || parseDay(wann));

/**
 * A Wann choice as [from, to] (local days), null for «Alle kommenden Shows» or an unknown value.
 * «Dieses Wochenende» is Fri–Sun: Monday to Thursday the coming one, from Friday on it starts today, on a
 * Sunday it is that Sunday alone (PLAN §5.4). «Nächste 30 Tage» is today plus 29 days (A11).
 */
export function wannRange(wann, today = todayStart()) {
  const d = today.getDay(); // 0 = Sunday
  if (wann === "today") return [today, today];
  if (wann === "weekend")
    return [d === 0 || d >= 5 ? today : addDays(today, 5 - d), addDays(today, (7 - d) % 7)];
  if (wann === "30") return [today, addDays(today, 29)];
  const month = parseMonth(wann);
  if (month) return [month, new Date(month.getFullYear(), month.getMonth() + 1, 0)];
  const day = parseDay(wann);
  return day ? [day, day] : null;
}

// Only key=value parts and no list link (#m=…), even when combined with "&".
const STATE_HASH = /^#?[a-z]+=[^&]*(&[a-z]+=[^&]*)*$/;
export const isStateHash = (h) => STATE_HASH.test(h) && !/(^#?|&)(mine|m)=/.test(h);

/**
 * The filter state as hash parameters (without "#"); "" for no filter. Parameters appear in a fixed
 * order: q, wann, wo, art, stil (PLAN §6).
 * @param {{q?: string, wann?: string, wo?: string, art?: string, stil?: string}} s
 */
export function encodeFilters(s) {
  const p = new URLSearchParams();
  const q = (s.q || "").trim();
  if (q) p.set("q", q);
  for (const key of ["wann", "wo", "art", "stil"]) if (s[key]) p.set(key, s[key]);
  return p.toString().replace(/%2C/g, ",");
}

// An old wann= of the Wann panel (before S9): «7» became «Nächste 30 Tage» (A11), «Morgen» that day, a list
// of months («2026-10,2026-11», unpadded as the histogram wrote them) its first month that is not over.
function legacyWann(wann, today) {
  if (WANN_KINDS.includes(wann)) return wann;
  if (wann === "7") return "30";
  if (wann === "tomorrow") return isoDay(addDays(today, 1));
  if (parseDay(wann)) return parseDay(wann) >= today ? wann : "";
  const thisMonth = new Date(today.getFullYear(), today.getMonth(), 1);
  for (const part of wann.split(",")) {
    const m = /^(\d{4})-(\d{1,2})$/.exec(part.trim());
    const month = m && parseMonth(`${m[1]}-${pad2(+m[2])}`);
    if (month && month >= thisMonth) return isoMonth(month);
  }
  return "";
}

/**
 * A state hash read back; anything unknown is dropped (a typed or old link never breaks the page). Old
 * links of PLAN §6 come back in the new shape. Returns null when the hash is no state hash (a show link,
 * a list link, nothing).
 * @param {string} hash location.hash, with or without "#"
 * @param {{families?: string[], genreFamily?: Record<string, string>, today?: Date}} known the style
 *   families and each genre's family (data/genres.json), and the day the page is on
 * @returns {null | {q: string, wann: string, wo: string, art: string, stil: string}}
 */
export function decodeFilters(hash, { families = [], genreFamily = {}, today = todayStart() } = {}) {
  if (!isStateHash(hash)) return null;
  const p = new URLSearchParams(String(hash).replace(/^#/, ""));
  // wo=: a region, or an old canton list that lies in one region (wo=GE,VD → romandie).
  const wo = p.get("wo") || "";
  const region = REGION_SLUGS.includes(wo) ? wo : regionOfCodes(wo.split(",").filter(Boolean));
  // art= / stil=, else the old genre (g=) and format (f=) chips: g=soundsystem and g=festival / f=festival
  // are types, every other genre is its style family (g=roots → stil=reggae).
  const g = p.get("g") || "";
  let art = p.get("art") || "";
  let stil = p.get("stil") || "";
  if (!art) art = g === "soundsystem" || g === "festival" ? g : p.get("f") === "festival" ? "festival" : "";
  if (!stil && g && g !== "soundsystem" && g !== "festival") stil = genreFamily[g] || "";
  return {
    q: (p.get("q") || "").slice(0, Q_MAX),
    wann: legacyWann(p.get("wann") || "", today),
    wo: region,
    art: TYPES.includes(art) ? art : "",
    stil: families.includes(stil) ? stil : "",
  };
}
