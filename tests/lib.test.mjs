// Pins the public URL/file contract of src/lib (the old lib.js): short hashes in share links, .ics export and the
// Google Calendar link. Run: make test (node --test tests/).
import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import * as lib from "../src/lib/index.js";
import { dropListLink } from "../src/lib/hash.js";
import { isSoldOut, showType, actsPreview } from "../src/lib/show.js";

const require = createRequire(import.meta.url);
const shows = require("../data/shows.json").shows;

const PAGE = "https://jahgenda.ch/#1tsjh1k";
const NOW = new Date("2026-10-13T06:00:00Z");
const show = (over = {}) => ({
  id: "2026-10-16-dub-collective-bern",
  date: "2026-10-16",
  time: "20:30",
  title: "Dub Collective",
  venue: "Dachstock",
  city: "Bern",
  url: "",
  ...over,
});

test("shortId: pinned values (every shared link depends on them) and uniqueness over the data", () => {
  const pinned = {
    "2026-10-16-dub-collective-bern": "1tsjh1k",
    "2026-10-13-the-slackers-geneve": "1llepoq",
    "2026-10-14-soul-explicit-annecy": "vpg0p9",
    "2026-10-15-brushy-one-string-thun": "8457sz",
    "2026-10-16-rude-rebel-ska-fest-luzern": "189g2nh",
    "2026-10-16-boom-ah-yeah-luzern": "yy7wmy",
    "2026-10-16-scorchers-bern": "8hvjmi",
  };
  for (const [id, short] of Object.entries(pinned)) assert.equal(lib.shortId(id), short, id);
  const all = shows.map((s) => lib.shortId(s.id));
  assert.equal(new Set(all).size, shows.length, "short ids collide");
  for (const short of all) assert.match(short, /^[0-9a-z]{1,7}$/);
});

test("venueKey, safeUrl, escape", () => {
  assert.equal(lib.venueKey("Dachstock (Reitschule)"), "dachstockreitschule");
  // Accents fold like the validator's norm_key (NFKD): «Schüür» keeps its u's, «Sinaï» meets «Sinai».
  assert.equal(lib.venueKey("Schüür"), "schuur");
  assert.equal(lib.venueKey("Sinaï Sound System"), lib.venueKey("Sinai Sound System"));
  assert.equal(lib.venueKey("L'Usine Genève"), "lusinegeneve");
  assert.equal(lib.safeUrl("https://x.ch/a"), "https://x.ch/a");
  assert.equal(lib.safeUrl("javascript:alert(1)"), "");
  assert.equal(lib.safeUrl(undefined), "");
  assert.equal(
    lib.escape(`<a href="x">Tom & Jerry's</a>`),
    "&lt;a href=&quot;x&quot;&gt;Tom &amp; Jerry&#39;s&lt;/a&gt;",
  );
  assert.equal(lib.escape(null), "");
});

test("icsFor: one timed show, CRLF, Zurich time with TZID and VTIMEZONE, three hours long", () => {
  const ics = lib.icsFor(show(), { url: PAGE, now: NOW });
  assert.ok(ics.endsWith("END:VCALENDAR\r\n"));
  assert.ok(!/[^\r]\n/.test(ics), "every line break is CRLF");
  const lines = ics.split("\r\n");
  assert.deepEqual(lines.slice(0, 4), [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Jahgenda//DE",
    "X-WR-TIMEZONE:Europe/Zurich",
  ]);
  assert.ok(lines.includes("BEGIN:VTIMEZONE") && lines.includes("TZID:Europe/Zurich"), "VTIMEZONE block");
  assert.ok(lines.includes("RRULE:FREQ=YEARLY;BYMONTH=3;BYDAY=-1SU"), "EU summer-time rule");
  assert.ok(lines.indexOf("END:VTIMEZONE") < lines.indexOf("BEGIN:VEVENT"), "VTIMEZONE precedes the events");
  assert.ok(lines.includes("UID:2026-10-16-dub-collective-bern@jahgenda"));
  assert.ok(lines.includes("DTSTAMP:20261013T060000Z"), "DTSTAMP comes from the injected clock");
  assert.ok(lines.includes("DTSTART;TZID=Europe/Zurich:20261016T203000"));
  assert.ok(lines.includes("DTEND;TZID=Europe/Zurich:20261016T233000"));
  assert.ok(lines.includes("SUMMARY:Dub Collective"));
  assert.ok(lines.includes("LOCATION:Dachstock\\, Bern"));
  assert.ok(lines.includes(`DESCRIPTION:${PAGE}`), "no leading blank line when the show has no url");
  assert.ok(lines.includes(`URL:${PAGE}`));
  assert.ok(!lines.some((l) => l.startsWith("STATUS:")));
});

