<script>
  /* The show sheet (PLAN §3.1 F, story S8) on the one sheet (Sheet.svelte): everything a show offers, with
   * words. A row (in the list, the calendar or a map pin's venue sheet), a Mein-Plan card's title and a
   * #<short> link open it (src/stores/showsheet.svelte.js).
   * - Labelled by the show's title, which takes the first focus; above it the date line «SA 5. DEZ. · 23:00
   *   · SOUNDSYSTEM» with HEUTE / MORGEN while the data is fresh (LÄUFT for a running festival).
   * - Venue and town with the crest, all acts (a festival: its line-up by day, Lineup.svelte), the styles.
   * - Tickets ↗ as the green main button (dark text, A13); «Infos ↗» when there are no tickets.
   *   «(öffnet externe Seite)» is spoken, ↗ is not.
   * - Sold out (#98): no green button at all. The red «Ausverkauft» plate takes the main button's place – a
   *   word, not a control –, the shop stays reachable as the first, muted link row «Ticketseite · Vielleicht
   *   mit Warteliste ↗» (waiting lists, resale), and the organiser's page is a link row even without tickets.
   * - «＋ In meinen Plan» ↔ «✓ In deinem Plan» (src/stores/plan.svelte.js) and «In meinen Kalender»: the
   *   .ics on an Apple device, Google Calendar elsewhere (src/lib/actions.js).
   * - «Infos beim Veranstalter ↗» only when it is not the Tickets address (A2), then the one «Teilen»
   *   (src/lib/share.js, §0.5): the share sheet, or the link copied – «Link kopiert» only when that worked,
   *   else the link shown to copy by hand.
   * - «Auf der Karte zeigen ›» (S10) for a show with a position: Karte opens centred on its venue
   *   (views.showOnMap) – not over the venue sheet, which a map pin opened: that venue is on screen already.
   * - The footnote, with «Stand 26. Nov. –» in front while the data is stale or offline (A15).
   * Toasts show inside the sheet (the page under it is inert). On close the focus goes back to what opened
   * it – the row or the card's title that was tapped (showSheet.opener: WebKit focuses none of them on a
   * tap) –, or – after a #<short> link – to the show's row on the tab on screen. */
  import Sheet from "./Sheet.svelte";
  import Toast from "../Toast.svelte";
  import Lineup from "../festival/Lineup.svelte";
  import { showSheet } from "../../stores/showsheet.svelte.js";
  import { plan } from "../../stores/plan.svelte.js";
  import { toast } from "../../stores/toast.svelte.js";
  import { agenda } from "../../stores/agenda.svelte.js";
  import { safeUrl } from "../../lib/index.js";
  import { isSoldOut, showType } from "../../lib/show.js";
  import { dayCount } from "../../lib/festival.js";
  import { addDays, sameDay, weekdayDate, rangeDate } from "../../lib/dates.js";
  import { calendarHref, addToCalendar } from "../../lib/actions.js";
  import { shareShow } from "../../lib/share.js";
  import { views, hasPosition } from "../../stores/views.svelte.js";
  import { rowOf } from "../../lib/dom.js";
  import { t } from "../../i18n/i18n.svelte.js";

  const s = $derived(showSheet.current);
  const url = $derived(s ? safeUrl(s.url) : "");
  const tickets = $derived(s ? safeUrl(s.tickets) : "");
  const soldOut = $derived(isSoldOut(s));
  const planned = $derived(Boolean(s && plan.has(s.id)));
  // The main button: Tickets, else the organiser's page (a sold-out show has its plate there instead).
  const main = $derived(
    tickets
      ? { href: tickets, label: t("sheet.tickets"), act: "tickets" }
      : url
        ? { href: url, label: t("sheet.infos"), act: "info" }
        : null,
  );
  // «Infos beim Veranstalter» next to Tickets (or, sold out, in place of the «Infos ↗» button), and only
  // when it leads somewhere else (A2).
  const organiser = $derived(Boolean(url && (tickets || soldOut) && url !== tickets));
  const calHref = $derived(s ? calendarHref(s) : "");
  // Over the venue sheet the venue is on the map already.
  const onMap = $derived(hasPosition(s) && !views.venueOpen);
  const genres = $derived(
    s ? s.genres.filter((g) => g !== "festival").map((g) => agenda.genreLabel[g] || g) : [],
  );

  // The date line: day (or range) · time · type tag, and the pill.
  const type = $derived(showType(s));
  const tag = $derived(
    type
      ? `${t(`typeTag.${type}`)}${type === "festival" && s._end ? ` · ${t("n.days", { n: dayCount(s) })}` : ""}`
      : "",
  );
  const when = $derived(
    s
      ? [s._end ? rangeDate(s._day, s._end) : weekdayDate(s._day), s._end ? "" : s.time]
          .filter(Boolean)
          .join(" · ")
      : "",
  );
  const pill = $derived.by(() => {
    if (!s) return "";
    if (s._now) return t("festival.running");
    if (s._end || !agenda.isFresh()) return "";
    if (sameDay(s._day, agenda.today)) return t("day.today");
    if (sameDay(s._day, addDays(agenda.today, 1))) return t("day.tomorrow");
    return "";
  });
  const kickerText = $derived([when, tag, s && s._past ? t("row.past") : ""].filter(Boolean).join(" · "));
  // Stale or offline data: the footnote names the date of the data (A15).
  const stand = $derived(
    agenda.stamp.stale || agenda.stamp.offline ? t("sheet.stand", { date: agenda.stamp.day }) : "",
  );

  function onCalendar() {
    const word = addToCalendar(s);
    if (word) toast.show(word);
  }
  async function onShare() {
    const r = await shareShow(s);
    if (r.result === "copied") toast.show(t("share.copied"));
    else if (r.result === "failed") toast.show(t("share.failed"), { link: r.url });
  }
