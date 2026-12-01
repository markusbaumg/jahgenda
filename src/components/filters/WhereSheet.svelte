<script>
  /* The Wo sheet (PLAN §3.1 D, §5.3, story S9) on the one sheet (Sheet.svelte): one tap chooses and closes.
   * Ganze Schweiz plus the 7 regions, always all 7 (a region without a show under the other filters is
   * dimmed, never hidden), each with a muted count and one muted line of 2–4 of its towns, computed from
   * the upcoming shows (A9) – the towns show where the borders run (Freiburg i. Br. is Basel, Konstanz is
   * Ostschweiz), so there is no border note. */
  import Sheet from "../sheet/Sheet.svelte";
  import { agenda } from "../../stores/agenda.svelte.js";
  import { ui } from "../../stores/filters.svelte.js";
  import { REGIONS, regionLabel, townLines } from "../../lib/regions.js";
  import { ID } from "../../lib/dom.js";
  import { t } from "../../i18n/i18n.svelte.js";

  const f = agenda.filters;
  const open = $derived(ui.sheet === "where");

  const rows = $derived.by(() => {
    if (!open) return [];
    const towns = townLines(agenda.shows);
    return [
      { wo: "", label: regionLabel(""), towns: "", n: agenda.countWith({ wo: "" }) },
      ...REGIONS.map(({ slug }) => ({
        wo: slug,
        label: regionLabel(slug),
        towns: towns[slug],
        n: agenda.countWith({ wo: slug }),
      })),
    ];
  });

  function choose(wo) {
    ui.closeSheet();
    if (wo !== f.wo) ui.pick("wo", wo);
  }
</script>

<Sheet
  {open}
  title={t("wo.title")}
  name="where"
  onclose={() => ui.closeSheet()}
  opener={() => document.getElementById(ID.toggleWhere)}
>
  <ul class="opts" role="list">
    {#each rows as r (r.wo)}
      <li>
        <button
          type="button"
          class="opt"
          class:none={!r.n}
          data-wo={r.wo}
          aria-pressed={f.wo === r.wo}
          onclick={() => choose(r.wo)}
          ><span class="opt-label"
            >{r.label}{#if r.towns}<span class="sr">{", "}</span><span class="opt-towns">{r.towns}</span
              >{/if}</span
          ><span class="opt-n"
            ><span class="sr">{", "}</span>{r.n}<span class="sr">{t("n.showsUnit", { n: r.n })}</span></span
          ><span class="opt-check" aria-hidden="true">{f.wo === r.wo ? "✓" : ""}</span></button
        >
      </li>
    {/each}
  </ul>
</Sheet>
