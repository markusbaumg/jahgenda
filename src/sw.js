/* Jahgenda service worker – the source of dist/sw.js (vite-plugin-pwa, strategy injectManifest; story #33 M7).
 * - App shell (HTML/CSS/JS/icons) is precached and served cache-first; other same-origin images
 *   (canton flags, …) are cached on first use. Every other same-origin file (pages and chunks outside
 *   the shell, e.g. the owners' console, which is never precached) goes to the network untouched: a
 *   file outside the precache list never changes BUILD, so caching it would pin an old copy until the
 *   public shell happens to change.
 * - data/*.json is network-first with the cached copy as offline fallback, so the agenda is always
 *   fresh when online and still readable offline.
 * - Leaflet from unpkg is cached on first use; map tiles are never cached.
 * - ics/<id>.ics (one calendar file per show, written at deploy by scripts/make_ics.py) is never precached
 *   or cached: there is one per show, each deploy rewrites them, and «In meinen Kalender» only opens one
 *   online.
 *   When the file does not come (its show left the data after the page loaded it, or the network drops
 *   while the phone still says online), the worker answers with a page that goes straight back to the
 *   agenda instead of an error page, which the installed app would have no way out of.
 * The build replaces the injection point below with the shell files of dist/ (vite.config.js, globPatterns) and
 * their revisions; BUILD is a hash of that list, so a new shell gets a new cache (and the browser a new
 * worker → «Neue Version»), and old caches are deleted on activate. Plain JS without imports: the
 * bundle is the file itself, registered as a classic worker.
 */
const MANIFEST = self.__WB_MANIFEST;

// FNV-1a over the manifest (urls + revisions): stable for an unchanged shell – the daily data push must
// not give anybody a «Neue Version» toast – and different as soon as one shell file changes.
function fnv1a(text) {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h.toString(16).padStart(8, "0");
}

const BUILD = fnv1a(JSON.stringify(MANIFEST));
const SHELL_CACHE = `jahgenda-shell-${BUILD}`;
const DATA_CACHE = "jahgenda-data";
const LIB_CACHE = "jahgenda-lib";

// "./" first: the start URL of the installed app is the directory, not index.html.
const SHELL = ["./", ...MANIFEST.map((e) => (typeof e === "string" ? e : e.url))];
// The same list as paths, to tell a shell request (cache-first) from any other same-origin file.
const SHELL_PATHS = new Set(SHELL.map((u) => new URL(u, self.location.href).pathname));
const IMG_PREFIX = new URL("img/", self.location.href).pathname;
const ICS_PREFIX = new URL("ics/", self.location.href).pathname;
// The agenda itself: fetched into the data cache on install, so the first visit (whose own data
// requests ran before this worker controlled the page) already leaves an offline-readable agenda.
// The slogans are inline in index.html (no request any more). venues.web.json is the venue database
// trimmed to what the page reads (scripts/format_data.py). runs.json is no longer fetched for every
// visitor: only the hidden Mischpult reads it (log.html and review.html are redirects to it now).
const DATA = ["data/shows.json", "data/genres.json", "data/venues.web.json"];
// How long the network gets before the cached agenda is served instead (a stalled mobile connection
// is otherwise worse than airplane mode: nothing at all would appear). The fetch goes on in the
// background and refreshes the cache for the next visit.
const NETWORK_TIMEOUT = 4000;
// Canton flags: only the ones of cantons that occur in data/shows.json are precached (read from the copy
// just fetched into the data cache); the fetch handler stores any other same-origin file on first use.
async function precacheCantons() {
  try {
    const [shell, data] = await Promise.all([caches.open(SHELL_CACHE), caches.open(DATA_CACHE)]);
    const res = await data.match("data/shows.json");
    const json = res ? await res.json() : null;
    const cantons = new Set((json && json.shows ? json.shows : []).map((s) => s.canton).filter(Boolean));
    await Promise.all(
      [...cantons].map((c) =>
        shell
          .add(new Request(`img/cantons/${encodeURIComponent(c)}.svg`, { cache: "reload" }))
          .catch(() => {}),
      ),
    );
  } catch {
    /* best effort: a flag that is missing is fetched on first use */
  }
}

