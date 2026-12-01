<script module>
  /* iOS Safari only shows :active (the card sinking in, list.css) where a touch listener is registered; an
   * empty passive one on the document is enough and never holds up a scroll. */
  if (typeof document !== "undefined") document.addEventListener("touchstart", () => {}, { passive: true });
</script>

<script>
  /* One show in the list (PLAN §3.1 A, story S8): a card with one tap target. The whole row is one real
   * <button> – one tab stop; a tap or Enter opens the show sheet, where every action is (ShowSheet.svelte).
   * - Title (2 lines at most) / [TYPE] time · venue, town and the crest as a 13 px decoration (no button,
   *   no filter; it sticks to the town's last word, .town-end) / the acts on one line («mit A, B +2», in
   *   --muted) / ›.
   * - A planned show (Mein Plan) gets a gold edge and ✓ – a marker, not a button.
   * - Sold out (#98): «Ausverkauft» leads the meta line; a past show says «vorbei».
   * - Its name (A13): title, the type word (not for a concert), time, venue, town – plus «Ausverkauft» and
   *   «in deinem Plan» when they apply; ✓, › and the acts are not part of it.
   * - A card (list.css): the hover plate only where there is hover, a press sinks it in. */
  import { showSheet } from "../stores/showsheet.svelte.js";
  import { plan } from "../stores/plan.svelte.js";
  import { isSoldOut, showType, actsPreview } from "../lib/show.js";
  import { dayCount } from "../lib/festival.js";
  import { t } from "../i18n/i18n.svelte.js";

  let {
    show: s,
    index = 0, // position in the list: the first ten rows enter one --stagger apart (§4)
  } = $props();

  const planned = $derived(plan.has(s.id));
  const soldOut = $derived(isSoldOut(s));
  const type = $derived(showType(s));
  const typeWord = $derived(type ? t(`typeTag.${type}`) : "");
  const tag = $derived(
    type === "festival" && s._end ? `${typeWord} · ${t("n.days", { n: dayCount(s) })}` : typeWord,
  );
  // «St. Gallen» → «St. » + «Gallen»: the last word goes with the crest.
  const town = $derived(s.city ?? "");
  const townCut = $derived(town.lastIndexOf(" ") + 1);
  const acts = $derived(actsPreview(s));
  const actsLine = $derived(
    acts.acts.length
      ? t("row.with", { acts: acts.acts.join(", ") }) + (acts.more ? ` +${acts.more}` : "")
      : "",
  );
  const name = $derived(
    [
      s.title,
      tag,
      s.time,
      s.venue,
      s.city,
      soldOut ? t("row.soldOut") : "",
      s._past ? t("row.past") : "",
      planned ? t("row.planned") : "",
    ]
      .filter(Boolean)
      .join(", "),
  );
</script>

<li
  class="show{planned ? ' planned' : ''}{s._end ? ' festival' : ''}{s._past ? ' past' : ''}{soldOut
    ? ' sold-out'
    : ''}{index < 10 ? ' enter' : ''}"
  data-id={s.id}
  style="--i: {Math.min(index, 9)}"
>
  <button type="button" class="row" aria-label={name} onclick={(e) => showSheet.openShow(s, e.currentTarget)}>
    <span class="row-title"
      >{s.title}{#if planned}<span class="row-check" aria-hidden="true">&nbsp;✓</span>{/if}</span
    >
    <span class="row-meta"
      >{#if soldOut}<span class="sold-out-word">{t("row.soldOut")}</span>{/if}{#if tag}<span
          class="kind {type}">{tag}</span
        >{/if}{#if s.time}<time>{s.time}</time><span class="dot" aria-hidden="true">·</span>{/if}<span
        class="where"
        >{s.venue}, {town.slice(0, townCut)}<span class="town-end"
          >{town.slice(townCut)}<img
            class="crest"
            src="img/cantons/{s.canton}.svg"
            alt=""
            width="13"
            height="16"
            loading="lazy"
            decoding="async"
          /></span
        ></span
      >{#if s._past}<span class="vorbei">{t("row.past")}</span>{/if}</span
    >
    {#if actsLine}
      <span class="row-acts">{actsLine}</span>
    {:else if s._end && !s.acts.length}
      <span class="row-acts">{t("lineup.soon")}</span>
    {/if}
    <span class="row-chev" aria-hidden="true">›</span>
  </button>
</li>
