/* Rules about one show's own data fields that the list row and, after the redesign (S8), the show sheet
 * share. No DOM, no store, no clock: tests/lib.test.mjs pins them. */

// #98: data/shows.json writes `sold_out` only as `true` (scripts/validate_shows.py); absent means on sale.
// A sold-out show says so in the row, and its Tickets link stays (waiting lists, resale) but is no longer
// the green call to action.
export const isSoldOut = (s) => s?.sold_out === true;
