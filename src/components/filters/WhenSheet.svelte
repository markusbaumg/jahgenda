<script>
  /* The Wann sheet (PLAN §3.1 C, §5.4, story S9) on the one sheet (Sheet.svelte): one tap chooses and
   * closes. Alle kommenden Shows · Heute · Dieses Wochenende · Nächste 30 Tage (A11) – each with its dates
   * and a muted count under the other filters; 0 is dimmed, never hidden – then the months that have
   * upcoming shows (chips that scroll sideways) and «Bestimmter Tag? Im Kalender wählen ›», which switches
   * to the Kalender tab. The pick is pressed (aria-pressed) and carries ✓. */
  import { flushSync } from "svelte";
  import Sheet from "../sheet/Sheet.svelte";
  import { agenda } from "../../stores/agenda.svelte.js";
  import { ui } from "../../stores/filters.svelte.js";
  import { views } from "../../stores/views.svelte.js";
  import { nav } from "../../stores/history.js";
  import { wannRange } from "../../lib/state-hash.js";
  import { weekdayDate, rangeDate, sameDay, shortMonthFmt } from "../../lib/dates.js";
  import { ID } from "../../lib/dom.js";
  import { t } from "../../i18n/i18n.svelte.js";

  const f = agenda.filters;
  const open = $derived(ui.sheet === "when");

  const count = (wann) => agenda.countWith({ wann });
  const span = (wann) => {
    const r = wannRange(wann, agenda.today);
    return !r ? "" : sameDay(r[0], r[1]) ? weekdayDate(r[0]) : rangeDate(r[0], r[1]);
  };
  // The rows: the choice, its words, its dates.
  const rows = $derived.by(() => {
    if (!open) return [];
    const end = wannRange("30", agenda.today)[1];
    return [
      { wann: "", label: t("wann.all"), dates: "" },
      { wann: "today", label: t("wann.today"), dates: span("today") },
      { wann: "weekend", label: t("wann.weekend"), dates: span("weekend") },
      { wann: "30", label: t("wann.30"), dates: t("wann.until", { date: weekdayDate(end) }) },
    ].map((r) => ({ ...r, n: count(r.wann) }));
  });
  // The months with upcoming shows: «Dez», the year spoken («Dez 2026»).
  const months = $derived.by(() => {
    if (!open) return [];
    return agenda.months.map((m) => {
      const d = new Date(Number(m.slice(0, 4)), Number(m.slice(5)) - 1, 1);
      return { wann: m, label: shortMonthFmt.format(d).replace(".", ""), year: d.getFullYear(), n: count(m) };
    });
  });

  // One tap: the filter changes, the sheet closes and the focus goes back to «Wann».
  function choose(wann) {
    ui.closeSheet();
    if (wann !== f.wann) ui.pick("wann", wann);
  }
  // «Bestimmter Tag?»: the Kalender tab – once the sheet's own Back entry is gone, so the tab is written
  // into the entry under it. flushSync: the sheet closes now and takes its entry back (Sheet.svelte hide →
  // nav.popOverlay); otherwise the tab would be written into the sheet's entry, the entry under it would
  // keep «Liste», and a later Back from any sheet on Kalender would land on Liste.
  function toCalendar() {
    ui.closeSheet();
    flushSync();
    nav.whenSettled(() => views.setTab("calendar"));
  }
</script>

<Sheet
  {open}
  title={t("wann.title")}
  name="when"
  onclose={() => ui.closeSheet()}
  opener={() => document.getElementById(ID.toggleWhen)}
>
  <ul class="opts" role="list">
    {#each rows as r (r.wann)}
      <li>
        <button
          type="button"
          class="opt"
          class:none={!r.n}
          data-wann={r.wann}
          aria-pressed={f.wann === r.wann}
          onclick={() => choose(r.wann)}
          ><span class="opt-label"
            >{r.label}{#if r.dates}<span class="opt-dates">{` · ${r.dates}`}</span>{/if}</span
          ><span class="opt-n"
            ><span class="sr">{", "}</span>{r.n}<span class="sr">{t("n.showsUnit", { n: r.n })}</span></span
          ><span class="opt-check" aria-hidden="true">{f.wann === r.wann ? "✓" : ""}</span></button
        >
      </li>
    {/each}
  </ul>
  {#if months.length}
    <div class="opt-months">
      <span class="opt-months-label" id="wann-months">{t("wann.month")}</span>
      <div class="month-chips" role="group" aria-labelledby="wann-months">
        {#each months as m (m.wann)}
          <button
            type="button"
            class="chip"
            class:none={!m.n}
            data-wann={m.wann}
            aria-pressed={f.wann === m.wann}
            onclick={() => choose(m.wann)}>{m.label}<span class="sr">{` ${m.year}`}</span></button
          >
        {/each}
      </div>
    </div>
  {/if}
  <button type="button" class="opt-link" data-wann-calendar onclick={toCalendar}
    ><span>{t("wann.calendar")}</span><span class="go" aria-hidden="true">›</span></button
  >
</Sheet>
