/* Jahgenda – the pure helpers behind the public URL and file contract: short hashes in share links,
 * .ics export and the Google Calendar link, plus the small text helpers the page uses everywhere.
 *
 * No DOM, no location, no clock inside: everything that varies is an explicit argument, so
 * tests/lib.test.mjs can pin the exact output (node --test, run by `make test`). The same exports as
 * the old root lib.js (window.jahLib), now one ES module per topic. */
export { shortId, parseHash, safeDecode } from "./hash.js";
export { venueKey, safeUrl, escape, parseDay, pad2 } from "./text.js";
export {
  vevent,
  icsWrap,
  icsFor,
  gcalUrl,
  lineupLines,
  dateText,
  feedUrl,
  webcalUrl,
  icsFileUrl,
  iosDevice,
  appleDevice,
} from "./calendar.js";
