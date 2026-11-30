"""Tests for scripts/validate_shows.py and scripts/format_data.py. Run: make test"""

import contextlib
import copy
import io
import json
import unittest
from datetime import date, timedelta
from pathlib import Path

from _scripts import load_script

ROOT = Path(__file__).resolve().parent.parent


V = load_script("validate_shows")
F = load_script("format_data")

TOMORROW = (date.today() + timedelta(days=1)).isoformat()
IN_3_DAYS = (date.today() + timedelta(days=3)).isoformat()
YESTERDAY = (date.today() - timedelta(days=1)).isoformat()
ALLOWED = {"reggae", "dub", "ska", "roots"}
TYPES = {"concert", "soundsystem", "party", "festival"}


def show(**over):
    base = {
        "id": f"{TOMORROW}-dub-inc-bern",
        "date": TOMORROW,
        "time": "20:30",
        "title": "Dub Inc",
        "venue": "Dachstock",
        "city": "Bern",
        "canton": "BE",
        "url": "https://x.ch/e",
        "source_url": "https://x.ch/programm",
        "lat": 46.95,
        "lon": 7.44,
        "genres": ["reggae", "dub"],
    }
    base.update(over)
    return base


def shows_doc(*items, source="scraper"):
    return {"updated": "2026-10-13T06:00:00+02:00", "source": source, "shows": list(items)}


class ShowChecks(unittest.TestCase):
    def errs(self, doc, allow_past=False):
        return V.check_shows(doc, allow_past, ALLOWED)

    def test_valid_show_passes(self):
        self.assertEqual(self.errs(shows_doc(show())), [])

    def test_required_fields(self):
        s = show()
        del s["venue"]
        self.assertTrue(any("missing 'venue'" in e for e in self.errs(shows_doc(s))))

    def test_unknown_field_rejected(self):
        self.assertTrue(any("unknown field" in e for e in self.errs(shows_doc(show(foo=1)))))

    def test_past_show_rejected_for_scraper_but_not_mock(self):
        s = show(date=YESTERDAY, id=f"{YESTERDAY}-dub-inc-bern")
        self.assertTrue(any("in the past" in e for e in self.errs(shows_doc(s))))
        self.assertEqual(self.errs(shows_doc(s, source="mock")), [])
        self.assertEqual(self.errs(shows_doc(s), allow_past=True), [])

    def test_scraper_needs_source_url(self):
        s = show()
        del s["source_url"]
        self.assertTrue(any("source_url" in e for e in self.errs(shows_doc(s))))
        self.assertEqual(self.errs(shows_doc(s, source="mock")), [])

    def test_id_must_match_date(self):
        s = show(id="2020-01-01-dub-inc-bern")
        self.assertTrue(any("start with the show's date" in e for e in self.errs(shows_doc(s))))

    def test_canton_and_abroad_codes(self):
        self.assertTrue(any("unknown canton" in e for e in self.errs(shows_doc(show(canton="XX")))))
        self.assertEqual(self.errs(shows_doc(show(canton="D", city="Konstanz", lat=47.66, lon=9.17))), [])

    def test_coordinates_must_be_in_region_and_paired(self):
        self.assertTrue(any("outside" in e for e in self.errs(shows_doc(show(lat=52.5, lon=13.4)))))
        s = show()
        del s["lon"]
        self.assertTrue(any("both" in e for e in self.errs(shows_doc(s))))

    def test_genres_from_allowed_list_max_three_no_duplicates(self):
        self.assertTrue(
            any("not in data/genres.json" in e for e in self.errs(shows_doc(show(genres=["jazz"]))))
        )
        self.assertTrue(
            any(
                "at most 3" in e for e in self.errs(shows_doc(show(genres=["reggae", "dub", "ska", "roots"])))
            )
        )
        self.assertTrue(
            any("duplicate genre" in e for e in self.errs(shows_doc(show(genres=["dub", "dub"]))))
        )
        self.assertTrue(
            any("must be a lowercase slug" in e for e in self.errs(shows_doc(show(genres=["Dub Techno"]))))
        )

    def test_duplicate_id_and_same_slot(self):
        a, b = show(), show(id=f"{TOMORROW}-dub-inc-support-bern", title="Dub Inc + Support")
        errs = self.errs(shows_doc(a, copy.deepcopy(a)))
        self.assertTrue(any("duplicate id" in e for e in errs))
        errs = self.errs(shows_doc(a, b))
        self.assertTrue(any("same date, venue and time" in e for e in errs))
        # two events in one venue on one night with different times are fine
        self.assertEqual(
            self.errs(shows_doc(a, show(id=f"{TOMORROW}-afterparty-bern", time="23:00", title="Afterparty"))),
            [],
        )

    def test_tickets_url(self):
        self.assertEqual(self.errs(shows_doc(show(tickets="https://petzi.ch/e/1"))), [])
        self.assertTrue(
            any("tickets must start" in e for e in self.errs(shows_doc(show(tickets="petzi.ch"))))
        )

    def test_acts_must_be_strings(self):
        self.assertTrue(any("'acts'" in e for e in self.errs(shows_doc(show(acts=[1])))))
        self.assertEqual(self.errs(shows_doc(show(acts=["Dub Inc", "Support"]))), [])

    def test_malformed_input_does_not_crash(self):
        self.assertTrue(V.check_shows("nope", False, ALLOWED))
        self.assertTrue(V.check_shows({"shows": [None, 3]}, False, ALLOWED))
        self.assertTrue(V.check_shows(shows_doc({"id": 5}), False, ALLOWED))


