/* The views store (story #33 M4, PLAN S7): the tabs Liste · Karte · Kalender · Mein Plan.
 *
 * - One tab state: ui.view of the filter store, which owns the hash (#view=map|calendar|plan next to the
 *   filters, nothing for Liste). It is never remembered – the app always opens on Liste unless the link
 *   says otherwise – and a tab switch never adds a Back entry (replaceState, src/stores/history.js).
 * - setTab(): the tab bar's one way in. Another tab: a switch like a filter change (the view transition,
 *   the start of the new tab comes back into view under the bar when the visitor had scrolled past it).
 *   The active tab again: back to the top of the page.
 * - Mein Plan is a tab of its own (S8, src/components/plan/PlanTab.svelte).
 * - What only the views need: the calendar's month and selected day, the show sheet from a calendar pill
 *   or a map popup (opened in place, S8), and the Leaflet preload when a link opens on the map. */
import { agenda } from "./agenda.svelte.js";
import { ui, VIEWS } from "./filters.svelte.js";
import { showSheet } from "./showsheet.svelte.js";
import { quietScroll } from "../lib/scroll.js";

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

  // The tab bar (and the offline map's «Liste»): switch, or back to the top.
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

  // Calendar pills and map popups open the show's sheet where they are (S8): the sheet's own entry is the
  // only one, Back closes it and the calendar or the map is still there. `from`: the pill that was tapped,
  // where the focus goes back to.
  function goToShow(id, from = null) {
    showSheet.openShow(
      agenda.shows.find((x) => x.id === id),
      from,
    );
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
    /** What the #views region renders: the tab. */
    get current() {
      return ui.view;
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
