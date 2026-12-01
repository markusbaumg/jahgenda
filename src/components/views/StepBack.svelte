<script>
  /* «‹ Zurück» on a tab a sheet led to (views.stepTo): «‹ Zurück zur Show» on Karte after «Auf der Karte
   * zeigen», «‹ Zurück» on Kalender after the Wann sheet's «Bestimmter Tag?». The app's own way back – the
   * only one in the installed iPhone app, which has no Back button and no edge swipe –; it does what Back
   * does: the tab under the sheet, the rows where they were, the sheet open again. It goes when the visitor
   * moves on by a tab (views.step). On Karte it floats over the map's corner, on Kalender it sits above the
   * month (views.css). */
  import { views } from "../../stores/views.svelte.js";
  import { t } from "../../i18n/i18n.svelte.js";
</script>

{#if views.step && views.step.tab === views.tab}
  <button type="button" class="step-back" id="step-back" onclick={() => views.stepBack()}
    ><span class="step-back-go" aria-hidden="true">‹</span>
    {views.step.sheet === "show" ? t("step.toShow") : t("step.back")}</button
  >
{/if}