class TypeChecks(unittest.TestCase):
    """The optional event type (PLAN S5): one slug of data/types.json; a range entry is a festival."""

    def errs(self, *items):
        return V.check_shows(shows_doc(*items), False, ALLOWED | {"festival"}, types=TYPES)

    def festival(self, **over):
        return show(
            id=f"{TOMORROW}-reggae-festival-bern",
            title="Reggae Festival",
            end_date=IN_3_DAYS,
            genres=["festival", "reggae"],
            **over,
        )

    def test_missing_type_is_fine(self):
        # No backfill: every show without `type` stays valid, the page derives it from the title.
        self.assertEqual(self.errs(show()), [])
        self.assertEqual(self.errs(self.festival()), [])
        for typ in sorted(TYPES):
            self.assertEqual(self.errs(show(type=typ)), [], typ)

    def test_unknown_type_fails(self):
        errs = self.errs(show(type="rave"))
        self.assertEqual(len(errs), 1, errs)
        self.assertIn("type 'rave' is not in data/types.json", errs[0])
        label = show(type="Soundsystem & DJ")  # the label, not the slug
        self.assertTrue(any("must be a lowercase slug" in e for e in self.errs(label)))
        self.assertTrue(any("'type' has wrong type" in e for e in self.errs(show(type=["party"]))))
        self.assertTrue(any("must be a lowercase slug" in e for e in self.errs(show(type=""))))

    def test_festival_mismatch_fails(self):
        errs = self.errs(self.festival(type="concert"))
        self.assertEqual(len(errs), 1, errs)
        self.assertIn("a show with end_date can only have the type 'festival', not 'concert'", errs[0])
        self.assertEqual(self.errs(self.festival(type="festival")), [])

    def test_without_the_types_list_only_the_shape_is_checked(self):
        # Like genres: data/types.json missing is reported once by main(), not on every show.
        self.assertEqual(V.check_shows(shows_doc(show(type="anything")), False, ALLOWED), [])
        self.assertTrue(V.check_shows(shows_doc(show(type="Not A Slug")), False, ALLOWED))


class SoldOutChecks(unittest.TestCase):
    """The optional flag `sold_out` (#98): only ever true; absent = tickets on sale."""

    def errs(self, *items):
        return V.check_shows(shows_doc(*items), False, ALLOWED)

    def test_absent_and_true_pass(self):
        self.assertEqual(self.errs(show()), [])
        self.assertEqual(self.errs(show(sold_out=True, tickets="https://x.ch/t")), [])

    def test_false_is_not_written(self):
        errs = self.errs(show(sold_out=False))
        self.assertEqual(len(errs), 1, errs)
        self.assertIn("sold_out is only written as true", errs[0])

    def test_anything_but_a_boolean_fails(self):
        for value in ("true", "ausverkauft", 1, 0, None, ["x"]):
            errs = self.errs(show(sold_out=value))
            self.assertTrue(any("'sold_out' has wrong type" in e for e in errs), (value, errs))

    def test_other_fields_still_refuse_booleans(self):
        # bool is an int in Python: only `sold_out` may hold one, `lat` stays a number.
        self.assertTrue(any("'lat' has wrong type" in e for e in self.errs(show(lat=True))))


