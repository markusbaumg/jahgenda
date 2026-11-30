<script>
  import LangSwitch from "./LangSwitch.svelte";
  import SubscribeLinks from "./SubscribeLinks.svelte";
  /* The footer: «Über Jahgenda» and the bottom bar with one stamp line in plain words (plan S2: «Aktualisiert
   * heute um 06:16», stale and offline wording in src/lib/stamp.js), the feed links («Apple/Outlook · Google
   * · Adresse kopieren», A7) and «App installieren» (the install sheet, S1) until the Info sheet (S7), the
   * mail address and the language switch. The result count lives in the results row and #results-live. */
  import { agenda } from "../stores/agenda.svelte.js";
  import { install } from "../stores/install.svelte.js";
  import { t } from "../i18n/i18n.svelte.js";
</script>

<footer class="foot" id="foot" tabindex="-1">
  <div class="wrap">
    <section class="about" aria-labelledby="about-title">
      <h2 id="about-title" class="section-title">{t("about.title")}</h2>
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
  </div>
  <div class="foot-bar">
    <div class="wrap foot-bar-inner">
      <p class="updated" id="updated">{agenda.stamp.text}</p>
      <p class="foot-links foot-sub"><SubscribeLinks /></p>
      <p class="foot-links">
        {#if install.offer}<button
            type="button"
            class="linkish foot-install"
            aria-haspopup="dialog"
            onclick={() => install.show()}>{t("install.footLink")}</button
          >{" · "}{/if}<a href="mailto:info@jahgenda.ch" title={t("foot.mailTitle")}>info@jahgenda.ch</a>
      </p>
      <LangSwitch />
    </div>
  </div>
</footer>
