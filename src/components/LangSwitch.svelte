<script>
  /* The language switch DE · FR · EN (story #48) at the end of the footer bar – discreet, as the
   * owners decided (2026-10-13 21:45). A tap changes the page at once
   * (src/i18n/i18n.svelte.js) and is remembered in jahStore («lang»); the URL stays as it is. Each button's
   * tooltip is in its own language, so it reads for someone who does not read the current one. */
  import { i18n, t, LOCALES, LANG_NAMES } from "../i18n/i18n.svelte.js";
  import { TABLES } from "../i18n/core.js";
</script>

<div class="lang-switch" role="group" aria-label={t("lang.label")}>
  {#each LOCALES as l, i (l)}{#if i}<span class="sep" aria-hidden="true">·</span>{/if}<button
      type="button"
      lang={l}
      data-lang={l}
      aria-pressed={String(i18n.locale === l)}
      title={TABLES[l]["lang.self"] || LANG_NAMES[l]}
      onclick={() => i18n.set(l)}>{l.toUpperCase()}</button
    >{/each}
</div>

<style>
  /* The last item of the footer bar, same size and colour as the links next to it. Each button is a 44 px
   * target (plan S2); the negative margins keep the taller targets from spreading the bar and line the
   * first letter up with the text above it on phones. The 12 px they reach above the row are part of the
   * bar's row gap (footer.css .foot-bar-inner), so on phones they never cover the footer links' letters. */
  .lang-switch {
    display: inline-flex;
    align-items: center;
    margin: -12px -10px;
    font-weight: 700;
    letter-spacing: var(--track-caps);
  }
  .sep {
    color: var(--muted);
    opacity: 0.6;
    padding: 0 2px;
  }
  button {
    min-width: 44px;
    min-height: 44px;
    padding: 0 3px;
    font: inherit;
    font-weight: 700;
    color: var(--muted);
    background: none;
    border: 0;
    cursor: pointer;
  }
  button[aria-pressed="true"] {
    color: var(--gold);
  }
  @media (hover: hover) {
    button:hover {
      color: var(--text);
    }
  }
</style>
