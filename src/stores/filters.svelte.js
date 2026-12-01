/* The filter store (story S9, PLAN §3.1 B–E and §6): what the calm filter line «Suche · Wann · Wo · Was»,
 * its three sheets, the result line and the empty state share on top of the agenda store.
 * - The tab (Liste · Karte · Kalender · Mein Plan), in the hash as #view=…, written with replaceState.
 * - Which sheet of the line is open (Wann / Wo / Was); each sits on the one Sheet.svelte, which pushes its
 *   own Back entry.
 * - The words: a set control's short value («Wochenende») and name («Wann: Wochenende»), the result line
 *   («3 Shows · Fr 4.–So 6. Dez. · Bern & Solothurn») and the hidden status after a change or a reset (A10).
 * - The filter state in the URL hash (#q=…&wann=…&wo=…&art=…&stil=…&view=…), read once when the data is in
 *   (old links of §6 rewritten), applied again when such a hash arrives on the open page.
 * - Where the filters start (owner, 2026-12-01): a link with a filter state shows exactly that state; no
 *   such link → the remembered Wo and Was (jahStore «filters»), else the defaults – every region,
 *   Konzert + Festival, every style. Suche and Wann always start empty, the tab on Liste. The memory is
 *   written only when the visitor changes Wo or Was (a sheet, «Zeigen»), never by a link, so a shared link
 *   does not overwrite it; «Zurücksetzen» goes back to the defaults and forgets it.
 * - applyFilter: a change in a view transition, the focus kept, the results in view.
 * The filter values themselves live in agenda.filters. */
import { flushSync } from "svelte";
import { agenda } from "./agenda.svelte.js";
import { parseHash as parseHashLib } from "../lib/index.js";
import {
  wannRange,
  isStateHash,
  encodeFilters,
  decodeFilters,
  normalizeArt,
  sameArt,
  defaultWoWas,
  memoryOf,
  readMemory,
  keptStil,
  DEFAULT_ART,
  WANN_KINDS,
} from "../lib/state-hash.js";
import { TYPES } from "../lib/types.js";
import { monthFmt, monthNameFmt, weekdayDate, rangeDate, sameDay } from "../lib/dates.js";
import { regionLabel } from "../lib/regions.js";
import { t, has } from "../i18n/core.js";
import { quietScroll } from "../lib/scroll.js";
import { ID, CLASS, byId as el } from "../lib/dom.js";
import { nav } from "./history.js";

// The tabs, in the tab bar's order (PLAN §5.5): Liste · Karte · Kalender · Mein Plan. Written into the hash
// as #view=map|calendar|plan (nothing for Liste) with replaceState: a tab never adds a Back entry.
export const VIEWS = ["list", "map", "calendar", "plan"];
// The sheets of the filter line, with the control that opens each (the focus goes back to it).
export const SHEETS = { when: ID.toggleWhen, where: ID.toggleWhere, what: ID.toggleWhat };

// --- Words ------------------------------------------------------------------------------------------
export const nShows = (n) => t("n.shows", { n });
// A search term as a label: long input is cut so nothing overflows a phone.
const qLabel = (q) => (q.length > 24 ? `${q.slice(0, 22).trimEnd()}…` : q);

/**
 * The words of a Wann choice. The word is the one the visitor picked: on a Sunday «Dieses Wochenende» is
 * that Sunday alone, the same day as «Heute», and still says «Wochenende» (the Sunday case of #85).
 * - short: the set control's value, never «Dieses Wochenende» (A10): «Heute», «Wochenende», «30 Tage»,
 *   «Dezember», «Sa 5. Dez.»;
 * - name: the control's name after «Wann: » (A10): the short value, a month with its year («Dezember
 *   2026») – it holds the visible words, so what is read matches what is seen;
 * - spoken: the hidden status: «Heute», «Dieses Wochenende», «Nächste 30 Tage», «Dezember 2026» …;
 * - dates: the result line: «Heute», «Fr 4.–So 6. Dez.», «bis Di 29. Dez.», «Dezember 2026», «Sa 5. Dez.».
 */
