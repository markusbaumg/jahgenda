/* The clipboard and the one «Teilen» (PLAN §0.5, A2). copyText is one behaviour for every button that copies
 * (the calendar feed's «Adresse kopieren», the in-app install variant, the «Teilen» fallback). shareShow is
 * the show sheet's «Teilen»: the system share sheet with the show's title, a line with its date and club and
 * its #<short> link; without a share sheet the same text and link go to the clipboard. Nothing else shares:
 * no WhatsApp links, no list or filter links – tests/share.test.mjs guards that. */
import { dow, dm } from "./dates.js";
import { showUrl } from "./actions.js";

// A clipboard write that never answers (a permission prompt nobody sees, a stalled browser) must not leave
// the button without feedback: after this long it counts as failed.
const COPY_TIMEOUT = 1000;

/** Copy `text` to the clipboard → "copied" | "failed" (no clipboard, denied, or no answer in time). */
export async function copyText(text, { timeout = COPY_TIMEOUT } = {}) {
  let timer = 0;
  try {
    await Promise.race([
      navigator.clipboard.writeText(text),
      new Promise((_, reject) => {
        timer = setTimeout(() => reject(new Error("timeout")), timeout);
      }),
    ]);
    return "copied";
  } catch {
    return "failed";
  } finally {
    clearTimeout(timer);
  }
}

/** «15 Years Dubtopia – Sa 5.12. 22:30 · Dachstock, Bern»: what the shared link says about the show
 * (a festival: «Fr 4.12.–So 6.12.»). In the page's language (English «Sat 5 Dec»). */
export function shareText(s) {
  const day = (d) => `${dow(d)} ${dm(d)}`;
  const when = s._end ? `${day(s._day)}–${day(s._end)}` : `${day(s._day)}${s.time ? ` ${s.time}` : ""}`;
  return `${s.title} – ${when} · ${s.venue}, ${s.city}`;
}

/**
 * «Teilen»: the share sheet with { title, text, url }; url is the show's #<short> link on this origin.
 * Without a share sheet (or when it refuses) text and link go to the clipboard.
 * @returns {Promise<{ result: "shared" | "cancelled" | "copied" | "failed", url: string, text: string }>}
 */
export async function shareShow(s) {
  const url = showUrl(s);
  const text = shareText(s);
  if (typeof navigator !== "undefined" && typeof navigator.share === "function") {
    try {
      await navigator.share({ title: s.title, text, url });
      return { result: "shared", url, text };
    } catch (e) {
      if (e && e.name === "AbortError") return { result: "cancelled", url, text };
      // NotAllowedError and friends: the share sheet did not come – copy instead.
    }
  }
  return { result: await copyText(`${text}\n${url}`), url, text };
}
