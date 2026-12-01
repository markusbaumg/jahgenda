/* The agenda store (Svelte 5 runes): the shows from data/shows.json with their derived fields, the
 * genre labels and style families, the filters and the visible list. Everything the components render
 * comes from here; the data files stay the scraper's contract (CLAUDE.md), nothing is invented in the
 * browser.
 *
 * The filters (story S9, PLAN §6): q (search), wann (src/lib/state-hash.js wannRange), wo (a region of
 * src/lib/regions.js), art (a set of types of src/lib/types.js, [] = every type; owner 2026-12-01) and
 * stil (a style family of data/genres.json). Which values they start with – a link's, the remembered ones
 * or the defaults (Konzert + Festival) – is the filter store's (src/stores/filters.svelte.js).
 * What they test is precomputed per show at load: _type, _region, _families and the search words _words.
 * hiddenByArt: the shows that every other filter lets through and only the Art hides – the list end and the
 * empty state offer them («23 weitere Shows: Soundsystem & DJ, Party · Zeigen»).
 * Past shows never show (a running festival is not past). Wann does not apply on Kalender (S10, PLAN §5.5:
 * the grid is the «when»): there `wann` is "" for the visible set, every count and `filtered`, while
 * filters.wann – Liste's, in the hash – stays as it is. */
import { parseDay, shortId, venueKey } from "../lib/index.js";
import { searchWords, styleWords, parseQuery, matchesSearch } from "../lib/search.js";
import { todayStart, setTimeFlags, monthStart, addDays } from "../lib/dates.js";
import { wannRange, isoMonth } from "../lib/state-hash.js";
import { typeOf, TYPES } from "../lib/types.js";
import { regionOf } from "../lib/regions.js";
import { DATA, fetchJson, tryJson } from "../lib/load.js";
import { stampOf } from "../lib/stamp.js";

// A tab or the installed app that comes back after this long fetches the shows again (App.svelte).
export const RELOAD_AFTER = 3600e3;

export const isFestival = (s) => Boolean(s._end);

// A range entry (festival-spec.md): end_date after date, else it is a normal show.
const endDay = (s) =>
  /^\d{4}-\d{2}-\d{2}$/.test(s.end_date || "") && s.end_date > s.date ? parseDay(s.end_date) : null;