export function wannWords(wann, today) {
  const range = wannRange(wann, today);
  if (!range) return { short: "", name: "", spoken: "", dates: "" };
  const [from, to] = range;
  const span = sameDay(from, to) ? weekdayDate(from) : rangeDate(from, to);
  const words = (short, name, spoken, dates) => ({ short, name, spoken, dates });
  if (wann === "today") return words(t("wann.today"), t("wann.today"), t("wann.today"), t("wann.today"));
  if (wann === "weekend")
    return words(t("wann.short.weekend"), t("wann.short.weekend"), t("wann.weekend"), span);
  if (wann === "30")
    return words(
      t("wann.short.30"),
      t("wann.short.30"),
      t("wann.30"),
      t("wann.until", { date: weekdayDate(to) }),
    );
  if (/^\d{4}-\d{2}$/.test(wann)) {
    const month = monthFmt.format(from);
    return words(monthNameFmt.format(from), month, month, month);
  }
  return words(span, span, span, span);
}
// A type's word: its label («Soundsystem & DJ»); `compact` – the set control, which must fit a 320 px phone
// at 200 % text – takes the row tag's shorter word where there is one («Soundsystem»).
const typeWord = (type, compact) =>
  compact && type !== "concert" ? t(`typeTag.${type}`) : t(`type.${type}`);
/** The Art in words: "" for every type, one type by its label, two or more by their words («Konzert ·
 * Festival») – three of four by the one left out («Ohne Party»). */
export function artWords(art, compact = false) {
  if (!art.length) return "";
  if (art.length === 1) return t(`type.${art[0]}`);
  if (art.length === TYPES.length - 1)
    return t("was.without", {
      type: typeWord(
        TYPES.find((x) => !art.includes(x)),
        compact,
      ),
    });
  return art.map((x) => typeWord(x, compact)).join(" · ");
}
/** «Konzert · Festival · Ska»: the Was choice in words (`compact`: the set control's). A style without a
 * word – kept unchecked while the shows load (keptStil) – is not named. */
export const wasWords = (art, stil, compact = false) =>
  [artWords(art, compact), stil && has(`family.${stil}`) ? t(`family.${stil}`) : ""]
    .filter(Boolean)
    .join(" · ");
/** «Soundsystem & DJ, Party»: the types an offer names. */
export const typeList = (types) => types.map((x) => t(`type.${x}`)).join(", ");

// The remembered Wo and Was (public/store.js KEYS.FILTERS, src/lib/state-hash.js readMemory).
const jah = () => (typeof window !== "undefined" ? window.jahStore : null);
const memoryKey = () => jah()?.KEYS?.FILTERS || "filters";

const reducedMotion = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

