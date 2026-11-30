<script>
  /* Day groups (PLAN §3.1 A, story S8): one <section class="day"> per date – a sticky day strip, then the
   * day's rows as a list (A13). The strip is an h3: «FR 4. DEZ.» with a red weekday on Fr–So, HEUTE /
   * MORGEN while the data is fresh, and «DIESES WOCHENENDE» on the right for the coming weekend; it is
   * read in full, «Freitag, 4. Dezember – Dieses Wochenende» (the visible caps are hidden from screen
   * readers, a visually hidden copy speaks: Chromium puts text-transform into the tree). A festival
   * (§3.7) is a group and a card of its own with its range («FR 4.–SO 6. DEZ.», LÄUFT while it runs),
   * never grouped with the day's shows. Used by the list, the calendar's day and the map's list. */
  import Row from "./Row.svelte";
  import { agenda } from "../stores/agenda.svelte.js";
  import { addDays, sameDay, weekendRange, dow, dayDate, dayFull, rangeDate } from "../lib/dates.js";
  import { t } from "../i18n/i18n.svelte.js";

  let { items, indexOf = () => 0 } = $props();

  const today = $derived(agenda.today);
  const tomorrow = $derived(addDays(today, 1));
  const weekend = $derived(weekendRange(today));
  const fresh = $derived(agenda.isFresh());

  const groups = $derived.by(() => {
    const days = new Map();
    for (const s of items) {
      const key = s._end ? `${s.date}/${s.id}` : s.date;
      if (!days.has(key)) days.set(key, []);
      days.get(key).push(s);
    }
    const [wkStart, wkEnd] = weekend;
    return [...days.entries()].map(([key, rows]) => {
      const s0 = rows[0];
      const d = s0._day;
      const end = s0._end || d;
      const isToday = !s0._end && sameDay(d, today);
      const isTomorrow = !s0._end && sameDay(d, tomorrow);
      const inWeekend = d <= wkEnd && end >= wkStart;
      const cls = ["day"];
      if (s0._past) cls.push("past");
      if (inWeekend) cls.push("weekend");
      if (isToday) cls.push("today");
      if (s0._end) cls.push("festival");
      const g = { key, rows, s0, d, cls: cls.join(" "), weekend: inWeekend, pill: "", live: false };
      if (s0._end) {
        g.live = s0._now;
        g.pill = s0._now ? t("festival.running") : "";
        g.spoken = t("festival.label", {
          now: s0._now ? t("festival.labelNow") : "",
          from: dayFull(d),
          to: dayFull(end),
        });
      } else {
        g.pill = fresh && (isToday || isTomorrow) ? t(isToday ? "day.today" : "day.tomorrow") : "";
        g.we = [0, 5, 6].includes(d.getDay());
        g.spoken = g.pill
          ? t("day.label", { pill: t(isToday ? "day.todayFull" : "day.tomorrowFull"), date: dayFull(d) })
          : dayFull(d);
      }
      if (inWeekend) g.spoken += ` – ${t("day.weekend")}`;
      return g;
    });
  });
</script>

{#each groups as g (g.key)}
  <section class={g.cls} data-date={g.s0.date}>
    <h3 class="day-strip">
      <span class="strip-day" aria-hidden="true"
        >{#if g.pill}<span class="now{g.live ? ' live' : ''}">{g.pill}</span>{/if}{#if g.s0._end}{rangeDate(
            g.d,
            g.s0._end,
          )}{:else}<span class="dow{g.we ? ' we' : ''}">{dow(g.d)}</span> {dayDate(g.d)}{/if}</span
      >{#if g.weekend}<span class="strip-weekend" aria-hidden="true">{t("day.weekend")}</span>{/if}<span
        class="sr">{g.spoken}</span
      >
    </h3>
    <ul class="day-shows" role="list">
      {#each g.rows as s (s.id)}
        <Row show={s} index={indexOf(s)} />
      {/each}
    </ul>
  </section>
{/each}
