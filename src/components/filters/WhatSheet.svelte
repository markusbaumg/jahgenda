<script>
  /* The Was sheet (PLAN §3.1 E, §5.2, story S9) on the one sheet (Sheet.svelte): two groups, so it has a
   * button. «Art»: Alle · Konzert · Soundsystem & DJ · Party · Festival (src/lib/types.js: the show's own
   * `type`, else its title). «Stil»: Alle · Reggae · Dub · Ska (the style families of data/genres.json).
   * Single choice per group, chips with aria-pressed in groups labelled «Art» and «Stil» (A10), each with
   * its count under the other filters (0 dimmed). A tap filters at once; the gold «81 Shows anzeigen»
   * below – pinned, also at large text (A6) – counts live and closes the sheet. */
  import Sheet from "../sheet/Sheet.svelte";
  import { agenda } from "../../stores/agenda.svelte.js";
  import { ui } from "../../stores/filters.svelte.js";
  import { TYPES } from "../../lib/types.js";
  import { ID } from "../../lib/dom.js";
  import { t } from "../../i18n/i18n.svelte.js";

  const f = agenda.filters;
  const open = $derived(ui.sheet === "what");

  const groups = $derived.by(() => {
    if (!open) return [];
    const chips = (key, values, label) =>
      ["", ...values].map((v) => ({
        v,
        label: v ? label(v) : t("was.all"),
        n: v ? agenda.countWith({ [key]: v }) : null,
      }));
    return [
      { key: "art", title: t("was.art"), chips: chips("art", TYPES, (v) => t(`type.${v}`)) },
      { key: "stil", title: t("was.stil"), chips: chips("stil", agenda.families, (v) => t(`family.${v}`)) },
    ];
  });
  const total = $derived(open ? agenda.visible.length : 0);

  function choose(key, v) {
    if (f[key] !== v) ui.pick(key, v);
  }
</script>

{#snippet actions()}
  <button type="button" class="sheet-btn primary was-show" onclick={() => ui.closeSheet()}
    >{t("was.show", { n: total })}</button
  >
{/snippet}

<Sheet
  {open}
  title={t("was.title")}
  name="what"
  onclose={() => ui.closeSheet()}
  opener={() => document.getElementById(ID.toggleWhat)}
  {actions}
>
  {#each groups as g (g.key)}
    <div class="was-group">
      <h3 class="was-title" id="was-{g.key}">
        <span aria-hidden="true">{g.title}</span><span class="sr">{g.title}</span>
      </h3>
      <div class="was-chips" role="group" aria-labelledby="was-{g.key}">
        {#each g.chips as c (c.v)}
          <button
            type="button"
            class="chip"
            class:none={c.n === 0}
            data-was={g.key}
            data-value={c.v}
            aria-pressed={f[g.key] === c.v}
            onclick={() => choose(g.key, c.v)}
            >{c.label}{#if c.n !== null}<small
                ><span class="sr">{", "}</span>{c.n}<span class="sr">{t("n.showsUnit", { n: c.n })}</span
                ></small
              >{/if}</button
          >
        {/each}
      </div>
    </div>
  {/each}
</Sheet>
