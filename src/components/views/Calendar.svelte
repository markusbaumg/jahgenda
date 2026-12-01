<script>
  /* Kalender (PLAN §3.1 H, §5.5, story S10): a date picker that filters the rows below it.
   * - A Mo–So grid of 44 px cells per month: one gold dot on a day with shows, Sa / So in red, a ring on
   *   today, past days (and the neighbouring months' days) muted and not focusable. A day with no show can
   *   still be picked; it says so. The weekday heads have two letters in every language («Mo Tu We»,
   *   «lu ma me»): three («Mon», «lun») run into each other on a 375 px phone at 200 % text (A18).
   * - The months sit side by side in a horizontal scroll-snap track: the swipe is the browser's own (native
   *   momentum on the iPhone, a trackpad swipe on a desktop), no gesture code. ‹ › and the ←/→ keys change
   *   the month too. Only the month on screen can be reached: the others are inert. The title is a polite
   *   live region: a screen reader hears the new month, however it changed.
   * - It opens on the month of the next show it lists (a running festival: this month), never on an empty
   *   one; the months run from this one to the last month with a show.
   * - `shows`: Search, Wo and Was apply, Wann does not (views.calShows) – a Wann set on Liste is ignored
   *   here and still set back on Liste. The picked day is the calendar's own: it never reaches Liste.
   * - Below the grid: the stale / offline line (A15), the scope – «Sa 12. Dez. · 5 Shows · ✕ Ganzer Monat»
   *   for a picked day, else the month – and its rows (DayGroup, the list's anatomy). «✕ Ganzer Monat» hands
   *   the focus back to the day it unpicks (it removes itself). An empty month says so and offers the next
   *   show: «Keine Shows im Januar – nächste: Fr 12. Feb. ›». */
  import DayGroup from "../DayGroup.svelte";
  import { tick, untrack } from "svelte";
  import { agenda } from "../../stores/agenda.svelte.js";
  import { views } from "../../stores/views.svelte.js";
  import { nShows } from "../../stores/filters.svelte.js";
  import { daysOf } from "../../lib/festival.js";
  import {
    monthFmt,
    monthNameFmt,
    monthStart,
    dow,
    dayFull,
    weekdayDate,
    todayStart,
  } from "../../lib/dates.js";
  import { pad2, parseDay } from "../../lib/text.js";
  import { quietScroll } from "../../lib/scroll.js";
  import { ID } from "../../lib/dom.js";
  import { t } from "../../i18n/i18n.svelte.js";

  let {
    shows, // the upcoming shows under Search, Wo and Was (views.calShows)
    active = false, // the calendar is the tab on screen (otherwise it renders nothing)
  } = $props();

  let track = $state();
  let title = $state();
  let below = $state(); // the rows under the grid
  let idx = $state(0); // the month on screen: an index into `months`
  let picked = $state(""); // the picked day (YYYY-MM-DD), "" = the whole month

  const dayKey = (d) => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
  // Mo … So in the page's language, two letters (2024-01-01 was a Monday): «Mo Di», «Mo Tu», «lu ma».
  const weekdays = $derived(Array.from({ length: 7 }, (_, i) => dow(new Date(2024, 0, 1 + i)).slice(0, 2)));
  const today = $derived(agenda.today || todayStart());
  const todayKey = $derived(dayKey(today));

  // This month to the last month an upcoming show touches (of all shows, so the track stays put while
  // the filters change; a month without a match says so).
  const months = $derived.by(() => {
    const first = monthStart(today);
    let last = first;
    for (const s of agenda.shows) {
      if (s._past) continue;
      const end = monthStart(s._end || s._day);
      if (end > last) last = end;
    }
    const out = [];
    for (let m = first; m <= last; m = new Date(m.getFullYear(), m.getMonth() + 1, 1)) out.push(m);
    return out;
  });
  const month = $derived(months[Math.min(idx, months.length - 1)] || monthStart(today));
  const nextMonthStart = (m) => new Date(m.getFullYear(), m.getMonth() + 1, 1);

  // Every day a show is on (a festival on each of its days, a running one only from today).
  const byDay = $derived.by(() => {
    const map = new Map();
    for (const s of shows)
      for (const d of daysOf(s)) {
        if (d < today) continue;
        const key = dayKey(d);
        if (!map.has(key)) map.set(key, []);
        map.get(key).push(s);
      }
    return map;
  });

  // A month's 42 cells (six weeks from the Monday on or before the 1st): every month has the same height.
  function cellsOf(m) {
    const start = new Date(m.getFullYear(), m.getMonth(), 1 - ((m.getDay() + 6) % 7));
    const out = [];
    for (let i = 0; i < 42; i++) {
      const d = new Date(start.getFullYear(), start.getMonth(), start.getDate() + i);
      const key = dayKey(d);
      const other = d.getMonth() !== m.getMonth();
      const n = other ? 0 : (byDay.get(key) || []).length;
      out.push({
        key,
        num: d.getDate(),
        other,
        past: !other && d < today,
        today: key === todayKey,
        weekend: d.getDay() === 0 || d.getDay() === 6,
        n,
        label: n ? `${dayFull(d)}, ${nShows(n)}` : dayFull(d),
      });
    }
    return out;
  }
  const grids = $derived(months.map((m) => ({ key: dayKey(m), first: m, cells: cellsOf(m) })));

  // The rows below the grid: the picked day's, else the month's (a festival in each month it touches).
  const monthShows = $derived(
    shows.filter((s) => s._day < nextMonthStart(month) && (s._end || s._day) >= month),
  );
  const rows = $derived(picked ? byDay.get(picked) || [] : monthShows);
  // An empty month points to the next show after it.
  const next = $derived(monthShows.length ? null : shows.find((s) => s._day >= nextMonthStart(month)));

  // The month of the next show listed, else this one.
  function startIndex() {
    const first = shows.find((s) => (s._end || s._day) >= today);
    if (!first) return 0;
    const m = monthStart(first._day < today ? today : first._day);
    const i = months.findIndex((x) => x.getTime() === m.getTime());
    return i < 0 ? 0 : i;
  }

  // --- The track: the month on screen follows the swipe; ‹ ›, the keys and the start steer it. ----------
  const reduce = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
  let steering = -1; // the month a scroll of ours is heading for: the scroll events on the way are ours
  let steerTimer = 0;
  function steer(i, smooth) {
    if (!track || !track.clientWidth) return;
    const left = i * track.clientWidth;
    if (Math.abs(track.scrollLeft - left) < 1) return;
    steering = i;
    clearTimeout(steerTimer);
    steerTimer = setTimeout(follow, 800); // a scroll that never arrives (a swipe took over) frees the track
    track.scrollTo({ left, behavior: smooth && !reduce() ? "smooth" : "auto" });
  }
  // The month the track shows is the month on screen (a swipe; another month: the picked day goes).
  function follow() {
    steering = -1;
    clearTimeout(steerTimer);
    const w = track && track.clientWidth;
    if (!w) return;
    const i = Math.max(0, Math.min(months.length - 1, Math.round(track.scrollLeft / w)));
    if (i !== idx) {
      idx = i;
      picked = "";
    }
  }
  function onscroll() {
    const w = track.clientWidth;
    if (!w) return;
    if (steering < 0) return follow();
    if (Math.abs(track.scrollLeft - steering * w) < 2) {
      steering = -1;
      clearTimeout(steerTimer);
    }
  }
  // The end of a scroll. WebKit can deliver the scrollend of an earlier scroll (a swipe just before) while
  // ours is on its way: following it would turn the month we steer to inert again and drop the focus the
  // keys moved there. Ours ends in onscroll above – or in the timer, if a swipe took over.
  function onscrollend() {
    if (steering >= 0 && Math.abs(track.scrollLeft - steering * track.clientWidth) >= 2) return;
    follow();
  }
  // Another month: the picked day goes; the focus moves along when it was in the grid (the old month turns
  // inert and would drop it) or on an arrow that is now disabled.
  async function go(i, { day = "" } = {}) {
    if (i < 0 || i >= months.length) return;
    const focusInGrid = track && track.contains(document.activeElement);
    idx = i;
    picked = day;
    steer(i, true);
    await tick();
    const a = document.activeElement;
    if (day) track.querySelector(`[data-day="${day}"]`)?.focus({ preventScroll: true });
    else if (focusInGrid)
      track.querySelector(".cal-month:not([inert]) button")?.focus({ preventScroll: true });
    else if (a && a.disabled) title?.focus({ preventScroll: true });
  }
  function onkeydown(e) {
    if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
    if (e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
    e.preventDefault();
    go(idx + (e.key === "ArrowLeft" ? -1 : 1));
  }
  async function pick(key) {
    picked = picked === key ? "" : key;
    if (!picked) return;
    await tick();
    bringUp();
  }
  // «✕ Ganzer Monat» goes with the picked day: the focus goes back to that day, never to <body>.
  async function wholeMonth() {
    const day = picked;
    picked = "";
    await tick();
    track?.querySelector(`[data-day="${day}"]`)?.focus({ preventScroll: true });
  }
  // On a phone the picked day's rows start below the fold: bring the first one up – no further than the
  // scope line under the filter line, so the grid stays on screen to pick the next day.
  function bringUp() {
    const scope = below && below.querySelector(".cal-scope");
    if (!scope) return;
    const first = below.querySelector(".show") || scope;
    const bar = document.getElementById(ID.tabbar);
    const fold = bar && bar.getClientRects().length ? bar.getBoundingClientRect().top : innerHeight;
    const lack = first.getBoundingClientRect().bottom - (fold - 8);
    if (lack <= 0) return;
    const line = document.getElementById(ID.filters);
    const room = scope.getBoundingClientRect().top - (line ? line.getBoundingClientRect().bottom : 0) - 8;
    const by = Math.min(lack, room);
    if (by <= 0) return;
    quietScroll(1500);
    window.scrollBy({ top: by, behavior: reduce() ? "auto" : "smooth" });
  }

  // Each time the tab comes on screen: the month of the next show, the whole month – unless Back brings the
  // visitor back to where a step left it («Auf der Karte zeigen» in a row's sheet): that month and day.
  let opened = false;
  $effect(() => {
    if (!active) {
      opened = false;
      return;
    }
    if (opened) return;
    opened = true;
    untrack(() => {
      if (views.returning) idx = Math.max(0, Math.min(idx, months.length - 1));
      else {
        idx = startIndex();
        picked = "";
      }
    });
    tick().then(() => steer(idx, false));
  });
</script>

<div id="calendar" class="calendar" hidden={!active}>
  {#if active}
    <!-- svelte-ignore a11y_no_static_element_interactions (←/→ change the month; ‹ › carry them as buttons too) -->
    <div class="cal-grid" {onkeydown}>
      <div class="cal-head rule-tri">
        <button
          type="button"
          class="cal-nav"
          data-cal="-1"
          aria-label={t("cal.prev")}
          disabled={idx <= 0}
          onclick={() => go(idx - 1)}><span aria-hidden="true">&lsaquo;</span></button
        >
        <h2 class="cal-title" tabindex="-1" aria-live="polite" aria-atomic="true" bind:this={title}>
          {monthFmt.format(month)}
        </h2>
        <button
          type="button"
          class="cal-nav"
          data-cal="1"
          aria-label={t("cal.next")}
          disabled={idx >= months.length - 1}
          onclick={() => go(idx + 1)}><span aria-hidden="true">&rsaquo;</span></button
        >
      </div>
      <div class="cal-dows" aria-hidden="true">
        {#each weekdays as w, i}<span class="cal-dow{i > 4 ? ' we' : ''}">{w}</span>{/each}
      </div>
      <div class="cal-track" bind:this={track} {onscroll} {onscrollend}>
        {#each grids as g, i (g.key)}
          <div
            class="cal-month"
            data-month={g.key.slice(0, 7)}
            role="group"
            aria-label={monthFmt.format(g.first)}
            inert={i !== idx}
          >
            {#each g.cells as c (c.key)}
              {#if c.other || c.past}
                <span class="cal-cell{c.other ? ' other' : ' past'}" aria-hidden="true"
                  ><span class="cal-num">{c.num}</span></span
                >
              {:else}
                <button
                  type="button"
                  class="cal-cell{c.weekend ? ' weekend' : ''}{c.today ? ' today' : ''}{c.n ? ' has' : ''}"
                  data-day={c.key}
                  aria-label={c.label}
                  aria-pressed={c.key === picked}
                  aria-current={c.today ? "date" : undefined}
                  onclick={() => pick(c.key)}
                  ><span class="cal-num">{c.num}</span>{#if c.n}<span class="cal-dot" aria-hidden="true"
                    ></span>{/if}</button
                >
              {/if}
            {/each}
          </div>
        {/each}
      </div>
    </div>

    <section class="cal-day" aria-labelledby="cal-scope" bind:this={below}>
      <!-- Stale or offline data: the same line as above Liste's first month (A15). -->
      {#if agenda.stamp.note}<p class="stamp-note">{agenda.stamp.note}</p>{/if}
      <p class="cal-scope">
        {#if picked}
          <span id="cal-scope">{weekdayDate(parseDay(picked))} · {nShows(rows.length)}</span>
          <span aria-hidden="true">·</span>
          <button type="button" class="linkish cal-whole" onclick={wholeMonth}
            ><span aria-hidden="true">✕&nbsp;</span>{t("cal.wholeMonth")}</button
          >
        {:else if monthShows.length}
          <span id="cal-scope">{monthNameFmt.format(month)} · {nShows(monthShows.length)}</span>
        {:else}
          <span id="cal-scope">{t("cal.emptyMonth", { month: monthNameFmt.format(month) })}</span
          >{#if next}{" – "}<button
              type="button"
              class="linkish cal-next-show"
              data-id={next.id}
              onclick={() =>
                go(
                  months.findIndex((m) => m.getTime() === monthStart(next._day).getTime()),
                  { day: dayKey(next._day) },
                )}
              >{t("cal.nextShow", { date: weekdayDate(next._day) })}<span aria-hidden="true">&nbsp;›</span
              ></button
            >{:else}.{/if}
        {/if}
      </p>
      {#if rows.length}
        <div class="shows"><DayGroup items={rows} /></div>
      {/if}
    </section>
  {/if}
</div>
