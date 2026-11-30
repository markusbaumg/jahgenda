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
};

export const byId = (id) => document.getElementById(id);

/** The button of the list row of show `id` (Row.svelte), or null – where the focus goes when the show sheet
 * closes and nothing opened it (a #<short> link). */
export const rowOf = (id) =>
  document.querySelector(`#${ID.list} .${CLASS.show}[data-id="${CSS.escape(id)}"] .${CLASS.row}`);

/** The Mein-Plan card of show `id` (PlanTab.svelte), or null. */
export const planCardOf = (id) => document.querySelector(`.${CLASS.planCard}[data-id="${CSS.escape(id)}"]`);
