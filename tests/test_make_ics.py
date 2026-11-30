"""Tests for scripts/make_ics.py: the subscribable feeds are a public contract (Apple/Google/Outlook
parse them), so folding, escaping and the timed/all-day shapes are pinned here. Run: make test"""

import contextlib
import io
import json
import shutil
import subprocess
import tempfile
import unittest
from pathlib import Path

from _scripts import ROOT, load_script

M = load_script("make_ics")

STAMP = "20261013T060000Z"
NODE = shutil.which("node")


def show(**over):
    base = {
        "id": "2026-10-16-dub-collective-bern",
        "date": "2026-10-16",
        "time": "20:30",
        "title": "Dub Collective",
        "acts": ["Dub Collective", "Selecta Iray"],
        "venue": "Dachstock",
        "city": "Bern",
        "canton": "BE",
        "url": "https://dachstock.ch/x",
        "tickets": "https://petzi.ch/t",
        "lat": 46.95,
        "lon": 7.44,
        "genres": ["dub", "reggae"],
    }
    base.update(over)
    return base


class Helpers(unittest.TestCase):
    def test_escape_follows_rfc_5545(self):
        self.assertEqual(M.esc("a, b; c\\d\nnew"), "a\\, b\\; c\\\\d\\nnew")

    def test_fold_keeps_lines_under_76_octets_and_never_splits_utf8(self):
        line = "SUMMARY:" + "ü" * 60  # 2 octets each → must fold inside, never between the two bytes
        folded = M.fold(line)
        for part in folded.split("\r\n"):
            self.assertLessEqual(len(part.encode("utf-8")), 76)
            part.encode("utf-8").decode("utf-8")  # every piece is valid UTF-8 on its own
        self.assertEqual(folded.replace("\r\n ", ""), line)
        self.assertEqual(M.fold("short"), "short")

    def test_short_id_is_the_page_link_hash(self):
        # The same pinned values as tests/lib.test.mjs (src/lib/hash.js shortId): a per-show file links to
        # https://jahgenda.ch/#<short>, the hash the page opens a show by.
        pinned = {
            "2026-10-16-dub-collective-bern": "1tsjh1k",
            "2026-10-13-the-slackers-geneve": "1llepoq",
            "2026-10-14-soul-explicit-annecy": "vpg0p9",
            "2026-10-15-brushy-one-string-thun": "8457sz",
            "2026-10-16-rude-rebel-ska-fest-luzern": "189g2nh",
            "2026-10-16-boom-ah-yeah-luzern": "yy7wmy",
            "2026-10-16-scorchers-bern": "8hvjmi",
        }
        for show_id, short in pinned.items():
            self.assertEqual(M.short_id(show_id), short, show_id)


