<script>
  /* «Kalender abonnieren: Apple/Outlook · Google · Adresse kopieren» (PLAN A7) – three plain links in the
   * footer and the Kalender view, built from the feed next to the page (src/lib/calendar.js feedUrl /
   * webcalUrl). They took over from the subscribe sticker and move into the Info sheet in S7.
   * `region`: one canton's feed (jahgenda-<code>.ics) instead of all shows. */
  import { feedUrl, webcalUrl } from "../lib/calendar.js";
  import { copyText } from "../lib/share.js";
  import { live } from "../stores/live.svelte.js";
  import { shortRegion } from "../lib/regions.js";
  import { t } from "../i18n/i18n.svelte.js";

  let { region = "" } = $props();

  const page = () => (typeof location === "undefined" ? "https://jahgenda.ch/" : location.href);
  const https = $derived(feedUrl(region, page()));
  const webcal = $derived(webcalUrl(region, page()));
  const google = $derived(`https://calendar.google.com/calendar/r?cid=${encodeURIComponent(https)}`);
  const lead = $derived(
    region ? t("sub.leadRegion", { code: region, name: shortRegion(region) }) : t("sub.lead"),
  );

  // The feed address is in no address bar: copied, the button says so; otherwise a prompt shows it.
  let copied = $state(false);
  let timer = 0;
  async function copy() {
    clearTimeout(timer);
    if ((await copyText(https)) === "copied") {
      copied = true;
      live.announce(t("fb.copied"));
      timer = setTimeout(() => (copied = false), 2000);
    } else prompt(t("sub.prompt"), https);
  }
</script>

<span class="sub-links" data-subscribe
  ><span class="sub-lead">{lead}</span>
  <a href={webcal} data-sub="apple">{t("sub.apple")}</a> ·
  <a href={google} target="_blank" rel="noopener" data-sub="google">{t("sub.google")}</a> ·
  <button type="button" class="linkish" data-sub="copy" onclick={copy}
    >{copied ? t("fb.copied") : t("sub.copy")}</button
  ></span
>
