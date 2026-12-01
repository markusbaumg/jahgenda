/* Mein Plan (PLAN §5.1, story S8): the shows this browser (or this installed app) plans to go to. Replaces
 * the star and Meine Shows. The rules are pure, in src/lib/plan.js (tests/plan.test.mjs).
 *
 * - «＋ In meinen Plan» in the show sheet plans a show, «✓ In deinem Plan» takes it out again; the list
 *   marks a planned row with a gold edge and ✓ (Row.svelte). The Mein-Plan tab (PlanTab.svelte) lists the
 *   upcoming planned shows; the tab badge counts exactly those. «Entfernen» on a card shows the undo toast
 *   (UndoToast.svelte, 8 s, the clock stops while it is hovered or focused).
 * - Stored in jahStore under «marks» (any value counts as planned; new entries are "interested", so a
 *   rollback to the old build still reads them) and «marks.missing» (since when a planned id is missing
 *   from the data). After every good load – online, real data, at least one show – a past show goes 30
 *   days after its day and a missing id 30 days after it went missing; a failed, offline or mock load
 *   never prunes. Without storage the plan lasts for the page view.
 * - The first plan: a toast «In deinem Plan ✓ – unten unter «Mein Plan»» (once per visit, when the plan
 *   was empty), unless the install sheet comes instead (install.wouldAuto, §5.1). Every plan is a moment
 *   the install sheet may come (install.trigger). */
import { flushSync, untrack } from "svelte";
import { agenda } from "./agenda.svelte.js";
import { install } from "./install.svelte.js";
import { toast } from "./toast.svelte.js";
import { PLANNED, readPlan, readMissing, prunePlan, upcomingPlanned } from "../lib/plan.js";
import { ID, byId, planCardOf } from "../lib/dom.js";
import { t } from "../i18n/core.js";

const UNDO_MS = 8000;

const jah = () => (typeof window !== "undefined" ? window.jahStore : null);
const key = (name, fallback) => {
  const s = jah();
  return (s && s.KEYS && s.KEYS[name]) || fallback;
};

function createPlan() {
  const store = jah();
  let marks = $state.raw(readPlan(store ? store.get(key("MARKS", "marks"), {}) : {})); // { id: value }
  let undo = $state.raw(null); // { id, value, title } – the toast «‹Titel› entfernt · Rückgängig»
  let undoTimer = 0;
  let toldThisVisit = false;

  const upcoming = $derived(upcomingPlanned(marks, agenda.shows));

  function save() {
    const s = jah();
    if (s) s.set(key("MARKS", "marks"), marks);
  }

  // After every good load (lastLoaded moves only then): prune what is long past or long gone.
  function prune() {
    if (!agenda.online || agenda.dataSource === "mock" || !agenda.shows.length) return;
    const s = jah();
    const missingKey = key("MARKS_MISSING", "marks.missing");
    const missing = readMissing(s ? s.get(missingKey, {}) : {});
    const r = prunePlan(marks, missing, agenda.shows, agenda.today);
    if (!r.changed) return;
    marks = r.marks;
    save();
    if (!s) return;
    if (Object.keys(r.missing).length) s.set(missingKey, r.missing);
    else s.remove(missingKey);
  }
  if (typeof window !== "undefined")
    $effect.root(() => {
      $effect(() => {
        if (agenda.loadState === "ready" && agenda.lastLoaded) untrack(prune);
      });
    });

  function add(s) {
    if (!s || marks[s.id]) return;
    const first = Object.keys(marks).length === 0;
    marks = { ...marks, [s.id]: PLANNED };
    save();
    const installComes = install.wouldAuto();
    install.trigger();
    if (first && !toldThisVisit && !installComes) {
      toldThisVisit = true;
      toast.show(t("plan.toast"));
    }
  }
  function drop(id) {
    if (!marks[id]) return;
    const { [id]: _, ...rest } = marks;
    marks = rest;
    save();
  }

  // --- «Entfernen» on a card, with «Rückgängig» (one at a time, the newest wins) ------------------------
  function remove(s) {
    const value = marks[s.id];
    if (!value) return;
    clearTimeout(undoTimer);
    undo = { id: s.id, value, title: s.title };
    drop(s.id);
    undoClock();
  }
  function undoClock() {
    if (!undo) return;
    clearTimeout(undoTimer);
    undoTimer = setTimeout(hideUndo, UNDO_MS);
  }
  const stopUndoClock = () => clearTimeout(undoTimer);
  function hideUndo() {
    clearTimeout(undoTimer);
    const id = undo && undo.id;
    undo = null;
    // The focus never vanishes with the toast: to the card of the show (back in the plan), else the tab.
    const toastEl = byId(ID.undo);
    if (toastEl && toastEl.contains(document.activeElement)) {
      flushSync();
      const card = id && planCardOf(id);
      const target = (card && card.querySelector("button")) || byId(ID.planTitle);
      if (target) target.focus({ preventScroll: true });
    }
  }
  function restore() {
    if (!undo) return;
    const { id, value } = undo;
    marks = { ...marks, [id]: value };
    save();
    hideUndo();
  }

  return {
    get marks() {
      return marks;
    },
    has: (id) => Boolean(marks[id]),
    /** The upcoming planned shows, in date order: the tab's cards. */
    get upcoming() {
      return upcoming;
    },
    /** The tab badge: exactly the cards the tab lists. */
    get count() {
      return upcoming.length;
    },
    get undo() {
      return undo;
    },
    /** The sheet's button: plan, or take it out again. */
    toggle(s) {
      if (!s) return;
      if (marks[s.id]) drop(s.id);
      else add(s);
    },
    add,
    remove,
    restore,
    hideUndo,
    undoClock,
    stopUndoClock,
  };
}

export const plan = createPlan();
