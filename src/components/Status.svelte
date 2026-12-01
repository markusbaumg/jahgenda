<script>
  /* #status: the loading skeleton (day strips with skeleton rows), the error state with its retry, and the
   * empty states of the list, the calendar and the map (what the tab on screen draws, views.shown: Kalender
   * ignores Wann) – Mein Plan has its own (PlanTab.svelte). Copy and
   * markup as in index.html / app.js. The filter-aware empty state («Kein Dub im Tessin» with the fixes) is
   * filters/EmptyState.svelte. */
  import { agenda } from "../stores/agenda.svelte.js";
  import { views } from "../stores/views.svelte.js";
  import EmptyState from "./filters/EmptyState.svelte";
  import { t } from "../i18n/i18n.svelte.js";

  let { onretry } = $props();
  const offline = $derived(agenda.loadState === "error" && navigator.onLine === false);

  // The only recovery must be on screen: on a 320 px phone and in landscape the card (header + bar +
  // results row above it) ends below the fold, or under the tab bar – the page scrolls just far enough to
  // show the button above the bar. The card's top stays clear of the sticky filter line when both fit; at
  // large text, where they do not, the button wins (the heading scrolls under the line).
  function revealRetry() {
    const btn = document.getElementById("retry");
    const status = document.getElementById("status");
    const tabbar = document.getElementById("tabbar");
    if (!btn || !status) return;
    const floor = tabbar && tabbar.offsetHeight ? tabbar.getBoundingClientRect().top : innerHeight;
    const below = btn.getBoundingClientRect().bottom + 16 - floor;
    if (below <= 0) return;
    window.scrollTo({ top: window.scrollY + below });
  }
  $effect(() => {
    if (agenda.loadState !== "error") return;
    revealRetry();
    // The display face may still be loading: once it is in, the heading is a few px taller.
    document.fonts.ready.then(revealRetry);
    const t = setTimeout(revealRetry, 300);
    return () => clearTimeout(t);
  });
</script>

<div
  id="status"
  class="status{agenda.loadState === 'loading' ? ' loading' : ''}"
  role="status"
  hidden={agenda.loadState === "ready" && (views.shown.length > 0 || views.current === "plan")}
>
  {#if agenda.loadState === "loading"}
    <p class="sr">{t("status.loading")}</p>
    <div class="shows skeleton" aria-hidden="true">
      {#each { length: 6 } as _}
        <section class="day">
          <span class="sk sk-strip"></span>
          <div class="sk-row"><span class="sk sk-bar"></span><span class="sk sk-bar short"></span></div>
        </section>
      {/each}
    </div>
  {:else if agenda.loadState === "error"}
    <!-- «Kein Empfang» only when the browser is really offline; a server or data error while online
         gets a title that matches, and both get a retry that needs no reload. -->
    <p class="state-icon">
      <svg viewBox="0 0 24 24" aria-hidden="true"
        ><path
          fill="currentColor"
          d="M2 7h20v14H2V7zm2 2v10h16V9H4zm3 2h2v6H7v-6zm4 0h2v6h-2v-6zm4 0h2v6h-2v-6zM12 3l5 3h-10l5-3z"
        /></svg
      >
    </p>
    <p class="big">{t(offline ? "status.offline" : "status.error")}</p>
    <p>{t(offline ? "status.offlineText" : "status.errorText")}</p>
    <button type="button" class="primary" id="retry" title={t("status.retryTitle")} onclick={onretry}
      >{t("status.retry")}</button
    >
  {:else if !views.shown.length && views.current !== "plan"}
    {#if !agenda.hasUpcoming}
      <p class="state-icon">
        <svg viewBox="0 0 24 24" aria-hidden="true"
          ><path fill="currentColor" d="M7 2h2v2h6V2h2v2h3v18H4V4h3V2zM6 8v12h12V8H6zm2 2h3v3H8v-3z" /></svg
        >
      </p>
      <p class="big">{t("status.noShows")}</p>
      <p>{t("status.noShowsText")}</p>
    {:else}
      <EmptyState />
    {/if}
  {/if}
</div>
