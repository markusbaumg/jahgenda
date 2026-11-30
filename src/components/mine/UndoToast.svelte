<script>
  /* Undo toast «‹Titel› entfernt · Rückgängig» after «Entfernen» on a Mein-Plan card (8 s, WCAG 2.2.1: the
   * clock stops while the toast is hovered or focused). It sits right after the views in the DOM, so a
   * keyboard user reaches Rückgängig a few Tabs after the cards, not behind the footer. Shown first, then
   * filled: a live region announces only what changes while it is visible – and while it is hidden it holds
   * no text (A13). */
  import { tick } from "svelte";
  import { plan } from "../../stores/plan.svelte.js";
  import { t } from "../../i18n/i18n.svelte.js";

  let title = $state("");
  $effect(() => {
    const u = plan.undo;
    title = "";
    if (!u) return;
    tick().then(() => {
      if (plan.undo === u) title = `«${u.title}»`;
    });
  });
</script>

<div
  id="undo"
  class="toast undo"
  role="status"
  hidden={!plan.undo}
  onpointerenter={() => plan.stopUndoClock()}
  onfocusin={() => plan.stopUndoClock()}
  onpointerleave={() => plan.undoClock()}
  onfocusout={() => plan.undoClock()}
>
  {#if title}<span><b class="t">{title}</b> {t("undo.removed")}</span><button
      type="button"
      title={t("undo.restoreTitle")}
      onclick={() => plan.restore()}>{t("undo.restore")}</button
    >{/if}
</div>