test("icsFor: late show ends at 04:00 the next day, all-day show has no DTEND, never a STATUS", () => {
  const late = lib.icsFor(show({ time: "23:00" }), { url: PAGE, now: NOW });
  assert.ok(
    late.includes("DTSTART;TZID=Europe/Zurich:20261016T230000\r\nDTEND;TZID=Europe/Zurich:20261017T040000"),
  );
  const allDay = lib.icsFor(show({ time: "" }), { url: PAGE, now: NOW });
  assert.ok(allDay.includes("DTSTART;VALUE=DATE:20261016"));
  assert.ok(!allDay.includes("DTEND"));
  // Mein Plan has one state (S8): the TENTATIVE / CONFIRMED of «Interessiert» / «Ich gehe» are gone.
  const asked = lib.icsFor(show(), { url: PAGE, now: NOW, status: "CONFIRMED" });
  assert.ok(!asked.includes("STATUS:"));
});

// The event's span as its VEVENT and the Google link give it: "START/END" (Zurich wall clock), or the
// all-day "DATE" / Google's "DATE/DATE+1".
const span = (over) => {
  const lines = lib.vevent(show(over), { url: PAGE, now: NOW }).join("\r\n");
  const start = lines.match(/^DTSTART[^:]*:(\S+)$/m)[1];
  const end = lines.match(/^DTEND[^:]*:(\S+)$/m);
  const google = new URL(lib.gcalUrl(show(over), { url: PAGE })).searchParams.get("dates");
  return { ics: end ? `${start}/${end[1]}` : start, google };
};

test("show length (#97): all-night shows end at 04:00, others last 3 h, a show without a time is all-day", () => {
  const both = (over, want) =>
    assert.deepEqual(span(over), { ics: want, google: want }, JSON.stringify(over));
  // an early concert keeps its three hours
  both({ time: "19:00", type: "concert" }, "20261016T190000/20261016T220000");
  // a 23:00 sound night runs past midnight to 04:00
  both({ time: "23:00", type: "soundsystem" }, "20261016T230000/20261017T040000");
  // a party is an all-night show from 21:00 on
  both({ time: "21:00", type: "party" }, "20261016T210000/20261017T040000");
  both({ time: "20:00", type: "soundsystem" }, "20261016T200000/20261017T040000");
  // the genre soundsystem makes an all-night show too, also without a type (owner, 2026-11-30) …
  both({ time: "21:00", genres: ["soundsystem", "dub"] }, "20261016T210000/20261017T040000");
  both({ time: "21:00", genres: ["dub", "soundsystem"] }, "20261016T210000/20261017T040000");
  // … while a 21:00 concert, or a show of other genres, keeps its three hours
  both({ time: "21:00", type: "concert" }, "20261016T210000/20261017T000000");
  both({ time: "21:00", genres: ["dub", "reggae"] }, "20261016T210000/20261017T000000");
  // 22:00 is the first all-night start whatever the type; 21:59 without one still gets three hours
  both({ time: "22:00" }, "20261016T220000/20261017T040000");
  both({ time: "23:30", type: "concert" }, "20261016T233000/20261017T040000");
  both({ time: "21:59" }, "20261016T215900/20261017T005900");
  // after midnight the night is already on: three hours, whatever the type (never 04:00 a day later)
  both({ time: "00:30", type: "party" }, "20261016T003000/20261016T033000");
  both({ time: "03:00" }, "20261016T030000/20261016T060000");
  both({ time: "01:00", genres: ["soundsystem"] }, "20261016T010000/20261016T040000");
  // across a month and a year
  both({ date: "2026-12-31", time: "23:00" }, "20261231T230000/20270101T040000");
  both({ date: "2026-10-31", time: "21:00", type: "party" }, "20261031T210000/20261101T040000");
  // a show without a time stays all-day: one DATE in the .ics, DATE/DATE+1 for Google
  assert.deepEqual(span({ time: "", type: "soundsystem" }), { ics: "20261016", google: "20261016/20261017" });
});

