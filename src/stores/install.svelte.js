/* Install the app (PLAN §5.6, story S1): which platform the visitor is on, when the install sheet opens
 * on its own, and what is remembered about it. InstallSheet.svelte renders the sheet, the «App» pill in
 * the header and the footer link open it on purpose.
 *
 * - platform() is pure (src/lib/install.js, tested in node): standalone · ios-safari · ipad-safari ·
 *   ios-other (Chrome, Edge, Firefox on iOS) · inapp (Instagram, Facebook … on iPhone and Android) ·
 *   android-prompt · android-manual · desktop-prompt · none.
 * - On its own the sheet opens only on phones and tablets in the browser, from the first visit, at the
 *   first «＋ In meinen Plan» or when the first show sheet closes (trigger(), S8). No timer. Never over
 *   another sheet (the Wann / Wo / Was sheets included) – a plan made in the show sheet brings it once that sheet is
 *   closed –, never within 8 s of landing on a show link, never twice in one visit. The sheet hands the
 *   focus back to whatever had it (Sheet.svelte).
 * - «Später», ✕, Escape, a scrim tap or Back: a toast says where the sheet is («App» in the header), and
 *   it comes on its own at most once more, on a visit at least 3 days later. «Verstanden», or the app got
 *   installed (appinstalled): never on its own again.
 * - Stored in jahStore under «install» = { auto: how often it opened on its own, last: when (ms),
 *   done: true after «Verstanden» / installed }. public/store.js drops the keys of the old stickers. */
import { parseHash } from "../lib/hash.js";
import { OFFERS, AUTO, variant, autoAllowed, normalise } from "../lib/install.js";

export { platform, variant, autoAllowed } from "../lib/install.js";

const LANDING_MS = 8000; // no sheet right after landing on a show link
const DELAY_MS = 800; // after the tap: the sheet under it closes (or the plan button turns) first
const TOAST_MS = 6000;

const jah = () => (typeof window !== "undefined" ? window.jahStore : null);

function createInstall() {
  let kind = $state("none");
  let details = $state.raw(variant());
  let open = $state(false);
  let toast = $state(false);
  let installed = $state(false);
  let deferred = null; // the beforeinstallprompt event, kept for «Installieren»
  let byItself = false; // the sheet on screen opened on its own
  let shownThisVisit = false; // opened on its own this visit already
  let landedAt = 0; // when the visitor landed on a show link (#<short>)
  let pending = 0;
  let toastTimer = 0;
  let opener = null;
  let started = false;
  let standaloneMq = null;

  const saved = () => {
    const s = jah();
    return normalise(s ? s.get(s.KEYS.INSTALL, null) : null);
  };
  const save = (patch) => {
    const s = jah();
    if (s) s.set(s.KEYS.INSTALL, { ...saved(), ...patch });
  };

  function detect() {
    const env = {
      ua: navigator.userAgent || "",
      standalone: Boolean((standaloneMq && standaloneMq.matches) || navigator.standalone === true),
      maxTouchPoints: navigator.maxTouchPoints || 0,
      prompt: Boolean(deferred),
    };
    details = variant(env);
    kind = details.kind;
  }

  // Something the sheet must not cover: another sheet (the show, Info, Wann / Wo / Was sheets are all
  // <dialog>s on Sheet.svelte since S9).
  const busy = () => Boolean(document.querySelector("dialog[open]"));

  // Whether a trigger() now would open the sheet on its own, once nothing covers the page (busy() aside):
  // the first plan says «In deinem Plan ✓» only when the install sheet does not come instead (§5.1).
  function wouldAuto() {
    if (shownThisVisit || open || installed || !AUTO.has(kind)) return false;
    if (landedAt && Date.now() - landedAt < LANDING_MS) return false;
    return autoAllowed(saved());
  }

  function showToast() {
    clearTimeout(toastTimer);
    toast = true;
    toastTimer = setTimeout(() => (toast = false), TOAST_MS);
  }

  /** Close the sheet. how: "later" (Später, ✕, Escape, scrim, swipe, Back) · "done" (Verstanden) ·
   * "installed". */
  function close(how = "later") {
    if (!open) return;
    open = false;
    if (how === "done" || how === "installed") save({ done: true });
    else if (byItself && OFFERS.has(kind)) showToast(); // «Jederzeit wieder: oben auf «App» tippen.»
    byItself = false;
  }

  return {
    get kind() {
      return kind;
    },
    /** platform() plus the wording details (os, device, ios26). */
    get details() {
      return details;
    },
    get open() {
      return open;
    },
    get toast() {
      return toast;
    },
    /** The «App» pill and the footer link: there is a way to install, and it is not done yet. */
    get offer() {
      return !installed && OFFERS.has(kind);
    },
    /** The sheet on screen opened on its own. */
    get auto() {
      return open && byItself;
    },
    /** The control that opened the sheet on purpose, where the focus goes back to (null when it came on its
     * own: then whatever had the focus before gets it back, A5). WebKit focuses no button on a click. */
    get opener() {
      return byItself ? null : opener;
    },
    /** Open the sheet on purpose (the «App» pill, the card in Info); `from` is the control tapped. */
    show(from = null) {
      clearTimeout(pending);
      toast = false;
      byItself = false;
      opener = from;
      open = true;
    },
    close,
    wouldAuto,
    /** A moment the sheet may come on its own (a plan, a closed show sheet). */
    trigger() {
      if (shownThisVisit || open || !AUTO.has(kind) || installed) return;
      clearTimeout(pending);
      pending = setTimeout(() => {
        if (shownThisVisit || open || !AUTO.has(kind)) return;
        if (landedAt && Date.now() - landedAt < LANDING_MS) return;
        if (busy() || !autoAllowed(saved())) return;
        shownThisVisit = true;
        save({ auto: saved().auto + 1, last: Date.now() });
        byItself = true;
        open = true;
      }, DELAY_MS);
    },
    /** «Installieren» (Android / desktop): the browser's own prompt. */
    async prompt() {
      const e = deferred;
      if (!e) return close("later");
      deferred = null;
      try {
        e.prompt();
        const { outcome } = await e.userChoice;
        close(outcome === "accepted" ? "installed" : "later");
      } catch {
        close("later");
      }
      detect();
    },
    /** Once per page: the platform, the browser's install events, the landing time of a show link. */
    start() {
      if (started || typeof window === "undefined") return;
      started = true;
      try {
        standaloneMq = window.matchMedia("(display-mode: standalone)");
        if (standaloneMq && standaloneMq.addEventListener) standaloneMq.addEventListener("change", detect);
      } catch {
        standaloneMq = null;
      }
      detect();
      // Android / desktop Chrome & Edge: the browser says when it can install; «Installieren» uses it.
      window.addEventListener("beforeinstallprompt", (e) => {
        e.preventDefault();
        deferred = e;
        detect();
      });
      window.addEventListener("appinstalled", () => {
        installed = true;
        deferred = null;
        if (open) close("installed");
        else save({ done: true });
        detect();
      });
      // A show link (#<short>, not a filter state or an in-page anchor) lands on the show, not on a sheet.
      const { id } = parseHash(location.hash);
      if (id && !id.includes("=") && !document.getElementById(id)) landedAt = Date.now();
    },
  };
}

export const install = createInstall();
