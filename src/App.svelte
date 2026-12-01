<script>
  /* The page, the shell of an installed phone app (PLAN S7): skip links, the tricolor stripes, the header
   * («App» and «ⓘ Info»), the tab bar (Liste · Karte · Kalender · Mein Plan – drawn at the bottom, early in
   * the DOM for the keyboard), the agenda (filter bar, list / calendar / map / Mein Plan, status), the list
   * end and the sheets (Wann / Wo / Was, show, Info, install). Ids and copy of the e2e contract are those of src/lib/dom.js. */
  import Header from "./components/Header.svelte";
  import ShowList from "./components/ShowList.svelte";
  import Status from "./components/Status.svelte";
  import ListEnd from "./components/ListEnd.svelte";
  import TabBar from "./components/TabBar.svelte";
  import InfoSheet from "./components/info/InfoSheet.svelte";
  import { agenda } from "./stores/agenda.svelte.js";
  // S9: the calm filter line «Suche · Wann · Wo · Was», its three sheets, the result line (with the hidden
  // status) and the URL / history glue.
  import FilterBar from "./components/filters/FilterBar.svelte";
  import ResultLine from "./components/filters/ResultLine.svelte";
  import WhenSheet from "./components/filters/WhenSheet.svelte";
  import WhereSheet from "./components/filters/WhereSheet.svelte";
  import WhatSheet from "./components/filters/WhatSheet.svelte";
  import UrlState from "./components/filters/UrlState.svelte";
  // M2: the stale-link note and the show links #<short> (S8: they open the show sheet).
  import LinkNote from "./components/list/LinkNote.svelte";
  import { initReveal } from "./stores/reveal.svelte.js";
  // S8: the show sheet, its toasts and Mein Plan (the tab, the undo toast).
  import ShowSheet from "./components/sheet/ShowSheet.svelte";
  import Toast from "./components/Toast.svelte";
  import PlanTab from "./components/plan/PlanTab.svelte";
  import UndoToast from "./components/mine/UndoToast.svelte";
  import { plan } from "./stores/plan.svelte.js";
  // M7: the service worker and the «Neue Version» toast; S1: the install sheet («App» in the header).
  import UpdateToast from "./components/pwa/UpdateToast.svelte";
  import InstallSheet from "./components/pwa/InstallSheet.svelte";
  import { pwa } from "./stores/pwa.svelte.js";
  import { install } from "./stores/install.svelte.js";

  // M4: the calendar and the map; S7: the tabs (src/stores/views.svelte.js); S10: a map pin's venue sheet.
  import Calendar from "./components/views/Calendar.svelte";
  import MapView from "./components/views/MapView.svelte";
  import StepBack from "./components/views/StepBack.svelte";
  import VenueSheet from "./components/sheet/VenueSheet.svelte";
  import { views } from "./stores/views.svelte.js";
  // M6: the Back button and scroll restoration, live regions.
  import { tick } from "svelte";
  import { quietScroll } from "./lib/scroll.js";
  import { nav } from "./stores/history.js";
  import { live } from "./stores/live.svelte.js";
  import { parseHash } from "./lib/hash.js";
  // Story #48: every visible string goes through t() (src/i18n), DE · FR · EN.
  import { t } from "./i18n/i18n.svelte.js";

  nav.start(); // before the data: the saved scroll offset is read off the entry the browser restored
  agenda.load();
  // Show links (#<short>) open the show sheet. Old #m= list links are stripped by UrlState.svelte.
  initReveal();
  views.start();
  install.start();
  pwa.start();

  // Kalender draws its own set (Wann does not apply there, S10): views.shown is what the tab on screen draws.
  const hasRows = $derived(agenda.loadState === "ready" && views.shown.length > 0);
  // Mein Plan has no filters: its cards show whatever the filters say (S8).
  const onPlan = $derived(views.current === "plan");

  // After the first render: back to the rows the visitor was looking at (reload, tab restore, Back from
  // log.html) – unless a show or list link takes over.
  let restored = false;
  $effect(() => {
    if (restored || agenda.loadState !== "ready") return;
    restored = true;
    tick().then(() => {
      const { id, mine } = parseHash(location.hash);
      // A filter state (#q=…&wann=…) is no show link: the offset is restored under it.
      if (nav.restoreScroll({ id: id.includes("=") ? "" : id, mine })) quietScroll(1500);
    });
  });

  // HEUTE / MORGEN, the coming weekend and «vorbei» depend on the clock: when the tab comes back on
  // another day, the list is rendered again. The installed app is rarely reloaded: when it comes back more
  // than an hour after the last good load, the shows are fetched again – quietly, the rows stay until the
  // new data is in (plan S2).
  function onVisibility() {
    if (document.visibilityState !== "visible") return;
    agenda.refreshDay();
    agenda.reloadIfOld();
  }
</script>

<svelte:document onvisibilitychange={onVisibility} />

<!-- Keyboard: jump straight to the agenda or past it to the list end. -->
<a class="skip" href="#views">{t("skip.agenda")}</a>
<a class="skip" href="#foot">{t("skip.footer")}</a>
<div class="stripe" aria-hidden="true"><span></span><span></span><span></span></div>

<Header />

<UrlState />

<TabBar />

<main class="wrap">
  <div id="stuck-sentinel" aria-hidden="true"></div>
  <FilterBar />
  <ResultLine />
  <LinkNote />
  <!-- Feedback words («Kopiert» …) for screen readers. -->
  <p class="sr" id="feedback" role="status" aria-live="polite">{live.feedback}</p>
  <div
    id="views"
    tabindex="-1"
    hidden={agenda.loadState === "error" || (agenda.loadState === "ready" && !hasRows && !onPlan)}
  >
    <!-- «‹ Zurück» on a tab a sheet led to («Auf der Karte zeigen», «Bestimmter Tag?»). -->
    <StepBack />
    <!-- Only the active view keeps its rows: the calendar's rows reuse the row ids, and #id links must find
         the list row. -->
    <div id="list" hidden={views.current !== "list"}>
      {#if hasRows && views.current === "list"}
        <!-- Stale or offline data: one muted line above the first month (src/lib/stamp.js, A15). -->
        {#if agenda.stamp.note}<p class="stamp-note" id="stamp-note">{agenda.stamp.note}</p>{/if}
        <ShowList shows={agenda.visible} />
      {/if}
    </div>
    <Calendar shows={views.calShows} active={hasRows && views.current === "calendar"} />
    <MapView shows={views.shown} marks={plan.marks} active={hasRows && views.current === "map"} />
    <div id="plan" hidden={!onPlan}>
      {#if agenda.loadState === "ready" && onPlan}<PlanTab />{/if}
    </div>
  </div>
  <UndoToast />
  <Toast />
  <Status onretry={() => agenda.load()} />
</main>

<ListEnd />

<div class="stripe bottom docked" aria-hidden="true"><span></span><span></span><span></span></div>

<UpdateToast />
<WhenSheet />
<WhereSheet />
<WhatSheet />
<ShowSheet />
<InfoSheet />
<InstallSheet />
<VenueSheet />