test("icsFor: RFC 5545 escaping of ; , \\ and newlines; a bare CR never survives", () => {
  const ics = lib.icsFor(show({ title: "A\r\nB; C, D\\E", url: "https://x.ch/e?a=1,2" }), {
    url: PAGE,
    now: NOW,
  });
  assert.ok(ics.includes("SUMMARY:A\\nB\\; C\\, D\\\\E"));
  assert.ok(ics.includes(`DESCRIPTION:https://x.ch/e?a=1\\,2\\n${PAGE}`));
  assert.ok(!/\r(?!\n)/.test(ics), "no lone CR anywhere");
});

test("icsWrap + vevent: one VEVENT per show, no STATUS", () => {
  const events = [show(), show({ id: "2026-10-17-x-bern", date: "2026-10-17", time: "" })].flatMap((s) =>
    lib.vevent(s, { url: PAGE, now: NOW }),
  );
  const ics = lib.icsWrap(events);
  assert.equal((ics.match(/BEGIN:VEVENT/g) || []).length, 2);
  assert.ok(!ics.includes("STATUS:"));
});

test("gcalUrl: timed and all-day dates, Zurich timezone, trimmed details, encoded text", () => {
  const u = new URL(lib.gcalUrl(show({ title: "Dub & Ska Night" }), { url: PAGE }));
  assert.equal(u.origin + u.pathname, "https://calendar.google.com/calendar/render");
  assert.equal(u.searchParams.get("action"), "TEMPLATE");
  assert.equal(u.searchParams.get("dates"), "20261016T203000/20261016T233000");
  assert.equal(u.searchParams.get("ctz"), "Europe/Zurich");
  assert.equal(u.searchParams.get("text"), "Dub & Ska Night");
  assert.ok(u.search.includes("text=Dub+%26+Ska+Night"), "text is URL-encoded");
  assert.equal(u.searchParams.get("location"), "Dachstock, Bern");
  assert.equal(u.searchParams.get("details"), PAGE, "details are trimmed when the show has no url");
  const allDay = new URL(lib.gcalUrl(show({ time: "" }), { url: PAGE }));
  assert.equal(allDay.searchParams.get("dates"), "20261016/20261017");
  const withUrl = new URL(lib.gcalUrl(show({ url: "https://x.ch/e" }), { url: PAGE }));
  assert.equal(withUrl.searchParams.get("details"), `https://x.ch/e\n${PAGE}`);
  const unsafe = new URL(lib.gcalUrl(show({ url: "javascript:alert(1)" }), { url: PAGE }));
  assert.equal(unsafe.searchParams.get("details"), PAGE, "non-http urls are dropped");
});

test("feedUrl / webcalUrl: the subscription feeds next to the page, on whichever host serves it", () => {
  assert.equal(lib.feedUrl("", "https://jahgenda.ch/?lang=fr#wo=ZH"), "https://jahgenda.ch/jahgenda.ics");
  assert.equal(lib.feedUrl("ZH", "https://jahgenda.ch/#1tsjh1k"), "https://jahgenda.ch/jahgenda-ZH.ics");
  assert.equal(
    lib.webcalUrl("BE", "https://markusbaumg.github.io/jahgenda/#wo=BE"),
    "webcal://markusbaumg.github.io/jahgenda/jahgenda-BE.ics",
  );
  assert.equal(lib.webcalUrl("", "http://127.0.0.1:4173/"), "webcal://127.0.0.1:4173/jahgenda.ics");
});

