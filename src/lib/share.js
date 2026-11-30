/* The clipboard – one behaviour for every button that copies (the calendar feed's «Adresse kopieren»; next
 * the in-app install variant and the show sheet's «Teilen» fallback). What a failure falls back to stays
 * with the caller (the sticker shows the feed URL in a prompt). Sharing itself is cut (2026-11-30): no
 * WhatsApp links, no list or filter links; tests/share.test.mjs guards that. */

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
