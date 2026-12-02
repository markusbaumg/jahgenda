<script>
  /* The list end (PLAN §3.1 A, story S7), where the footer band used to be: «Das sind alle {n} Shows.» –
   * «… dieser Auswahl.» while the Art leaves shows out, which the next line offers –, one
   * link «Über Jahgenda · Kontakt ›» that opens the Info sheet (A8) – the About text, the feeds, the mail
   * address and the language switch live there now – and next to it «Datenschutz ›», the privacy page in
   * the page's language (src/lib/privacy.js), and the stamp line in plain words (src/lib/stamp.js).
   * The bottom stripe follows in App.svelte. The count is the shown list's (filtered, or Mein Plan's): only
   * under rows, not under the calendar or the map. Under it, the shows only the Art hides («23 weitere
   * Shows: Soundsystem & DJ, Party · Zeigen», HiddenTypes.svelte; owner 2026-12-01). */
  import { agenda } from "../stores/agenda.svelte.js";
  import HiddenTypes from "./filters/HiddenTypes.svelte";
  import { info } from "../stores/info.svelte.js";
  import { views } from "../stores/views.svelte.js";
  import { i18n, t } from "../i18n/i18n.svelte.js";
  import { privacyHref } from "../lib/privacy.js";

  const n = $derived(agenda.loadState === "ready" && views.current === "list" ? agenda.visible.length : 0);
  // «That's all» would read wrong right above «25 weitere Shows: …»: then it is all of this choice.
  const endKey = $derived(agenda.hiddenByArt.n ? "end.selection" : "end.all");
</script>

<footer class="list-end" id="foot" tabindex="-1">
  <div class="wrap">
    {#if n}<p class="end-all">{t(endKey, { n })}</p>
      <HiddenTypes place="end" />{/if}
    <p class="end-links">
      <button
        type="button"
        class="linkish end-info"
        data-info="open"
        aria-haspopup="dialog"
        onclick={(e) => info.show(e.currentTarget)}
        >{t("end.info")}<span aria-hidden="true">&nbsp;›</span></button
      >
      <a class="end-privacy" href={privacyHref(i18n.locale)}
        >{t("privacy.link")}<span aria-hidden="true">&nbsp;›</span></a
      >
    </p>
    <p class="updated" id="updated">{agenda.stamp.text}</p>
  </div>
</footer>
