<script>
  /* The calm filter line (PLAN §3.1 A/B, story S9): one sticky line «🔍 Suche · Wann ▾ · Wo ▾ · Was ▾»
   * under the header. Not on Mein Plan (it has no filters).
   * - «Suche» turns the line into a full-width field with «Abbrechen» (the tab bar steps aside while the
   *   keyboard is up, tabbar.css). The search applies as you type; Enter closes the field and the keyboard
   *   with the focus back on «Suche»; «Abbrechen» (and Escape) goes back to the search the field opened
   *   with. A set search shows as «ska» with ✕.
   * - Wann · Wo · Was each open their sheet (WhenSheet / WhereSheet / WhatSheet.svelte). A set control turns
   *   gold and shows a short value that ellipsizes («Wochenende», never «Dieses Wochenende»); its name says
   *   both («Wann: Wochenende»), ▾ is not spoken (A10). Was is set from the first visit on – the default Art
   *   is Konzert + Festival (owner, 2026-12-01) – and says so: «Konzert · Festival». While a filter is set, «Suche» is just the
   *   magnifier, so all three controls fit on a 360 px phone. «Suche» gives way first: where the line has
   *   no room for its word or the search term (fit(), measured), only the magnifier stays (.tight).
   * - The bar's height is the scroll offset of the sticky day strips (--bar-h): measured, so a line that
   *   wraps at 200 % text still keeps them clear of it. */
  import { flushSync, onMount } from "svelte";
  import { agenda } from "../../stores/agenda.svelte.js";
  import { ui } from "../../stores/filters.svelte.js";
  import { ID } from "../../lib/dom.js";
  import { t } from "../../i18n/i18n.svelte.js";

  // The set search keeps its term only with this much room (filters.css .fl-pair min-width): «rocks…».
  const PAIR_MIN_REM = 7.5;

  const f = agenda.filters;
  let form = $state();
  let input = $state();
  let controls = $state();
  let searching = $state(false);
  let tight = $state(false); // «Suche» shows only its magnifier: no room for its word or the term
  let pairMin = $state(0); // px: the set search's least width, its term in full up to PAIR_MIN
  let before = ""; // the search the field opened with: «Abbrechen» goes back to it
  let searchTimer = 0;
  let closeTimer = 0;

  const q = $derived(f.q.trim());

  function applySearch(value, after) {
    clearTimeout(searchTimer);
    if (value === f.q) return;
    ui.applyFilter(() => (f.q = value), after);
  }
  // Typing: debounced 120 ms so the list does not re-filter on every key.
  function onInput(e) {
    const value = e.currentTarget.value;
    clearTimeout(searchTimer);
    searchTimer = setTimeout(() => applySearch(value), 120);
  }
  function openSearch() {
    clearTimeout(closeTimer);
    before = f.q;
    searching = true;
    flushSync();
    // In the tap's own task, so the phone brings up its keyboard.
    input.focus({ preventScroll: true });
    const end = input.value.length;
    try {
      input.setSelectionRange(end, end);
    } catch {
      /* type=search without a selection API */
    }
  }
  function closeSearch(focusButton) {
    clearTimeout(closeTimer);
    if (!searching) return;
    searching = false;
    flushSync();
    if (focusButton) document.getElementById(ID.searchOpen)?.focus({ preventScroll: true });
  }
  // Enter: the field closes and the focus goes back to «Suche» – off the field, so the phone keyboard goes
  // down – and the search is in. A new search draws «Suche» anew (the term, or none) once it is applied:
  // the focus goes to the new one then, unless it went on meanwhile.
  function onSubmit(e) {
    e.preventDefault();
    if (!searching || !input) return;
    const value = input.value;
    closeSearch(true);
    applySearch(value, () => {
      const active = document.activeElement;
      if (!active || active === document.body)
        document.getElementById(ID.searchOpen)?.focus({ preventScroll: true });
    });
  }
  function cancelSearch() {
    clearTimeout(searchTimer);
    if (input) input.value = before;
    if (f.q !== before) ui.applyFilter(() => (f.q = before));
    closeSearch(true);
  }
  function onKeydown(e) {
    if (e.key !== "Escape") return;
    e.preventDefault();
    cancelSearch();
  }
  // The focus left the field (a tap on a row, Tab): the search stays and the line comes back – a moment
  // later, so a tap on «Abbrechen» that took the focus first still lands on it.
  function onFocusOut(e) {
    const box = e.currentTarget;
    if (e.relatedTarget && box.contains(e.relatedTarget)) return;
    clearTimeout(closeTimer);
    closeTimer = setTimeout(() => {
      if (!searching || box.contains(document.activeElement)) return;
      if (input) applySearch(input.value);
      closeSearch(false);
    }, 200);
  }
  // ✕: the search goes; «Suche» is drawn anew, and the focus goes there once it is in.
  function clearSearch() {
    ui.applyFilter(
      () => (f.q = ""),
      () => document.getElementById(ID.searchOpen)?.focus({ preventScroll: true }),
    );
  }

  // Does «Suche» – its word, or the search term – fit next to Wann · Wo · Was? The others count with their
  // own width when unset and their least width when set (they shrink, A10); «Suche» with its word, or the
  // set search with PAIR_MIN. Measured from what does not depend on the answer, so it never flips back.
  function fit() {
    if (!controls || controls.offsetParent === null) return; // hidden: the search is open, or Mein Plan
    const toggles = [ID.toggleWhen, ID.toggleWhere, ID.toggleWhat].map((id) => document.getElementById(id));
    if (toggles.some((el) => !el)) return;
    const px = (v) => parseFloat(v) || 0;
    const style = getComputedStyle(toggles[0]);
    const others = toggles.reduce(
      (sum, el) => sum + (el.classList.contains("on") ? px(getComputedStyle(el).minWidth) : el.offsetWidth),
      0,
    );
    let search = 0;
    if (q) {
      // The term in full, or PAIR_MIN when it is longer (it ellipsizes): the ✕, the magnifier, the
      // padding (4 px on the right, filters.css) and the term.
      const val = controls.querySelector(".fl-pair .fl-val");
      const icon = controls.querySelector(".fl-pair .fl-icon");
      const clear = controls.querySelector(".fl-clear");
      if (!val || !icon || !clear) return;
      const full =
        val.scrollWidth +
        icon.getBoundingClientRect().width +
        clear.offsetWidth +
        px(style.paddingLeft) +
        px(style.borderLeftWidth) +
        px(style.columnGap) +
        4;
      search = Math.min(full, PAIR_MIN_REM * px(getComputedStyle(document.documentElement).fontSize));
      pairMin = Math.ceil(search);
    } else {
      const word = controls.querySelector(".fl-word");
      const icon = controls.querySelector(".fl-search .fl-icon");
      if (!word || !icon || agenda.filtered) return void (tight = false);
      search =
        icon.getBoundingClientRect().width +
        px(style.columnGap) +
        word.scrollWidth +
        px(style.paddingLeft) +
        px(style.paddingRight) +
        px(style.borderLeftWidth) +
        px(style.borderRightWidth);
    }
    tight = search + others + 3 * px(getComputedStyle(controls).columnGap) > controls.clientWidth + 0.5;
  }
  let fitRo = null;
  // Measure again whenever the line, a control or the word changes size (language, a value, the text
  // size) – and whenever the search or the filters swap the controls.
  function watchFit() {
    if (!fitRo || !controls) return;
    fitRo.disconnect();
    for (const el of [controls, ...controls.querySelectorAll(".fl-btn, .fl-word, .fl-val")])
      fitRo.observe(el);
    fit();
  }
  $effect(() => {
    void [controls, q, agenda.filtered, f.wann, f.wo, f.art.join(), f.stil, ui.onPlan, searching];
    watchFit();
  });

  onMount(() => {
    const root = document.documentElement;
    // Measured in the next frame, not inside the observer's callback: a switch of .tight resizes «Suche»
    // and the line, which this observer watches itself – WebKit reports that as «ResizeObserver loop
    // completed with undelivered notifications», a page error (a language switch where the new words no
    // longer fit). fit() never flips back, so the next frame's notification changes nothing.
    let fitFrame = 0;
    fitRo =
      "ResizeObserver" in window
        ? new ResizeObserver(() => {
            cancelAnimationFrame(fitFrame);
            fitFrame = requestAnimationFrame(fit);
          })
        : null;
    watchFit();
    // The bar's real height for the sticky day strips (a wrapped line at large text is taller).
    const ro =
      "ResizeObserver" in window
        ? new ResizeObserver(() => {
            if (form && !form.hidden) root.style.setProperty("--bar-h", `${form.offsetHeight}px`);
          })
        : null;
    ro?.observe(form);
    // Shadow and tricolor edge only once the bar is actually stuck.
    const sentinel = document.getElementById("stuck-sentinel");
    const io =
      "IntersectionObserver" in window && sentinel
        ? new IntersectionObserver(([entry]) => form.classList.toggle("stuck", !entry.isIntersecting))
        : null;
    if (io) io.observe(sentinel);
    return () => {
      ro?.disconnect();
      io?.disconnect();
      fitRo?.disconnect();
      cancelAnimationFrame(fitFrame);
    };
  });