function createAgenda() {
  let shows = $state.raw([]);
  let loadState = $state("loading"); // "loading" | "ready" | "error"
  let loadError = $state(null);
  let genreLabel = $state.raw({}); // slug → label (data/genres.json)
  let genreFamily = $state.raw({}); // slug → style family (data/genres.json `family`)
  let families = $state.raw([]); // the style families in the file's order: reggae, dub, ska
  let styles = new Set(); // the words of the genre slugs and labels: whole words in the search
  let venueSites = $state.raw({}); // normalised venue name → website/programme URL
  let dataUpdated = $state(0); // Date.parse of data.updated
  let dataSource = $state("");
  let lastLoaded = $state(0); // Date.now() of the last successful load (the quiet reload after 1 h)
  let reloading = null; // the running quiet reload, so a second resume does not start another
  // The browser's connection, for the stamp (the service worker serves the last copy offline).
  let online = $state(typeof navigator === "undefined" || navigator.onLine !== false);
  if (typeof window !== "undefined") {
    window.addEventListener("online", () => (online = true));
    window.addEventListener("offline", () => (online = false));
  }
  let today = $state.raw(todayStart());

  // The filters (PLAN §6): "" = not set; art [] = every type. The filter store sets them before the first
  // rows are drawn.
  const filters = $state({ q: "", wann: "", wo: "", art: [], stil: "" });

  // HEUTE / MORGEN pills only while the data is fresher than 48 h: stale data must not claim a day.
  const isFresh = () => dataUpdated > 0 && Date.now() - dataUpdated < 48 * 3600 * 1000;

  // Whether Wann applies: not on Kalender (the filter store, which knows the tab, sets the test).
  let wannApplies = () => true;
  const wann = () => (wannApplies() ? filters.wann : "");
  // A festival counts for every range it touches. `o` replaces single filters for what-if counts.
  const inRange = (s, o = {}) => {
    const range = wannRange("wann" in o ? o.wann : wann(), today);
    return !range || (s._day <= range[1] && (s._end || s._day) >= range[0]);
  };

  // The parsed search, once per query string (the matcher runs for every show and every count).
  const queries = new Map();
  function queryOf(q) {
    const key = q.trim();
    if (!queries.has(key)) {
      if (queries.size > 50) queries.clear();
      queries.set(key, parseQuery(key, styles));
    }
    return queries.get(key);
  }

  // Every filter except Wann. `o` replaces single filters for what-if counts (countWith).
  function matchesFilters(s, o = {}) {
    const wo = "wo" in o ? o.wo : filters.wo;
    const art = "art" in o ? o.art : filters.art;
    const stil = "stil" in o ? o.stil : filters.stil;
    if (wo && s._region !== wo) return false;
    if (art.length && !art.includes(s._type)) return false;
    if (stil && !s._families.includes(stil)) return false;
    return matchesSearch(s, queryOf("q" in o ? o.q : filters.q));
  }
  const isVisible = (s, o = {}) => !s._past && inRange(s, o) && matchesFilters(s, o);

  const visible = $derived(shows.filter((s) => isVisible(s)));
  const filtered = $derived(
    Boolean(filters.q.trim() || wann() || filters.wo || filters.art.length || filters.stil),
  );
  // The shows only the Art hides (every other filter lets them through), and their types in TYPES order.
  const hiddenByArt = $derived.by(() => {
    const art = filters.art;
    if (!art.length) return { n: 0, types: [] };
    const types = new Set();
    let n = 0;
    for (const s of shows)
      if (!art.includes(s._type) && isVisible(s, { art: [] })) {
        n++;
        types.add(s._type);
      }
    return { n, types: TYPES.filter((t) => types.has(t)) };
  });
  const hasUpcoming = $derived(shows.some((s) => !s._past));
  // Every month («2026-12») an upcoming show touches, in order: the month chips of the Wann sheet.
  const months = $derived.by(() => {
    const out = new Set();
    for (const s of shows) {
      if (s._past) continue;
      const end = s._end || s._day;
      for (let m = monthStart(s._day < today ? today : s._day); m <= end; m = monthStart(addDays(m, 32)))
        out.add(isoMonth(m));
    }
    return [...out].sort();
  });

  const countWith = (o) => shows.filter((s) => isVisible(s, o)).length;
  const findShow = (token) => shows.find((s) => s._short === token) || shows.find((s) => s.id === token);

  // Venue sites arrive after the shows (venues.web.json is optional for the page).
  function loadVenues() {
    return tryJson(DATA.venuesWeb)
      .then((v) => {
        const sites = {};
        for (const [name, info] of Object.entries((v && v.venues) || {})) {
          if (!info) continue;
          if (/^https?:\/\//i.test(info.url || "")) sites[venueKey(name)] = info.url;
        }
        venueSites = sites;
      })
      .catch(() => {
        /* venues.json is optional for the page */
      });
  }
  /* Load the shows. `quiet` (a resume after more than an hour, App.svelte): the rows stay on screen
   * while the request runs, no skeleton, and a failure keeps the data the page already has. */
  async function load({ quiet = false } = {}) {
    if (!quiet) {
      loadState = "loading";
      loadError = null;
    }
    try {
      // shows.json is the agenda (an error state without it); genres.json is optional.
      const [data, g] = await Promise.all([fetchJson(DATA.shows), tryJson(DATA.genres)]);
      const label = {};
      const family = {};
      const fams = [];
      for (const item of (g && Array.isArray(g.genres) && g.genres) || []) {
        if (!item || typeof item.slug !== "string") continue;
        label[item.slug] = item.label || item.slug;
        if (typeof item.family === "string" && item.family) {
          family[item.slug] = item.family;
          if (!fams.includes(item.family)) fams.push(item.family);
        }
      }
      genreLabel = label;
      genreFamily = family;
      families = fams;
      styles = styleWords((g && Array.isArray(g.genres) && g.genres) || []);
      queries.clear();

      today = todayStart();
      const list = (data.shows || [])
        .filter((s) => s && s.date && s.title)
        .map((s) => ({
          ...s,
          _day: parseDay(s.date),
          _end: endDay(s),
          genres: Array.isArray(s.genres) ? s.genres.map((g) => String(g).toLowerCase()) : [],
          acts: Array.isArray(s.acts) ? s.acts.map(String).filter(Boolean) : [],
        }))
        .map((s) => {
          const region = regionOf(s);
          return {
            ...s,
            _short: shortId(s.id),
            _type: typeOf(s),
            _region: region,
            _families: [...new Set(s.genres.map((x) => family[x]).filter(Boolean))],
            _words: searchWords(s, { region, genreLabel: label }),
          };
        })
        .sort((a, b) => a._day - b._day || (a.time || "99:99").localeCompare(b.time || "99:99")); // unknown time last
      for (const s of list) setTimeFlags(s, today);
      shows = list;
      dataUpdated = data.updated ? Date.parse(data.updated) || 0 : 0;
      dataSource = data.source || "";
      lastLoaded = Date.now();
      loadError = null;
      loadState = "ready";
      loadVenues();
    } catch (err) {
      if (quiet) return; // offline or a hiccup: the rows the visitor has stay
      console.error(err);
      loadError = err;
      loadState = "error";
    }
  }

  /** The quiet reload of a resume: only when the last good load is older than RELOAD_AFTER. */
  function reloadIfOld(now = Date.now()) {
    if (reloading || !lastLoaded || now - lastLoaded <= RELOAD_AFTER) return null;
    reloading = load({ quiet: true }).finally(() => (reloading = null));
    return reloading;
  }

  // The footer's stamp line and the line above the first month (src/lib/stamp.js). `today` is read so the
  // wording moves on («heute» → «gestern») when the tab comes back on another day.
  const stamp = $derived.by(() => {
    void today;
    return stampOf({ updated: dataUpdated, online, source: dataSource });
  });

  // HEUTE / MORGEN, the coming weekend and «vorbei» depend on the clock: when the tab comes back on
  // another day, the flags are computed again and the list re-renders through `today`.
  function refreshDay() {
    const t = todayStart();
    if (t.getTime() === today.getTime()) return;
    today = t;
    for (const s of shows) setTimeFlags(s, t);
    shows = [...shows];
  }

  return {
    get shows() {
      return shows;
    },
    get visible() {
      return visible;
    },
    get filtered() {
      return filtered;
    },
    /** { n, types }: the shows only the Art hides, and their types («Soundsystem & DJ, Party · Zeigen»). */
    get hiddenByArt() {
      return hiddenByArt;
    },
    /** The Wann in force: filters.wann, "" on Kalender. */
    get wann() {
      return wann();
    },
    /** `fn()` says whether Wann applies (the filter store: not on Kalender). */
    setWannApplies(fn) {
      wannApplies = fn;
    },
    get loadState() {
      return loadState;
    },
    get loadError() {
      return loadError;
    },
    get genreLabel() {
      return genreLabel;
    },
    get genreFamily() {
      return genreFamily;
    },
    /** The style families in the order of data/genres.json (the Was sheet's «Stil»). */
    get families() {
      return families;
    },
    /** Every month («2026-12») an upcoming show touches. */
    get months() {
      return months;
    },
    get venueSites() {
      return venueSites;
    },
    get dataUpdated() {
      return dataUpdated;
    },
    get dataSource() {
      return dataSource;
    },
    get lastLoaded() {
      return lastLoaded;
    },
    get online() {
      return online;
    },
    /** { text, note, stale, offline }: the stamp line of the footer and, when stale or offline, the note. */
    get stamp() {
      return stamp;
    },
    get today() {
      return today;
    },
    get hasUpcoming() {
      return hasUpcoming;
    },
    filters,
    isFresh,
    inRange,
    matchesFilters,
    isVisible,
    countWith,
    findShow,
    load,
    reloadIfOld,
    refreshDay,
  };
}

export const agenda = createAgenda();
