/* The note toast of the show sheet and Mein Plan (S8): «In deinem Plan ✓ – unten unter «Mein Plan»»,
 * «Link kopiert», «Gespeichert», or – when the copy failed – the show's link as selectable text. One at a
 * time, the newest wins. Every toast is role=status and stays at least 5 s (A13); the clock stops while it
 * is hovered or focused (WCAG 2.2.1), and one that carries a link stays longer, so it can be copied by hand.
 * src/components/Toast.svelte renders it – inside the open show sheet (a modal dialog makes the page under
 * it inert), on the page otherwise. Mein Plan's «Entfernen · Rückgängig» is UndoToast.svelte. */
export const TOAST_MS = 6000;
export const LINK_TOAST_MS = 15000;

function createToast() {
  let current = $state.raw(null); // { id, text, link }
  let seq = 0;
  let timer = 0;

  const ms = () => (current && current.link ? LINK_TOAST_MS : TOAST_MS);
  function hide() {
    clearTimeout(timer);
    current = null;
  }
  function resume() {
    clearTimeout(timer);
    if (current) timer = setTimeout(hide, ms());
  }

  return {
    /** { id, text, link } or null. */
    get current() {
      return current;
    },
    /** Show `text` (and a link to copy by hand) for TOAST_MS, or LINK_TOAST_MS with a link. */
    show(text, { link = "" } = {}) {
      if (!text) return;
      current = { id: ++seq, text, link };
      resume();
    },
    hide,
    /** The clock stops while the toast is hovered or focused, and runs again from the start after. */
    pause: () => clearTimeout(timer),
    resume,
  };
}

export const toast = createToast();
