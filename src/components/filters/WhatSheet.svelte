<script>
  /* The Was sheet (PLAN §3.1 E, §5.2, story S9) on the one sheet (Sheet.svelte): two groups, so it has a
   * button. «Art»: Alle · Konzert · Soundsystem & DJ · Party · Festival (src/lib/types.js: the show's own
   * `type`, else its title) – several at once since 2026-12-01 (owner: Konzert + Festival by default): a
   * type chip goes in or out of the set, «Alle» is every type, and so is none chosen; the title says
   * «mehrere möglich». «Stil»: Alle · Reggae · Dub · Ska (the style families of data/genres.json), one at a
   * time. Chips with aria-pressed in groups labelled «Art» and «Stil» (A10), each with its count under the
   * other filters (0 dimmed). A tap filters at once and is remembered (Wo and Was, jahStore «filters»); the
   * gold «81 Shows anzeigen» below – pinned, also at large text (A6) – counts live and closes the sheet. */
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
    const art = [
      { v: "", label: t("was.all"), n: null, pressed: !f.art.length },
      ...TYPES.map((v) => ({
        v,
        label: t(`type.${v}`),
        n: agenda.countWith({ art: [v] }),
        pressed: f.art.includes(v),
      })),
    ];
    const stil = ["", ...agenda.families].map((v) => ({
      v,
      label: v ? t(`family.${v}`) : t("was.all"),
      n: v ? agenda.countWith({ stil: v }) : null,
      pressed: f.stil === v,
    }));
    return [
      { key: "art", title: t("was.art"), hint: t("was.several"), chips: art },
      { key: "stil", title: t("was.stil"), hint: "", chips: stil },
    ];
  });
  const total = $derived(open ? agenda.visible.length : 0);

  function choose(key, v) {
    if (key === "art") {
      if (v) ui.toggleArt(v);
      else if (f.art.length) ui.pick("art", []);
    } else if (f[key] !== v) ui.pick(key, v);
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
        <span aria-hidden="true">{g.title}</span>{#if g.hint}<span class="was-hint" aria-hidden="true"
            >{g.hint}</span
          >{/if}<span class="sr">{g.hint ? `${g.title}, ${g.hint}` : g.title}</span>
      </h3>
      <div class="was-chips" role="group" aria-labelledby="was-{g.key}">
        {#each g.chips as c (c.v)}
          <button
            type="button"
            class="chip"
            class:none={c.n === 0}
            data-was={g.key}
            data-value={c.v}
            aria-pressed={c.pressed}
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
