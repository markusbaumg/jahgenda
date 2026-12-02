<script>
  /* The Info sheet (PLAN §3.1 J, story S7) on the one sheet (Sheet.svelte): what the footer band and the
   * bottom bar used to carry, reachable in the installed app too – «ⓘ Info» in the header and «Über
   * Jahgenda · Kontakt ›» at the list end open it (src/stores/info.svelte.js).
   * - the install card («Jahgenda als App · So geht's» opens the install sheet on top of this one, Back
   *   closes only that), or «Du nutzt die App ✓» in the installed app;
   * - «Über Jahgenda»: the photo centred above the text, which is unchanged;
   * - «Kalender abonnieren: Apple/Outlook · Google · Adresse kopieren» (SubscribeLinks.svelte, A7);
   * - Kontakt: «Show fehlt oder falsch?» and a real mailto: link (A8);
   * - «Keine Cookies, kein Tracking … Datenschutz ›»: the privacy page in the page's language
   *   (datenschutz.html, src/lib/privacy.js);
   * - the language switch (44 px targets) and the stamp line in plain words, with «Neu laden»: the
   *   installed app has no reload control, so this looks for a new version and reloads (pwa.refresh).
   * The section heading is spoken in normal case: the visible copy carries the small caps and is hidden
   * from screen readers, a visually hidden copy speaks (Chromium puts text-transform into the tree). */
  import Sheet from "../sheet/Sheet.svelte";
  import LangSwitch from "../LangSwitch.svelte";
  import SubscribeLinks from "../SubscribeLinks.svelte";
  import { info } from "../../stores/info.svelte.js";
  import { install } from "../../stores/install.svelte.js";
  import { agenda } from "../../stores/agenda.svelte.js";
  import { pwa } from "../../stores/pwa.svelte.js";
  import { i18n, t } from "../../i18n/i18n.svelte.js";
  import { privacyHref } from "../../lib/privacy.js";

  const installed = $derived(install.kind === "standalone");
</script>

<Sheet
  open={info.open}
  title={t("info.title")}
  name="info"
  onclose={() => info.close()}
  opener={() => info.opener}
>
  <div class="info">
    {#if installed}
      <p class="info-app done">
        <img class="info-app-icon" src="img/icons/icon-192.png" alt="" width="40" height="40" />
        <span class="info-app-name">{t("info.appDone")} <span aria-hidden="true">✓</span></span>
      </p>
    {:else if install.offer}
      <div class="info-app">
        <img class="info-app-icon" src="img/icons/icon-192.png" alt="" width="40" height="40" />
        <span class="info-app-name" id="info-app-name">{t("install.title")}</span>
        <button
          type="button"
          class="sheet-btn"
          data-info="install"
          aria-haspopup="dialog"
          aria-describedby="info-app-name"
          onclick={(e) => install.show(e.currentTarget)}>{t("info.appHow")}</button
        >
      </div>
    {/if}

    <section class="about" aria-labelledby="about-title">
      <h3 id="about-title" class="section-title">
        <span aria-hidden="true">{t("about.title")}</span><span class="sr">{t("about.title")}</span>
      </h3>
      <div class="about-body">
        <img
          class="about-photo"
          src="img/about.jpg"
          width="210"
          height="210"
          alt={t("about.photo")}
          loading="lazy"
        />
        <div>
          <p class="about-head">{t("about.head")}</p>
          <p>{t("about.p1")}</p>
          <p>{t("about.p2")}</p>
          <p class="authors">
            {t("about.made")} <span class="heart" role="img" aria-label={t("about.love")}>♥</span>
            {t("about.by")}
            <strong>Kusi</strong> &amp; <strong>Seraina</strong>.
          </p>
        </div>
      </div>
    </section>

    <p class="info-row info-sub"><SubscribeLinks /></p>
    <p class="info-row info-contact">
      {t("info.missing")}
      <a href="mailto:info@jahgenda.ch" data-info="mail">info@jahgenda.ch</a>
    </p>
    <p class="info-row info-privacy">
      {t("info.privacy")}
      <a href={privacyHref(i18n.locale)} data-info="privacy"
        >{t("privacy.link")}<span aria-hidden="true">&nbsp;›</span></a
      >
    </p>
    <div class="info-row info-lang">
      <span aria-hidden="true">{t("lang.label")}</span>
      <LangSwitch />
    </div>
    <div class="info-row info-version">
      <p class="info-stamp">{agenda.stamp.text}</p>
      <button
        type="button"
        class="info-reload"
        data-info="reload"
        title={t("info.reloadTitle")}
        aria-busy={pwa.refreshing}
        onclick={() => pwa.refresh()}>{pwa.refreshing ? t("info.reloading") : t("info.reload")}</button
      >
    </div>
  </div>
</Sheet>
