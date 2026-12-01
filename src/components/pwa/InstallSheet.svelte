<script>
  /* The install sheet (PLAN §3.1 K, §5.6) and its toast. What it says follows the platform
   * (src/stores/install.svelte.js):
   * - iPhone / iPad Safari: three steps as an ordered list – iOS 26 «•••, dann Teilen» and «Als Web-App
   *   öffnen», iOS 18 and older «unten auf Teilen», iPad «oben rechts» – with the rescue line for the
   *   Safari view inside WhatsApp or Mail right under step ①. [Später] [Verstanden]
   * - Chrome / Edge / Firefox on iPhone: the address-bar steps, Safari recommended. [Später] [Verstanden]
   * - In-app browsers (Instagram, Facebook, TikTok …): «Hier drin geht das nicht», open in Safari (iPhone)
   *   or Chrome (Android). [Später] [Link kopieren]
   * - Android / desktop with the browser's prompt: [Später] [Installieren]; Android without: the menu path.
   * The icons in the steps (•••, ⋮, Teilen, Zum Home-Bildschirm) have spoken names. After «Später» or ✕ of a
   * sheet that opened on its own, a toast says where to find it again («App» in the header). */
  import { tick } from "svelte";
  import Sheet from "../sheet/Sheet.svelte";
  import { install } from "../../stores/install.svelte.js";
  import { live } from "../../stores/live.svelte.js";
  import { copyText } from "../../lib/share.js";
  import { t } from "../../i18n/i18n.svelte.js";

  const d = $derived(install.details);
  const kind = $derived(install.kind);
  const safari = $derived(kind === "ios-safari" || kind === "ipad-safari");
  const ipad = $derived(kind === "ipad-safari");
  const title = $derived(
    d.os === "ios" ? t("install.titleDevice", { device: d.device }) : t("install.title"),
  );

  // The messages carry the icons as {more} {share} {add} {menu}: filled with a marker, split, and each
  // icon rendered in its place (with its spoken name).
  const MARK = "\u0001";
  const ICONS = Object.fromEntries(["more", "share", "add", "menu"].map((k) => [k, `${MARK}${k}${MARK}`]));
  const parts = (key) => t(key, ICONS).split(MARK);

  // «Link kopieren» (in-app browsers): the label says when it worked; otherwise the link is shown to select.
  let copied = $state(false);
  let failed = $state(false);
  let copyTimer = 0;
  const href = () => (typeof location === "undefined" ? "https://jahgenda.ch/" : location.href);
  async function copyLink() {
    clearTimeout(copyTimer);
    if ((await copyText(href())) === "copied") {
      copied = true;
      failed = false;
      live.announce(t("install.copied"));
      copyTimer = setTimeout(() => (copied = false), 2500);
    } else failed = true;
  }
  $effect(() => {
    if (!install.open) {
      copied = false;
      failed = false;
    }
  });

  // The toast: shown first, then filled – a live region announces only what changes while it is visible.
  let toastText = $state("");
  $effect(() => {
    if (!install.toast) return;
    toastText = "";
    tick().then(() => (toastText = t("install.toast")));
  });
</script>

{#snippet glyph(name)}
  {#if name === "more"}
    <span class="glyph glyph-text" role="img" aria-label={t("install.iconMore")}>•••</span>
  {:else if name === "menu"}
    <span class="glyph glyph-text" role="img" aria-label={t("install.iconMenu")}>⋮</span>
  {:else if name === "share"}
    <svg class="glyph" viewBox="0 0 24 24" role="img" aria-label={t("install.iconShare")}
      ><path
        fill="currentColor"
        d="M12 2 7.5 6.5l1.4 1.4L11 5.8V15h2V5.8l2.1 2.1 1.4-1.4zM5 10h4v2H7v9h10v-9h-2v-2h4v13H5z"
      /></svg
    >
  {:else if name === "add"}
    <svg class="glyph" viewBox="0 0 24 24" role="img" aria-label={t("install.iconAdd")}
      ><path
        fill="currentColor"
        d="M5 3h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2zm0 2v14h14V5zm6 3h2v3h3v2h-3v3h-2v-3H8v-2h3z"
      /></svg
    >
  {/if}
{/snippet}

{#snippet rich(key)}
  {#each parts(key) as part, i}{#if i % 2}{@render glyph(part)}{:else}{part}{/if}{/each}
{/snippet}

{#snippet actions()}
  <button type="button" class="sheet-btn" data-install="later" onclick={() => install.close("later")}
    >{t("install.later")}</button
  >
  {#if kind === "inapp"}
    <button type="button" class="sheet-btn primary" data-install="copy" onclick={copyLink}
      >{copied ? t("install.copied") : t("install.copy")}</button
    >
  {:else if kind === "android-prompt" || kind === "desktop-prompt"}
    <button type="button" class="sheet-btn primary" data-install="prompt" onclick={() => install.prompt()}
      >{t("install.button")}</button
    >
  {:else}
    <button type="button" class="sheet-btn primary" data-install="done" onclick={() => install.close("done")}
      >{t("install.ok")}</button
    >
  {/if}
{/snippet}

<Sheet
  open={install.open}
  {title}
  name="install"
  icon="img/icons/icon-192.png"
  onclose={() => install.close("later")}
  opener={() => install.opener}
  {actions}
>
  <div class="install" data-kind={kind}>
    {#if safari}
      <p class="install-lead">{t("install.lead")} {t("install.inSafari")}</p>
      <ol class="install-steps" role="list">
        <li>
          {@render rich(ipad ? "install.stepShareIpad" : d.ios26 ? "install.stepMore" : "install.stepShare")}
          <span class="install-note"
            >{@render rich(d.ios26 && !ipad ? "install.rescueMore" : "install.rescue")}</span
          >
        </li>
        <li>
          {@render rich("install.stepAdd")}
          <span class="install-note">{t("install.stepAddHint")}</span>
        </li>
        <li>{t(d.ios26 ? "install.stepWebApp" : "install.stepConfirm")}</li>
      </ol>
      <p class="install-tip">{t("install.tip")}</p>
    {:else if kind === "ios-other"}
      <p class="install-lead">{t("install.lead")}</p>
      <ol class="install-steps" role="list">
        <li>{@render rich("install.otherStep1")}</li>
        <li>{@render rich("install.stepAdd")}</li>
        <li>{t("install.otherStep3")}</li>
      </ol>
      <p class="install-tip">{t("install.otherNote")}</p>
    {:else if kind === "inapp"}
      <p class="install-lead">
        {@render rich(d.os === "android" ? "install.inappAndroid" : "install.inappIos")}
      </p>
      {#if failed}
        <p class="install-link">{href()}</p>
      {/if}
    {:else if kind === "android-manual"}
      <p class="install-lead">{t("install.lead")}</p>
      <p>{@render rich("install.androidManual")}</p>
    {:else}
      <p class="install-lead">{t("install.android")}</p>
    {/if}
  </div>
</Sheet>

<div class="toast install-toast" role="status" hidden={!install.toast}>{toastText}</div>
