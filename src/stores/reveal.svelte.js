/* Show links (#<short hash or id>, PLAN §6): the link opens that show's sheet over the tab on screen (Liste
 * unless the link says #view=…); the filters stay as they are. The address goes back to the filter state
 * right away (the hash is plumbing, §6), and the sheet pushes its own Back entry (Sheet.svelte), so Back or
 * ✕ leaves the page as it was. A show that is gone says so in the link note («Diese Show ist nicht mehr in
 * der Agenda …», LinkNote.svelte) instead of silently showing everything.
 *
 * #m=… (an old list link, stripped by UrlState.svelte) and #view=… (the tab) are no show links; a filter
 * hash (#q=…&wo=…) is none either. */
import { untrack } from "svelte";
import { agenda } from "./agenda.svelte.js";
import { ui } from "./filters.svelte.js";
import { showSheet } from "./showsheet.svelte.js";
import { parseHash } from "../lib/index.js";

export const reveal = $state({
  note: "", // a message key of src/i18n: «Diese Show ist nicht mehr in der Agenda …»
});

// The show token in the hash, if the hash names one (not a list, not a filter state, not the view only).
function hashShowId(hash = location.hash) {
  const h = parseHash(hash);
  if (h.mine || !h.id || h.id.includes("=")) return "";
  return h.id;
}

// The address without the show token: the view and the filters as the filter store writes them.
function dropShowToken() {
  const view = parseHash(location.hash).view;
  history.replaceState(
    history.state,
    "",
    location.pathname + location.search + (view && view !== "list" ? `#view=${view}` : ""),
  );
  ui.syncFilterHash();
}

export function revealFromHash() {
  if (agenda.loadState !== "ready") return;
  const token = hashShowId();
  if (!token) return;
  const target = agenda.findShow(token);
  if (!target) {
    // An in-page anchor (the skip links) is no show link.
    if (document.getElementById(token)) return;
    reveal.note = "link.stale";
    dropShowToken();
    return;
  }
  reveal.note = "";
  dropShowToken();
  showSheet.openShow(target);
}

// Wire it up once: on hashchange, and after every successful load.
let wired = false;
export function initReveal() {
  if (wired) return;
  wired = true;
  window.addEventListener("hashchange", revealFromHash);
  $effect.root(() => {
    // Every successful load (the first one, a retry) opens the linked show.
    $effect(() => {
      if (agenda.loadState === "ready") untrack(revealFromHash);
    });
  });
}
