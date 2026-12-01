// The Back-button contract of src/stores/history.js (story #33, M6; PLAN S7), run against a fake window:
// overlays push one entry each, ×/Esc pops it again (one Back then leaves), Back closes what is open, a sheet
// survives a Back onto its own entry (one stacked on it closes), a tab switch never pushes, the tab travels
// on the entries, there are no jumps between tabs (S10), the scroll offset is restored, and a sheet that leads to
// another tab is a step: Back comes back to it.
import { test } from "node:test";
import assert from "node:assert/strict";
import { createNav } from "../src/stores/history.js";

// asyncBack: back() moves at once but its popstate waits for win.land() – as in a browser, where a
// pushState can run between history.back() and its popstate.
function fakeWindow({ asyncBack = false } = {}) {
  const listeners = {};
  const entries = [{ state: null, url: "/" }];
  const inFlight = [];
  let i = 0;
  const win = {
    scrollY: 0,
    scrolled: [],
    addEventListener: (t, fn) => (listeners[t] = listeners[t] || []).push(fn),
    scrollTo: (x, y) => win.scrolled.push(y),
    document: { visibilityState: "visible", addEventListener: () => {} },
    history: {
      scrollRestoration: "auto",
      get state() {
        return entries[i].state;
      },
      get length() {
        return entries.length;
      },
      pushState(state, _t, url) {
        entries.splice(i + 1);
        entries.push({ state: structuredClone(state), url: url ?? entries[i].url });
        i++;
      },
      replaceState(state, _t, url) {
        entries[i] = { state: structuredClone(state), url: url ?? entries[i].url };
      },
      back() {
        if (i === 0) return;
        i--;
        // The browser fires popstate asynchronously; synchronously is enough for most of the contract.
        const fire = ((st) => () => {
          for (const fn of listeners.popstate || []) fn({ state: st });
        })(entries[i].state);
        if (asyncBack) inFlight.push(fire);
        else fire();
      },
    },
    land: () => inFlight.splice(0).forEach((fire) => fire()),
    get index() {
      return i;
    },
    entries,
  };
  return win;
}

test("a panel pushes one entry; Back closes it and stays on the page", () => {
  const win = fakeWindow();
  const nav = createNav(win);
  nav.start();
  assert.equal(win.history.scrollRestoration, "manual");
  let open = false;
  const closed = [];
  nav.registerOverlay("where", { isOpen: () => open, close: () => ((open = false), closed.push("where")) });
  open = true;
  nav.pushOverlay("where");
  assert.equal(win.entries.length, 2);
  assert.deepEqual(win.history.state, { jah: 1, view: "list", overlay: "where" });
  win.history.back();
  assert.equal(open, false);
  assert.deepEqual(closed, ["where"]);
  assert.equal(win.index, 0);
});

test("closing with × pops the entry again, without closing what opened since", () => {
  const win = fakeWindow();
  const nav = createNav(win);
  nav.start();
  let open = false;
  let settled = 0;
  let ownBack = 0;
  nav.registerOverlay("when", { isOpen: () => open, close: () => assert.fail("not a Back") });
  nav.on("settle", () => settled++);
  nav.on("ownBack", () => ownBack++);
  open = true;
  nav.pushOverlay("when");
  open = false;
  nav.popOverlay();
  assert.equal(win.index, 0); // one Back now leaves
  assert.equal(ownBack, 1);
  assert.equal(settled, 0);
  nav.popOverlay(); // nothing pushed any more: no second back()
  assert.equal(win.index, 0);
});

test("a second overlay takes over the first one's entry", () => {
  const win = fakeWindow();
  const nav = createNav(win);
  nav.start();
  nav.pushOverlay("where");
  nav.pushOverlay("mine");
  assert.equal(win.entries.length, 2);
  assert.equal(win.history.state.overlay, "mine");
});

test("Back while closing from history never pops twice", () => {
  const win = fakeWindow();
  const nav = createNav(win);
  nav.start();
  let open = true;
  nav.registerOverlay("where", {
    isOpen: () => open,
    close: () => {
      open = false;
      assert.equal(nav.fromHistory, true);
      nav.popOverlay(); // what a close by ✕ does – must be a no-op here
    },
  });
  nav.pushOverlay("where");
  win.entries.push({ state: null, url: "/" }); // a forward entry the extra back() would reveal
  win.history.back();
  assert.equal(win.index, 0);
  assert.equal(open, false);
});

