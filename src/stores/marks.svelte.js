/* Meine Shows (§7 S5, story #33 M3), ported from the «Meine Shows» and «Listenmodus» sections of app.js.
 *
 * - The star is Merken on / off; the state «Interessiert | Ich gehe» is a separate two-segment toggle
 *   inside every marked row – nothing cycles, so a tap never un-marks by accident. A long press on the
 *   star is the shortcut straight to «Ich gehe» (with the echo). Un-marking shows a toast with
 *   Rückgängig (8 s, the clock stops while it is hovered or focused).
 * - Marks live only in this browser (jahStore, key MARKS); without storage they last for the page view.
 * - The list mode: ★ in the toolbar shows only the own list. The filters are bypassed, not cleared:
 *   search, Wo, genre, Wann and the view come back 1:1 on close (✕ «Zurück zur Agenda», Esc, Back, ★).
 *   The agenda store renders exactly the list (agenda.setListSource), the filter store sees ui.listMode.
 * - The list panel: Kalender (.ics). Sharing the list (#m=… links, a friend's list, «Alle merken») is cut
 *   (2026-11-30); an old #m= link is stripped by src/components/filters/UrlState.svelte. */
import { flushSync } from "svelte";
import { agenda } from "./agenda.svelte.js";
import { ui } from "./filters.svelte.js";
import { nav } from "./history.js";
import { install } from "./install.svelte.js";
import { live } from "./live.svelte.js";
import { vevent, icsWrap } from "../lib/index.js";
import { showUrl, downloadIcs } from "../lib/actions.js";
import { ID, byId as el, starOf } from "../lib/dom.js";
import { FLASH_MS } from "./feedback.svelte.js";
import { t } from "../i18n/core.js";

// Getters: the words follow the page's language (src/i18n).
export const MARK_LABEL = {
  get ""() {
    return t("mark.label");
  },
  get interested() {
    return t("mark.labelInterested");
  },
  get going() {
    return t("mark.labelGoing");
  },
};
// Tooltip of the star button: what a click does.
export const MARK_TITLE = {
  get ""() {
    return t("mark.title");
  },
  get interested() {
    return t("mark.unmark");
  },
  get going() {
    return t("mark.unmark");
  },
};
const STATE_WORD = {
  get interested() {
    return t("row.interested");
  },
  get going() {
    return t("row.going");
  },
};
const UNDO_MS = 8000;
export const LONG_PRESS = 500;

const jah = () => (typeof window !== "undefined" ? window.jahStore : null);
const reducedMotion = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

// Only well-formed entries; anything else in storage is ignored.
function loadMarks() {
  const out = {};
  const store = jah();
  const raw = store ? store.get(store.KEYS.MARKS, {}) : {};
  for (const [id, st] of Object.entries(raw || {})) if (st === "interested" || st === "going") out[id] = st;
  return out;
}

