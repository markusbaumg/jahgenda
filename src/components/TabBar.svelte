<script>
  /* The tab bar (PLAN §5.5, story S7): Liste · Karte · Kalender · Mein Plan, fixed at the bottom inside the
   * safe area – always on screen, so the map and every other tab always have a way out; on a desktop it sits
   * at the foot of the centred column. The active tab carries aria-current="page". A tab is written into
   * the hash with replaceState (views.setTab → ui.setView): it never adds a Back entry, the installed iPhone
   * app has no Back button. Tapping the active tab again scrolls to the top. While the search field has
   * the focus on a touch screen (the keyboard is up) the bar steps aside (tabbar.css).
   *
   * In the DOM it comes right after the header, before the filter bar: a keyboard reaches the tabs in a few
   * steps instead of behind every row of the list (it is drawn at the bottom). Until S8, Mein Plan shows
   * the marked list (src/stores/marks.svelte.js). */
  import { views } from "../stores/views.svelte.js";
  import { t } from "../i18n/i18n.svelte.js";

  const TABS = ["list", "map", "calendar", "plan"];
</script>

<nav class="tabbar" id="tabbar" aria-label={t("tabs.label")}>
  <ul role="list">
    {#each TABS as tab (tab)}
      <li>
        <button
          type="button"
          data-tab={tab}
          aria-current={views.tab === tab ? "page" : undefined}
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
          <span class="tab-label">{t(`tab.${tab}`)}</span>
        </button>
      </li>
    {/each}
  </ul>
</nav>