test("a tab switch rewrites the current entry and never pushes one", () => {
  const win = fakeWindow();
  let view = "list";
  const nav = createNav(win);
  nav.setView(() => view);
  nav.start();
  view = "calendar";
  nav.replaceView("#view=calendar");
  view = "plan";
  nav.replaceView("#view=plan");
  assert.equal(win.entries.length, 1); // Back still leaves at once: the installed app has no Back button
  assert.deepEqual(win.history.state, { jah: 1, view: "plan" });
  assert.equal(win.entries[0].url, "#view=plan");
  nav.replaceView(); // no address: the one in the bar stays (a show link)
  assert.equal(win.entries[0].url, "#view=plan");
  assert.equal(nav.pushView, undefined); // the view switch's own entry is gone (PLAN S7)
});

// There are no jumps between tabs (S10): a calendar day's rows, a map pin's venue sheet and the show sheet
// open where they are. «Auf der Karte zeigen» closes the show sheet and switches the tab once the sheet's
// back() has landed, so the tab is written into the entry under the sheet, not into the sheet's own.
test("no jumps; whenSettled runs once our own back() has landed, at once when none is on its way", () => {
  const win = fakeWindow({ asyncBack: true });
  let view = "list";
  const nav = createNav(win);
  nav.setView(() => view);
  nav.start();
  assert.equal(nav.pushJump, undefined);
  const ran = [];
  nav.whenSettled(() => ran.push("at once"));
  assert.deepEqual(ran, ["at once"]);
  let sheet = true;
  nav.registerOverlay("sheet:show", {
    isOpen: () => sheet,
    close: () => (sheet = false),
    keepOnOwnEntry: true,
  });
  nav.pushOverlay("sheet:show", { stack: true });
  assert.equal(win.index, 1);
  sheet = false; // ✕ in the sheet …
  nav.popOverlay("sheet:show");
  nav.whenSettled(() => {
    view = "map"; // … then the tab switch
    nav.replaceView("#view=map");
  });
  assert.deepEqual(ran, ["at once"]); // the back() is still on its way: nothing ran
  assert.equal(win.entries[1].state.overlay, "sheet:show");
  win.land();
  assert.equal(win.index, 0);
  assert.deepEqual(win.history.state, { jah: 1, view: "map" }); // the entry under the sheet has the tab
  assert.equal(win.entries[0].url, "#view=map");
  assert.equal(win.entries[1].state.view, "list"); // the sheet's own entry (now forward) was left alone
});

test("an entry the page did not write goes to the foreign hook; true stops before settle", () => {
  const win = fakeWindow();
  const nav = createNav(win);
  nav.start();
  let settled = 0;
  let stop = true;
  nav.on("foreign", () => stop);
  nav.on("settle", () => settled++);
  win.entries.unshift({ state: null, url: "/#abc" }); // a link tapped in this tab before
  win.history.pushState({ jah: 1, view: "list" }, "");
  // Move to index 1 (our entry) and go back onto the foreign one.
  win.history.back();
  assert.equal(settled, 0);
  stop = false;
  win.history.pushState({ jah: 1, view: "list" }, "");
  win.history.back();
  assert.equal(settled, 1);
});

test("the scroll offset travels in the entry and is restored once, not under a show link", () => {
  const win = fakeWindow();
  win.entries[0].state = { jah: 1, view: "list", sy: 1234 };
  const nav = createNav(win);
  nav.start();
  assert.equal(nav.restoreScroll({ id: "k3f9zq" }), false);
  assert.deepEqual(win.scrolled, []);
  const win2 = fakeWindow();
  win2.entries[0].state = { jah: 1, view: "list", sy: 1234 };
  const nav2 = createNav(win2);
  nav2.start();
  assert.equal(nav2.restoreScroll({}), true);
  assert.deepEqual(win2.scrolled, [1234]);
  assert.equal(nav2.restoreScroll({}), false); // once
});

