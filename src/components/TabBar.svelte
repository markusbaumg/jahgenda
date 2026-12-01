<script>
  /* The tab bar (PLAN §5.5, story S7): Liste · Karte · Kalender · Mein Plan, fixed at the bottom inside the
   * safe area – always on screen, so the map and every other tab always have a way out; on a desktop it sits
   * at the foot of the centred column. The active tab carries aria-current="page". A tab is written into
   * the hash with replaceState (views.setTab → ui.setView): it never adds a Back entry, the installed iPhone
   * app has no Back button. Tapping the active tab again scrolls to the top. While the search field has
   * the focus on a touch screen (the keyboard is up) the bar steps aside (tabbar.css).
   *
   * In the DOM it comes right after the header, before the filter bar: a keyboard reaches the tabs in a few
   * steps instead of behind every row of the list (it is drawn at the bottom). Mein Plan carries a gold
   * badge with exactly the number of shows the tab lists (the upcoming planned ones), hidden at 0; it is
   * part of the tab's name («Mein Plan, 2 Shows»).
   *
   * --dock (tokens.css: --tabbar plus the home indicator) is what the page leaves free at the bottom and
   * what the toasts dock above. At large text a label wraps to two or three lines and the bar grows past
   * --tabbar (A18: 5 px at 200 % on an iPhone SE): the bar's real height is set on <html> then, as
   * FilterBar.svelte does with --bar-h, so the end of the page never hides behind it. */
  import { onMount } from "svelte";
  import { views } from "../stores/views.svelte.js";
  import { plan } from "../stores/plan.svelte.js";
  import { t } from "../i18n/i18n.svelte.js";

  const TABS = ["list", "map", "calendar", "plan"];

  let nav;
  onMount(() => {
    if (!("ResizeObserver" in window)) return;
    const root = document.documentElement;
    // Its height without the top border: the tabs plus the inset below them (0 while it steps aside).
    const ro = new ResizeObserver(() => {
      const h = nav.offsetHeight - nav.clientTop;
      if (h > 0) root.style.setProperty("--dock", `${h}px`);
    });
    ro.observe(nav, { box: "border-box" }); // the inset is padding: the border box sees it change
    return () => {
      ro.disconnect();
      root.style.removeProperty("--dock");
    };
  });
</script>

<nav class="tabbar" id="tabbar" aria-label={t("tabs.label")} bind:this={nav}>
  <ul role="list">
    {#each TABS as tab (tab)}
      <li>
        <button
          type="button"
          data-tab={tab}
          aria-current={views.tab === tab ? "page" : undefined}
          aria-label={tab === "plan" && plan.count
            ? `${t("tab.plan")}${t("tab.badge", { n: plan.count })}`
            : undefined}
          onclick={() => views.setTab(tab)}
        >
          <svg
            class="tab-icon"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="2"
            stroke-linecap="round"
            stroke-linejoin="round"
            aria-hidden="true"
          >
            {#if tab === "list"}
              <path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01" />
            {:else if tab === "map"}
              <path d="M20 10c0 5-8 12-8 12s-8-7-8-12a8 8 0 0 1 16 0z" />
              <circle cx="12" cy="10" r="3" />
            {:else if tab === "calendar"}
              <rect width="18" height="18" x="3" y="4" rx="2" />
              <path d="M8 2v4M16 2v4M3 10h18M8 14h.01M12 14h.01M16 14h.01M8 18h.01M12 18h.01M16 18h.01" />
            {:else}
              <path
                d="M4 22V4a1 1 0 0 1 .4-.8A6 6 0 0 1 8 2c3 0 5 2 8 2a6 6 0 0 0 3.6-1.2A1 1 0 0 1 21 3.6V15a1 1 0 0 1-.4.8A6 6 0 0 1 17 17c-3 0-5-2-8-2a6 6 0 0 0-5 2"
              />
            {/if}
          </svg>
          <!-- With a badge the tab's name says the count (aria-label above): «Mein Plan, 2 Shows» – a hidden
               copy inside the button would be read with a stray space before its comma. -->
          <span class="tab-label">{t(`tab.${tab}`)}</span>
          {#if tab === "plan" && plan.count}<span class="tab-badge" aria-hidden="true">{plan.count}</span
            >{/if}
        </button>
      </li>
    {/each}
  </ul>
</nav>
