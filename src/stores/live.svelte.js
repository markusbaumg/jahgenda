/* Live regions (story #33, M6): what the screen reader hears without moving the focus.
 * - #results-live: the hidden status of the filter line («2 Shows · Dieses Wochenende · Bern & Solothurn»,
 *   «81 Shows, Filter zurückgesetzt»), rendered by ResultLine.svelte from the filter store (S9, A10).
 * - #feedback: the feedback words of the copy buttons («Kopiert», «Link kopiert»), cleared first so the
 *   same word is announced again. (The toasts are role=status themselves, Toast.svelte.) */

function createLive() {
  let feedback = $state("");
  let timer = 0;

  return {
    /** The text of #feedback. */
    get feedback() {
      return feedback;
    },
    /** Announce a feedback word; the same word twice in a row is heard twice. */
    announce(word) {
      if (!word) return;
      feedback = "";
      clearTimeout(timer);
      timer = setTimeout(() => (feedback = word), 30);
    },
  };
}

export const live = createLive();
