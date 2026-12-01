<script>
  /* The shows only the Art hides (agenda.hiddenByArt: every other filter lets them through), offered where
   * the list ends and in the empty state – the default Art is Konzert + Festival (owner, 2026-12-01), and
   * what it leaves out must stay findable: «23 weitere Shows: Soundsystem & DJ, Party · Zeigen». «Zeigen»
   * is a tap on «Alle» in the Was sheet: every type, remembered; the focus goes to «Was». Nothing hidden by
   * the Art alone: no line. One quiet muted line, the button in link colour. */
  import { agenda } from "../../stores/agenda.svelte.js";
  import { ui, typeList } from "../../stores/filters.svelte.js";
  import { ID } from "../../lib/dom.js";
  import { t } from "../../i18n/i18n.svelte.js";

  let { place = "end" } = $props();
  const hidden = $derived(agenda.hiddenByArt);
  const types = $derived(typeList(hidden.types));

  function showAll() {
    ui.pick("art", [], () => document.getElementById(ID.toggleWhat)?.focus({ preventScroll: true }));
  }
</script>

{#if hidden.n}
  <p class="hidden-types {place}" data-hidden-types>
    <span>{t("hidden.more", { n: hidden.n, types })}</span><span class="sep" aria-hidden="true">{" · "}</span
    ><button
      type="button"
      class="linkish"
      data-show-types
      aria-label={t("hidden.showLabel", { types })}
      onclick={showAll}>{t("hidden.show")}</button
    >
  </p>
{/if}