</script>

{#snippet kicker()}
  {#if s}
    <p class="show-when">
      <span aria-hidden="true"
        >{#if pill}<span class="now{s._now ? ' live' : ''}">{pill}</span>{/if}{kickerText}</span
      ><span class="sr">{pill ? `${pill}, ` : ""}{kickerText}</span>
    </p>
  {/if}
{/snippet}

{#snippet overlay()}
  <Toast inSheet />
{/snippet}

<Sheet
  open={showSheet.isOpen}
  title={s ? s.title : ""}
  name="show"
  onclose={() => showSheet.close()}
  opener={() => showSheet.opener}
  fallbackFocus={() => (s ? rowOf(s.id) : null)}
  {kicker}
  {overlay}
>
  {#if s}
    <div class="show-detail" data-id={s.id}>
      <p class="show-venue">
        {s.venue}, {s.city}
        <img class="crest" src="img/cantons/{s.canton}.svg" alt="" width="13" height="16" />
      </p>
      {#if s._end}
        <Lineup show={s} />
      {:else if s.acts.length}
        <p class="show-acts">{s.acts.join(" · ")}</p>
      {/if}
      {#if genres.length}<p class="show-genres">{genres.join(" · ")}</p>{/if}

      <div class="show-buttons">
        {#if soldOut}
          <!-- The caps are hidden from screen readers (Chromium would pass «SOLD OUT» on), a copy speaks. -->
          <p class="show-sold-out">
            <span aria-hidden="true">{t("row.soldOut")}</span><span class="sr">{t("row.soldOut")}</span>
          </p>
        {:else if main}
          <a class="show-btn go" href={main.href} target="_blank" rel="noopener" data-act={main.act}
            >{main.label}<span aria-hidden="true">&nbsp;↗</span><span class="sr">{t("row.external")}</span
            ></a
          >
        {/if}
        <div class="show-pair">
          <button
            type="button"
            class="show-btn plan{planned ? ' on' : ''}"
            data-act="plan"
            aria-pressed={planned}
            onclick={() => plan.toggle(s)}
            ><span aria-hidden="true">{planned ? "✓" : "＋"}&nbsp;</span>{planned
              ? t("plan.added")
              : t("plan.add")}</button
          >
          {#if calHref}
            <a class="show-btn" href={calHref} target="_blank" rel="noopener" data-act="cal"
              >{t("sheet.calendar")}<span class="sr">{t("row.external")}</span></a
            >
          {:else}
            <button type="button" class="show-btn" data-act="cal" onclick={onCalendar}
              >{t("sheet.calendar")}</button
            >
          {/if}
        </div>
      </div>

      <ul class="show-links" role="list">
        {#if soldOut && tickets}
          <li>
            <a class="show-link muted" href={tickets} target="_blank" rel="noopener" data-act="tickets"
              ><span
                >{t("sheet.ticketPage")}<span class="sr">, </span><span class="hint"
                  >{t("sheet.waitingList")}</span
                ><span class="sr">{t("row.external")}</span></span
              ><span class="go" aria-hidden="true">↗</span></a
            >
          </li>
        {/if}
        {#if organiser}
          <li>
            <a class="show-link" href={url} target="_blank" rel="noopener" data-act="organiser"
              ><span>{t("sheet.organiser")}<span class="sr">{t("row.external")}</span></span><span
                class="go"
                aria-hidden="true">↗</span
              ></a
            >
          </li>
        {/if}
        <li>
          <button type="button" class="show-link" data-act="share" onclick={onShare}
            ><span>{t("sheet.share")}</span><svg class="go" viewBox="0 0 24 24" aria-hidden="true"
              ><path
                fill="currentColor"
                d="M12 2 7.5 6.5l1.4 1.4L11 5.8V15h2V5.8l2.1 2.1 1.4-1.4zM5 10h4v2H7v9h10v-9h-2v-2h4v13H5z"
              /></svg
            ></button
          >
        </li>
        {#if onMap}
          <li>
            <button type="button" class="show-link" data-act="map" onclick={() => views.showOnMap(s)}
              ><span>{t("sheet.onMap")}</span><span class="go" aria-hidden="true">›</span></button
            >
          </li>
        {/if}
      </ul>
      <p class="show-note">{stand}{t("sheet.note")}</p>
    </div>
  {/if}
</Sheet>
