/* The elements the stores reach into (focus, scrolling, panel sizing) – one list instead of string literals
 * spread over the stores. Each id / class here is rendered by the component named next to it;
 * tests/test_contract.py (DomContract) fails when a component stops rendering one, so a rename cannot
 * silently break a store's focus or scroll handling. The e2e suite uses the same ids. */

export const ID = {
  filters: "filters", // FilterBar.svelte – the sticky form (its height is the scroll offset, --panel-top)
  q: "q", // FilterBar.svelte – the search field
  wherePanel: "where-panel", // WherePanel.svelte
  whenPanel: "when-panel", // WhenPanel.svelte
  toggleWhere: "toggle-where", // WhereToggle.svelte
  toggleWhen: "toggle-when", // WhenToggle.svelte
  views: "views", // App.svelte – the region of the tabs
  list: "list", // App.svelte – the list view
  status: "status", // Status.svelte
  results: "results", // ResultsRow.svelte – the result count
  planTitle: "plan-title", // PlanTab.svelte – the heading «Mein Plan» (focus after the last card went)
  undo: "undo", // UndoToast.svelte
  tabbar: "tabbar", // TabBar.svelte – fixed at the bottom: the fold the panels end above
};

export const CLASS = {
  resultsRow: "results-row", // ResultsRow.svelte
  chip: "chip", // WherePanel / WhenPanel / GenreChips
  show: "show", // Row.svelte – one row, with data-id = the show's id
  row: "row", // Row.svelte – the row's one button (opens the show sheet)
  planCard: "plan-card", // PlanTab.svelte – one card, with data-id = the show's id
  cardOpen: "card-open", // PlanTab.svelte – a card's title, the button that opens the show sheet
  pill: "pill", // Calendar.svelte – a show in a day cell of the grid (desktop), with data-id = the show's id
};

export const byId = (id) => document.getElementById(id);

/** The button of show `id` on the tab on screen, or null – where the focus goes when the show sheet closes
 * and no control opened it (a #<short> link): its row in the list, the calendar's day list (phones) or the
 * map's «Ohne Standort» list (Row.svelte), its pill in the calendar grid (desktop), its Mein-Plan card's
 * title. Only the tab on screen renders its rows, and of the calendar's two only one is displayed: the
 * first one that is. */
export function rowOf(id) {
  const key = `[data-id="${CSS.escape(id)}"]`;
  const found = document.querySelectorAll(
    [
      `#${ID.views} .${CLASS.show}${key} .${CLASS.row}`,
      `#${ID.views} .${CLASS.pill}${key}`,
      `.${CLASS.planCard}${key} .${CLASS.cardOpen}`,
    ].join(", "),
  );
  return [...found].find((el) => el.getClientRects().length > 0) || null;
}

/** The Mein-Plan card of show `id` (PlanTab.svelte), or null. */
export const planCardOf = (id) => document.querySelector(`.${CLASS.planCard}[data-id="${CSS.escape(id)}"]`);
