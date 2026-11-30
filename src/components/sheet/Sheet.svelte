<script module>
  let seq = 0;
</script>

<script>
  /* The one sheet of the page (PLAN S1; the install sheet first, later the show, Wann / Wo / Was and Info
   * sheets). A modal <dialog> (showModal: the page behind is inert, so the focus stays inside): a bottom
   * sheet on phones, a centred 480 px dialog from 768 px (sheet.css).
   *
   * - Closes with ✕ (44 px), Escape, a tap on the scrim, a swipe down on the grabber or the title row, and
   *   Back: opening pushes one history entry of its own (src/stores/history.js), on top of whatever is
   *   open under it (a sheet under it – Info under the install sheet – keeps its entry, so Back closes only
   *   the top one), and closing by hand takes it again. The entry is pushed
   *   once the opening tap is over: that tap may also close a Wo / Wann panel (an outside click, handled
   *   on the document after the sheet opened), whose history.back() must take the panel's entry, not the
   *   sheet's.
   * - The scrim is the dialog itself: it swallows the whole tap – pointerdown and click stop there (the
   *   page's outside-click handlers never see them) and the sheet closes on the click, the tap's last
   *   event – so nothing under it is ever activated by the tap that closes the sheet.
   * - The title gets the focus first and labels the dialog; on close the focus goes back to whatever had
   *   it before (also after a sheet that opened on its own).
   * - Large text (A6): at most the visible viewport minus the safe areas; the title row with ✕ and the
   *   main buttons (`actions`) stay pinned, the content in between scrolls.
   *
   * The parent owns `open` and closes it in `onclose(reason)`: "close" (✕) · "escape" · "scrim" ·
   * "swipe" · "back". */
  import { tick } from "svelte";
  import { nav } from "../../stores/history.js";
  import { t } from "../../i18n/i18n.svelte.js";

  let {
    open = false,
    title = "",
    onclose = () => {},
    icon = "", // an image beside the title (the app icon on the install sheet)
    name = "sheet", // the history overlay name and a class: sheet-<name>
    children,
    actions, // the pinned button row at the bottom
  } = $props();

  const uid = `sheet-${++seq}`;
  let dialog = $state();
  let panel = $state();
  let heading = $state();
  let opener = null;
  let shown = false; // shown and not yet cleaned up (the dialog may have been closed by the browser)
  let backClosed = false; // Back closed it: the entry is gone already
  let pushTimer = 0; // the entry is pushed after the opening tap (see above)
  let scrimDown = false;
  let drag = $state(0); // px the sheet follows the finger down
  let swipe = $state(null);

  const entry = `sheet:${uid}`;
  nav.registerOverlay(entry, {
    isOpen: () => shown,
    keepOnOwnEntry: true, // Back onto this sheet's own entry closed a sheet above it, not this one
    close: () => {
      backClosed = true;
      onclose("back");
    },
  });

  $effect(() => {
    if (!dialog) return;
    if (open && !shown) show();
    else if (!open && shown) hide();
  });

  async function show() {
    const active = document.activeElement;
    opener = active && active !== document.body ? active : null;
    shown = true;
    backClosed = false;
    drag = 0;
    if (!dialog.open) dialog.showModal();
    clearTimeout(pushTimer);
    pushTimer = setTimeout(() => {
      pushTimer = 0;
      if (shown) nav.pushOverlay(entry, { stack: true });
    });
    await tick();
    const body = panel && panel.querySelector(".sheet-body");
    if (body) body.scrollTop = 0;
    if (heading && open) heading.focus({ preventScroll: true });
  }

  function hide() {
    shown = false;
    swipe = null;
    drag = 0;
    if (dialog.open) dialog.close();
    if (pushTimer) {
      clearTimeout(pushTimer); // closed before its entry was pushed: nothing to take back
      pushTimer = 0;
    } else if (!backClosed) nav.popOverlay(entry);
    backClosed = false;
    const back = opener;
    opener = null;
    if (back && back.isConnected && typeof back.focus === "function") back.focus({ preventScroll: true });
  }

  // Escape: the dialog's own cancel – ours instead, so the parent decides (and the history entry goes).
  function oncancel(e) {
    e.preventDefault();
    onclose("escape");
  }
  // Closed by the browser anyway (an Escape it does not let us cancel): the parent hears it as Escape.
  function onnativeclose() {
    if (shown && open) onclose("escape");
  }

  // The scrim: a press that starts and ends on it closes the sheet – on the click, never on pointerdown,
  // so the rest of the tap cannot fall through to the page once the sheet is gone. Not preventDefault():
  // WebKit (iPhone) then sends no click for the touch at all.
  function onpointerdown(e) {
    scrimDown = e.target === dialog;
    if (scrimDown) e.stopPropagation();
  }
  function onclick(e) {
    if (e.target !== dialog) return;
    e.stopPropagation();
    const was = scrimDown;
    scrimDown = false;
    if (was) onclose("scrim");
  }

  // Swipe down on the grabber or the title row: the sheet follows, and goes past 80 px.
  function swipeStart(e) {
    if (e.button > 0 || e.target.closest("button, a")) return;
    swipe = { y: e.clientY, id: e.pointerId };
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      /* a pointer that is gone already */
    }
  }
  function swipeMove(e) {
    if (!swipe || e.pointerId !== swipe.id) return;
    drag = Math.max(0, e.clientY - swipe.y);
  }
  function swipeEnd(e) {
    if (!swipe || e.pointerId !== swipe.id) return;
    const away = drag > 80;
    swipe = null;
    drag = 0;
    if (away) onclose("swipe");
  }
</script>

<!-- svelte-ignore a11y_no_noninteractive_element_interactions (the scrim: pointer only, Escape and ✕ carry the keyboard) -->
<!-- svelte-ignore a11y_click_events_have_key_events -->
<dialog
  bind:this={dialog}
  class="sheet sheet-{name}"
  aria-labelledby="{uid}-title"
  {oncancel}
  onclose={onnativeclose}
  {onpointerdown}
  {onclick}
>
  <div
    class="sheet-panel"
    class:dragging={swipe}
    bind:this={panel}
    style:--sheet-drag={drag ? `${drag}px` : undefined}
  >
    <!-- svelte-ignore a11y_no_static_element_interactions (the swipe is a pointer gesture; ✕, Escape and Back close from the keyboard) -->
    <div
      class="sheet-head"
      onpointerdown={swipeStart}
      onpointermove={swipeMove}
      onpointerup={swipeEnd}
      onpointercancel={swipeEnd}
    >
      <span class="sheet-grabber" aria-hidden="true"></span>
      <div class="sheet-title-row">
        {#if icon}<img class="sheet-icon" src={icon} alt="" width="40" height="40" />{/if}
        <h2 class="sheet-title" id="{uid}-title" tabindex="-1" bind:this={heading}>{title}</h2>
        <button
          type="button"
          class="sheet-close"
          aria-label={t("sheet.close")}
          onclick={() => onclose("close")}><span aria-hidden="true">✕</span></button
        >
      </div>
    </div>
    <div class="sheet-body">
      {@render children?.()}
    </div>
    {#if actions}
      <div class="sheet-actions">
        {@render actions()}
      </div>
    {/if}
  </div>
</dialog>
