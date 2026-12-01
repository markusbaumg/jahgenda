// The event type of a show (src/lib/types.js, PLAN §5.2, story S9) on real titles from the live data: the
// show's own `type` first, then festival → party → soundsystem → concert. Run: make test (node --test).
import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { typeOf, TYPES } from "../src/lib/types.js";

const require = createRequire(import.meta.url);
const show = (title, more = {}) => ({ title, date: "2026-12-05", genres: ["reggae"], ...more });

test("the four types, in data/types.json's order", () => {
  const types = require("../data/types.json").types.map((x) => x.slug);
  assert.deepEqual(TYPES, types);
});

test("festival: end_date, the genre festival, or festival / open air / weekender in the title", () => {
  assert.equal(typeOf(show("Lakesplash Reggae Openair")), "festival");
  assert.equal(typeOf(show("Reeds Festival 2027")), "festival");
  assert.equal(typeOf(show("Ska Weekender")), "festival");
  assert.equal(typeOf(show("Plein-les-Watts", { end_date: "2026-12-06" })), "festival");
  assert.equal(typeOf(show("Plein-les-Watts", { end_date: "2026-12-05" })), "concert", "same day: no range");
  assert.equal(typeOf(show("Irgendwas", { genres: ["reggae", "festival"] })), "festival");
  assert.equal(typeOf({ title: "X", _end: new Date(2026, 11, 6) }), "festival");
});

test("party: party, soirée, clubnacht, dancehall mood / night, bash", () => {
  assert.equal(typeOf(show("K.O.S Crew Dancehall Mood")), "party");
  assert.equal(typeOf(show("Santa Klaus Party ★ Dj Rootsman")), "party", "party before the DJ rule");
  assert.equal(typeOf(show("Jô – Release Party mit Little Lion Sound")), "party");
  assert.equal(typeOf(show("Soirée reggae")), "party");
  assert.equal(typeOf(show("Reggae Bash")), "party");
  assert.equal(typeOf(show("Bassline Afterparty")), "party");
  assert.equal(typeOf(show("Partystation")), "concert", "only the whole word");
});

test("soundsystem: sound system, selecta, hifi, sound clash, DJ, dub club; the genre unless it says live", () => {
  assert.equal(typeOf(show("Famos175 + Bloody Soundsystem")), "soundsystem");
  assert.equal(typeOf(show("15 Years Dubtopia", { genres: ["dub", "soundsystem"] })), "soundsystem");
  assert.equal(typeOf(show("Boundless Vibes Hifi")), "soundsystem");
  assert.equal(typeOf(show("Selecta Mac")), "soundsystem");
  assert.equal(typeOf(show("Dub Club #12")), "soundsystem");
  assert.equal(typeOf(show("Rub-a-Dub Session")), "soundsystem");
  assert.equal(
    typeOf(
      show("Collie Herb & The Mighty Roots + Friends live @ KultA", { genres: ["reggae", "soundsystem"] }),
    ),
    "concert",
    "the genre soundsystem, but the title says live",
  );
});

test("concert: everything else – a support DJ in the acts or a «crew» never changes it", () => {
  assert.equal(
    typeOf(show("Elijah Salomon (CH) – Essenz Tour", { acts: ["Elijah Salomon", "DJ Shorty"] })),
    "concert",
  );
  assert.equal(typeOf(show("Ska 2: Goulamas'K + 8°6 Crew", { genres: ["ska"] })), "concert");
  assert.equal(typeOf(show("The Skatalites")), "concert");
  assert.equal(typeOf(null), "concert");
});

test("the show's own type wins; an unknown one falls back to the rules", () => {
  assert.equal(typeOf(show("Pon Di Island – Reggae, Dancehall & Afrobeats", { type: "party" })), "party");
  assert.equal(typeOf(show("Reggae Openair", { type: "concert" })), "concert");
  assert.equal(typeOf(show("Bloody Soundsystem", { type: "rave" })), "soundsystem");
});
