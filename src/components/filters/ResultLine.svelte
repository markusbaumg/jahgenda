<script>
  /* The result line under the filter line (PLAN §3.1 B, story S9): «3 Shows · Fr 4.–So 6. Dez. · Bern &
   * Solothurn · Konzert · Festival · Zurücksetzen», only while a filter is set and something is found (the
   * empty state has its own reset). The default Art counts as set (owner, 2026-12-01): the first visit
   * reads «86 Shows · Konzert · Festival», so what is left out is named. «Zurücksetzen» goes back to those
   * defaults and puts the focus on «Wann»; at the defaults it would change nothing, so it is not there.
   * Plus the one always-present, visually hidden status (#results-live, role=status, A10): «2 Shows ·
   * Dieses Wochenende · Bern & Solothurn» after each change, «81 Shows, Filter zurückgesetzt» after a reset. */
  import { agenda } from "../../stores/agenda.svelte.js";
  import { ui, nShows } from "../../stores/filters.svelte.js";
  import { t } from "../../i18n/i18n.svelte.js";

  const n = $derived(agenda.visible.length);
  const shown = $derived(agenda.loadState === "ready" && agenda.filtered && n > 0 && !ui.onPlan);
</script>

{#if shown}
  <p class="result-line" id="results" tabindex="-1">
    <strong>{nShows(n)}</strong>{#each ui.resultParts as part, i (i)}<span class="sep" aria-hidden="true"
        >{" · "}</span
      ><span>{part}</span>{/each}{#if !ui.atDefaults}<span class="sep" aria-hidden="true">{" · "}</span
      ><button type="button" class="linkish reset" data-reset onclick={() => ui.resetFilters()}
        >{t("results.reset")}</button
      >{/if}
  </p>
{/if}
<p class="sr" id="results-live" role="status" aria-live="polite">{ui.statusText}</p>
