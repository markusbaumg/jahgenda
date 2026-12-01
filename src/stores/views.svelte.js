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
 *   That show keeps its pin while Karte is on screen, also when the filters leave it out (a Kalender row
 *   under a Liste Wann, a Mein Plan card under any filter): the link never opens a map without its pin.
 * - A sheet that leads to another tab – «Auf der Karte zeigen», the Wann sheet's «Bestimmter Tag?» – is a
 *   step (stepTo, nav.step in src/stores/history.js): Back, or «‹ Zurück» on that tab (StepBack.svelte, the
 *   installed app's only way back), comes back to where the visitor was – the tab under the sheet, the
 *   same row at the same height, the sheet open again –; the next Back closes the sheet. A tab tap on the
 *   way is the visitor's own move: the «‹ Zurück» goes (Back still undoes the step).
 * - Mein Plan is a tab of its own (S8, src/components/plan/PlanTab.svelte). */
import { flushSync, tick, untrack } from "svelte";
import { agenda } from "./agenda.svelte.js";
import { ui, VIEWS } from "./filters.svelte.js";
import { showSheet } from "./showsheet.svelte.js";
import { nav } from "./history.js";
import { quietScroll } from "../lib/scroll.js";
import { ID, CLASS, byId, rowOf } from "../lib/dom.js";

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

  // «Auf der Karte zeigen»: { show } – a new object per ask; MapView centres on the show's venue once per
  // object. It holds while Karte is on screen (start() lets it go on another tab).
  let mapFocus = $state.raw(null);
  // The asked-for show when the filters leave it out: Karte draws its pin all the same.
  const mapExtra = $derived.by(() => {
    const s = ui.view === "map" && mapFocus ? mapFocus.show : null;
    return s && !agenda.visible.some((x) => x.id === s.id) ? s : null;
  });
  const shown = $derived(
    ui.view === "calendar" ? calShows : mapExtra ? [...agenda.visible, mapExtra] : agenda.visible,
  );

  // The venue sheet: { title, city, canton, items } of the pin that was tapped; the pin gets the focus back
  // (asked when the sheet opens and again when it closes: a plan made meanwhile redraws the pins).
  let venue = $state.raw(null);
  let venueOpen = $state(false);
  let venuePin = () => null;

  // The tab bar (and the offline map's «Zur Liste»): switch, or back to the top.
  function setTab(next) {
    if (!VIEWS.includes(next)) return;
    if (next === ui.view) {
      quietScroll(1000);
      window.scrollTo({ top: 0, behavior: reducedMotion() ? "auto" : "smooth" });
      return;
    }
    ui.applyFilter(() => ui.setView(next));
  }

  // --- Steps: a sheet that leads to another tab ---------------------------------------------------------
  // The step the entry on screen came from, { sheet: "show" | "when", tab } (null when none): «‹ Zurück».
  let step = $state.raw(null);
  const readStep = () => {
    const sheet = nav.stepSheet;
    step = sheet ? { sheet, tab: ui.view } : null;
  };

  // Where the visitor is on the tab on screen: a row – the show's own, else the first one below the filter
  // line – and its distance from the top of the window. The tab is drawn anew when it comes back, its months
  // off screen at an estimated height (content-visibility), so a scroll offset alone would land elsewhere.
  // Measured in the layout (offsetTop), not on screen: the rows of a list drawn anew slide in (.enter).
  const pageTop = (el) => {
    let y = 0;
    for (let e = el; e; e = e.offsetParent) y += e.offsetTop;
    return y;
  };
  function placeOnScreen(id) {
    const bar = byId(ID.filters);
    const under = bar ? bar.getBoundingClientRect().bottom : 0;
    const rows = `#${ID.views} .${CLASS.show}[data-id] .${CLASS.row}, .${CLASS.planCard}[data-id] .${CLASS.cardOpen}`;
    const row =
      (id && rowOf(id)) ||
      [...document.querySelectorAll(rows)].find(
        (e) => e.getClientRects().length > 0 && e.getBoundingClientRect().bottom > under,
      );
    const host = row && row.closest("[data-id]");
    return host ? { id: host.dataset.id, top: Math.round(pageTop(row) - window.scrollY) } : null;
  }
  // The row (or card) of show `id` on the tab on screen, laid out or not yet: a month drawn anew is laid out
  // only once the browser has seen it near the screen (content-visibility; WebKit: not before the next
  // frame). Only the tab on screen renders its rows.
  const rowIn = (id) => {
    const key = `[data-id="${CSS.escape(id)}"]`;
    return document.querySelector(
      `#${ID.views} .${CLASS.show}${key} .${CLASS.row}, .${CLASS.planCard}${key} .${CLASS.cardOpen}`,
    );
  };
  // Back to the row's place – and again for a few frames while the sheet that comes back covers the page:
  // the months that come near the screen are laid out only then and may still change size above it, and
  // WebKit has no scroll anchoring. Once the sheet is gone the page is the visitor's to scroll.
  function backToPlace(place, frames = 8) {
    const row = place && rowIn(place.id);
    if (!row) return;
    if (row.getClientRects().length > 0) {
      const y = Math.max(0, Math.round(pageTop(row) - place.top));
      if (Math.abs(window.scrollY - y) >= 1) window.scrollTo(0, y);
    }
    if (frames > 0)
      requestAnimationFrame(() => {
        if (document.querySelector("dialog[open]")) backToPlace(place, frames - 1);
      });
  }

  // A sheet that leads to tab `next`, called once the sheet is closed (its Back entry on its way out): a step
  // – Back comes back here, to this row, with the sheet `reopen` names open again. The new tab comes at once
  // and from its top, as Back switches back: no cross-fade (its swap, and the scroll check after it, would
  // still be on their way when a quick Back lands), and the focus goes to «‹ Zurück» (the row is gone).
  // `then` runs on the new tab.
  function stepTo(next, reopen, then = () => {}) {
    if (ui.view === next) return nav.whenSettled(then);
    nav.step({ ...reopen, place: placeOnScreen(reopen.id) }, next, () => {
      ui.setView(next);
      step = { sheet: reopen.sheet, tab: next };
      window.scrollTo({ top: 0 });
      then();
      tick().then(() => byId(ID.stepBack)?.focus({ preventScroll: true }));
    });
  }
  // Back onto the entry a step left: the tab is on screen again (the history store switched it) – the rows
  // where they were, then the sheet.
  nav.on("reopen", (r) => {
    if (!r || typeof r !== "object") return;
    backToPlace(r.place);
    if (r.sheet === "show") {
      const s = agenda.findShow(r.id);
      if (s) showSheet.openShow(s, rowIn(s.id));
    } else if (r.sheet === "when") ui.openSheet("when");
  });
  // Every Back, and our own history.back() after a sheet closed on a step's tab: is this entry a step's?
  nav.on("settle", readStep);
  nav.on("ownBack", readStep);

  // «Auf der Karte zeigen»: the show sheet closes, then Karte opens centred on the show's venue – a step, so
  // Back comes back to the show. (On Karte already – a #<short> link opened over it – the map just moves.)
  function showOnMap(s) {
    if (!hasPosition(s)) return;
    showSheet.close();
    flushSync(); // the sheet's close runs now: its history.back() is on its way before the step waits for it
    stepTo("map", { sheet: "show", id: s.id }, () => (mapFocus = { show: s }));
  }

  let started = false;
  function start() {
    if (started) return;
    started = true;
    // The tab on screen on <html>: the full-height Karte (views.css) and nothing else hangs on it.
    $effect.root(() => {
      $effect(() => {
        document.documentElement.dataset.tab = ui.view;
        // Another tab (however it came: the tab bar, a hash, Back): «Auf der Karte zeigen» is done, and the
        // step's «‹ Zurück» goes. Only the tab is read here – the ask itself lands before the tab switch it
        // starts has run.
        const tab = ui.view;
        if (tab !== "map") mapFocus = null;
        untrack(() => {
          if (step && step.tab !== tab) step = null;
        });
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
    /** The shows the tab on screen draws (Kalender: calShows; Liste: agenda.visible; Karte: agenda.visible
     * and the show «Auf der Karte zeigen» asked for). */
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
    /** «Auf der Karte zeigen»: { show } while Karte is on screen after it (null when none). */
    get mapFocus() {
      return mapFocus;
    },
    /** The tab on screen came from a sheet: { sheet: "show" | "when", tab } – «‹ Zurück» (null when not). */
    get step() {
      return step;
    },
    /** «‹ Zurück»: what Back does. */
    stepBack() {
      nav.stepBack();
    },
    /** True while Back lands on the entry a step left: a tab that comes back keeps what it showed (the
     * calendar its month and day). */
    get returning() {
      return nav.returning;
    },
    setTab,
    stepTo,
    showOnMap,
    start,
  };
}

export const views = createViews();
