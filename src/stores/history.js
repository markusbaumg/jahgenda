/* History and scroll restoration (story #33, M6; was the «History» section of app.js).
 *
 * The Back button (or swipe) closes an open sheet instead of leaving the site – the reflex on phones.
 * Overlays push one entry each; tabs and filters never do (PLAN §5.5: they live in the hash, written with
 * replaceState – the installed iPhone app has no Back button, and a tab must never need one).
 *
 * Every entry the page writes carries { jah: 1, view, overlay?, sy? }. The areas plug in:
 *   nav.setView(() => view)                          the tab the entries record
 *   nav.registerOverlay("name", { isOpen, close })   an overlay: Back closes it (close(state) runs with
 *                                                    nav.fromHistory true, so it must not call popOverlay)
 *   nav.registerOverlay("sheet:…", { isOpen, close, keepOnOwnEntry: true })
 *                                                    a sheet: stays open when the entry landed on is its
 *                                                    own (a sheet opened over it was the one to close)
 *   nav.on("view", (view) => …)                      an entry of ours with another tab: switch to it
 *   nav.on("foreign", () => stop?)                   an entry the page did not write (a URL typed, a link
 *                                                    tapped in this tab): apply a state hash; return true
 *                                                    when a show or list link is left to the hashchange
 *   nav.on("settle", () => …)                        after every Back: syncFilterHash()
 *   nav.on("ownBack", () => …)                       after our own history.back() (popOverlay): a filter
 *                                                    picked while a Wann / Wo / Was sheet was open lived
 *                                                    on the entry just left – syncFilterHash()
 * and call nav.pushOverlay(name) when an overlay opens, nav.popOverlay() when it closes by ×/Esc/outside
 * click and nav.replaceView(url) for a tab switch (the current entry rewritten, never a new one). There are no
 * jumps between tabs (S10): a calendar day's rows, a map pin's venue sheet and the show sheet all open where
 * they are. nav.whenSettled(fn) runs fn once our own history.back() has landed (at once when none is on its
 * way): a tab switch right after a sheet closed must rewrite the entry under the sheet, not the sheet's own.
 *
 * An overlay without `stack` takes over the entry of an overlay that is open already (one entry for both).
 * A sheet stacks instead – nav.pushOverlay(name, { stack: true }), nav.popOverlay(name) – so Back closes
 * only the top sheet and whatever was open under it (the Info sheet under the install sheet) keeps its own
 * entry. A push while our own history.back() is still on its way waits until it has landed: that back()
 * would otherwise take the new entry instead of the old one.
 *
 * Scroll: reload, tab restore (iOS evicts tabs freely) and Back from log.html. Left to the browser, the
 * scroll offset is restored into the skeleton page (clamped to its bottom, footer in view) and scroll
 * anchoring then keeps the footer in view while the list is inserted above it – the visitor lands in April.
 * So the offset travels in the history entry (written when the scrolling stops and when the page goes
 * away) and is restored after the first render (nav.restoreScroll), before a show link (if any) takes over.
 *
 * Plain JS (no runes): the window is injectable, so tests/history.test.mjs runs it in node. */