</script>

{#snippet caret()}<span class="fl-caret" aria-hidden="true">▾</span>{/snippet}

<form class="filters" id="filters" role="search" hidden={ui.onPlan} onsubmit={onSubmit} bind:this={form}>
  <div class="toolbar" class:searching>
    <div class="search" hidden={!searching} onfocusout={onFocusOut}>
      <label class="sr" for="q">{t("search.label")}</label>
      <svg class="search-icon" viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
        <path
          fill="currentColor"
          d="M10 2a8 8 0 1 0 4.9 14.3l5.4 5.4 1.4-1.4-5.4-5.4A8 8 0 0 0 10 2zm0 2a6 6 0 1 1 0 12 6 6 0 0 1 0-12z"
        />
      </svg>
      <input
        id="q"
        type="search"
        enterkeyhint="search"
        placeholder={t("search.placeholder")}
        autocomplete="off"
        value={f.q}
        oninput={onInput}
        onkeydown={onKeydown}
        bind:this={input}
      />
      <button type="button" class="search-cancel" onclick={cancelSearch}>{t("search.cancel")}</button>
    </div>
    <div class="fl-controls" hidden={searching} bind:this={controls}>
      {#if q}
        <span class="fl-pair" class:tight style:--pair-min={pairMin ? `${pairMin}px` : null}>
          <button
            type="button"
            id="search-open"
            class="fl-btn fl-search on"
            aria-label={ui.names.search}
            onclick={openSearch}
            ><svg class="fl-icon" viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"
              ><path
                fill="currentColor"
                d="M10 2a8 8 0 1 0 4.9 14.3l5.4 5.4 1.4-1.4-5.4-5.4A8 8 0 0 0 10 2zm0 2a6 6 0 1 1 0 12 6 6 0 0 1 0-12z"
              /></svg
            ><span class="fl-val">{t("q.quoted", { q })}</span></button
          ><button type="button" class="fl-clear" aria-label={t("search.clear")} onclick={clearSearch}
            ><span aria-hidden="true">✕</span></button
          >
        </span>
      {:else}
        <button
          type="button"
          id="search-open"
          class="fl-btn fl-search"
          class:compact={agenda.filtered}
          class:tight={tight && !agenda.filtered}
          aria-label={t("filter.search")}
          onclick={openSearch}
          ><svg class="fl-icon" viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"
            ><path
              fill="currentColor"
              d="M10 2a8 8 0 1 0 4.9 14.3l5.4 5.4 1.4-1.4-5.4-5.4A8 8 0 0 0 10 2zm0 2a6 6 0 1 1 0 12 6 6 0 0 1 0-12z"
            /></svg
          ><span class="fl-word">{t("filter.search")}</span></button
        >
      {/if}
      <button
        type="button"
        id="toggle-when"
        class="fl-btn"
        class:on={Boolean(f.wann)}
        aria-haspopup="dialog"
        aria-expanded={ui.sheet === "when"}
        aria-label={ui.names.when}
        onclick={() => ui.openSheet("when")}
        ><span class="fl-val">{ui.wann.short || t("filter.when")}</span>{@render caret()}</button
      >
      <button
        type="button"
        id="toggle-where"
        class="fl-btn"
        class:on={Boolean(f.wo)}
        aria-haspopup="dialog"
        aria-expanded={ui.sheet === "where"}
        aria-label={ui.names.where}
        onclick={() => ui.openSheet("where")}
        ><span class="fl-val">{ui.wo || t("filter.where")}</span>{@render caret()}</button
      >
      <button
        type="button"
        id="toggle-what"
        class="fl-btn"
        class:on={Boolean(f.art.length || f.stil)}
        aria-haspopup="dialog"
        aria-expanded={ui.sheet === "what"}
        aria-label={ui.names.what}
        onclick={() => ui.openSheet("what")}
        ><span class="fl-val">{ui.was || t("filter.what")}</span>{@render caret()}</button
      >
    </div>
  </div>
</form>
