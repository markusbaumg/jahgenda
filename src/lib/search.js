/* Full-text search over a show (story S9, A12): every word of the query must start a word of the show –
 * its title, venue, town, canton (German, French / Italian, code), region names in DE / FR / EN, genre
 * slugs and labels, and acts. Word starts, not substrings: «sg» no longer finds Freiburg im Breisgau and
 * «zh» no longer the Jazzhaus. A query word that is a style word (a word of a genre slug or label in
 * data/genres.json: reggae, dub, ska, roots …) must be a whole word: «ska» finds the ska shows and «Ska
 * Fiesta», not «Skarra Mucci» (PLAN §2.3); «skar» does. No DOM, no store: tests/search.test.mjs. */
import { CANTONS, REGIONS } from "./regions.js";

// Folding: accents and umlauts go (geneve = Genève, zurich = Zürich), typographic apostrophes become plain
// ones (L’Usine = L'Usine), ß → ss. Also used for the acts line (src/lib/show.js).
export const fold = (t) =>
  String(t)
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[’‘`´]/g, "'")
    .replace(/ß/g, "ss")
    .toLowerCase();

// The search's own folding on top: «Sankt», «St.» and «St» are one word («St.Gallen», «Sankt Gallen»,
// «St. Gallen»), and a dot between two letters goes («O.B.F» = «obf», «K.O.S» = «kos»).
const searchFold = (text) =>
  fold(text)
    .replace(/\bsankt\b/g, "st")
    .replace(/\bst\.\s*/g, "st ")
    .replace(/(?<=\p{L})\.(?=\p{L})/gu, "");
// Words: runs of letters and digits («ska-punk» → ska, punk; «L'Usine» → l, usine).
export const words = (text) =>
  searchFold(text)
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean);
const deUmlaut = (w) => w.replace(/ae/g, "a").replace(/oe/g, "o").replace(/ue/g, "u");

// Spoken short names of the big towns (keys folded like the query).
const SEARCH_ALIASES = { winti: "winterthur", barn: "bern", lozarn: "luzern", zuri: "zurich" };
// A canton's French / Italian / English name finds its shows too (the German one is CANTONS).
const CANTON_ALIASES = {
  BE: "Berne",
  BL: "Bâle-Campagne",
  BS: "Bâle-Ville",
  FR: "Fribourg",
  GE: "Genève Geneva",
  GR: "Grigioni Grischun Grisons",
  LU: "Lucerne",
  NE: "Neuchâtel",
  SG: "Saint-Gall",
  TI: "Ticino",
  VD: "Vaud",
  VS: "Valais",
  ZH: "Zurich",
};
// The region names in DE / FR / EN (PLAN §5.3, A12) – only those that are no canton's name already, so
// «bern» stays Bern and does not grow to Solothurn: «romandie», «romandy», «tessin», «ostschweiz» …
const REGION_ALIASES = {
  zentral: "Zentralschweiz Innerschweiz Suisse centrale Central Switzerland",
  ost: "Ostschweiz Suisse orientale Eastern Switzerland",
  romandie: "Romandie Romandy Suisse romande Westschweiz",
  tessin: "Tessin Ticino",
};
const KNOWN_REGIONS = new Set(REGIONS.map((r) => r.slug));

/** The words of a show (stored as s._words at load): title, venue, town, canton, region, genres, acts.
 * `region` is the show's region slug (src/lib/regions.js regionOf), `genreLabel` slug → label. */
export function searchWords(s, { region = "", genreLabel = {} } = {}) {
  const text = [
    s.title,
    s.venue,
    s.city,
    CANTONS[s.canton] || "",
    CANTON_ALIASES[s.canton] || "",
    KNOWN_REGIONS.has(region) ? REGION_ALIASES[region] || "" : "",
    ...s.genres,
    ...s.genres.map((g) => genreLabel[g] || ""),
    ...s.acts,
  ].join(" ");
  return [...new Set(words(text))];
}

/** The style words: every word of a genre slug or label (data/genres.json). */
export function styleWords(genres = []) {
  const out = new Set();
  for (const g of genres) for (const w of words(`${g.slug || ""} ${g.label || ""}`)) out.add(w);
  return out;
}

/**
 * The query as the matcher needs it: its words, each with the forms it may take (alias, ae/oe/ue), and
 * whether it must be a whole word (a style word). null for an empty query.
 * @param {string} q the raw query
 * @param {Set<string>} styles styleWords(genres.json)
 */
export function parseQuery(q, styles = new Set()) {
  const ws = words(q);
  if (!ws.length) return null;
  return ws.map((w) => {
    const alias = SEARCH_ALIASES[w];
    const forms = [...new Set([alias || w, deUmlaut(alias || w)])];
    return { raw: w, forms, whole: !alias && styles.has(w) };
  });
}

/** Whether show `s` (with s._words) matches the parsed query: every query word starts one of its words –
 * or is one, for a style word – or is its canton's code («zh», «sg»). */
export function matchesSearch(s, query) {
  if (!query) return true;
  const ws = s._words || [];
  const code = String(s.canton || "").toLowerCase();
  return query.every(
    ({ raw, forms, whole }) =>
      raw === code || forms.some((f) => ws.some((w) => (whole ? w === f : w.startsWith(f)))),
  );
}
