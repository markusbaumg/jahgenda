/* The PWA store (story #33 M7, ported from public/pwa.js): the service-worker registration and the
 * «Neue Version» state the update toast renders. Installing is src/stores/install.svelte.js (S1).
 * A new version applies by itself whenever nobody is using the page (owner, 1.12.2026: «make sure it
 * automatically applies … so it's always refreshed»): at once while the visitor has not touched the page
 * since it loaded – also when a worker from an earlier visit is still waiting – and else the moment the
 * page goes to the background. Only a page in use gets the «Aktualisieren» toast, so nothing reloads under
 * somebody's thumb.
 * The worker itself is src/sw.js (vite-plugin-pwa builds it into dist/sw.js). Kept apart from the agenda
 * store so the agenda works without it. */

const isLocal = () => ["localhost", "127.0.0.1"].includes(location.hostname);

function createPwa() {
  // The waiting registration once a new worker is installed while an old one controls the page.
  let update = $state.raw(null);
  // Reload only after the visitor pressed «Aktualisieren»: clients.claim() in the freshly installed
  // worker also fires controllerchange on the very first visit, which must not reload the page.
  let wantReload = false;
  let reloading = false;
  let started = false;
  // Has the visitor done anything on this page since it loaded? Until then a new version applies at once.
  let touched = false;
  // «Neu laden» in the Info sheet is busy (looking for a new version, then reloading).
  let refreshing = $state(false);

  // Automatic reloads at most once per 30 s in a tab, so a worker that keeps changing (or a test set-up
  // registering another script URL) can never loop; past that the toast offers it.
  const AUTO_KEY = "jahgenda-auto-update";
  function mayAutoApply() {
    try {
      const last = Number(sessionStorage.getItem(AUTO_KEY)) || 0;
      if (Date.now() - last < 30_000) return false;
      sessionStorage.setItem(AUTO_KEY, String(Date.now()));
    } catch {
      /* no sessionStorage (private mode): still fine, the guard only prevents loops */
    }
    return true;
  }

  // A new worker is installed (or waiting from an earlier visit) while an old one controls the page.
  // Was the page loaded under a worker? Only then is there an old version to replace. A first visit's own
  // worker can look «installed while something controls the page» once clients.claim() ran (seen in WebKit
  // under load), and must never reload that first page; a version that arrives later waits for the next start.
  let controlledAtLoad = false;
  function found(reg) {
    if (!controlledAtLoad || !navigator.serviceWorker.controller || !reg.waiting) return;
    if (!touched && mayAutoApply()) applyUpdate(reg);
    else update = reg;
  }

  function registerWorker() {
    if (!("serviceWorker" in navigator)) return;
    controlledAtLoad = Boolean(navigator.serviceWorker.controller);
    if (isLocal()) {
      // Local preview: never cache the shell, and drop any worker a previous visit left behind.
      navigator.serviceWorker.getRegistrations().then((regs) => regs.forEach((r) => r.unregister()));
      return;
    }
    const register = async () => {
      try {
        const reg = await navigator.serviceWorker.register("sw.js");
        // A new version installed during an earlier visit waits until every tab of the old one is gone –
        // a plain reload keeps the old one. Apply it now (or offer it), not only after a cold start.
        if (reg.waiting) found(reg);
        reg.addEventListener("updatefound", () => {
          const sw = reg.installing;
          if (!sw) return;
          sw.addEventListener("statechange", () => {
            // A new worker is installed while an old one controls the page → apply it, or offer it.
            if (sw.state === "installed") found(reg);
          });
        });
        // Check for a new version each time the app comes back to the foreground; a version the toast
        // offers applies as soon as the page goes to the background, so the next look shows it.
        document.addEventListener("visibilitychange", () => {
          if (document.visibilityState === "visible") reg.update().catch(() => {});
          else if (update) applyUpdate(update);
        });
      } catch (err) {
        console.warn("Service worker not registered:", err);
      }
    };
    if (document.readyState === "complete") register();
    else window.addEventListener("load", register);
    navigator.serviceWorker.addEventListener("controllerchange", () => {
      if (!wantReload || reloading) return;
      reloading = true;
      location.reload();
    });
  }

  // «Aktualisieren» (or an automatic apply): the waiting worker takes over, controllerchange reloads the
  // page exactly once.
  function applyUpdate(reg = update) {
    wantReload = true;
    if (reg && reg.waiting) reg.waiting.postMessage("skipWaiting");
    update = null;
    // The new worker took over before the click (or never will): reload anyway after a moment.
    setTimeout(() => {
      if (!reloading) location.reload();
    }, 3000);
  }

  // «Neu laden» in the Info sheet (owner, 1.12.2026: «I don't have a refresh button» – the installed app
  // has no reload control): look for a new version and apply it, else reload (fresh data, same app).
  async function refresh() {
    if (refreshing) return;
    refreshing = true;
    const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
    try {
      const sw = "serviceWorker" in navigator && !isLocal() ? navigator.serviceWorker : null;
      const reg = sw && (await sw.getRegistration());
      if (reg) {
        await Promise.race([reg.update(), wait(5000)]);
        const installing = reg.installing;
        if (installing)
          await Promise.race([
            new Promise((resolve) =>
              installing.addEventListener(
                "statechange",
                () => installing.state !== "installing" && resolve(),
              ),
            ),
            wait(8000),
          ]);
        if (reg.waiting && sw.controller) return applyUpdate(reg);
      }
    } catch {
      /* offline, or no worker: a plain reload still opens the cached app */
    }
    location.reload();
  }

  return {
    get update() {
      return update;
    },
    get refreshing() {
      return refreshing;
    },
    applyUpdate,
    refresh,
    /** Once per page: register the worker. */
    start() {
      if (started) return;
      started = true;
      const touch = () => (touched = true);
      for (const ev of ["pointerdown", "keydown", "wheel", "touchstart"])
        addEventListener(ev, touch, { capture: true, passive: true, once: true });
      registerWorker();
    },
  };
}

export const pwa = createPwa();
