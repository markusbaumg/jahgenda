/* The views store (story #33 M4, PLAN S7, S10): the tabs Liste · Karte · Kalender · Mein Plan.
 *
 * - One tab state: ui.view of the filter store, which owns the hash (#view=map|calendar|plan next to the
 *   filters, nothing for Liste). It is never remembered – the app always opens on Liste unless the link
 *   says otherwise – and a tab switch never adds a Back entry (replaceState, src/stores/history.js).
 * - setTab(): the tab bar's one way in. Another tab: a switch like a filter change (the view transition,
 *   the start of the new tab comes back into view under the bar when the visitor had scrolled past it).
 *   The active tab again: back to the top of the page.
 * - The tab on screen is also <html data-tab="…">: Karte has no header and no list end, so the map fills the
 *   room between the filter line and the tab bar and the page never scrolls under it (views.css).
 * - Kalender (S10, PLAN §5.5): Search, Wo and Was apply, Wann does not – a Wann set on Liste is ignored
 *   there, not combined, and still set back on Liste (calShows). `shown`: the shows the tab on screen draws.
 * - Karte (S10): a pin opens the venue sheet with that venue's rows (VenueSheet.svelte), a row there the
 *   show sheet on top of it; «Auf der Karte zeigen» in a show sheet opens Karte on that venue (showOnMap).
 * - Mein Plan is a tab of its own (S8, src/components/plan/PlanTab.svelte). */
import { flushSync } from "svelte";
import { agenda } from "./agenda.svelte.js";
import { ui, VIEWS } from "./filters.svelte.js";
import { showSheet } from "./showsheet.svelte.js";
import { nav } from "./history.js";
import { quietScroll } from "../lib/scroll.js";

export { VIEWS };
// Leaflet 1.9.4 from unpkg: pinned by hash, so a tampered CDN copy never runs (and never gets cached).
export const LEAFLET = "https://unpkg.com/leaflet@1.9.4/dist/leaflet";
export const LEAFLET_SRI = {
  js: "sha256-20nQCchB9co0qIjJZRGuk2/Z9VM+kNiyxNV1lvTlZBo=",
  css: "sha256-p4NxAoJBhIIN+hmNHrzRCf9tD/miZyoHS5obTRR9BMY=",
};

const reducedMotion = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
export const hasPosition = (s) => Boolean(s) && typeof s.lat === "number" && typeof s.lon === "number";

function createViews() {
  // Kalender: the upcoming shows under every filter but Wann (agenda.matchesFilters leaves Wann out).
  const calShows = $derived(agenda.shows.filter((s) => !s._past && agenda.matchesFilters(s)));
  const shown = $derived(ui.view === "calendar" ? calShows : agenda.visible);

  // The venue sheet: { title, city, canton, items } of the pin that was tapped; the pin gets the focus back
  // (asked when the sheet opens and again when it closes: a plan made meanwhile redraws the pins).
  let venue = $state.raw(null);
  let venueOpen = $state(false);
  let venuePin = () => null;
  // «Auf der Karte zeigen»: the spot the map centres on ({ lat, lon }); MapView takes it once it has drawn.
  let mapFocus = $state.raw(null);

  // The tab bar (and the offline map's «Zur Liste»): switch, or back to the top.
  function setTab(next) {
    if (!VIEWS.includes(next)) return;
    if (next !== "map") mapFocus = null; // a spot asked for while the map could not draw goes stale
    if (next === ui.view) {
      quietScroll(1000);
      window.scrollTo({ top: 0, behavior: reducedMotion() ? "auto" : "smooth" });
      return;
    }
    // A tab tapped with Wo / Wann open: the panel goes (its entry with it), as with any tap outside it.
    if (ui.openPanel) ui.setPanel(null);
    ui.applyFilter(() => ui.setView(next));
  }

  // «Auf der Karte zeigen»: the show sheet closes, then Karte opens centred on the show's venue – once the
  // sheet's own Back entry is gone, so the tab is written into the entry under it. (On Karte already – a
  // #<short> link opened over it – the map just moves there.)
  function showOnMap(s) {
    if (!hasPosition(s)) return;
    showSheet.close();
    flushSync(); // the sheet's close runs now: its history.back() is on its way before whenSettled asks
    nav.whenSettled(() => {
      if (ui.view !== "map") {
        setTab("map");
        window.scrollTo({ top: 0 });
      }
      mapFocus = { lat: s.lat, lon: s.lon };
    });
  }

  let started = false;
  function start() {
    if (started) return;
    started = true;
    // The tab on screen on <html>: the full-height Karte (views.css) and nothing else hangs on it.
    $effect.root(() => {
      $effect(() => {
        document.documentElement.dataset.tab = ui.view;
      });
    });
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
    /** Kalender's shows: every filter but Wann, upcoming only (a running festival stays). */
    get calShows() {
      return calShows;
    },
    /** The shows the tab on screen draws (Kalender: calShows; Liste and Karte: agenda.visible). */
    get shown() {
      return shown;
    },
    get venue() {
      return venue;
    },
    get venueOpen() {
      return venueOpen;
    },
    /** The pin the venue sheet belongs to, as it is on the map now (null when it is not). */
    get venueOpener() {
      return venuePin();
    },
    /** A map pin: its venue (or the venues of one house) with their shows. `pin()`: that pin's element now,
     * where the focus goes back to. */
    openVenue(v, pin = () => null) {
      if (!v || !v.items.length) return;
      venuePin = pin;
      venue = v;
      venueOpen = true;
    },
    closeVenue() {
      venueOpen = false;
    },
    /** The spot «Auf der Karte zeigen» asked for (null when none); MapView clears it once it is there. */
    get mapFocus() {
      return mapFocus;
    },
    clearMapFocus() {
      mapFocus = null;
    },
    setTab,
    showOnMap,
    start,
  };
}

export const views = createViews();
