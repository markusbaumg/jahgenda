/* The event type of a show (PLAN §5.2, story S9): Konzert · Soundsystem & DJ · Party · Festival – the «Art»
 * of the Was sheet, the type tag of a row and the show sheet, the `art=` of the filter hash.
 *
 * The show's own `type` (data/types.json, story S5: set by hand or by the scraper only when the event page
 * says so) comes first. Without it the type is read from the title and two genre slugs; the acts and the
 * time of day are left out on purpose, so a support DJ never turns a concert into a DJ night. First match
 * wins. No DOM, no store: tests/types.test.mjs pins the rules on real titles, tests/test_contract.py keeps
 * TYPES in step with data/types.json and the i18n keys type.<slug>. */

// The slugs of data/types.json, in its (the Was sheet's) order.
export const TYPES = ["concert", "soundsystem", "party", "festival"];

const FESTIVAL = /\b(festival|open ?air|weekender)\b/i;
const PARTY = /\b(after)?part(y|ies)\b|soir[ée]e|clubnacht|dancehall (mood|night)|\bbash\b/i;
const SOUND = /sound ?system|selecta|hi-?fi\b|sound ?clash|\bdjs?\b|dub (club|arena|session)|rub-?a-?dub/i;
const LIVE = /\blive\b/i;

// A range entry (design/festival-spec.md): end_date after date – already parsed (_end) or still raw.
const ranged = (s) =>
  Boolean(s._end) || (/^\d{4}-\d{2}-\d{2}$/.test(s.end_date || "") && s.end_date > s.date);

/** The type slug of a show: its own `type`, else the title rules of PLAN §5.2. */
export function typeOf(s) {
  if (!s) return "concert";
  if (TYPES.includes(s.type)) return s.type;
  const title = String(s.title || "");
  const genres = Array.isArray(s.genres) ? s.genres : [];
  if (ranged(s) || genres.includes("festival") || FESTIVAL.test(title)) return "festival";
  if (PARTY.test(title)) return "party";
  if (SOUND.test(title) || (genres.includes("soundsystem") && !LIVE.test(title))) return "soundsystem";
  return "concert";
}
