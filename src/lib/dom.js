/* The elements the stores reach into (focus, scrolling) – one list instead of string literals
 * spread over the stores. Each id / class here is rendered by the component named next to it;
 * tests/test_contract.py (DomContract) fails when a component stops rendering one, so a rename cannot
 * silently break a store's focus or scroll handling. The e2e suite uses the same ids. */

export const ID = {
  top: "top", // Header.svelte – the header (its lockup leaving the screen brings the logo into the filter line)
  filters: "filters", // FilterBar.svelte – the sticky filter line (its height is the scroll offset)
  q: "q", // FilterBar.svelte – the search field
  searchOpen: "search-open", // FilterBar.svelte – «Suche»: opens the search field
  toggleWhen: "toggle-when", // FilterBar.svelte – «Wann»: opens WhenSheet.svelte (the focus after a reset)
  toggleWhere: "toggle-where", // FilterBar.svelte – «Wo»: opens WhereSheet.svelte
  toggleWhat: "toggle-what", // FilterBar.svelte – «Was»: opens WhatSheet.svelte
  views: "views", // App.svelte – the region of the tabs
  list: "list", // App.svelte – the list view
  status: "status", // Status.svelte
  results: "results", // ResultLine.svelte – «3 Shows · … · Zurücksetzen», while filtering
  planTitle: "plan-title", // PlanTab.svelte – the heading «Mein Plan» (focus after the last card went)
  undo: "undo", // UndoToast.svelte
  tabbar: "tabbar", // TabBar.svelte – fixed at the bottom
  stepBack: "step-back", // StepBack.svelte – «‹ Zurück» on a tab a sheet led to (the focus after the step)
};

export const CLASS = {
  lockup: "logo", // Header.svelte – the lockup (h1): out of view → the logo in the filter line (FilterBar.svelte)
  homeLink: "logo-link", // Header.svelte – the lockup's link: the focus after the filter line's «nach oben»
  resultLine: "result-line", // ResultLine.svelte
  show: "show", // Row.svelte – one row, with data-id = the show's id
  row: "row", // Row.svelte – the row's one button (opens the show sheet)
  planCard: "plan-card", // PlanTab.svelte – one card, with data-id = the show's id
  cardOpen: "card-open", // PlanTab.svelte – a card's title, the button that opens the show sheet
};

export const byId = (id) => document.getElementById(id);

/** The button of show `id` on the tab on screen, or null – where the focus goes when the show sheet closes
 * and no control opened it (a #<short> link): its row in the list or under the calendar (Row.svelte), its
 * Mein-Plan card's title. Only the tab on screen renders its rows: the first one displayed. */
export function rowOf(id) {
  const key = `[data-id="${CSS.escape(id)}"]`;
  const found = document.querySelectorAll(
    [`#${ID.views} .${CLASS.show}${key} .${CLASS.row}`, `.${CLASS.planCard}${key} .${CLASS.cardOpen}`].join(
      ", ",
    ),
  );
  return [...found].find((el) => el.getClientRects().length > 0) || null;
}

/** The Mein-Plan card of show `id` (PlanTab.svelte), or null. */
export const planCardOf = (id) => document.querySelector(`.${CLASS.planCard}[data-id="${CSS.escape(id)}"]`);
