<script>
  /* The Mein-Plan tab (PLAN §3.1 G, §5.1, story S8): the upcoming planned shows as cards, in date order.
   * - The heading «Mein Plan» and where the plan lives: «2 Shows · nur in diesem Browser», or «… nur in
   *   dieser App» in the installed app (A4).
   * - A card: the countdown («In 5 Tagen · Sa 5. Dez. · 22:30»; Heute, Morgen, Läuft), the title – a
   *   button that opens the same show sheet as the list, so «Teilen» is 2 taps away (A4) –, venue and town
   *   with the crest, [Tickets ↗ | Infos ↗] [In meinen Kalender] and «Entfernen», which shows the undo
   *   toast (UndoToast.svelte).
   * - Sold out (#98): the show sheet's red «Ausverkauft» plate above the buttons (owner call in #138); the
   *   Tickets (or Infos) button stays (waiting lists, resale) but is not green.
   * - Empty: «Noch nichts geplant.» and how; the installed app adds that browser plans stay in the browser
   *   (A4). In iOS Safari a note says the installed app keeps its own plan.
   * Countdowns and the heading are read in normal case (the visible caps are hidden, a copy speaks). */
  import { tick } from "svelte";
  import { plan } from "../../stores/plan.svelte.js";
  import { showSheet } from "../../stores/showsheet.svelte.js";
  import { toast } from "../../stores/toast.svelte.js";
  import { agenda } from "../../stores/agenda.svelte.js";
  import { install } from "../../stores/install.svelte.js";
  import { safeUrl } from "../../lib/index.js";
  import { isSoldOut } from "../../lib/show.js";
  import { countdown } from "../../lib/plan.js";
  import { weekdayDate, rangeDate } from "../../lib/dates.js";
  import { calendarHref, addToCalendar } from "../../lib/actions.js";
  import { ID, byId, planCardOf } from "../../lib/dom.js";
  import { t } from "../../i18n/i18n.svelte.js";

  const shows = $derived(plan.upcoming);
  const app = $derived(install.kind === "standalone");
  const iosSafari = $derived(install.kind === "ios-safari");
  // «Mein Plan»: the last word in gold.
  const title = $derived.by(() => {
    const words = t("tab.plan").split(" ");
    return { head: words.slice(0, -1).join(" "), tail: words.at(-1) };
  });

  function countdownWord(s) {
    const c = countdown(s, agenda.today);
    if (c.kind === "now") return t("plan.now");
    if (c.kind === "today") return t("plan.today");
    if (c.kind === "tomorrow") return t("plan.tomorrow");
    return t("plan.inDays", { n: c.n });
  }
  const whenLine = (s) =>
    [countdownWord(s), s._end ? rangeDate(s._day, s._end) : weekdayDate(s._day), s._end ? "" : s.time]
      .filter(Boolean)
      .join(" · ");

  function onCalendar(s) {
    const word = addToCalendar(s);
    if (word) toast.show(word);
  }
  // «Entfernen»: the card goes, the focus moves on to the next card (or the one before, or the heading).
  async function remove(s) {
    const i = shows.findIndex((x) => x.id === s.id);
    const next = shows[i + 1] || shows[i - 1];
    plan.remove(s);
    await tick();
    const card = next && planCardOf(next.id);
    const target = (card && card.querySelector(".card-open")) || byId(ID.planTitle);
    if (target) target.focus({ preventScroll: false });
  }
</script>

<section class="plan-tab" aria-labelledby="plan-title">
  <h2 class="plan-title" id="plan-title" tabindex="-1">
    <span aria-hidden="true">{title.head} <span class="gold">{title.tail}</span></span><span class="sr"
      >{t("tab.plan")}</span
    >
  </h2>
  {#if shows.length}
    <p class="plan-count">{t(app ? "plan.countApp" : "plan.countBrowser", { n: shows.length })}</p>
    <ul class="plan-cards" role="list">
      {#each shows as s (s.id)}
        {@const tickets = safeUrl(s.tickets)}
        {@const main = tickets || safeUrl(s.url)}
        {@const soldOut = isSoldOut(s)}
        {@const calHref = calendarHref(s)}
        <li class="plan-card" data-id={s.id}>
          <p class="card-when">
            <span aria-hidden="true">{whenLine(s)}</span><span class="sr">{whenLine(s)}</span>
          </p>
          <h3 class="card-title">
            <button
              type="button"
              class="card-open"
              aria-haspopup="dialog"
              onclick={(e) => showSheet.openShow(s, e.currentTarget)}>{s.title}</button
            >
          </h3>
          <p class="card-venue">
            {s.venue}, {s.city}
            <img class="crest" src="img/cantons/{s.canton}.svg" alt="" width="13" height="16" />
          </p>
          {#if soldOut}
            <!-- The sheet's plate (.show-sold-out): the caps are hidden from screen readers, a copy speaks. -->
            <p class="show-sold-out card-sold-out">
              <span aria-hidden="true">{t("row.soldOut")}</span><span class="sr">{t("row.soldOut")}</span>
            </p>
          {/if}
          <div class="card-buttons">
            {#if main}
              <a
                class="show-btn go{soldOut ? ' sold-out' : ''}"
                href={main}
                target="_blank"
                rel="noopener"
                data-act={tickets ? "tickets" : "info"}
                >{t(tickets ? "sheet.tickets" : "sheet.infos")}<span aria-hidden="true">&nbsp;↗</span><span
                  class="sr">{t("row.external")} – {s.title}</span
                ></a
              >
            {/if}
            {#if calHref}
              <a class="show-btn" href={calHref} target="_blank" rel="noopener" data-act="cal"
                >{t("sheet.calendar")}<span class="sr">{t("row.external")} – {s.title}</span></a
              >
            {:else}
              <button type="button" class="show-btn" data-act="cal" onclick={() => onCalendar(s)}
                >{t("sheet.calendar")}<span class="sr"> – {s.title}</span></button
              >
            {/if}
          </div>
          <p class="card-remove-row">
            <button type="button" class="card-remove" data-act="remove" onclick={() => remove(s)}
              >{t("plan.remove")}<span class="sr"> – {s.title}</span></button
            >
          </p>
        </li>
      {/each}
    </ul>
    {#if iosSafari}<p class="plan-note">{t("plan.safari")}</p>{/if}
  {:else}
    <div class="plan-empty">
      <svg viewBox="0 0 24 24" aria-hidden="true"
        ><path
          fill="none"
          stroke="currentColor"
          stroke-width="2"
          stroke-linecap="round"
          stroke-linejoin="round"
          d="M4 22V4a1 1 0 0 1 .4-.8A6 6 0 0 1 8 2c3 0 5 2 8 2a6 6 0 0 0 3.6-1.2A1 1 0 0 1 21 3.6V15a1 1 0 0 1-.4.8A6 6 0 0 1 17 17c-3 0-5-2-8-2a6 6 0 0 0-5 2"
        /></svg
      >
      <p class="big">{t("plan.empty")}</p>
      <p>{t("plan.emptyText")}</p>
      {#if app}<p>{t("plan.emptyApp")}</p>{/if}
    </div>
  {/if}
</section>