test("icsFileUrl: one show's file (scripts/make_ics.py writes ics/<id>.ics) next to the page", () => {
  const id = "2026-10-16-dub-collective-bern";
  assert.equal(lib.icsFileUrl(id, "https://jahgenda.ch/?lang=fr#wo=ZH"), `https://jahgenda.ch/ics/${id}.ics`);
  assert.equal(
    lib.icsFileUrl(id, "https://jahgenda.ch/index.html#1tsjh1k"),
    `https://jahgenda.ch/ics/${id}.ics`,
  );
  assert.equal(
    lib.icsFileUrl(id, "https://markusbaumg.github.io/jahgenda/"),
    `https://markusbaumg.github.io/jahgenda/ics/${id}.ics`,
  );
  // An id never leaves ics/ (the validator only lets slugs through, but the URL does not rely on it).
  assert.equal(lib.icsFileUrl("../x", "https://jahgenda.ch/"), "https://jahgenda.ch/ics/..%2Fx.ics");
});

test("iosDevice: iPhone, iPad and an iPad asking for desktop pages – never a Mac, Android or Windows", () => {
  const ua = {
    iphone:
      "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1",
    ipad: "Mozilla/5.0 (iPad; CPU OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1",
    crios:
      "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/131.0 Mobile/15E148 Safari/604.1",
    mac: "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Safari/605.1.15",
    android:
      "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Mobile Safari/537.36",
    windows:
      "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36",
  };
  assert.equal(lib.iosDevice({ userAgent: ua.iphone, maxTouchPoints: 5 }), true);
  assert.equal(lib.iosDevice({ userAgent: ua.ipad, maxTouchPoints: 5 }), true);
  assert.equal(
    lib.iosDevice({ userAgent: ua.crios, maxTouchPoints: 5 }),
    true,
    "every iOS browser is WebKit",
  );
  assert.equal(lib.iosDevice({ userAgent: ua.mac, maxTouchPoints: 5 }), true, "iPadOS desktop mode");
  assert.equal(lib.iosDevice({ userAgent: ua.mac, maxTouchPoints: 0 }), false, "a Mac keeps the blob");
  assert.equal(lib.iosDevice({ userAgent: ua.android, maxTouchPoints: 5 }), false);
  assert.equal(lib.iosDevice({ userAgent: ua.windows, maxTouchPoints: 0 }), false);
  assert.equal(lib.iosDevice(undefined), false);
  // «In meinen Kalender» (S8): every Apple device gets the .ics, a Mac too; the rest gets Google Calendar.
  assert.equal(lib.appleDevice({ userAgent: ua.iphone, maxTouchPoints: 5 }), true);
  assert.equal(lib.appleDevice({ userAgent: ua.crios, maxTouchPoints: 5 }), true);
  assert.equal(lib.appleDevice({ userAgent: ua.mac, maxTouchPoints: 0 }), true, "a Mac");
  assert.equal(lib.appleDevice({ userAgent: ua.android, maxTouchPoints: 5 }), false);
  assert.equal(lib.appleDevice({ userAgent: ua.windows, maxTouchPoints: 0 }), false);
  assert.equal(lib.appleDevice(undefined), false);
});

