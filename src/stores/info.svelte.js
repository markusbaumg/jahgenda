/* The Info sheet (PLAN §3.1 J, story S7): open or not. «ⓘ Info» in the header and «Über Jahgenda · Kontakt ›»
 * at the list end open it; src/components/info/InfoSheet.svelte renders it on the one sheet
 * (src/components/sheet/Sheet.svelte), which pushes its Back entry and hands the focus back on close. */
function createInfo() {
  let open = $state(false);
  return {
    get open() {
      return open;
    },
    show() {
      open = true;
    },
    close() {
      open = false;
    },
  };
}

export const info = createInfo();