class Events(unittest.TestCase):
    def test_timed_show_has_zurich_tz_and_three_hour_block(self):
        lines = M.vevent(show(), STAMP)
        self.assertIn("UID:2026-10-16-dub-collective-bern@jahgenda", lines)
        self.assertIn("DTSTART;TZID=Europe/Zurich:20261016T203000", lines)
        self.assertIn("DTEND;TZID=Europe/Zurich:20261016T233000", lines)
        self.assertIn("SUMMARY:Dub Collective (Dub Collective · Selecta Iray)", lines)
        self.assertIn("LOCATION:Dachstock\\, Bern", lines)
        self.assertIn("GEO:46.95;7.44", lines)
        self.assertIn("CATEGORIES:dub\\,reggae", lines)
        desc = next(x for x in lines if x.startswith("DESCRIPTION:"))
        self.assertIn("https://dachstock.ch/x\\nTickets: https://petzi.ch/t\\n", desc)
        self.assertTrue(desc.endswith("#2026-10-16-dub-collective-bern"))

    def test_categories_lead_with_the_optional_type(self):
        self.assertIn("CATEGORIES:party\\,dub\\,reggae", M.vevent(show(type="party"), STAMP))
        # a type that is also a genre is named once; without genres the feed still says reggae
        self.assertIn(
            "CATEGORIES:soundsystem\\,dub",
            M.vevent(show(type="soundsystem", genres=["soundsystem", "dub"]), STAMP),
        )
        self.assertIn("CATEGORIES:concert\\,reggae", M.vevent(show(type="concert", genres=[]), STAMP))
        self.assertIn("CATEGORIES:reggae", M.vevent(show(genres=[]), STAMP))

    def test_show_without_time_is_an_all_day_event(self):
        lines = M.vevent(show(time="", acts=[]), STAMP)
        self.assertIn("DTSTART;VALUE=DATE:20261016", lines)
        self.assertIn("DTEND;VALUE=DATE:20261017", lines)
        self.assertIn("SUMMARY:Dub Collective", lines)  # no acts → no bracket

    def test_show_length_follows_the_night_rule(self):
        # #97: the data has no end time. An all-night show (22:00 or later, type soundsystem/party, or the
        # genre soundsystem, also without a type) ends at 04:00 the next morning, a start after midnight and
        # every other show last 3 h, a show without a time is all-day – in the feeds and ics/<id>.ics alike.
        def span(**over):
            feed = M.vevent(show(**over), STAMP)
            cal = M.show_file(show(**over), STAMP).split("\r\n")
            out = []
            for lines in (feed, cal):
                when = [x.split(":", 1)[1] for x in lines if x.startswith(("DTSTART;", "DTEND;"))]
                out.append("/".join(when))
            return out

        cases = [
            # an early concert keeps its three hours
            ({"time": "19:00", "type": "concert"}, "20261016T190000/20261016T220000"),
            # a 23:00 sound night runs past midnight to 04:00
            ({"time": "23:00", "type": "soundsystem"}, "20261016T230000/20261017T040000"),
            # a party is an all-night show from 21:00 on
            ({"time": "21:00", "type": "party"}, "20261016T210000/20261017T040000"),
            ({"time": "20:00", "type": "soundsystem"}, "20261016T200000/20261017T040000"),
            # the genre soundsystem makes an all-night show too, also without a type (owner, 2026-11-30) …
            ({"time": "21:00", "genres": ["soundsystem", "dub"]}, "20261016T210000/20261017T040000"),
            ({"time": "21:00", "genres": ["dub", "soundsystem"]}, "20261016T210000/20261017T040000"),
            # … while a 21:00 concert, or a show of other genres, keeps its three hours
            ({"time": "21:00", "type": "concert"}, "20261016T210000/20261017T000000"),
            ({"time": "21:00", "genres": ["dub", "reggae"]}, "20261016T210000/20261017T000000"),
            ({"time": "21:00", "genres": []}, "20261016T210000/20261017T000000"),
            # 22:00 is the first all-night start whatever the type; 21:59 without one still gets three hours
            ({"time": "22:00"}, "20261016T220000/20261017T040000"),
            ({"time": "23:30", "type": "concert"}, "20261016T233000/20261017T040000"),
            ({"time": "21:59"}, "20261016T215900/20261017T005900"),
            # after midnight the night is already on: three hours, whatever the type (never a day later)
            ({"time": "00:30", "type": "party"}, "20261016T003000/20261016T033000"),
            ({"time": "03:00"}, "20261016T030000/20261016T060000"),
            ({"time": "01:00", "genres": ["soundsystem"]}, "20261016T010000/20261016T040000"),
            # across a month and a year
            ({"date": "2026-12-31", "time": "23:00"}, "20261231T230000/20270101T040000"),
            ({"date": "2026-10-31", "time": "21:00", "type": "party"}, "20261031T210000/20261101T040000"),
        ]
        for over, want in cases:
            self.assertEqual(span(**over), [want, want], over)
        # A show without a time stays all-day: the feed gives the day (DTEND exclusive), the file one DATE.
        self.assertEqual(span(time="", type="soundsystem"), ["20261016/20261017", "20261016"])

    def test_night_types_are_types_of_the_data(self):
        # The all-night types must be slugs of data/types.json, or a rename there would quietly end the rule.
        types = json.loads((ROOT / "data" / "types.json").read_text(encoding="utf-8"))["types"]
        self.assertLessEqual(set(M.NIGHT_TYPES), {t["slug"] for t in types})

    def test_night_genres_are_genres_of_the_data(self):
        # Likewise the all-night genres must be slugs of data/genres.json.
        genres = json.loads((ROOT / "data" / "genres.json").read_text(encoding="utf-8"))["genres"]
        self.assertLessEqual(set(M.NIGHT_GENRES), {g["slug"] for g in genres})

    def test_calendar_envelope(self):
        cal = M.calendar("Jahgenda – BE", [show()], STAMP)
        self.assertTrue(cal.startswith("BEGIN:VCALENDAR\r\nVERSION:2.0\r\n"))
        self.assertIn("X-WR-CALNAME:Jahgenda – BE\r\n", cal)
        self.assertIn("BEGIN:VTIMEZONE\r\nTZID:Europe/Zurich\r\n", cal)
        self.assertTrue(cal.endswith("END:VEVENT\r\nEND:VCALENDAR\r\n"))
        self.assertNotIn("\n\n", cal)
        # The feed links a show by its id and names the organiser's page as the event URL.
        self.assertIn("URL:https://dachstock.ch/x\r\n", cal)

    def test_show_file_is_one_event_that_links_the_short_hash(self):
        # ics/<id>.ics, what «In Kalender» opens on an iPhone: one VEVENT, added once – no calendar name and
        # no refresh hints (the phone would offer a new calendar or a subscription) – and the page's own
        # entry (src/lib/calendar.js): the title alone, the organiser's page and the #<short> link, which
        # is also the event URL. Nothing only the feeds carry (acts in the title, genres, tickets, GEO).
        cal = M.show_file(show(), STAMP)
        self.assertTrue(cal.startswith("BEGIN:VCALENDAR\r\nVERSION:2.0\r\n"))
        self.assertEqual(cal.count("BEGIN:VEVENT"), 1)
        self.assertIn("UID:2026-10-16-dub-collective-bern@jahgenda\r\n", cal)
        self.assertIn("DTSTART;TZID=Europe/Zurich:20261016T203000\r\n", cal)
        self.assertIn("BEGIN:VTIMEZONE\r\nTZID:Europe/Zurich\r\n", cal)
        self.assertIn("SUMMARY:Dub Collective\r\n", cal)
        self.assertIn("URL:https://jahgenda.ch/#1tsjh1k\r\n", cal)
        desc = cal.split("DESCRIPTION:", 1)[1].split("\r\nURL:", 1)[0].replace("\r\n ", "")
        self.assertEqual(desc, "https://dachstock.ch/x\\nhttps://jahgenda.ch/#1tsjh1k")
        feed_only = ("X-WR-CALNAME", "REFRESH-INTERVAL", "X-PUBLISHED-TTL", "GEO:", "CATEGORIES:")
        for line in feed_only:
            self.assertNotIn(line, cal)
        self.assertTrue(cal.endswith("END:VEVENT\r\nEND:VCALENDAR\r\n"))
        self.assertNotIn("\n\n", cal)

    def test_show_file_of_a_festival_is_one_all_day_range(self):
        cal = M.show_file(show(end_date="2026-10-18", days={"2026-10-17": ["Dub Collective"]}), STAMP)
        self.assertEqual(cal.count("BEGIN:VEVENT"), 1)
        self.assertIn("DTSTART;VALUE=DATE:20261016\r\nDTEND;VALUE=DATE:20261019\r\n", cal)
        self.assertIn("URL:https://jahgenda.ch/#1tsjh1k\r\n", cal)

    @unittest.skipUnless(NODE, "node is not installed")
    def test_show_file_is_the_event_the_page_builds(self):
        # The same calendar entry on every device: what an iPhone gets from ics/<id>.ics is, line for line,
        # what the page's «In Kalender» builds itself (src/lib/calendar.js vevent, German, run in node) for
        # the same show and the same #<short> link – a timed show, a late one, an all-night party, a sound
        # night over New Year, a start after midnight, a 21:00 sound night by genre only and a 21:00 concert
        # (#97), one without a time, odd characters and a non-http «url», a festival with a line-up by day and
        # one with a flat list.
        cases = [
            show(),
            show(time="23:15", url="", tickets=""),
            show(time="21:00", type="party"),
            show(date="2026-12-31", time="20:00", type="soundsystem"),
            show(time="21:00", genres=["soundsystem", "dub"]),
            show(time="21:00", type="concert"),
            show(time="00:30", type="party"),
            show(time="21:59", type="concert"),
            show(time="", title="Dub; Club, Night\\Two\r\nLines\rCR", url="www.no-scheme.ch", acts=[]),
            show(
                end_date="2026-10-18",
                time="16:00",
                acts=["Dub Inc", "Mellow Mood", "Open Act"],
                days={"2026-10-16": ["Dub Inc"], "2026-10-17": ["MELLOW MOOD."]},
            ),
            show(end_date="2026-10-17", acts=["A", "B"]),
        ]
        links = [M.SITE + "#" + M.short_id(s["id"]) for s in cases]
        script = (
            f"import {{ vevent }} from {json.dumps((ROOT / 'src/lib/index.js').as_uri())};\n"
            "import fs from 'node:fs';\n"
            "const cases = JSON.parse(fs.readFileSync(0, 'utf8'));\n"
            "const now = new Date('2026-10-13T06:00:00Z');\n"
            "const events = cases.map(([s, url]) => vevent(s, { url, now }).join('\\r\\n'));\n"
            "process.stdout.write(JSON.stringify(events));\n"
        )
        run = subprocess.run(
            [NODE, "--input-type=module", "-e", script],
            input=json.dumps(list(zip(cases, links))),
            capture_output=True,
            text=True,
            encoding="utf-8",
            check=False,
        )
        self.assertEqual(run.returncode, 0, run.stderr)
        for s, page in zip(cases, json.loads(run.stdout)):
            cal = M.show_file(s, STAMP).replace("\r\n ", "")  # unfolded (the page does not fold)
            event = cal[cal.index("BEGIN:VEVENT") : cal.index("END:VEVENT") + len("END:VEVENT")]
            self.assertEqual(event.split("\r\n"), page.split("\r\n"), s["title"])