test("parseHash: a show, a view, combinations, bad escapes; an old list link m= recognised and dropped", () => {
  assert.deepEqual(lib.parseHash("#1tsjh1k"), { id: "1tsjh1k", mine: "", view: "" });
  assert.deepEqual(lib.parseHash("#2026-10-16-dub-collective-bern"), {
    id: "2026-10-16-dub-collective-bern",
    mine: "",
    view: "",
  });
  // Recognised: «m=zzzz» is never read as a show (that would show the stale-show note) …
  assert.deepEqual(lib.parseHash("#m=1tsjh1ki,8457szg,von:Kusi"), {
    id: "",
    mine: "1tsjh1ki,8457szg,von:Kusi",
    view: "",
  });
  assert.deepEqual(
    lib.parseHash("#mine=2026-10-16-dub-collective-bern:g").mine,
    "2026-10-16-dub-collective-bern:g",
  );
  // … and dropped: the rest of the hash stays ("" when nothing is left), null when there is nothing to drop.
  assert.equal(dropListLink("#m=1tsjh1ki,8457szg,von:Kusi"), "");
  assert.equal(dropListLink("#mine=2026-10-16-dub-collective-bern:g"), "");
  assert.equal(dropListLink("#m=zzzzzzzi&view=map"), "view=map");
  assert.equal(dropListLink("view=map&m=zzzzzzzi"), "view=map");
  assert.equal(dropListLink("#q=ska&m=a,b&&mine=c:g&1tsjh1k"), "q=ska&1tsjh1k");
  assert.equal(dropListLink("#m="), "");
  for (const h of ["#1tsjh1k", "#view=map", "#q=m%3Dx", "#wo=ZH&g=ska", "#mx=1", "", undefined])
    assert.equal(dropListLink(h), null, String(h));
  assert.deepEqual(lib.parseHash("#view=calendar"), { id: "", mine: "", view: "calendar" });
  assert.deepEqual(lib.parseHash("#view=map&1tsjh1k"), { id: "1tsjh1k", mine: "", view: "map" });
  assert.deepEqual(lib.parseHash("#1tsjh1k&view=map"), { id: "1tsjh1k", mine: "", view: "map" });
  assert.equal(lib.parseHash("#view=nope").view, "", "unknown views are ignored");
  assert.equal(lib.parseHash("#view=foo", ["foo"]).view, "foo");
  assert.equal(lib.parseHash("#a%20b").id, "a b");
  assert.equal(lib.parseHash("#%E0%A4%A").id, "%E0%A4%A", "a bad escape stays as typed, never throws");
  assert.deepEqual(lib.parseHash(""), { id: "", mine: "", view: "" });
  assert.deepEqual(lib.parseHash(undefined), { id: "", mine: "", view: "" });
});

test("safeDecode: decodes, and gives a bad escape back as typed instead of throwing", () => {
  assert.equal(lib.safeDecode("von%20Kusi"), "von Kusi");
  assert.equal(lib.safeDecode("%E0"), "%E0");
  assert.equal(lib.safeDecode("laeufe%E0%A4%A"), "laeufe%E0%A4%A");
  assert.equal(lib.safeDecode(""), "");
});

test("festival (end_date): one all-day event over the range, line-up in the description, Google dates", () => {
  const fest = show({
    id: "2027-07-16-reeds-festival-pfaeffikon",
    date: "2027-07-16",
    end_date: "2027-07-18",
    time: "18:00",
    title: "Reeds Festival 2027",
    acts: ["Alborosie", "Dub Inc", "Iration"],
    days: { "2027-07-17": ["Alborosie"], "2027-07-16": ["Dub Inc"] },
    url: "https://www.reeds-festival.ch/",
  });
  const ics = lib.icsFor(fest, { url: PAGE, now: NOW });
  assert.ok(ics.includes("DTSTART;VALUE=DATE:20270716\r\nDTEND;VALUE=DATE:20270719"), "DTEND is exclusive");
  assert.ok(!ics.includes("T180000"), "the door time is not a start time");
  assert.ok(
    ics.includes(
      "DESCRIPTION:Fr 16.7.: Dub Inc\\nSa 17.7.: Alborosie\\nTag offen: Iration\\nhttps://www.reeds-festival.ch/\\n" +
        PAGE,
    ),
    ics,
  );
  const u = new URL(lib.gcalUrl(fest, { url: PAGE }));
  assert.equal(u.searchParams.get("dates"), "20270716/20270719");
  assert.ok(u.searchParams.get("details").startsWith("Fr 16.7.: Dub Inc\n"));
  // across a month boundary, and a normal show is untouched
  assert.ok(
    lib
      .icsFor(show({ end_date: "2026-11-01", time: "" }), { url: PAGE, now: NOW })
      .includes("DTEND;VALUE=DATE:20261102"),
  );
  assert.ok(
    lib.icsFor(show(), { url: PAGE, now: NOW }).includes("DTSTART;TZID=Europe/Zurich:20261016T203000"),
  );
});

