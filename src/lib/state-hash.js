/* The pure halves of the filter state in the URL hash (PLAN §6, story S9), split out of the stores so
 * tests/state-hash.test.mjs can pin them with node --test, a fixed clock and no DOM:
 *   - wannRange: a Wann choice as [from, to] – Heute · Dieses Wochenende · Nächste 30 Tage · a month · a day;
 *   - Art, a set of types (owner, 2026-12-01): normalizeArt puts any list into one shape – the known types
 *     in data/types.json's order, [] for «every type» (none chosen, or all four) –, DEFAULT_ART is the
 *     first visit's Konzert + Festival;
 *   - isStateHash / encodeFilters / decodeFilters: #q=…&wann=…&wo=…&art=…&stil=… (the view is the filter
 *     store's). The hash always names the Art – art=concert,festival, art=all for every type – so a link
 *     the page writes shows the same on every reload and for everyone who opens it. Every old link of §6
 *     is read into it: a filter without art= means every type (as it always did), a single art=concert
 *     is a set of one, g= → stil= / art=, f=festival → art=festival, canton lists → a region, wann=7 → 30,
 *     wann=tomorrow → that day, a month list → its first month; r=, past= and the rest are dropped, and a
 *     hash with no filter left (#r=25, #view=map) is no filter link at all;
 *   - memoryOf / readMemory: the remembered Wo and Was (jahStore «filters», public/store.js) as stored
 *     and read back – versioned, and anything unknown in it falls back to the defaults.
 * The filter store (src/stores/filters.svelte.js) applies the results and writes the hash back with
 * replaceState, so an old link is rewritten once. Old list links (#m=…) are no state hash; src/lib/hash.js
 * dropListLink strips them (sharing is cut, 2026-11-30). */
import { todayStart, addDays } from "./dates.js";
import { pad2 } from "./text.js";
import { REGION_SLUGS, regionOfCodes } from "./regions.js";
import { TYPES } from "./types.js";

// --- Art: a set of types ------------------------------------------------------------------------------
// The first visit's Art (owner, 2026-12-01): Konzert + Festival; Soundsystem & DJ and Party are a tap away.
export const DEFAULT_ART = Object.freeze(["concert", "festival"]);

/** Any list of type slugs in one shape: the known ones, in TYPES order, once each; [] = every type – none
 * chosen, or all of them (so a type added to data/types.json later shows up for that visitor too). */
export function normalizeArt(list) {
  const set = new Set(Array.isArray(list) ? list : []);
  const out = TYPES.filter((t) => set.has(t));
  return out.length === TYPES.length ? [] : out;
}
/** Two Art sets (normalised) are the same choice. */
export const sameArt = (a, b) => a.length === b.length && a.every((x, i) => x === b[i]);
/** The defaults of everything that is remembered or reset: every region, Konzert + Festival, every style. */
export const defaultWoWas = () => ({ wo: "", art: [...DEFAULT_ART], stil: "" });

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
// The parameters that carry a filter state, the old chips (g=, f=) included. A state hash with none of them
// – #view=map, an old #r=25 or #past=1 – carries no filter: the page starts from the remembered filters.
const FILTER_PARAMS = ["q", "wann", "wo", "art", "stil", "g", "f"];

/**
 * The filter state as hash parameters (without "#"). Parameters appear in a fixed order: q, wann, wo, art,
 * stil (PLAN §6). The Art is always written when given – art=concert,festival, art=all for every type –
 * because a hash without it means every type (old links) and no hash at all the visitor's remembered
 * filters: only a named Art says the same to everyone. Without an Art (a partial state) "" = no filter.
 * @param {{q?: string, wann?: string, wo?: string, art?: string[], stil?: string}} s
 */
