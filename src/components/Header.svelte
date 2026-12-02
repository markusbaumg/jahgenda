<script>
  /* The header lockup (logo #10 + wordmark «Jah»/«genda», the tricolor tagline) and one of the slogans
   * per page load. The slogans are inline in index.html (<script type="application/json" id="slogans">):
   * the same lines go on the stickers – data/slogans.json – and tests/test_contract.py keeps the two
   * lists equal. French and English lines: #slogans-fr / #slogans-en (the same test), picked at the same
   * position of the list, so a language switch keeps the slot.
   * On the right of the lockup: the «App» pill (PLAN S1) wherever the app can be installed – it opens the
   * install sheet; gone in the installed app – and «ⓘ Info» (S7, A8), which opens the Info sheet: the word
   * is on screen (FR «Infos»), the ⓘ is hidden from screen readers, so the button is named «Info».
   *
   * Screen readers (plan S2): the H1 is named «Jahgenda» in one word (the two styled halves are hidden, a
   * visually hidden copy speaks), and the tagline reads «Reggae, Dub, Ska, Schweiz» – its tricolour dots and
   * the small caps are hidden from them. A slogan that only repeats the tagline («Reggae, Dub & Ska in der
   * Schweiz») is skipped; the slogan line itself stays.
   *
   * The logo moves over (owner, 2026-12-01): once the lockup has left the screen, the filter line shows the
   * logo at its right end (FilterBar.svelte, watching .logo); its «nach oben» brings the page back here and
   * the focus to the lockup's link. */
  import { i18n, t } from "../i18n/i18n.svelte.js";
  import { install } from "../stores/install.svelte.js";
  import { info } from "../stores/info.svelte.js";

  const DEFAULT = "Jah weiss, wo's lauft.";
  // The boot shell in index.html (#99) showed a slogan before the bundle was in: the same pick, so the
  // header the app draws over it says the same line.
  const boot = typeof window !== "undefined" ? window.jahBoot : null;
  const pick = boot && typeof boot.pick === "number" ? boot.pick : Math.random();
  const lines = (id) => {
    try {
      return JSON.parse(document.getElementById(id).textContent);
    } catch {
      return [];
    }
  };
  const LINES = { de: lines("slogans"), fr: lines("slogans-fr"), en: lines("slogans-en") };
  const words = (s) => s.toLowerCase().match(/\p{L}+/gu) || [];
  // The tagline's words, spoken and compared: Reggae · Dub · Ska · the country.
  const TAG = ["Reggae", "Dub", "Ska"];
  const spoken = $derived([...TAG, t("header.country")].join(", "));
  // «Reggae, Dub & Ska in der Schweiz» names every word of the tagline: nothing new under it.
  const repeatsTag = (line) => {
    const w = words(line);
    return words(spoken).every((x) => w.includes(x));
  };
  const slogan = $derived.by(() => {
    const own = LINES[i18n.locale].length ? LINES[i18n.locale] : LINES.de;
    const list = own.filter((l) => !repeatsTag(l));
    return list[Math.floor(pick * list.length)] || DEFAULT;
  });
</script>

<header class="wrap head" id="top">
  <div class="head-row">
    <h1 class="logo">
      <a class="logo-link" href="./" title={t("header.home")}
        ><img class="logo-mark" src="img/logo/jahgenda.svg" alt="" width="48" height="48" /><span
          class="wordmark"
          aria-hidden="true"
          ><span class="logo-word">Jah</span><span class="logo-word genda">genda</span></span
        ><span class="sr">Jahgenda</span></a
      >
    </h1>
    <div class="head-acts">
      {#if install.offer}
        <button
          type="button"
          class="head-pill app-pill"
          aria-label={t("install.pillLabel")}
          aria-haspopup="dialog"
          onclick={(e) => install.show(e.currentTarget)}
          ><span class="head-pill-face">{t("install.pill")}</span></button
        >
      {/if}
      <button
        type="button"
        class="head-pill info-pill"
        aria-haspopup="dialog"
        onclick={(e) => info.show(e.currentTarget)}
        ><span class="head-pill-face"><span class="info-i" aria-hidden="true">ⓘ</span>{t("info.button")}</span
        ></button
      >
    </div>
  </div>
  <p class="tag">
    <span aria-hidden="true">Reggae</span><span class="tri-dots" aria-hidden="true"
      ><i></i><i></i><i></i></span
    ><span aria-hidden="true">Dub</span><span class="tri-dots" aria-hidden="true"><i></i><i></i><i></i></span
    ><span aria-hidden="true">Ska</span><span class="tri-dots" aria-hidden="true"><i></i><i></i><i></i></span
    ><span aria-hidden="true">{t("header.country")}</span><span class="sr">{spoken}</span>
  </p>
  <p class="slogan" id="tagline">{slogan}</p>
</header>