test("lineupLines and dateText", () => {
  assert.deepEqual(lib.lineupLines({ acts: [] }), []);
  assert.deepEqual(lib.lineupLines({ acts: ["A", "B"] }), ["A, B"]);
  assert.deepEqual(
    lib.lineupLines({ acts: ["A", "B", "C"], days: { "2027-07-18": ["C"], "2027-07-16": ["a"] } }),
    ["Fr 16.7.: a", "So 18.7.: C", "Tag offen: B"],
  );
  // a day's spelling may differ in case and punctuation (the validator's artist_key rule): no «Tag offen»
  assert.deepEqual(lib.lineupLines({ acts: ["Dub Inc"], days: { "2027-07-16": ["DUB INC."] } }), [
    "Fr 16.7.: DUB INC.",
  ]);
  assert.equal(lib.dateText(show()), "Fr 16.10.2026");
  assert.equal(lib.dateText(show({ date: "2027-07-16", end_date: "2027-07-18" })), "Fr 16.7. – So 18.7.2027");
});

test("isSoldOut: only `sold_out: true` (#98; the validator allows no other value)", () => {
  assert.equal(isSoldOut(show({ sold_out: true })), true);
  for (const v of [undefined, false, "true", "ausverkauft", 1])
    assert.equal(isSoldOut(show({ sold_out: v })), false);
  assert.equal(isSoldOut(show()), false);
  assert.equal(isSoldOut(null), false);
});

test("showType: the tag only when not a concert – the data's type, else the title rules (S8, S9)", () => {
  assert.equal(showType(show()), "");
  assert.equal(showType(show({ title: "K.O.S Crew Dancehall Mood" })), "party", "read from the title (S9)");
  assert.equal(showType(show({ title: "Famos175 + Bloody Soundsystem" })), "soundsystem");
  assert.equal(
    showType({ ...show({ title: "Bloody Soundsystem" }), _type: "concert" }),
    "",
    "the stored _type wins",
  );
  assert.equal(showType(show({ type: "concert" })), "");
  assert.equal(showType(show({ type: "soundsystem" })), "soundsystem");
  assert.equal(showType(show({ type: "party" })), "party");
  assert.equal(showType(show({ type: "rave" })), "", "an unknown type falls back to the rules: a concert");
  assert.equal(showType(show({ end_date: "2026-10-18" })), "festival");
  assert.equal(showType(show({ end_date: "2026-10-16" })), "", "an end_date on the same day is no range");
  assert.equal(showType({ ...show(), _end: new Date(2026, 9, 18) }), "festival");
  assert.equal(showType(null), "");
});

test("actsPreview: the acts not in the title, the first two and how many more", () => {
  const acts = (title, list) => actsPreview(show({ title, acts: list }));
  assert.deepEqual(acts("The Slackers (US)", ["The Slackers"]), { acts: [], more: 0 });
  assert.deepEqual(
    acts("Famos175 + Bloody Soundsystem", ["Famos175", "Bloody Soundsystem", "Ruffy", "Speedee"]),
    {
      acts: ["Ruffy", "Speedee"],
      more: 0,
    },
  );
  assert.deepEqual(acts("Reeds", ["Dub Inc", "Alborosie", "Iration", "Mellow Mood"]), {
    acts: ["Dub Inc", "Alborosie"],
    more: 2,
  });
  assert.deepEqual(actsPreview(show({ acts: undefined })), { acts: [], more: 0 });
});
