/* Loading the published files – one helper for the agenda store and the owners' console (Mischpult).
 * Every data file is fetched with cache: "no-cache": the scraper rewrites them daily under the same
 * name, so the browser must revalidate (the service worker has its own network-first rule for data/). */

// The data contract (data/*.json, copied into dist/data by the build).
export const DATA = {
  shows: "data/shows.json",
  genres: "data/genres.json",
  types: "data/types.json", // the event types of the optional show field `type` (the Mischpult lists them)
  venuesWeb: "data/venues.web.json", // venues.json trimmed to what the agenda reads (format_data.py)
  venues: "data/venues.json",
  artists: "data/artists.json",
  runs: "data/runs.json",
  status: "data/status.json",
};

// Repository files that are not part of the build (the scraper rules, the skill prompt, sources.json):
// the console reads them straight from main on GitHub.
export const RAW = "https://raw.githubusercontent.com/markusbaumg/jahgenda/main/";

// The boot script in index.html (#99) starts the agenda's first two requests before the bundle is in
// (window.jahBoot.early): the first get() of such a url takes that response, once; every later one fetches.
function early(url) {
  const waiting = typeof window !== "undefined" && window.jahBoot && window.jahBoot.early;
  if (!waiting || !waiting[url]) return null;
  const res = waiting[url];
  delete waiting[url];
  return res;
}

async function get(url) {
  const res = await (early(url) || fetch(url, { cache: "no-cache" }));
  if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`);
  return res;
}

/** The parsed JSON; rejects on a network error, a non-2xx answer or broken JSON. */
export const fetchJson = (url) => get(url).then((r) => r.json());
/** The body as text; rejects like fetchJson. */
const fetchText = (url) => get(url).then((r) => r.text());
/** For optional files: the parsed JSON, or null when it cannot be loaded. */
export const tryJson = (url) => fetchJson(url).catch(() => null);
/** For optional files: the text, or null when it cannot be loaded. */
export const tryText = (url) => fetchText(url).catch(() => null);