function createFilterUi() {
  const f = agenda.filters;

  // The tab (PLAN S7): only #view= in the link picks it – nothing is remembered, the app always opens on
  // Liste. «plan» is the Mein-Plan tab (S8, PlanTab.svelte).
  let view = $state(typeof location === "undefined" ? "list" : parseHash().view || "list");
  let sheet = $state(""); // "when" | "where" | "what" | ""
  let didReset = $state(false); // the last change was «Zurücksetzen»: the status says so (A10)
  // Mein Plan has no filters: no filter line, no result line there; the filters stay (in the hash, too).
  const onPlan = $derived(view === "plan");
  let filterTouched = false; // the change follows a filter tap (not a deep-link landing)
  // Where the page starts without a filter link: the remembered Wo and Was, else the defaults (kept here
  // as the memory is read and written, so the empty state can tell a search alone from a changed Was).
  let home = $state.raw(defaultWoWas());
  let hashRead = false;
  let touchedEarly = false; // the visitor changed a filter before the data was in (typed a search …)

  // Kalender ignores a Wann set on Liste (S10): its count, the result line and the status leave it out.
  // (A derived: a switch between the other tabs leaves the visible set alone.)
  const onCalendar = $derived(view === "calendar");
  agenda.setWannApplies(() => !onCalendar);

  // --- The words of the line ------------------------------------------------------------------------
  const wann = $derived(wannWords(agenda.wann, agenda.today));
  // The set control's words («Konzert · Festival»), its name too; the result line, the status and the empty
  // state say the full words («Soundsystem & DJ»).
  const was = $derived(wasWords(f.art, f.stil, true));
  const wasFull = $derived(wasWords(f.art, f.stil));
  // The defaults (Konzert + Festival, nothing else; a Liste Wann does not count on Kalender, which ignores
  // it): «Zurücksetzen» would change nothing.
  const atDefaults = $derived(!f.q.trim() && !agenda.wann && !f.wo && !f.stil && sameArt(f.art, DEFAULT_ART));
  // Wo and Was are where the page starts (the remembered ones, else the defaults).
  const atHome = $derived(f.wo === home.wo && f.stil === home.stil && sameArt(f.art, home.art));
  const wo = $derived(f.wo ? regionLabel(f.wo) : "");
  const q = $derived(f.q.trim());
  // The set controls' names: «Wann: Wochenende», «Wo: Bern & Solothurn», «Was: Konzert · Ska» (A10).
  const named = (name, value) => (value ? t("filter.named", { name, value }) : name);
  const quotedFull = $derived(q ? t("q.quoted", { q }) : "");
  const names = $derived({
    search: named(t("filter.search"), quotedFull),
    when: named(t("filter.when"), wann.name),
    where: named(t("filter.where"), wo),
    what: named(t("filter.what"), was),
  });
  // The parts of the result line and the status, after the count: the search, Wann, Wo, Was.
  const quoted = $derived(q ? t("q.quoted", { q: qLabel(q) }) : "");
  const resultParts = $derived([quoted, wann.dates, wo, wasFull].filter(Boolean));
  // The hidden status (A10): «2 Shows · Dieses Wochenende · Bern & Solothurn» after a change, «81 Shows,
  // Filter zurückgesetzt» after a reset; "" while there is nothing (the empty state speaks for itself).
  const statusText = $derived.by(() => {
    const n = agenda.visible.length;
    if (agenda.loadState !== "ready" || !n || onPlan) return "";
    if (didReset && atDefaults) return t("results.didReset", { n });
    return [nShows(n), quoted, wann.spoken, wo, wasFull].filter(Boolean).join(" · ");
  });

  // --- The hash and the memory ----------------------------------------------------------------------
  // The style families: data/genres.json's once the data is in; until then not known (null) – a remembered
  // or linked style is kept as it is (keptStil), so the line names it from the first paint and a Wo or Was
  // change made while the shows load does not drop it from the memory; readHashOnce checks it.
  const families = () => (agenda.loadState === "ready" ? agenda.families : null);
  // The filters always name the Art (art=concert,festival, art=all), so the hash is never empty once the
  // data is in.
  const filterParams = () => encodeFilters({ q: f.q, wann: f.wann, wo: f.wo, art: f.art, stil: f.stil });
  // The filters plus the view (#wann=weekend&art=all&view=map).
  const stateParams = () => [filterParams(), view !== "list" ? `view=${view}` : ""].filter(Boolean).join("&");
  const stateUrl = () => {
    const p = stateParams();
    return p ? `#${p}` : location.pathname + location.search;
  };
  // Written with replaceState (a filter tap never adds a history entry). A show link (#<short>) stays
  // while the page lands on it; a filter tap afterwards replaces it.
  function syncFilterHash() {
    if (agenda.loadState !== "ready") return;
    const h = location.hash;
    if (h && !isStateHash(h) && !filterTouched) return;
    if (stateParams() === h.slice(1)) return;
    history.replaceState(history.state, "", stateUrl());
  }
  function assign(s) {
    f.q = s.q || "";
    f.wann = s.wann || "";
    f.wo = s.wo || "";
    f.art = normalizeArt(s.art);
    f.stil = s.stil || "";
  }
  // The remembered Wo and Was, else the defaults (nothing remembered, or junk in storage).
  function remembered() {
    const s = jah();
    const m = s ? readMemory(s.get(memoryKey(), null), { families: families() }) : null;
    home = m || defaultWoWas();
    return home;
  }
  // Only a change the visitor makes to Wo or Was lands here (pick), never a link or Back.
  function remember() {
    const m = memoryOf(f);
    home = { wo: m.wo, art: m.art, stil: m.stil };
    jah()?.set(memoryKey(), m);
  }
  // The state the page starts with: the hash's filter state – a link shows exactly what it says, every type
  // when it names no Art –, else (no hash, a show link) the remembered Wo and Was with Suche and Wann empty,
  // else the defaults.
  function startState() {
    const h = decodeFilters(location.hash, {
      families: families(),
      genreFamily: agenda.genreFamily,
      today: agenda.today,
    });
    const start = remembered();
    return h || { q: "", wann: "", ...start };
  }
  const readFilterHash = () => assign(startState());
  // Once, when the data is first in: a reloaded or bookmarked filtered view, an old link rewritten, the
  // remembered Wo and Was (a style is checked only now, against data/genres.json). If the visitor already
  // changed a filter while the shows were loading (typed a search, picked a Wo or an Art), that stays; the
  // style kept meanwhile is checked, and a style the start state names comes in if there is none (the Stil
  // chips wait for the data, so the visitor cannot have chosen one).
  function readHashOnce() {
    if (hashRead) return;
    hashRead = true;
    if (!touchedEarly) return readFilterHash();
    const start = startState();
    f.stil = keptStil(f.stil, agenda.families) || start.stil;
  }
  // Already before the data: the line shows the filters the page starts with from the first paint (no «Was»
  // turning into «Konzert · Festival» a moment later).
  if (typeof location !== "undefined") readFilterHash();
  // A state hash arriving on the open page – a bookmark tapped in this tab, a URL typed over the page – wins
  // over the filters on screen, as on load; the plain address starts afresh: the remembered Wo and Was,
  // else the defaults. Show and list links are left to their own handlers. Returns true when it applies
  // the hash.
  function applyStateHash() {
    if (agenda.loadState !== "ready") return false;
    const h = location.hash;
    if (h && !isStateHash(h)) return false;
    if (h.replace(/^#/, "") === stateParams()) return false;
    applyFilter(() => {
      readFilterHash();
      const v = parseHash().view || "list";
      if (v !== view) setView(v);
    });
    return true;
  }

  // --- History: the Back button is the history store's (src/stores/history.js). Every entry records the
  // tab (a tab switch itself never pushes one); an entry the page did not write applies a state hash (a
  // show or list link is left alone); after every Back – and after our own history.back(), when a sheet
  // closed by a tap – the hash follows the filters again (a choice made in a sheet lived on its entry).
  nav.setView(() => view);
  nav.on("view", (v) => {
    if (v !== view) setView(v);
  });
  nav.on("foreign", () => {
    if (applyStateHash()) return true;
    return Boolean(location.hash && !isStateHash(location.hash));
  });
  nav.on("settle", () => syncFilterHash());
  nav.on("ownBack", () => syncFilterHash());

  // --- The sheets of the line -------------------------------------------------------------------------
  const openSheet = (name) => {
    if (SHEETS[name]) sheet = name;
  };
  const closeSheet = () => {
    sheet = "";
  };

  // --- Tabs: Liste · Karte · Kalender · Mein Plan (views.setTab is the one way in) ------------------
  function setView(next) {
    if (!VIEWS.includes(next)) return;
    view = next;
    // The tab is written into the hash next to the filters (#view=calendar, nothing for the list) with
    // replaceState – no Back entry (PLAN §5.5) – so a reload shows what the visitor saw; a show or list
    // link in the hash stays as it is.
    const h = location.hash;
    const url = agenda.loadState === "ready" && (!h || isStateHash(h)) ? stateUrl() : undefined;
    nav.replaceView(url);
    flushSync();
  }

  // --- Changing the filters -------------------------------------------------------------------------
  function setFilter(key, value) {
    if (key === "art") f.art = normalizeArt(value);
    else if (key in f) f[key] = value || "";
  }

  // --- Scrolling and focus around a filter change ----------------------------------------------------
  const underBar = (elm) =>
    elm.getBoundingClientRect().top + window.scrollY - (el(ID.filters)?.offsetHeight || 0) - 8;
  // No result: the «Nichts gefunden» box takes the list's place and must come into view; else the start
  // of the results is the result line (or the list), so a filter can be undone where it was made (on Mein
  // Plan, which has none: the start of the tab). A tab switch runs through here as well.
  function keepInView() {
    const views = el(ID.views);
    const status = el(ID.status);
    const line = onPlan ? null : document.querySelector(`.${CLASS.resultLine}`);
    if (!views || !status) return;
    const target = views.hidden ? status : line;
    if (views.hidden && !status.textContent.trim()) return;
    const top = () => underBar(!target || target.hidden ? views : target);
    if (window.scrollY > top()) {
      quietScroll(1000);
      window.scrollTo({ top: top() });
      // Fonts or the stuck bar may still move things a moment later: check the target again.
      setTimeout(() => {
        if (window.scrollY > top()) window.scrollTo({ top: top() });
      }, 80);
    }
  }
  // Focus (§5): what had the focus inside a region the change rebuilds is found again by its place – the
  // row's data-id (or the calendar day) plus its own tag, classes and data attributes. Gone for good →
  // the result line (#results, tabindex=-1) or the views, so a keyboard user never lands on <body>.
  const focusRegions = () => [ID.views, ID.status, ID.results].map(el).filter(Boolean);
  function focusPath(a) {
    const part = (n, withClasses) => {
      let s = n.tagName.toLowerCase();
      if (withClasses) for (const c of n.classList) if (!c.startsWith("svelte-")) s += `.${CSS.escape(c)}`;
      for (const { name, value } of n.attributes)
        if (name.startsWith("data-")) s += `[${name}="${CSS.escape(value)}"]`;
      return s;
    };
    const scope = a.closest("[data-id], [data-day]");
    return (scope && scope !== a ? `${part(scope, false)} ` : "") + part(a, true);
  }
  // A filter change: applied inside a view transition where the browser has one (a cross-fade), else
  // #list dips in opacity; the focus is kept and the results stay in view. `after` runs once the new
  // DOM is in. With a sheet open the list is under its scrim: no transition (it would freeze the sheet).
  function applyFilter(mutate, after) {
    const prev = document.activeElement;
    const path =
      prev && prev !== document.body && focusRegions().some((r) => r.contains(prev)) ? focusPath(prev) : "";
    const swap = () => {
      filterTouched = true;
      didReset = false;
      const before = hashRead ? "" : filterParams();
      mutate();
      if (!hashRead && filterParams() !== before) touchedEarly = true;
      flushSync();
      syncFilterHash();
      filterTouched = false;
      // Only when the focus was really lost (a reset may have put it on «Wann» meanwhile).
      const lost = !document.activeElement || document.activeElement === document.body;
      if (path && !prev.isConnected && lost) {
        const next = focusRegions()
          .map((r) => r.querySelector(path))
          .find(Boolean);
        (next || el(ID.results) || el(ID.views))?.focus({ preventScroll: true });
      }
    };
    const settle = () => {
      keepInView();
      if (after) after();
    };
    const sheetOpen = Boolean(document.querySelector("dialog[open]"));
    if (document.startViewTransition && !reducedMotion() && !sheetOpen) {
      document.startViewTransition(swap).updateCallbackDone.then(settle, settle);
    } else {
      const list = el(ID.list);
      if (list) {
        list.classList.remove("dip");
        void list.offsetWidth; // restart the dip
        list.classList.add("dip");
      }
      swap();
      settle();
    }
  }
  /** Set one filter («wann», «wo», «stil», «q»: "" clears it; «art»: a list of types, [] = every type). A
   * visitor's own change of Wo or Was is remembered (jahStore «filters»); Suche and Wann never are. */
  function pick(key, value, after) {
    applyFilter(() => {
      setFilter(key, value);
      if (key === "wo" || key === "art" || key === "stil") remember();
    }, after);
  }
  /** An Art chip: the type goes in or out of the set; from «Alle» a tap chooses that type alone, and the
   * last type out is «Alle» again (none chosen = every type). */
  function toggleArt(type) {
    if (!TYPES.includes(type)) return;
    pick("art", f.art.includes(type) ? f.art.filter((x) => x !== type) : [...f.art, type]);
  }
  /** «Zurücksetzen» (the result line, the empty state): back to the defaults – every region, Konzert +
   * Festival, every style, no search, no Wann – and the memory with them; the view stays. The status says
   * «81 Shows, Filter zurückgesetzt» and the focus moves to «Wann» (A10) – to «Wo» on Kalender, which
   * hides «Wann». */
  function resetFilters() {
    applyFilter(() => {
      home = defaultWoWas();
      assign({ q: "", wann: "", ...home });
      jah()?.remove(memoryKey());
      didReset = true;
    });
    el(onCalendar ? ID.toggleWhere : ID.toggleWhen)?.focus({ preventScroll: true });
  }

  return {
    get view() {
      return view;
    },
    /** The open sheet of the filter line: "when" | "where" | "what" | "". */
    get sheet() {
      return sheet;
    },
    /** The Mein-Plan tab is on screen (no filter line, no result line there). */
    get onPlan() {
      return onPlan;
    },
    /** The words of the Wann choice: { short, spoken, dates } (wannWords). */
    get wann() {
      return wann;
    },
    /** «Konzert · Festival · Ska», the set control's words (compact). */
    get was() {
      return was;
    },
    /** «Konzert · Festival · Ska» in full words («Soundsystem & DJ»): the result line, the empty state. */
    get wasFull() {
      return wasFull;
    },
    /** The filters are the defaults (Konzert + Festival, nothing else): no «Zurücksetzen». */
    get atDefaults() {
      return atDefaults;
    },
    /** Wo and Was are where the page starts without a filter link (remembered, else the defaults). */
    get atHome() {
      return atHome;
    },
    /** «Bern & Solothurn» */
    get wo() {
      return wo;
    },
    /** The controls' names: { search, when, where, what } («Wann: Wochenende»). */
    get names() {
      return names;
    },
    /** The result line's words after the count: «Fr 4.–So 6. Dez.», «Bern & Solothurn» … */
    get resultParts() {
      return resultParts;
    },
    /** The hidden status (#results-live). */
    get statusText() {
      return statusText;
    },
    WANN_KINDS,
    openSheet,
    closeSheet,
    pick,
    toggleArt,
    applyFilter,
    resetFilters,
    readHashOnce,
    syncFilterHash,
    applyStateHash,
    stateParams,
    setView,
  };
}

// The page's view of a hash: a show token never contains "=" (q=… is a filter, not a show).
export const parseHash = (hash = location.hash) =>
  parseHashLib(
    String(hash || "")
      .replace(/^#/, "")
      .split("&")
      .filter((p) => !p.includes("=") || /^(mine|m|view)=/.test(p))
      .join("&"),
    VIEWS,
  );

export const ui = createFilterUi();
