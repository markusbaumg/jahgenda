/* Cantons, nearby places abroad and the 7 regions of the Wo sheet (PLAN §5.3, story S9).
 * - CANTONS / ABROAD: the codes of a show's `canton` (criteria.md → Nearby) with their German names. They
 *   must agree with scripts/validate_shows.py and public/img/cantons/*.svg (tests/test_contract.py checks).
 *   French and English names: src/i18n (region.<code>).
 * - REGIONS: Ganze Schweiz is no region; the 7 below are, in the sheet's order, each with its cantons. A
 *   place abroad joins its neighbour region through TOWNS (every town of criteria.md → Nearby); an unknown
 *   town falls back by its code (ABROAD_REGION). tests/regions.test.mjs: every code and every town maps to
 *   exactly one region.
 * - townLines: under each region one muted line of 2–4 towns, computed from the upcoming shows (A9) – it
 *   shows where the borders run. Names: src/i18n (wo.<slug>). */
import { t, getLocale } from "../i18n/core.js";

export const CANTONS = {
  AG: "Aargau",
  AI: "Appenzell I.Rh.",
  AR: "Appenzell A.Rh.",
  BE: "Bern",
  BL: "Basel-Landschaft",
  BS: "Basel-Stadt",
  FR: "Freiburg",
  GE: "Genf",
  GL: "Glarus",
  GR: "Graubünden",
  JU: "Jura",
  LU: "Luzern",
  NE: "Neuenburg",
  NW: "Nidwalden",
  OW: "Obwalden",
  SG: "St. Gallen",
  SH: "Schaffhausen",
  SO: "Solothurn",
  SZ: "Schwyz",
  TG: "Thurgau",
  TI: "Tessin",
  UR: "Uri",
  VD: "Waadt",
  VS: "Wallis",
  ZG: "Zug",
  ZH: "Zürich",
};

export const ABROAD = {
  D: "Deutschland (grenznah)",
  F: "Frankreich (grenznah)",
  I: "Italien (grenznah)",
  A: "Österreich (grenznah)",
  FL: "Liechtenstein",
};

// The 7 regions (PLAN §5.3) with their cantons, in the Wo sheet's order; the slug is the hash's wo=.
export const REGIONS = [
  { slug: "zuerich", codes: ["ZH"] },
  { slug: "bern", codes: ["BE", "SO"] },
  { slug: "basel", codes: ["BS", "BL", "AG"] },
  { slug: "zentral", codes: ["LU", "ZG", "SZ", "UR", "OW", "NW"] },
  { slug: "ost", codes: ["SG", "TG", "SH", "AR", "AI", "GL", "GR"] },
  { slug: "romandie", codes: ["GE", "VD", "NE", "JU", "FR", "VS"] },
  { slug: "tessin", codes: ["TI"] },
];
export const REGION_SLUGS = REGIONS.map((r) => r.slug);

// A place abroad without a town of its own in TOWNS: the region next to its country.
export const ABROAD_REGION = { D: "basel", F: "romandie", I: "tessin", A: "ost", FL: "ost" };

// Every town of criteria.md → Nearby, keyed folded (an «Évian-les-Bains» starts with «evian»): its region.
export const TOWNS = {
  // D
  "freiburg im breisgau": "basel",
  lorrach: "basel",
  "weil am rhein": "basel",
  konstanz: "ost",
  singen: "ost",
  friedrichshafen: "ost",
  lindau: "ost",
  // F
  "saint-louis": "basel",
  mulhouse: "basel",
  annemasse: "romandie",
  "thonon-les-bains": "romandie",
  evian: "romandie",
  annecy: "romandie",
  pontarlier: "romandie",
  // I
  como: "tessin",
  varese: "tessin",
  domodossola: "tessin",
  aosta: "romandie",
  // A, FL
  bregenz: "ost",
  dornbirn: "ost",
  feldkirch: "ost",
  vaduz: "ost",
  schaan: "ost",
};

// A town name as a TOWNS key: no accents, lower case («Lörrach» → «lorrach»).
const townKey = (city) =>
  String(city || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();

const CODE_REGION = Object.fromEntries(REGIONS.flatMap((r) => r.codes.map((c) => [c, r.slug])));

/** The region slug of a canton or country code («GE» → romandie, «D» → basel); "" when unknown. */
export const regionOfCode = (code) => CODE_REGION[code] || ABROAD_REGION[code] || "";

/** The region slug of a show: its canton, or – abroad – its town (TOWNS), else its country. */
export function regionOf(s) {
  if (!s) return "";
  if (CODE_REGION[s.canton]) return CODE_REGION[s.canton];
  if (!ABROAD[s.canton]) return "";
  const town = townKey(s.city);
  const hit = Object.keys(TOWNS).find(
    (k) => town === k || town.startsWith(`${k} `) || town.startsWith(`${k}-`),
  );
  return hit ? TOWNS[hit] : ABROAD_REGION[s.canton];
}

/** The old canton list of a #wo=ZH,BE link as one region: only when every code falls in the same one. */
export function regionOfCodes(codes) {
  const slugs = new Set(codes.map(regionOfCode));
  return slugs.size === 1 && !slugs.has("") ? [...slugs][0] : "";
}

// The name in the page's language: a table entry region.<code> (fr / en, src/i18n), else the German name.
const local = (key) => {
  const v = t(key);
  return v === key ? "" : v;
};
export const regionName = (c) => local(`region.${c}`) || CANTONS[c] || ABROAD[c] || c;
/** The label of a region slug in the page's language («Bern & Solothurn»); "" = Ganze Schweiz. */
export const regionLabel = (slug) => (slug ? t(`wo.${slug}`) : t("wo.all"));

// A town as the town line shows it: «Freiburg i. Br.», and of a bilingual «Biel/Bienne» the half of the
// page's language (French takes the second).
export function townName(city) {
  const c = String(city || "").trim();
  if (/^freiburg im breisgau$/i.test(c)) return "Freiburg i. Br.";
  const halves = c.split("/").map((x) => x.trim());
  if (halves.length === 2 && halves[0] && halves[1]) return getLocale() === "fr" ? halves[1] : halves[0];
  return c;
}

/**
 * The town line of every region (A9): { slug: "Bern, Biel, Thun, Olten" }. The towns with the most
 * upcoming shows first (then A–Z), 4 at most. A region without an upcoming show names its cantons instead,
 * so the line still says where the region lies. `shows` carry _region and _past (the agenda store).
 */
export function townLines(shows, max = 4) {
  const per = new Map(REGION_SLUGS.map((slug) => [slug, new Map()]));
  for (const s of shows) {
    if (s._past || !per.has(s._region)) continue;
    const town = townName(s.city);
    if (!town) continue;
    const towns = per.get(s._region);
    towns.set(town, (towns.get(town) || 0) + 1);
  }
  const out = {};
  for (const { slug, codes } of REGIONS) {
    const towns = [...per.get(slug)].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], "de"));
    out[slug] = towns.length
      ? towns
          .slice(0, max)
          .map(([town]) => town)
          .join(", ")
      : codes
          .slice(0, max)
          .map((c) => regionName(c))
          .join(", ");
  }
  return out;
}
