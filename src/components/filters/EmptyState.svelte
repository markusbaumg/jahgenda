<script>
  /* The empty state of a filtered view (PLAN §2.2, story S9, A12), inside #status: «Nichts gefunden für
   * «xyzzy» · Heute · Tessin», one button – «Filter zurücksetzen», or «Suche löschen» when only a search is
   * set – and «Nächste Show: …», the next show inside the active Wo, Was and search (only Wann is left
   * out), which opens its sheet. The reset puts the focus on «Wann» (A10), «Suche löschen» on «Suche». */
  import { agenda } from "../../stores/agenda.svelte.js";
  import { ui } from "../../stores/filters.svelte.js";
  import { showSheet } from "../../stores/showsheet.svelte.js";
  import { wannRange } from "../../lib/state-hash.js";
  import { dayShort } from "../../lib/dates.js";
  import { ID } from "../../lib/dom.js";
  import { t } from "../../i18n/i18n.svelte.js";

  const f = agenda.filters;
  const q = $derived(f.q.trim());
  const what = $derived(
    [q ? t("q.quoted", { q }) : "", ui.wann.spoken, ui.wo, ui.was].filter(Boolean).join(" · "),
  );
  // agenda.wann: the Wann in force ("" on Kalender, which ignores a Liste Wann).
  const onlySearch = $derived(Boolean(q) && !agenda.wann && !f.wo && !f.art && !f.stil);
  // The next show under every filter but Wann: from the start of the Wann range on, else the first one.
  const next = $derived.by(() => {
    const from = (wannRange(agenda.wann, agenda.today) || [agenda.today])[0];
    const match = agenda.shows.filter((s) => !s._past && agenda.matchesFilters(s));
    return match.find((s) => (s._end || s._day) >= from) || match[0] || null;
  });

  function reset() {
    // «Suche» is drawn anew once the search is gone: the focus goes there when the new line is in.
    if (onlySearch)
      ui.applyFilter(
        () => (f.q = ""),
        () => document.getElementById(ID.searchOpen)?.focus({ preventScroll: true }),
      );
    else ui.resetFilters();
  }
</script>

<!-- Sun over mountains in the brand line weight (logo 06 «Alpen & Sonne», design/logos.html). -->
<p class="state-icon">
  <svg
    viewBox="0 0 64 64"
    fill="none"
    stroke="currentColor"
    stroke-width="2.5"
    stroke-linecap="round"
    stroke-linejoin="round"
    aria-hidden="true"
    ><circle cx="42" cy="21" r="8" /><path
      d="M42 5v4M42 33v4M26 21h4M54 21h4M30.7 9.7l2.8 2.8M50.5 29.5l2.8 2.8M53.3 9.7l-2.8 2.8M30.7 32.3l2.8-2.8"
    /><path d="M4 56 22 28l10 16 8-10 20 22" /><path
      d="M19.5 32l2.5-2.5 2.5 2.5M37.5 37l2.5-2.5 2.5 2.5"
    /><path d="M4 56h56" /></svg
  >
</p>
<p class="big">{what ? t("empty.for", { what }) : t("empty.nothing")}</p>
<button type="button" class="primary" id="reset" onclick={reset}
  >{onlySearch ? t("empty.clearSearch") : t("empty.reset")}</button
>
{#if next}
  <p class="empty-next">
    {t("empty.next")}
    <button
      type="button"
      class="linkish"
      data-id={next.id}
      onclick={(e) => showSheet.openShow(next, e.currentTarget)}><strong>{next.title}</strong></button
    >, {t("empty.dayIn", { day: dayShort(next), city: next.city })}
  </p>
{/if}
