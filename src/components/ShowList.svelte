<script>
  /* The list view (PLAN §3.1 A, story S8): one section per month, keyed sortably, with the month as an h2
   * (A13) on the tricolour rule – not sticky; the day strips under it are. The month is read in normal case
   * («November 2026»): the visible caps are hidden from screen readers and a visually hidden copy speaks
   * (Chromium puts text-transform into the tree). A festival sits in its start month. */
  import DayGroup from "./DayGroup.svelte";
  import { monthStart, monthKeyPadded, monthNameFmt } from "../lib/dates.js";

  let { shows } = $props();

  const groups = $derived.by(() => {
    const map = new Map();
    for (const s of shows) {
      const key = monthKeyPadded(s._day);
      if (!map.has(key)) map.set(key, { key, first: monthStart(s._day), items: [] });
      map.get(key).items.push(s);
    }
    return [...map.values()].sort((a, b) => a.key.localeCompare(b.key));
  });
  // Motion (§4): the first ten rows enter one --stagger apart (CSS: .enter + --i).
  const position = $derived(new Map(shows.map((s, i) => [s.id, i])));
  const indexOf = (s) => position.get(s.id) ?? 0;
</script>

{#each groups as g (g.key)}
  <section class="month-group" style="--rows: {g.items.length}">
    <h2 class="month">
      <span aria-hidden="true"
        >{monthNameFmt.format(g.first)} <span class="year">{g.first.getFullYear()}</span></span
      ><span class="sr">{monthNameFmt.format(g.first)} {g.first.getFullYear()}</span>
    </h2>
    <div class="shows"><DayGroup items={g.items} {indexOf} /></div>
  </section>
{/each}