class Build(unittest.TestCase):
    def test_main_writes_one_feed_per_region_with_upcoming_shows_only(self):
        with tempfile.TemporaryDirectory() as tmp:
            data = Path(tmp) / "shows.json"
            data.write_text(
                json.dumps(
                    {
                        "shows": [
                            # Upcoming by a fixed far date: the base show (2026-10-16) has passed, and the
                            # feed drops past shows – that turned CI red on 2026-11-26.
                            show(id="2099-01-02-dub-collective-bern", date="2099-01-02"),
                            show(id="2099-01-01-x-zurich", date="2099-01-01", canton="ZH", city="Zürich"),
                            show(id="2000-01-01-old-bern", date="2000-01-01"),
                        ]
                    }
                ),
                encoding="utf-8",
            )
            M.SHOWS = data
            out = Path(tmp) / "out"
            out.mkdir()
            with contextlib.redirect_stdout(io.StringIO()):
                self.assertEqual(M.main([str(out)]), 0)
            names = sorted(p.name for p in out.iterdir())
            self.assertEqual(names, ["ics", "jahgenda-BE.ics", "jahgenda-ZH.ics", "jahgenda.ics"])
            self.assertNotIn("old-bern", (out / "jahgenda.ics").read_text(encoding="utf-8"))
            self.assertIn("x-zurich", (out / "jahgenda-ZH.ics").read_text(encoding="utf-8"))
            self.assertNotIn("x-zurich", (out / "jahgenda-BE.ics").read_text(encoding="utf-8"))

    def test_main_writes_one_file_per_show_into_ics(self):
        # dist/ics/<id>.ics for every show in data/shows.json – past ones too (a past row can still be on
        # screen) – each with exactly its own VEVENT. A file left from an earlier run whose show is gone
        # is removed, and an id outside the validator's shape never names a file (no path outside ics/).
        with tempfile.TemporaryDirectory() as tmp:
            data = Path(tmp) / "shows.json"
            ids = ["2099-01-02-dub-collective-bern", "2099-01-01-x-zurich", "2000-01-01-old-bern"]
            bad = ["../2099-01-03-escape", "2099-01-04-UPPER"]
            data.write_text(
                json.dumps({"shows": [show(id=i, date=i[:10]) for i in ids + bad]}),
                encoding="utf-8",
            )
            M.SHOWS = data
            out = Path(tmp) / "out"
            (out / "ics").mkdir(parents=True)
            (out / "ics" / "2098-12-31-gone-bern.ics").write_text("old", encoding="utf-8")
            with contextlib.redirect_stdout(io.StringIO()):
                self.assertEqual(M.main([str(out)]), 0)
            files = sorted(p.name for p in (out / "ics").iterdir())
            self.assertEqual(files, sorted(f"{i}.ics" for i in ids))
            self.assertFalse((Path(tmp) / "2099-01-03-escape.ics").exists())
            for i in ids:
                cal = (out / "ics" / f"{i}.ics").read_text(encoding="utf-8")
                self.assertEqual(cal.count("BEGIN:VEVENT"), 1, i)
                self.assertIn(f"UID:{i}@jahgenda", cal)
                self.assertIn(f"URL:https://jahgenda.ch/#{M.short_id(i)}", cal)


if __name__ == "__main__":
    unittest.main()