class ShowFieldLists(unittest.TestCase):
    """The show fields live in three lists that must agree: the validator, the formatter's key order and the
    «Allowed fields per show» of the scrape-shows skill (a field missing there is one the scraper drops)."""

    def test_validator_formatter_and_skill_agree(self):
        fields = set(V.SHOW_REQUIRED) | set(V.SHOW_OPTIONAL)
        self.assertEqual(set(F.SHOW_ORDER), fields, "format_data.py SHOW_ORDER vs validator")
        skill = (ROOT / ".claude" / "skills" / "scrape-shows" / "SKILL.md").read_text(encoding="utf-8")
        block = skill.split("Allowed fields per show", 1)[1].split("`", 2)[1]
        allowed = {f.strip() for f in block.split(",")}
        self.assertEqual(allowed, fields, "SKILL.md allowed fields vs validator")


def genre(slug, family=None, **over):
    g = {"slug": slug, "label": slug.title(), "maps": slug}
    if family:
        g["family"] = family
    g.update(over)
    return g


class GenreFamilies(unittest.TestCase):
    """genres.json `family` (PLAN S5): the styles Reggae · Dub · Ska of the Was filter."""

    def errs(self, *genres):
        return V.check_genres_file({"note": "n", "genres": list(genres)})

    def test_families_pass(self):
        ok = [genre("reggae", "reggae"), genre("dancehall", "reggae"), genre("ska", "ska"), genre("festival")]
        self.assertEqual(self.errs(*ok), [])

    def test_non_festival_genre_without_family_fails(self):
        errs = self.errs(genre("reggae", "reggae"), genre("roots"), genre("festival"))
        self.assertEqual(errs, ["genres[1]: 'family' missing – every genre except 'festival' belongs to one"])

    def test_family_must_be_a_family_genre(self):
        # A family is a genre of the file whose own family is itself: no unknown names, no chains.
        errs = self.errs(genre("reggae", "reggae"), genre("roots", "rasta"))
        self.assertEqual(len(errs), 1, errs)
        self.assertIn("genres[1]: family 'rasta' is not a family genre (one of: reggae;", errs[0])
        errs = self.errs(genre("reggae", "reggae"), genre("roots", "reggae"), genre("dub", "roots"))
        self.assertEqual(len(errs), 1, errs)
        self.assertIn("genres[2]: family 'roots' is not a family genre", errs[0])

    def test_festival_has_no_family(self):
        errs = self.errs(genre("reggae", "reggae"), genre("festival", "reggae"))
        self.assertEqual(errs, ["genres[1]: 'festival' is a format, not a style – it has no 'family'"])

    def test_repo_genres_all_have_a_family(self):
        doc = json.loads((ROOT / "data" / "genres.json").read_text(encoding="utf-8"))
        self.assertEqual(V.check_genres_file(doc), [])
        families = {g["slug"]: g.get("family") for g in doc["genres"]}
        self.assertEqual(families["dancehall"], "reggae", "owner decision §0.4: dancehall is Reggae")
        self.assertEqual(families["soundsystem"], "dub")
        self.assertIsNone(families["festival"])


