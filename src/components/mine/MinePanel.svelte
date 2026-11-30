<script>
  /* The panel under the list head (§7 S5): Kalender (.ics) of the marked shows. Teilen, Link and the note
   * that pointed to them are cut (2026-11-30). */
  import Icon from "../Icon.svelte";
  import { mine } from "../../stores/marks.svelte.js";
  import { t } from "../../i18n/i18n.svelte.js";

  const hidden = $derived(!mine.listMode || !mine.listShows.length);
</script>

<div id="mine-panel" class="mine-panel" {hidden}>
  <button
    type="button"
    class="act"
    data-mine="ics"
    title={t("mine.icsTitle")}
    onclick={() => mine.saveListIcs()}><Icon name="cal" /><span class="lbl">{t("mine.ics")}</span></button
  >
</div>
