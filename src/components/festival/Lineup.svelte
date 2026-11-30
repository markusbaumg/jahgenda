<script>
  /* A festival's line-up in the show sheet (festival-spec.md §3.1, story S8): by day when the show has
   * `days` («Fr 16.» · its acts … «Tag offen» · the acts without a day), else the flat list, and «Line-up
   * folgt» while there are no acts yet. A definition list: the day is the term, its acts the description. */
  import { lineupDays } from "../../lib/festival.js";
  import { dow } from "../../lib/dates.js";
  import { t, i18n } from "../../i18n/i18n.svelte.js";

  let { show: s } = $props();

  const byDay = $derived(lineupDays(s));
  const dayName = (d) => `${dow(d)} ${d.getDate()}${i18n.locale === "de" ? "." : ""}`;
</script>

{#if !s.acts.length}
  <p class="lineup-soon">{t("lineup.soon")}</p>
{:else if byDay.days.length}
  <dl class="lineup-days">
    {#each byDay.days as d (d.key)}
      <dt>{dayName(d.day)}</dt>
      <dd>{d.acts.join(" · ")}</dd>
    {/each}
    {#if byDay.rest.length}
      <dt>{t("lineup.open")}</dt>
      <dd>{byDay.rest.join(" · ")}</dd>
    {/if}
  </dl>
{:else}
  <p class="show-acts">{s.acts.join(" · ")}</p>
{/if}