self.addEventListener("install", (event) => {
  // No skipWaiting() here: a new worker waits until the visitor taps «Aktualisieren» (message below),
  // so a deploy never reloads the page under somebody's thumb.
  event.waitUntil(
    Promise.all([
      caches.open(SHELL_CACHE).then((cache) =>
        // cache: "reload" bypasses the HTTP cache, so a new worker never precaches a stale shell.
        cache.addAll(SHELL.map((u) => new Request(u, { cache: "reload" }))),
      ),
      // Best effort: a data file that fails to load must not block the shell from installing.
      caches
        .open(DATA_CACHE)
        .then((cache) =>
          Promise.all(DATA.map((u) => cache.add(new Request(u, { cache: "reload" })).catch(() => {}))),
        ),
    ]).then(precacheCantons),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((k) => k.startsWith("jahgenda-shell-") && k !== SHELL_CACHE)
            .map((k) => caches.delete(k)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("message", (event) => {
  if (event.data === "skipWaiting") self.skipWaiting();
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);

  if (url.origin === location.origin && url.pathname.includes("/data/") && url.pathname.endsWith(".json")) {
    event.respondWith(networkFirst(req, DATA_CACHE));
    return;
  }
  if (url.hostname === "unpkg.com") {
    event.respondWith(cacheFirst(req, LIB_CACHE));
    return;
  }
  if (url.hostname.endsWith("openstreetmap.org") || url.hostname.endsWith("cartocdn.com")) return; // tiles: always live
  if (url.origin !== location.origin) return;
  // The per-show calendar files: network only, never stored, and a way back when one fails (see the top).
  if (url.pathname.startsWith(ICS_PREFIX)) {
    if (req.mode === "navigate") event.respondWith(icsOrBack(req));
    return;
  }
  // The shell, and images (canton flags, …) on first use: cache-first. Anything else (pages and chunks
  // outside the precache list) is network-only, so it is always as fresh as the last deploy.
  if (SHELL_PATHS.has(url.pathname) || url.pathname.startsWith(IMG_PREFIX)) {
    event.respondWith(cacheFirst(req, SHELL_CACHE));
  }
});

async function networkFirst(req, cacheName) {
  const cache = await caches.open(cacheName);
  const fresh = fetch(req, { cache: "no-cache" }).then((res) => {
    if (res.ok) cache.put(req, res.clone());
    return res;
  });
  const timeout = new Promise((resolve) => setTimeout(() => resolve("timeout"), NETWORK_TIMEOUT));
  try {
    const res = await Promise.race([fresh, timeout]);
    if (res !== "timeout") return res;
    // Slow network: the cached copy now, the fresh one for next time – only without a copy we wait.
    const hit = await cache.match(req, { ignoreVary: true });
    if (hit) {
      fresh.catch(() => {});
      return hit;
    }
    return await fresh;
  } catch {
    const hit = await cache.match(req, { ignoreVary: true });
    if (hit) return hit;
    throw new Error("offline and not cached");
  }
}

// «In meinen Kalender» on an iPhone opens ics/<id>.ics (src/lib/actions.js saveIcs). The file goes through
// untouched (a redirect too); a 404 – the show left the data after the page loaded it – or a failed request
// gets a page that returns to the agenda, to the row it came from (public/404.html does the same where no
// worker runs yet).
const HOME = new URL("./", self.location.href).href;
async function icsOrBack(req) {
  try {
    const res = await fetch(req);
    if (res.ok || res.type === "opaqueredirect") return res;
    return backPage(res.status);
  } catch {
    return backPage(503);
  }
}
const backPage = (status) =>
  new Response(
    '<!doctype html><html lang="de-CH"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">' +
      '<meta name="robots" content="noindex"><title>Jahgenda</title>' +
      `<script>history.length > 1 ? history.back() : location.replace(${JSON.stringify(HOME)});</script>` +
      "<style>body{background:#14110e;color:#f3ead8;font:1rem/1.4 system-ui,sans-serif;padding:16px}a{color:#4fd08a}</style>" +
      `<p><a href="${HOME}">Jahgenda ›</a></p></html>`,
    { status, headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" } },
  );

// ignoreVary: every cached file here is same-origin, so a «Vary: Origin» a dev/preview server adds (vite
// preview's CORS middleware) must not turn the precached shell into a miss once offline.
async function cacheFirst(req, cacheName) {
  const cache = await caches.open(cacheName);
  const hit = await cache.match(req, { ignoreSearch: true, ignoreVary: true });
  if (hit) return hit;
  const res = await fetch(req);
  if (res.ok) cache.put(req, res.clone());
  return res;
}