function createMarks() {
  let marks = $state.raw(loadMarks()); // { id: "interested" | "going" }, replaced on every change
  let mineOnly = $state(false); // ★ Meine Shows is on
  let undo = $state.raw(null); // { id, state, mineOnly, title } – the toast «‹Titel› entfernt»
  let starWords = $state.raw({}); // id → the feedback word next to a row's star
  const starTimers = {};
  let undoTimer = 0;

  const listMode = $derived(mineOnly);
  const markedShows = $derived(agenda.shows.filter((s) => marks[s.id]));
  const listMap = $derived(mineOnly ? marks : null);
  const listShows = $derived(listMap ? agenda.shows.filter((s) => listMap[s.id]) : []);

  agenda.setListSource(() => (listMap ? { ids: listMap } : null));

  function save() {
    const store = jah();
    if (store) store.set(store.KEYS.MARKS, marks);
  }

  // The feedback word next to a row's star («Gemerkt», «Entfernt», «Ich gehe» …), mirrored into #feedback.
  function flashStar(id, word) {
    if (!id || !word) return;
    live.announce(word);
    starWords = { ...starWords, [id]: word };
    clearTimeout(starTimers[id]);
    starTimers[id] = setTimeout(() => {
      const { [id]: _, ...rest } = starWords;
      starWords = rest;
    }, FLASH_MS);
  }

  // Echo (§4, gesture 2): three ghost stars scale 1 → 1.8 and fade, 120 ms apart – only on «Ich gehe».
  function echo(id) {
    if (reducedMotion()) return;
    flushSync();
    const star = starOf(id);
    const icon = star && star.querySelector("svg");
    if (!icon) return;
    for (let i = 0; i < 3; i++) {
      const g = document.createElement("i");
      g.className = "echo";
      g.setAttribute("aria-hidden", "true");
      g.style.animationDelay = `${i * 120}ms`;
      g.innerHTML = icon.outerHTML;
      star.appendChild(g);
      g.addEventListener("animationend", () => g.remove(), { once: true });
      setTimeout(() => g.remove(), 1500); // whatever happens to the animation
    }
  }

  // Set a show's mark ("" removes it). In the Meine-Shows list an un-marked row leaves; the last one
  // closes the list (its history entry with it).
  function setMark(s, next) {
    const prev = marks[s.id] || "";
    if (next === prev) return;
    const m = { ...marks };
    if (next) m[s.id] = next;
    else delete m[s.id];
    if (mineOnly && !next) {
      ui.keepFocus(() => {
        marks = m;
        save();
        if (!agenda.shows.some((x) => m[x.id])) {
          nav.popOverlay(); // the last mark went: the list closes, its history entry with it
          mineOnly = false;
        }
      });
      return;
    }
    marks = m;
    save();
    if (next === "going" && prev !== "going") echo(s.id);
  }

  // --- The star and the state toggle in a row --------------------------------------------------------
  function toggleStar(s) {
    if (marks[s.id]) unmark(s);
    else {
      setMark(s, "interested");
      flashStar(s.id, t("mark.marked"));
      install.trigger(); // the first ★ of a visit may bring the install sheet (PLAN §5.6)
    }
  }
  // A pressed segment stays pressed: the toggle never un-marks (that is the star's job).
  function setState(s, next) {
    if (marks[s.id] === next) return;
    setMark(s, next);
    if (next === "interested") flashStar(s.id, STATE_WORD[next]);
  }
  // Long press on the star: «Ich gehe» in one go.
  function longPress(s) {
    if (marks[s.id] === "going") return;
    setMark(s, "going");
    flashStar(s.id, t("row.going"));
    install.trigger();
  }

  // --- Undo toast «‹Titel› entfernt · Rückgängig» (WCAG 2.2.1: the clock stops while the toast is hovered
  // or focused): one at a time, the newest un-mark wins. ---------------------------------------------
  function unmark(s) {
    const state = marks[s.id];
    if (!state) return;
    clearTimeout(undoTimer);
    undo = { id: s.id, state, mineOnly, title: s.title };
    setMark(s, "");
    flashStar(s.id, t("mark.removed"));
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
    // The focus never vanishes with the toast: back to the row's star (or the ★ in the bar).
    const toast = el(ID.undo);
    if (toast && toast.contains(document.activeElement)) {
      const star = id && starOf(id);
      (star || el(ID.toggleMine)).focus({ preventScroll: true });
    }
  }
  function restore() {
    if (!undo) return;
    const { id, state, mineOnly: wasMine } = undo;
    const s = agenda.shows.find((x) => x.id === id);
    hideUndo();
    if (!s) return;
    // The list was left because its last show went: open it again.
    if (wasMine && !mineOnly) {
      mineOnly = true;
      nav.pushOverlay("mine");
    }
    if (listMode) {
      marks = { ...marks, [s.id]: state };
      save();
    } else setMark(s, state);
    flushSync();
    flashStar(s.id, t("mark.again"));
  }

  // --- The list mode --------------------------------------------------------------------------------
  // Fold Wo/Wann away when the list comes up; their settings survive. Without popping the history entry:
  // the list mode took it over (pushOverlay("mine")).
  function foldPanel() {
    if (ui.openPanel) nav.quietly(() => ui.setPanel(null));
  }
  const scrollToList = () => {
    const panel = el(ID.minePanel);
    ui.scrollUnderBar(!panel || panel.hidden ? el(ID.views) : panel);
  };

  // The ★ in the toolbar. Returns the word the button says when there is nothing to show yet.
  function toggleMine() {
    if (!markedShows.length) return t("mine.first");
    // The list is a full-screen mode with its own «Zurück»: Back closes it like a panel (one entry; an
    // open Wo/Wann panel's entry is taken over, the panel folds away).
    const on = !mineOnly;
    if (on) nav.pushOverlay("mine");
    else nav.popOverlay();
    ui.applyFilter(
      () => {
        mineOnly = on;
        if (on) foldPanel();
      },
      // The list action (Kalender) and the rows come up under the bar.
      () => mineOnly && scrollToList(),
    );
    return "";
  }

  function closeListMode() {
    if (!listMode) return;
    nav.popOverlay(); // the ★ entry goes with the list
    ui.applyFilter(() => {
      mineOnly = false;
    });
    const toggle = el(ID.toggleMine);
    (toggle && !toggle.hidden ? toggle : el(ID.q))?.focus({ preventScroll: true });
  }

  // --- The .ics of the list ---------------------------------------------------------------------------
  function saveListIcs() {
    downloadIcs(
      icsWrap(
        listShows.flatMap((s) =>
          vevent(s, { url: showUrl(s), status: listMap[s.id] === "going" ? "CONFIRMED" : "TENTATIVE" }),
        ),
      ),
      t("mine.icsFile"),
    );
  }

  // --- Wiring: Back closes ★ Meine Shows, Esc closes the list. -----------------------------------------
  let started = false;
  function start() {
    if (started || typeof window === "undefined") return;
    started = true;
    nav.registerOverlay("mine", {
      isOpen: () => mineOnly,
      keepOnOwnEntry: true, // returning from a view switch made while the list was open
      close: () => {
        ui.applyFilter(() => {
          mineOnly = false;
        });
        el(ID.toggleMine)?.focus({ preventScroll: true });
      },
    });
    // Capture phase, so that the Wo/Wann panels (which own Esc while open) go first.
    document.addEventListener(
      "keydown",
      (e) => {
        if (e.key !== "Escape" || !listMode || ui.openPanel) return;
        closeListMode();
      },
      true,
    );
  }

  return {
    get marks() {
      return marks;
    },
    mark: (id) => marks[id] || "",
    get mineOnly() {
      return mineOnly;
    },
    get listMode() {
      return listMode;
    },
    get markedCount() {
      return markedShows.length;
    },
    get listShows() {
      return listShows;
    },
    get undo() {
      return undo;
    },
    starWord: (id) => starWords[id] || "",
    toggleStar,
    setState,
    longPress,
    unmark,
    restore,
    hideUndo,
    undoClock,
    stopUndoClock,
    toggleMine,
    closeListMode,
    saveListIcs,
    start,
  };
}

export const mine = createMarks();
