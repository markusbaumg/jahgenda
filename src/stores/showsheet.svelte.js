/* The show sheet (PLAN §3.1 F, story S8): which show it shows and whether it is open. A row, a Mein-Plan
 * card's title, a calendar pill, a map popup and a #<short> link open it (src/stores/reveal.svelte.js);
 * src/components/sheet/ShowSheet.svelte renders it on the one sheet (Sheet.svelte), which pushes its Back
 * entry and hands the focus back on close. Closing it is one of the moments the install sheet may come on
 * its own (PLAN §5.6: «the first show sheet is closed»; install.trigger() keeps it to once per visit). */
import { install } from "./install.svelte.js";

function createShowSheet() {
  let current = $state.raw(null); // the show on the sheet (kept while it closes, so the content stays)
  let isOpen = $state(false);
  return {
    get current() {
      return current;
    },
    get isOpen() {
      return isOpen;
    },
    /** Open the sheet on show `s` (another show replaces the one on it). */
    openShow(s) {
      if (!s) return;
      current = s;
      isOpen = true;
    },
    close() {
      if (!isOpen) return;
      isOpen = false;
      install.trigger();
    },
  };
}

export const showSheet = createShowSheet();
