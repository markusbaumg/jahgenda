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
   * - The title gets the focus first and labels the dialog; on close the focus goes back to what opened it:
   *   the control `opener()` names (the show sheet: the row or card title that was tapped; the venue sheet:
   *   the map pin – asked again on close when the one it named was redrawn meanwhile), else
   *   whatever had the focus before (also after a sheet that opened on its own), else to what
   *   `fallbackFocus()` names (the show sheet of a #<short> link: the show's row, scrolled into view).
   *   WebKit (Safari, every iPhone browser) focuses no button on a click – the nearest focusable container
   *   gets it, #views around the rows, or nothing does –, so #views and the body are never an opener.
   * - `kicker` goes above the title (the show sheet's date line), `overlay` inside the dialog but outside
   *   the panel (a toast: the page under a modal dialog is inert, a toast there would be out of reach).
   * - Large text (A6): at most the visible viewport minus the safe areas; the title row with ✕ and the
   *   main buttons (`actions`) stay pinned, the content in between scrolls. While it scrolls, the content
   *   is a tab stop of its own (`scrollable`), so the arrow keys reach what a keyboard cannot tab to – the
   *   install sheet's steps are text only (WCAG 2.1.1, axe scrollable-region-focusable).
   *
   * The parent owns `open` and closes it in `onclose(reason)`: "close" (✕) · "escape" · "scrim" ·
   * "swipe" · "back". */
  import { tick } from "svelte";
  import { nav } from "../../stores/history.js";
  import { ID } from "../../lib/dom.js";
  import { t } from "../../i18n/i18n.svelte.js";

  let {
    open = false,
    title = "",
    onclose = () => {},
    icon = "", // an image beside the title (the app icon on the install sheet)
    name = "sheet", // the history overlay name and a class: sheet-<name>
    children,
    actions, // the pinned button row at the bottom
    kicker, // a line above the title (snippet)
    overlay, // inside the dialog, outside the panel: a toast (snippet)
    opener: openedBy = () => null, // the control that opened it, when the parent knows (see above)
    fallbackFocus = () => null, // where the focus goes on close when nothing opened the sheet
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

  // The content area is a tab stop exactly while it scrolls (see above): checked whenever it or what is in
  // it changes size, and when its children come and go.
  function scrollable(node) {
    const check = () => {
      if (node.scrollHeight > node.clientHeight + 1) node.tabIndex = 0;
      else node.removeAttribute("tabindex");
    };
    const sizes = new ResizeObserver(check);
    const watch = () => {
      sizes.disconnect();
      sizes.observe(node);
      for (const child of node.children) sizes.observe(child);
      check();
    };
    const children = new MutationObserver(watch);
    children.observe(node, { childList: true });
    watch();
    return {
      destroy() {
        sizes.disconnect();
        children.disconnect();
      },
    };
  }

  async function show() {
    const given = openedBy();
    const active = document.activeElement;
    opener =
      given && given.isConnected
        ? given
        : active && active !== document.body && active.id !== ID.views
          ? active
          : null;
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
    // Redrawn while the sheet was open (a map pin, after a plan made in a show sheet on top): ask again.
    if (opener && !opener.isConnected) {
      const again = openedBy();
      if (again && again.isConnected) opener = again;
    }
    const fromOpener = Boolean(opener && opener.isConnected && typeof opener.focus === "function");
    const back = fromOpener ? opener : fallbackFocus();
    opener = null;
    if (!back || typeof back.focus !== "function") return;
    back.focus({ preventScroll: true });
    // WebKit sometimes drops that focus without a word, and the focus ends on the body: seen when Leaflet
    // arrives just as the sheet closes (the Karte opened a moment ago, Back pressed before it was in –
    // more often since index.html has no preconnect; history.spec.js, about 1 run in 5). So it tries
    // again a frame later, unless something else has taken the focus by then.
    if (document.activeElement !== back) {
      requestAnimationFrame(() => {
        const lost = !document.activeElement || document.activeElement === document.body;
        if (lost && !shown && back.isConnected) back.focus({ preventScroll: true });
      });
    }
    // The fallback (a #<short> link's row) may be anywhere in the list: bring it into view, clear of the
    // sticky bar and the tab bar. What opened the sheet was on screen already and stays where it is.
    if (!fromOpener) back.scrollIntoView({ block: "center" });
  }

  // Escape: the dialog's own cancel – ours instead, so the parent decides (and the history entry goes).
  function oncancel(e) {
    e.preventDefault();
    onclose("escape");
  }
  // Closed by the browser anyway (an Escape it does not let us cancel): the parent hears it as Escape. The
  // close event comes a task later – after our own close() it may arrive when the sheet is open again
  // (closed and reopened in a quick row), so only a dialog that is really closed counts.
  function onnativeclose() {
    if (shown && open && !dialog.open) onclose("escape");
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
        <div class="sheet-titles">
          {@render kicker?.()}
          <h2 class="sheet-title" id="{uid}-title" tabindex="-1" bind:this={heading}>{title}</h2>
        </div>
        <button
          type="button"
          class="sheet-close"
          aria-label={t("sheet.close")}
          onclick={() => onclose("close")}><span aria-hidden="true">✕</span></button
        >
      </div>
    </div>
    <div class="sheet-body" use:scrollable>
      {@render children?.()}
    </div>
    {#if actions}
      <div class="sheet-actions">
        {@render actions()}
      </div>
    {/if}
  </div>
  {@render overlay?.()}
</dialog>