test("a sheet stacks on a sheet: Back closes only the top one, × leaves the one under it its own entry", () => {
  const win = fakeWindow();
  const nav = createNav(win);
  nav.start();
  let info = true; // the Info sheet …
  let sheet = false; // … and the install sheet its «So geht's» opens on top
  nav.registerOverlay("sheet:info", {
    isOpen: () => info,
    close: () => (info = false),
    keepOnOwnEntry: true,
  });
  nav.registerOverlay("sheet:a", { isOpen: () => sheet, close: () => (sheet = false), keepOnOwnEntry: true });
  nav.pushOverlay("sheet:info", { stack: true });
  sheet = true;
  nav.pushOverlay("sheet:a", { stack: true });
  assert.equal(win.entries.length, 3);
  win.history.back(); // Back: the top sheet goes, Info stays on its own entry
  assert.equal(sheet, false);
  assert.equal(info, true);
  assert.equal(win.index, 1);
  sheet = true;
  nav.pushOverlay("sheet:a", { stack: true });
  sheet = false;
  nav.popOverlay("sheet:a"); // ×: back onto Info's entry, which is still an overlay entry
  assert.equal(win.index, 1);
  assert.equal(info, true);
  info = false;
  nav.popOverlay("sheet:info"); // Info's ✕ takes its entry too: one Back now leaves
  assert.equal(win.index, 0);
  win.history.pushState({ jah: 1, view: "list", overlay: "sheet:info" }, "");
  info = true;
  win.history.back(); // Back from a single sheet: it closes
  assert.equal(info, false);
});

test("a push while our own back() is on its way waits until it has landed", () => {
  const win = fakeWindow({ asyncBack: true });
  const nav = createNav(win);
  nav.start();
  let where = true;
  let sheet = false;
  nav.registerOverlay("where", { isOpen: () => where, close: () => assert.fail("not a Back") });
  nav.registerOverlay("sheet:a", { isOpen: () => sheet, close: () => (sheet = false) });
  nav.pushOverlay("where");
  // The «App» pill, tapped with the Wo panel open: the panel closes on the same tap, then the sheet pushes.
  where = false;
  nav.popOverlay();
  sheet = true;
  nav.pushOverlay("sheet:a", { stack: true });
  assert.equal(win.index, 0); // nothing pushed yet: the back() would take it
  win.land();
  assert.equal(win.index, 1);
  assert.deepEqual(win.history.state, { jah: 1, view: "list", overlay: "sheet:a" });
  win.history.back(); // Back closes the sheet and stays on the page
  win.land();
  assert.equal(sheet, false);
  assert.equal(win.index, 0);
});

test("a held-back push is dropped when its sheet closes before the back() lands", () => {
  const win = fakeWindow({ asyncBack: true });
  const nav = createNav(win);
  nav.start();
  let sheet = false;
  nav.registerOverlay("sheet:a", { isOpen: () => sheet, close: () => (sheet = false) });
  nav.pushOverlay("where");
  nav.popOverlay();
  sheet = true;
  nav.pushOverlay("sheet:a", { stack: true });
  sheet = false;
  nav.popOverlay("sheet:a"); // its entry was never written: no second back()
  win.land();
  assert.equal(win.index, 0);
  assert.equal(win.entries.length, 2); // the panel's entry, now forward – nothing new pushed
});

test("whenSettled waits for our own back() to land, and runs at once when none is on its way", () => {
  const win = fakeWindow({ asyncBack: true });
  let view = "list";
  const nav = createNav(win);
  nav.setView(() => view);
  nav.start();
  const ran = [];
  nav.whenSettled(() => ran.push("now"));
  assert.deepEqual(ran, ["now"]);
  // «Bestimmter Tag?» in the Wann sheet (S9): the sheet closes (its entry goes back), then the tab switch
  // must rewrite the entry under it – not the sheet's own, which the back() is still leaving.
  nav.pushOverlay("sheet:when", { stack: true });
  nav.popOverlay("sheet:when");
  nav.whenSettled(() => {
    view = "calendar";
    nav.replaceView("#view=calendar");
    ran.push("tab");
  });
  assert.deepEqual(ran, ["now"]); // still on the sheet's entry
  win.land();
  assert.deepEqual(ran, ["now", "tab"]);
  assert.equal(win.index, 0);
  assert.deepEqual(win.history.state, { jah: 1, view: "calendar" });
  assert.equal(win.entries[0].url, "#view=calendar");
});