export function createNav(win = typeof window === "undefined" ? null : window) {
  const hooks = { view: [], foreign: [], settle: [], ownBack: [] };
  const overlays = new Map(); // name → { isOpen, close, keepOnOwnEntry }
  let viewOf = () => "list";
  let overlayEntry = false; // the current entry is one we pushed for an overlay
  let pendingBack = 0; // history.back() calls of our own: their popstate must not close what opened since
  let waiting = []; // { name, stack }: pushes held back until our own back() has landed
  let settled = []; // functions waiting for our own back() to land (whenSettled)
  let fromHistory = false; // closing because the visitor went back, not by ×/Esc/outside click
  let savedScrollY = 0;
  let started = false;
  let scrollMemo = 0;

  const h = () => win.history;
  const state = (extra) => ({ jah: 1, view: viewOf(), ...extra });

  function rememberScroll() {
    const st = h().state;
    const y = Math.round(win.scrollY);
    if (!st || !st.jah || st.sy === y) return;
    try {
      h().replaceState({ ...st, sy: y }, "");
    } catch {
      /* Safari caps replaceState at 100 per 30 s – then the last written offset stands */
    }
  }

  function onPop(e) {
    if (pendingBack > 0) {
      pendingBack--;
      // Landed on the entry of an overlay still open (the Info sheet under a sheet that closed) or a plain one.
      const under = e.state && e.state.jah && e.state.overlay && overlays.get(e.state.overlay);
      overlayEntry = Boolean(under && under.isOpen());
      for (const fn of hooks.ownBack) fn();
      if (!pendingBack) {
        flushWaiting();
        const due = settled;
        settled = [];
        for (const fn of due) fn();
      }
      return;
    }
    const st = e.state && e.state.jah ? e.state : null;
    fromHistory = true;
    let keep = false;
    try {
      // Back behaves like Escape for whatever is open; an overlay whose own entry this is stays.
      for (const [name, o] of overlays) {
        if (!o.isOpen()) continue;
        if (o.keepOnOwnEntry && st && st.overlay === name) keep = true;
        else o.close(st);
      }
    } finally {
      fromHistory = false;
    }
    overlayEntry = keep;
    if (st && st.view) for (const fn of hooks.view) fn(st.view);
    // An entry without our state is a navigation the page did not make: a state hash is applied there; a
    // show or list link is left for the hashchange that follows instead of being written over.
    if (!st && hooks.foreign.some((fn) => fn() === true)) return;
    for (const fn of hooks.settle) fn();
  }

  function pushOverlay(name, { stack = false } = {}) {
    if (pendingBack > 0) {
      waiting.push({ name, stack });
      return;
    }
    // WebKit keeps the restoration mode per entry: one a fragment link wrote (a skip link, a #<short> link
    // followed in the open tab) is «auto» again, and Back onto it would scroll to where it was left – away
    // from the row a closing show sheet just brought into view. Manual on the entry under the overlay;
    // the new one copies it.
    if ("scrollRestoration" in h()) h().scrollRestoration = "manual";
    if (overlayEntry && !stack) h().replaceState(state({ overlay: name }), "");
    else h().pushState(state({ overlay: name }), "");
    overlayEntry = true;
  }
  // The held-back pushes, for the overlays still open (one that closed in the meantime needs no entry).
  function flushWaiting() {
    const due = waiting;
    waiting = [];
    for (const { name, stack } of due) {
      const o = overlays.get(name);
      if (!o || o.isOpen()) pushOverlay(name, { stack });
    }
  }

  return {
    /** Take over the history: manual scroll restoration, our state on the entry, the listeners. Once. */
    start() {
      if (started || !win) return;
      started = true;
      if ("scrollRestoration" in h()) h().scrollRestoration = "manual";
      const st = h().state;
      savedScrollY = st && st.jah ? Number(st.sy) || 0 : 0;
      h().replaceState(state(), "");
      // Written once the scrolling stops (a reload discards what pagehide writes) and when the tab goes away.
      win.addEventListener(
        "scroll",
        () => {
          clearTimeout(scrollMemo);
          scrollMemo = setTimeout(rememberScroll, 400);
        },
        { passive: true },
      );
      win.addEventListener("pagehide", rememberScroll);
      win.document.addEventListener("visibilitychange", () => {
        if (win.document.visibilityState === "hidden") rememberScroll();
      });
      win.addEventListener("popstate", onPop);
    },
    /** The current view, recorded on every entry the page writes. */
    setView(fn) {
      viewOf = typeof fn === "function" ? fn : () => "list";
    },
    registerOverlay(name, o) {
      overlays.set(name, { keepOnOwnEntry: false, ...o });
    },
    on(kind, fn) {
      hooks[kind].push(fn);
      return () => (hooks[kind] = hooks[kind].filter((f) => f !== fn));
    },
    /** True while a Back closes things (an overlay's close must then not pop the entry again). */
    get fromHistory() {
      return fromHistory;
    },
    /** An overlay opened: one entry (an open overlay's entry is taken over; with stack: a new one on top). */
    pushOverlay,
    /** An overlay closed by ×, Escape or a click outside: its entry goes too (one Back then leaves). With
     * the name: an entry still waiting to be pushed is simply dropped. */
    popOverlay(name) {
      if (name !== undefined && waiting.some((w) => w.name === name)) {
        waiting = waiting.filter((w) => w.name !== name);
        return;
      }
      if (fromHistory || !overlayEntry) return;
      overlayEntry = false;
      pendingBack++;
      h().back();
    },
    /** Run `fn` once our own history.back() has landed – at once when none is on its way. */
    whenSettled(fn) {
      if (pendingBack > 0) settled.push(fn);
      else fn();
    },
    /** A tab switch: the current entry rewritten with the new tab (url undefined = keep the address). */
    replaceView(url) {
      h().replaceState(state(), "", url);
    },
    /** After the first render: back to the rows the visitor was looking at – unless a show or list link
     * takes over. Returns true when it scrolled (the scroll is the page's, not the visitor's). */
    restoreScroll({ id = "", mine = "" } = {}) {
      const y = savedScrollY;
      savedScrollY = 0;
      if (!y || id || mine) return false;
      win.scrollTo(0, y);
      return true;
    },
  };
}

export const nav = createNav();