export function encodeFilters(s) {
  const p = new URLSearchParams();
  const q = (s.q || "").trim();
  if (q) p.set("q", q);
  for (const key of ["wann", "wo"]) if (s[key]) p.set(key, s[key]);
  if (Array.isArray(s.art)) {
    const art = normalizeArt(s.art);
    p.set("art", art.length ? art.join(",") : "all");
  }
  if (s.stil) p.set("stil", s.stil);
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

// A style family: one of `families` (data/genres.json), else "" (all styles). While the families are not
// known yet (null: genres.json comes with the shows) a slug-shaped style is kept as it is, so a remembered
// or linked style is on the line from the first paint and a Wo or Was change made meanwhile keeps it; the
// filter store checks it again once the data is in.
const SLUG = /^[a-z]+(-[a-z]+)*$/;
export const keptStil = (stil, families) =>
  typeof stil === "string" && (families ? families.includes(stil) : SLUG.test(stil)) ? stil : "";

/**
 * A state hash read back; anything unknown is dropped (a typed or old link never breaks the page). Old
 * links of PLAN §6 come back in the new shape: a hash without art= is every type (art: []), a single
 * art=concert a set of one, art=all every type. Returns null when the hash is no state hash (a show link,
 * a list link, nothing) or names no filter at all (#view=map, #r=25) – the page then shows the remembered
 * filters, else the defaults.
 * @param {string} hash location.hash, with or without "#"
 * @param {{families?: string[] | null, genreFamily?: Record<string, string>, today?: Date}} known the style
 *   families and each genre's family (data/genres.json), and the day the page is on; families null: not
 *   known yet (the shows are loading) – a stil= is kept as it is (keptStil), to be checked once they are
 * @returns {null | {q: string, wann: string, wo: string, art: string[], stil: string}}
 */
export function decodeFilters(hash, { families = [], genreFamily = {}, today = todayStart() } = {}) {
  if (!isStateHash(hash)) return null;
  const p = new URLSearchParams(String(hash).replace(/^#/, ""));
  if (!FILTER_PARAMS.some((k) => p.has(k))) return null;
  // wo=: a region, or an old canton list that lies in one region (wo=GE,VD → romandie).
  const wo = p.get("wo") || "";
  const region = REGION_SLUGS.includes(wo) ? wo : regionOfCodes(wo.split(",").filter(Boolean));
  // art= (a list, all, or one type as the single-choice chips wrote it) / stil=, else the old genre (g=)
  // and format (f=) chips: g=soundsystem and g=festival / f=festival are types, every other genre is its
  // style family (g=roots → stil=reggae). Unknown types are dropped; none left is every type.
  const g = p.get("g") || "";
  const artParam = p.get("art");
  let stil = p.get("stil") || "";
  let art = [];
  if (artParam !== null) art = artParam === "all" ? [] : normalizeArt(artParam.split(","));
  else if (g === "soundsystem" || g === "festival") art = [g];
  else if (p.get("f") === "festival") art = ["festival"];
  if (!stil && g && g !== "soundsystem" && g !== "festival") stil = genreFamily[g] || "";
  return {
    q: (p.get("q") || "").slice(0, Q_MAX),
    wann: legacyWann(p.get("wann") || "", today),
    wo: region,
    art,
    stil: keptStil(stil, families),
  };
}

// --- The remembered Wo and Was (jahStore «filters», owner 2026-12-01) ------------------------------------
// Suche and Wann are never remembered (a «Heute» from last week is wrong today), the tab neither (the app
// always opens on Liste). Version 1: { v: 1, wo, art: [...types], stil }.
export const MEMORY_VERSION = 1;

/** What jahStore keeps of a filter state: Wo and Was, versioned. */
export const memoryOf = (s) => ({
  v: MEMORY_VERSION,
  wo: s.wo || "",
  art: normalizeArt(s.art),
  stil: s.stil || "",
});

/**
 * The remembered Wo and Was read back from jahStore. Tolerant of junk: anything but a version-1 object is
 * nothing remembered (null – the page takes the defaults), an unknown region or style is «all», and an Art
 * that is not a list, or names no known type at all, is the default Konzert + Festival.
 * @param {unknown} value what jahStore.get returned
 * @param {{families?: string[] | null}} known the style families of data/genres.json (null: not known yet,
 *   the style is kept as it is – keptStil)
 * @returns {null | {wo: string, art: string[], stil: string}}
 */
export function readMemory(value, { families = [] } = {}) {
  if (!value || typeof value !== "object" || Array.isArray(value) || value.v !== MEMORY_VERSION) return null;
  const { wo, art, stil } = value;
  const known = Array.isArray(art) ? art.filter((t) => TYPES.includes(t)) : [];
  return {
    wo: REGION_SLUGS.includes(wo) ? wo : "",
    art: !Array.isArray(art) || (art.length && !known.length) ? [...DEFAULT_ART] : normalizeArt(known),
    stil: keptStil(stil, families),
  };
}