// A sheet that leads to another tab is a step (nav.step): Back comes back to the tab under the sheet, its
// offset and that sheet open again, then closes it, then leaves – it once left the site at once.
test("a step: the sheet's entry goes, the entry under it is marked, the tab gets an entry of its own", () => {
  const win = fakeWindow({ asyncBack: true });
  win.scrollY = 480;
  let view = "list";
  const nav = createNav(win);
  nav.setView(() => view);
  const switched = [];
  nav.on("view", (v) => {
    view = v;
    switched.push(v);
    nav.replaceView(v === "list" ? "/" : `#view=${v}`); // what the filter store's setView does
  });
  const reopened = [];
  nav.on("reopen", (r) => {
    reopened.push(r);
    sheet = true; // the sheet opens again: its own entry anew
    nav.pushOverlay("sheet:show", { stack: true });
  });
  nav.start();
  let sheet = true;
  nav.registerOverlay("sheet:show", {
    isOpen: () => sheet,
    close: () => (sheet = false),
    keepOnOwnEntry: true,
  });
  nav.pushOverlay("sheet:show", { stack: true });
  // «Auf der Karte zeigen»: the sheet closes (its back() on its way), then the step.
  sheet = false;
  nav.popOverlay("sheet:show");
  const go = [];
  nav.step({ sheet: "show", id: "a1" }, "map", () => {
    view = "map";
    go.push(nav.stepSheet);
    nav.replaceView("#view=map");
  });
  assert.deepEqual(go, []); // waits for the sheet's back() to land
  win.land();
  assert.deepEqual(go, ["show"]);
  assert.equal(win.index, 1);
  assert.deepEqual(win.entries[0].state, {
    jah: 1,
    view: "list",
    reopen: { sheet: "show", id: "a1" },
    sy: 480,
  });
  assert.deepEqual(win.history.state, { jah: 1, view: "map", step: "show" }); // kept by replaceView
  assert.equal(win.entries[1].url, "#view=map");
  assert.equal(nav.stepSheet, "show");
  // Back: the tab under the sheet, its offset, the sheet again (on an entry of its own) – the mark is gone.
  win.scrollY = 0;
  win.history.back();
  win.land();
  assert.deepEqual(switched, ["list"]);
  assert.deepEqual(win.scrolled, [480]);
  assert.deepEqual(reopened, [{ sheet: "show", id: "a1" }]);
  assert.equal(nav.stepSheet, "");
  assert.deepEqual(win.entries[0].state, { jah: 1, view: "list" });
  assert.equal(win.index, 1);
  assert.deepEqual(win.history.state, { jah: 1, view: "list", overlay: "sheet:show" });
  // Back closes it and opens nothing again; one more leaves.
  win.history.back();
  win.land();
  assert.equal(sheet, false);
  assert.equal(reopened.length, 1);
  assert.equal(win.index, 0);
});

test("a step's mark: the tab bar drops it, Back keeps it on the entry it lands on; stepBack is Back", () => {
  const win = fakeWindow();
  let view = "list";
  const nav = createNav(win);
  nav.setView(() => view);
  nav.on("view", (v) => {
    view = v;
    nav.replaceView();
  });
  const reopened = [];
  nav.on("reopen", (r) => reopened.push(r.sheet));
  nav.start();
  const toCalendar = () =>
    nav.step({ sheet: "when" }, "calendar", () => {
      view = "calendar";
      nav.replaceView("#view=calendar");
    });
  toCalendar();
  assert.equal(nav.stepSheet, "when");
  // A sheet over Kalender and Back: the step's entry keeps its mark (the «‹ Zurück» stays).
  let info = true;
  nav.registerOverlay("sheet:info", {
    isOpen: () => info,
    close: () => (info = false),
    keepOnOwnEntry: true,
  });
  nav.pushOverlay("sheet:info", { stack: true });
  assert.equal(nav.stepSheet, "");
  win.history.back();
  assert.equal(info, false);
  assert.equal(nav.stepSheet, "when");
  // «‹ Zurück»: what Back does.
  nav.stepBack();
  assert.equal(win.index, 0);
  assert.deepEqual(reopened, ["when"]);
  assert.equal(view, "list");
  // Again, then the tab bar: the visitor moves on – the mark goes, Back still undoes the step.
  toCalendar();
  view = "map";
  nav.replaceView("#view=map");
  assert.equal(nav.stepSheet, "");
  nav.stepBack(); // not a step's entry any more: nothing
  assert.equal(win.index, 1);
  win.history.back();
  assert.deepEqual(reopened, ["when", "when"]);
  assert.equal(view, "list");
});

test("returning is true only while Back lands on the entry a step left", () => {
  const win = fakeWindow();
  let view = "list";
  const nav = createNav(win);
  nav.setView(() => view);
  const seen = [];
  nav.on("view", (v) => {
    view = v;
    seen.push(nav.returning);
  });
  nav.start();
  nav.step({ sheet: "show", id: "a1" }, "map", () => (view = "map"));
  assert.equal(nav.returning, false);
  win.history.back();
  assert.deepEqual(seen, [true]);
  assert.equal(nav.returning, false);
});