class TypesFile(unittest.TestCase):
    """data/types.json: the shape of genres.json ({note, types: [{slug, label, maps}]}), with 'festival'."""

    def test_shape(self):
        self.assertEqual(V.check_types_file([]), ["types.json: must be an object with a 'types' list"])
        ok = {"note": "n", "types": [{"slug": "festival", "label": "Festival", "maps": "open air"}]}
        self.assertEqual(V.check_types_file(ok), [])
        errs = V.check_types_file(
            {
                "types": [
                    {"slug": "Party Night", "label": "Party"},
                    {"slug": "festival", "label": ""},
                    {"slug": "festival", "label": "Festival", "family": "reggae"},
                    "concert",
                ],
                "order": [],
            }
        )
        self.assertEqual(
            errs,
            [
                "types[0]: 'slug' must be a lowercase slug like 'concert' or 'soundsystem'",
                "types[1]: 'label' must be a non-empty string",
                "types[2]: duplicate slug 'festival'",
                "types[2]: unknown field 'family'",
                "types[3]: not an object",
                "types.json: unknown field 'order'",
            ],
        )

    def test_festival_must_stay(self):
        errs = V.check_types_file({"types": [{"slug": "concert", "label": "Konzert"}]})
        self.assertEqual(
            errs, ["types.json: the type 'festival' is missing (every show with end_date is one)"]
        )

    def test_slugs_are_read_from_types_json(self):
        self.assertEqual(V.allowed_types(), TYPES)


class ArtistChecks(unittest.TestCase):
    def errs(self, artists):
        return V.check_artists({"artists": artists}, ALLOWED)

    def test_valid(self):
        self.assertEqual(
            self.errs(
                {"Dub Inc": {"genres": ["reggae"], "source": "https://w.org/x", "checked": "2026-10-12"}}
            ),
            [],
        )
        self.assertEqual(self.errs({"Dub Inc": {"genres": ["reggae"], "source": "manual"}}), [])

    def test_genres_required_list_and_allowed(self):
        self.assertTrue(any("'genres' must be a list" in e for e in self.errs({"A": {"genres": "reggae"}})))
        self.assertTrue(any("'genres' must be a list" in e for e in self.errs({"A": {}})))
        self.assertTrue(any("not in data/genres.json" in e for e in self.errs({"A": {"genres": ["pop"]}})))

    def test_unknown_field_and_bad_dates_and_source(self):
        self.assertTrue(
            any("unknown field" in e for e in self.errs({"A": {"genres": [], "tourchecked": "2026-01-01"}}))
        )
        self.assertTrue(any("'checked'" in e for e in self.errs({"A": {"genres": [], "checked": "gestern"}})))
        self.assertTrue(
            any("source must be" in e for e in self.errs({"A": {"genres": [], "source": "wikipedia"}}))
        )

    def test_near_duplicate_names(self):
        errs = self.errs({"Dub Inc": {"genres": []}, "DUB INC.": {"genres": []}})
        self.assertTrue(any("near-duplicate" in e for e in errs))

    def test_malformed(self):
        self.assertTrue(self.errs({"A": None}))
        self.assertTrue(V.check_artists({"artists": []}, ALLOWED))


class VenueChecks(unittest.TestCase):
    def test_venues_and_show_lookup(self):
        errs, keys = V.check_venues(
            {
                "venues": {
                    "Dachstock": {"city": "Bern", "canton": "BE", "lat": 46.95, "lon": 7.44, "scrape": True}
                }
            }
        )
        self.assertEqual(errs, [])
        self.assertIn("dachstock", keys)
        # show at a known venue (spelling differs only in case/punctuation) passes, unknown venue fails
        self.assertEqual(V.check_shows(shows_doc(show(venue="DACHSTOCK")), False, ALLOWED, keys), [])
        self.assertTrue(
            any(
                "not in data/venues.json" in e
                for e in V.check_shows(shows_doc(show(venue="Nowhere")), False, ALLOWED, keys)
            )
        )

    def test_venue_errors(self):
        errs, _ = V.check_venues(
            {"venues": {"A": {"city": "X", "canton": "XX", "lat": 1, "lon": 1, "foo": 1}, "a": None}}
        )
        self.assertTrue(any("unknown canton" in e for e in errs))
        self.assertTrue(any("outside" in e for e in errs))
        self.assertTrue(any("unknown field" in e for e in errs))
        self.assertTrue(any("near-duplicate" in e for e in errs))
        self.assertTrue(V.check_venues({"venues": []})[0])

    def test_venue_checked_is_an_iso_date(self):
        base = {"city": "Bern", "canton": "BE", "lat": 46.95, "lon": 7.44}
        ok, _ = V.check_venues({"venues": {"A": dict(base, checked="2026-10-15")}})
        self.assertEqual(ok, [])
        bad, _ = V.check_venues({"venues": {"A": dict(base, checked="yesterday")}})
        self.assertTrue(any("'checked' must be YYYY-MM-DD" in e for e in bad), bad)


