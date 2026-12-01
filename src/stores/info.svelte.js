/* The Info sheet (PLAN §3.1 J, story S7): open or not. «ⓘ Info» in the header and «Über Jahgenda · Kontakt ›»
 * at the list end open it; src/components/info/InfoSheet.svelte renders it on the one sheet
 * (src/components/sheet/Sheet.svelte), which pushes its Back entry and hands the focus back on close – to
 * `opener`, the control that was tapped: WebKit (Safari, every iPhone browser) focuses no button on a
 * click, so the focus would otherwise drop to the page's start (A8). */
function createInfo() {
  let open = $state(false);
  let opener = null;
  return {
    get open() {
      return open;
    },
    get opener() {
      return opener;
    },
    /** `from`: the control that opened it (the header button, the list-end link). */
    show(from = null) {
      opener = from;
      open = true;
    },
    close() {
      open = false;
    },
  };
}

export const info = createInfo();
