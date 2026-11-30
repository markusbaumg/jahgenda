/* Install the app (PLAN §5.6, story S1) – the pure half, tested in node (tests/install.test.mjs): which
 * platform the visitor is on, what the sheet's wording needs, and whether the stored state lets the sheet
 * open on its own. The reactive half (the visit rules, the browser's events, the sheet's open state) is
 * src/stores/install.svelte.js, which re-exports these. */

export const AGAIN_DAYS = 3; // the second time on its own: at least this long after the first
export const MAX_AUTO = 2; // on its own at most twice in all

// Platforms with a way to install: the «App» pill shows.
export const OFFERS = new Set([
  "ios-safari",
  "ipad-safari",
  "ios-other",
  "inapp",
  "android-prompt",
  "android-manual",
  "desktop-prompt",
]);
// Phones and tablets in the browser: the sheet may open on its own (desktop only from the pill).
export const AUTO = new Set([
  "ios-safari",
  "ipad-safari",
  "ios-other",
  "inapp",
  "android-prompt",
  "android-manual",
]);

// In-app browsers. iOS: a WebView without «Safari/» in the user agent, or one of the apps that keep it.
const INAPP_IOS = /Instagram|FBAN\/|FBAV\/|LinkedInApp|\bLine\/|Snapchat|musical_ly|BytedanceWebview|\bGSA\//;
// Android: a WebView («; wv)»), Instagram, Facebook.
const INAPP_ANDROID = /; wv\)|Instagram|FB_IAB|FBAV\//;

/** iPadOS 13+ says «Macintosh» but has a touch screen; older iPads say «iPad». */
export const isIPad = (ua = "", maxTouchPoints = 0) =>
  /iPad/.test(ua) || (/Macintosh/.test(ua) && maxTouchPoints > 1);
/** iPhone, iPod or iPad. */
export const isIOS = (ua = "", maxTouchPoints = 0) => /iPhone|iPod/.test(ua) || isIPad(ua, maxTouchPoints);
/** The iOS / Safari major version: «Version/26» first (iOS 26 freezes «OS 18_6» in the UA), then «OS 18_5». */
export function iosVersion(ua = "") {
  const m = /Version\/(\d+)/.exec(ua) || /OS (\d+)_\d+/.exec(ua);
  return m ? Number(m[1]) : 0;
}

/** Where the visitor is: { ua, standalone, maxTouchPoints, prompt } → one of the platform names above.
 * `prompt`: the browser fired beforeinstallprompt. */
export function platform({ ua = "", standalone = false, maxTouchPoints = 0, prompt = false } = {}) {
  if (standalone) return "standalone";
  if (isIOS(ua, maxTouchPoints)) {
    if (!/Safari\//.test(ua) || INAPP_IOS.test(ua)) return "inapp";
    if (/CriOS|EdgiOS|FxiOS/.test(ua)) return "ios-other";
    return isIPad(ua, maxTouchPoints) ? "ipad-safari" : "ios-safari";
  }
  if (/Android/.test(ua)) {
    if (INAPP_ANDROID.test(ua)) return "inapp";
    return prompt ? "android-prompt" : "android-manual";
  }
  return prompt ? "desktop-prompt" : "none";
}

/** What the sheet says: the platform plus the details its wording needs. */
export function variant(env = {}) {
  const ua = env.ua || "";
  const kind = platform(env);
  const ios = isIOS(ua, env.maxTouchPoints || 0);
  return {
    kind,
    os: ios ? "ios" : /Android/.test(ua) ? "android" : "other",
    device: isIPad(ua, env.maxTouchPoints || 0) ? "iPad" : "iPhone",
    // iOS 26 hides Share behind ••• and asks «Als Web-App öffnen» before «Hinzufügen».
    ios26: ios && iosVersion(ua) >= 26,
  };
}

/** May the sheet open on its own this visit, by what is stored? (The visit rules are the store's.) */
export function autoAllowed(saved, now = Date.now()) {
  const s = normalise(saved);
  if (s.done || s.auto >= MAX_AUTO) return false;
  return s.auto === 0 || now - s.last >= AGAIN_DAYS * 86400e3;
}

/** A stored value of any shape → { auto, last, done }. */
export function normalise(v) {
  const o = v && typeof v === "object" ? v : {};
  return { auto: Math.max(0, Number(o.auto) || 0), last: Number(o.last) || 0, done: o.done === true };
}
