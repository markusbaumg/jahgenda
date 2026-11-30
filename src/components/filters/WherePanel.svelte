<script>
  /* The Wo panel: the canton chips – a multi-select with counts, grouped Deutschschweiz · Romandie ·
   * Ticino · Grenznah, A–Z inside a group; cantons without an upcoming show are not listed. Choosing does
   * not close the panel. Ported from app.js (init's canton chips, updateWhere). */
  import { agenda } from "../../stores/agenda.svelte.js";
  import { ui } from "../../stores/filters.svelte.js";
  import { REGIONS, ABROAD, regionName, shortRegion, groupName } from "../../lib/regions.js";
  import { nShows } from "../../stores/filters.svelte.js";
  import { t } from "../../i18n/i18n.svelte.js";
  import ChipCount from "./ChipCount.svelte";

  const f = agenda.filters;

  const ready = $derived(agenda.loadState === "ready");
  const groups = $derived.by(() => {
    const upcoming = new Set(agenda.shows.filter((s) => !s._past).map((s) => s.canton));
    return REGIONS.map(([name, codes]) => [
      name,
      codes.filter((c) => upcoming.has(c)).sort((a, b) => shortRegion(a).localeCompare(shortRegion(b), "de")),
    ]).filter(([, codes]) => codes.length);
  });
  const count = (code) => agenda.countWith({ cantons: new Set(code ? [code] : []) });

  function pickCanton(code) {
    ui.applyFilter(() => (code ? ui.toggleCanton(code) : ui.clearCantons()));
  }
</script>

<div
  id="where-panel"
  class="panel where-panel"
  role="group"
  aria-label={t("where.word")}
  hidden={ui.openPanel !== "where"}
>
  <div class="panel-head">
    <strong>{t("where.word")}</strong>
    <button
      type="button"
      class="panel-close"
      data-close
      title={t("close")}
      aria-label={t("where.close")}
      onclick={() => ui.closePanel()}
    >
      &times;
    </button>
  </div>
  <div id="canton-chips" class="canton-chips" role="group" aria-label={t("where.cantons")}>
    {#if ready}
      {@const all = count("")}
      <button
        type="button"
        class="chip"
        class:is-empty={all === 0 && f.cantons.size > 0}
        data-canton=""
        aria-pressed={String(!f.cantons.size)}
        title={t("where.allCantonsTitle", { n: all })}
        onclick={() => pickCanton("")}>{t("chips.all")}</button
      >
      {#each groups as [name, codes] (name)}
        <div class="canton-group" role="group" aria-label={groupName(name)}>
          <span class="group-label">{groupName(name)}</span>
          {#each codes as c (c)}
            {@const n = count(c)}
            {@const on = f.cantons.has(c)}
            <button
              type="button"
              class="chip{ABROAD[c] ? ' abroad' : ''}"
              class:is-empty={n === 0 && !on}
              data-canton={c}
              aria-pressed={String(on)}
              title={t("where.cantonTitle", { name: regionName(c), count: nShows(n) })}
              onclick={() => pickCanton(c)}
              ><img src="img/cantons/{c}.svg" alt="" width="14" height="16" />{shortRegion(c)}<small
                ><ChipCount {n} /></small
              ></button
            >
          {/each}
        </div>
      {/each}
    {/if}
  </div>
</div>
