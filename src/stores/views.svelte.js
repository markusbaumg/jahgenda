/* The views store (story #33 M4, PLAN S7): the tabs Liste · Karte · Kalender · Mein Plan.
 *
 * - One tab state: ui.view of the filter store, which owns the hash (#view=map|calendar|plan next to the
 *   filters, nothing for Liste). It is never remembered – the app always opens on Liste unless the link
 *   says otherwise – and a tab switch never adds a Back entry (replaceState, src/stores/history.js).
 * - setTab(): the tab bar's one way in. Another tab: a switch like a filter change (the view transition,
 *   the start of the new tab comes back into view under the bar when the visitor had scrolled past it).
 *   The active tab again: back to the top of the page.
 * - Mein Plan is the list mode of src/stores/marks.svelte.js until S8 replaces it: the list view shows the
 *   marked shows, so `current` (what the #views region renders) is «list» there.
 * - What only the views need: the calendar's month and selected day, the jump from a calendar pill or a
 *   map popup to the show's row in the list (#<short hash>, an entry of its own until S10), and the
 *   Leaflet preload when a link opens on the map. */
import { agenda } from "./agenda.svelte.js";
import { ui, VIEWS } from "./filters.svelte.js";
import { revealFromHash } from "./reveal.svelte.js";
import { quietScroll } from "../lib/scroll.js";
import { nav } from "./history.js";

export { VIEWS };
// Leaflet 1.9.4 from unpkg: pinned by hash, so a tampered CDN copy never runs (and never gets cached).
export const LEAFLET = "https://unpkg.com/leaflet@1.9.4/dist/leaflet";
export const LEAFLET_SRI = {
  js: "sha256-20nQCchB9co0qIjJZRGuk2/Z9VM+kNiyxNV1lvTlZBo=",
  css: "sha256-p4NxAoJBhIIN+hmNHrzRCf9tD/miZyoHS5obTRR9BMY=",
};

const reducedMotion = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

function createViews() {
  let calMonth = $state.raw(null); // first day of the month on display (null: today's month)
  let calDay = $state(""); // selected day (YYYY-MM-DD) for the compact layout ("" = the default)
  // Mein Plan renders the list (of the marked shows); every other tab renders itself.
  const current = $derived(ui.view === "plan" ? "list" : ui.view);

  // The tab bar (and the ★, the offline map's «Liste», the list head's ✕): switch, or back to the top.
  function setTab(next) {
    if (!VIEWS.includes(next)) return;
    if (next === ui.view) {
      quietScroll(1000);
      window.scrollTo({ top: 0, behavior: reducedMotion() ? "auto" : "smooth" });
      return;
    }
    // A tab tapped with Wo / Wann open: the panel goes (its entry with it), as with any tap outside it.
    if (ui.openPanel) ui.setPanel(null);
    ui.applyFilter(() => ui.setView(next));
  }

  // Calendar pills and map popups link to the show's row in the list – with the show's short hash, as a
  // history entry of its own (Back returns to the calendar or the map). The landing itself (past shows on,
  // highlight, line-up open, scroll, focus) is the deep link's (reveal.svelte.js).
  function goToShow(id) {
    const s = agenda.shows.find((x) => x.id === id);
    if (!s) return;
    nav.pushJump(`#${s._short}`);
    ui.setView("list");
    quietScroll(2000);
    revealFromHash();
  }

  let started = false;
  function start() {
    if (started) return;
    started = true;
    // A link that opens on the map (#view=map): fetch Leaflet now, in parallel with the data, not after it.
    if (ui.view === "map") {
      const l = document.createElement("link");
      l.rel = "preload";
      l.as = "script";
      l.href = `${LEAFLET}.js`;
      l.integrity = LEAFLET_SRI.js;
      l.crossOrigin = "";
      document.head.appendChild(l);
    }
  }

  return {
    /** The tab on screen: "list" | "map" | "calendar" | "plan". */
    get tab() {
      return ui.view;
    },
    /** What the #views region renders: the tab, with Mein Plan as the (marked) list. */
    get current() {
      return current;
    },
    get calMonth() {
      return calMonth;
    },
    set calMonth(v) {
      calMonth = v;
    },
    get calDay() {
      return calDay;
    },
    set calDay(v) {
      calDay = v;
    },
    setTab,
    goToShow,
    start,
  };
}

export const views = createViews();