class RunChecks(unittest.TestCase):
    def test_runs(self):
        ok = {
            "runs": [
                {
                    "skill": "scrape-shows",
                    "at": "2026-10-13T06:00:00+02:00",
                    "added": 1,
                    "total": 1,
                    "dropped": [{"title": "X", "why": "Y"}],
                    "failed_sources": [],
                    "notes": [],
                }
            ]
        }
        self.assertEqual(V.check_runs(ok), [])
        bad = {"runs": [{"skill": "other", "at": "x", "added": "1", "dropped": [{"title": 1}]}]}
        errs = V.check_runs(bad)
        self.assertEqual(len(errs), 4, errs)
        for fragment in (
            "'skill' must be",
            "'at' must be",
            "'added' must be an integer",
            "needs 'title' and 'why'",
        ):
            self.assertTrue(any(fragment in e for e in errs), (fragment, errs))
        self.assertTrue(V.check_runs({"runs": [{}] * 61}))


class GenreSlugs(unittest.TestCase):
    def test_slugs_are_read_from_genres_json(self):
        slugs = V.allowed_genres()
        self.assertIn("reggae", slugs)
        self.assertIn("ska-punk", slugs)
        self.assertNotIn("Reggae", slugs)


class RepoData(unittest.TestCase):
    def test_repo_data_validates(self):
        with contextlib.redirect_stdout(io.StringIO()):
            self.assertEqual(V.main(["--allow-past"]), 0)

    def test_repo_data_is_formatted(self):
        with contextlib.redirect_stdout(io.StringIO()):
            self.assertEqual(F.main(["--check"]), 0)


class Formatter(unittest.TestCase):
    def test_shows_sorted_and_one_per_line(self):
        doc = shows_doc(
            show(date="2027-01-02", id="2027-01-02-b-bern", title="B"),
            show(date="2027-01-01", id="2027-01-01-a-bern", title="A"),
        )
        out = F.format_shows(doc)
        self.assertLess(out.index('"2027-01-01-a-bern"'), out.index('"2027-01-02-b-bern"'))
        self.assertEqual(out.count("\n    {"), 2)
        self.assertEqual(json.loads(out)["source"], "scraper")

    def test_type_sits_before_genres(self):
        s = show(type="party")
        out = json.loads(F.format_shows(shows_doc({k: s[k] for k in reversed(list(s))})))["shows"][0]
        self.assertEqual(list(out)[-4:], ["lat", "lon", "type", "genres"])

    def test_sold_out_sits_after_tickets(self):
        s = show(tickets="https://x.ch/t", sold_out=True)
        out = json.loads(F.format_shows(shows_doc({k: s[k] for k in reversed(list(s))})))["shows"][0]
        i = list(out).index("tickets")
        self.assertEqual(list(out)[i : i + 3], ["tickets", "sold_out", "source_url"])

    def test_artists_sorted_case_insensitive(self):
        out = F.format_artists(
            {"artists": {"b": {"genres": []}, "A": {"checked": "2026-01-01", "genres": []}}}
        )
        data = json.loads(out)
        self.assertEqual(list(data["artists"]), ["A", "b"])
        self.assertEqual(list(data["artists"]["A"]), ["genres", "checked"])

    def test_runs_newest_first_capped(self):
        runs = [{"skill": "scrape-shows", "at": f"2026-01-{i:02d}T06:00:00+01:00"} for i in range(1, 30)] * 3
        out = json.loads(F.format_runs({"runs": runs}))["runs"]
        self.assertEqual(len(out), 60)
        self.assertEqual(out[0]["at"], "2026-01-29T06:00:00+01:00")


if __name__ == "__main__":
    unittest.main()
