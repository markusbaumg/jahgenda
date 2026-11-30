<script>
  /* The note toast (src/stores/toast.svelte.js): «In deinem Plan ✓ – unten unter «Mein Plan»», «Link
   * kopiert», «Gespeichert», or the show's link as selectable text when copying failed. Rendered twice –
   * on the page and inside the show sheet (`inSheet`: a modal dialog makes the page under it inert) – and
   * shown by the one where the visitor is. role=status, at least 5 s, the clock stops while it is hovered
   * or focused (A13). Shown first, then filled: a live region announces only what changes while it is
   * visible; while it is hidden it holds no text. */
  import { tick } from "svelte";
  import { toast } from "../stores/toast.svelte.js";
  import { showSheet } from "../stores/showsheet.svelte.js";

  let { inSheet = false } = $props();

  const here = $derived(Boolean(toast.current) && inSheet === showSheet.isOpen);
  let text = $state("");
  let link = $state("");
  $effect(() => {
    const c = here ? toast.current : null;
    text = "";
    link = "";
    if (!c) return;
    tick().then(() => {
      if (toast.current !== c) return;
      text = c.text;
      link = c.link;
    });
  });
</script>

<div
  class="toast note-toast{inSheet ? ' in-sheet' : ''}"
  role="status"
  hidden={!here}
  onpointerenter={toast.pause}
  onfocusin={toast.pause}
  onpointerleave={toast.resume}
  onfocusout={toast.resume}
>
  {#if text}<span>{text}</span>{/if}{#if link}<a class="toast-link" href={link}>{link}</a>{/if}
</div>
