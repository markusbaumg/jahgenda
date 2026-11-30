"""Tests for scripts/check_freshness.py: assess() decides, report() keeps the one scraper-failed issue in
sync (the only thing that pages the owner, once per problem), main() turns that into the exit code.
Run: make test"""

import contextlib
import io
import json
import tempfile
import unittest
from datetime import datetime, timedelta, timezone
from pathlib import Path
from unittest import mock

from _scripts import load_script

ROOT = Path(__file__).resolve().parent.parent


C = load_script("check_freshness")

NOW = datetime(2026, 10, 13, 8, 17, tzinfo=timezone.utc)
MAX_AGE = timedelta(hours=36)


def iso(dt):
    return dt.isoformat().replace("+00:00", "Z")


class Assess(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self._data = C.DATA
        C.DATA = Path(self.tmp.name)

    def tearDown(self):
        C.DATA = self._data
        self.tmp.cleanup()

    def write(self, name, obj):
        text = obj if isinstance(obj, str) else json.dumps(obj)
        (C.DATA / name).write_text(text, encoding="utf-8")

    def status(self, hours_ago=2, **over):
        base = {
            "ok": True,
            "skill": "scrape-shows",
            "at": iso(NOW - timedelta(hours=hours_ago)),
            "runner": "cloud",
            "counts": {"added": 1, "updated": 0, "removed": 0, "total": 41},
            "failed_sources": 0,
            "error": None,
        }
        base.update(over)
        return base

    def shows(self, n=3, source="scraper", hours_ago=2):
        return {"updated": iso(NOW - timedelta(hours=hours_ago)), "source": source, "shows": [{}] * n}

    def assess(self):
        return C.assess(NOW, MAX_AGE)

    def problems(self):
        healthy, lines = self.assess()
        return healthy, [line for line in lines if not line.startswith(("last sign of life", "status.json:"))]

    def test_healthy_when_the_heartbeat_is_two_hours_old(self):
        self.write("status.json", self.status())
        self.write("shows.json", self.shows())
        healthy, lines = self.assess()
        self.assertTrue(healthy, lines)
        self.assertTrue(any("2.0 h ago, from status.json at" in line for line in lines), lines)

    def test_stale_after_max_age(self):
        self.write("status.json", self.status(hours_ago=37))
        self.write("shows.json", self.shows(hours_ago=37))
        healthy, lines = self.assess()
        self.assertFalse(healthy)
        self.assertTrue(any(line.startswith("data is stale: 37.0 h") for line in lines), lines)

    def test_timestamp_in_the_future_is_a_clock_bug(self):
        self.write("status.json", self.status(hours_ago=-3))
        healthy, lines = self.assess()
        self.assertFalse(healthy)
        self.assertTrue(any("lies in the future" in line for line in lines), lines)

    def test_failed_run_reports_its_error(self):
        self.write("status.json", self.status(ok=False, error="WebFetch ENOTFOUND"))
        healthy, lines = self.assess()
        self.assertFalse(healthy)
        self.assertIn("last run reported failure: WebFetch ENOTFOUND", lines)
        self.write("status.json", self.status(ok=False, error=None))
        self.assertIn("last run reported failure: no reason given", self.assess()[1])

    def test_failed_run_still_tells_how_old_the_data_is(self):
        self.write("status.json", self.status(ok=False, error="no network"))
        self.write("shows.json", self.shows(hours_ago=3))
        lines = self.assess()[1]
        self.assertTrue(
            any(
                line.startswith("agenda data itself:") and "3.0 h ago) — still fresh" in line
                for line in lines
            ),
            lines,
        )
        self.write("shows.json", self.shows(hours_ago=40))
        self.assertTrue(any("40.0 h ago) — also stale" in line for line in self.assess()[1]))

    def test_zero_shows_is_fine_for_mock_data_but_not_for_the_scraper(self):
        self.write("status.json", self.status())
        self.write("shows.json", self.shows(n=0, source="mock"))
        healthy, lines = self.assess()
        self.assertTrue(healthy, lines)
        self.assertTrue(any("still mock data" in line for line in lines), lines)
        self.write("shows.json", self.shows(n=0, source="scraper"))
        healthy, lines = self.assess()
        self.assertFalse(healthy)
        self.assertIn("shows.json contains zero shows", lines)

    def test_newest_of_the_three_timestamps_counts(self):
        self.write("status.json", self.status(hours_ago=50))
        self.write("runs.json", {"runs": [{"at": iso(NOW - timedelta(hours=40))}, {"at": "garbage"}]})
        self.write("shows.json", {**self.shows(), "updated": iso(NOW - timedelta(hours=1))})
        healthy, lines = self.assess()
        self.assertTrue(healthy, lines)
        self.assertTrue(any("1.0 h ago, from shows.json updated" in line for line in lines), lines)

    def harvest(self, hours_ago=2):
        return {"skill": "harvest-bands", "at": iso(NOW - timedelta(hours=hours_ago)), "added": 3, "total": 9}

    def scrape_run(self, hours_ago, **over):
        return {
            "skill": "scrape-shows",
            "at": iso(NOW - timedelta(hours=hours_ago)),
            "runner": "cloud",
            **over,
        }

    def test_a_fresh_harvest_run_does_not_hide_a_stale_scraper(self):
        """Review #50: harvest-bands overwrites status.json with ok:true and logs a run; neither is a sign
        of life of the daily scraper."""
        self.write("status.json", {**self.status(), **self.harvest(), "counts": {"added": 3}})
        self.write("runs.json", {"runs": [self.harvest(), self.scrape_run(120)]})
        self.write("shows.json", self.shows(hours_ago=120))
        healthy, lines = self.assess()
        self.assertFalse(healthy, lines)
        self.assertTrue(any(line.startswith("data is stale: 120.0 h") for line in lines), lines)

    def test_a_manual_correction_is_no_sign_of_life_either(self):
        self.write("runs.json", {"runs": [self.scrape_run(1, runner="manual"), self.scrape_run(40)]})
        self.write("shows.json", self.shows(hours_ago=40))
        healthy, lines = self.assess()
        self.assertFalse(healthy, lines)
        self.assertTrue(any("from runs.json newest scrape-shows at" in line for line in lines), lines)

    def test_a_failed_scrape_stays_red_after_harvest_overwrites_status(self):
        self.write("status.json", {**self.status(), **self.harvest(hours_ago=1), "counts": {"added": 3}})
        self.write(
            "runs.json",
            {"runs": [self.harvest(hours_ago=1), self.scrape_run(2, ok=False, error="ENOTFOUND")]},
        )
        self.write("shows.json", self.shows(hours_ago=20))
        healthy, lines = self.assess()
        self.assertFalse(healthy, lines)
        self.assertIn("last run reported failure: ENOTFOUND", lines)
        # the next good scrape-shows run clears it
        self.write(
            "runs.json",
            {"runs": [self.scrape_run(0.5), self.harvest(hours_ago=1), self.scrape_run(2, ok=False)]},
        )
        self.assertTrue(self.assess()[0])

    def test_status_failure_wins_over_an_older_ok_run(self):
        self.write("status.json", self.status(hours_ago=1, ok=False, error="no network"))
        self.write("runs.json", {"runs": [self.scrape_run(25)]})
        self.assertIn("last run reported failure: no network", self.assess()[1])

    def test_malformed_counts_do_not_crash(self):
        for counts in ([], "3 added", 7, None):
            self.write("status.json", self.status(counts=counts))
            self.write("shows.json", self.shows())
            healthy, lines = self.assess()
            self.assertTrue(healthy, (counts, lines))
            self.assertTrue(any("total=? +0 ~0 -0" in line for line in lines), (counts, lines))

    def test_unreadable_json_is_a_problem_not_a_traceback(self):
        self.write("status.json", "{not json")
        self.write("shows.json", self.shows())
        healthy, lines = self.assess()
        self.assertFalse(healthy)
        self.assertTrue(any(line.startswith("unreadable file: status.json") for line in lines), lines)

    def test_no_files_at_all(self):
        healthy, lines = self.assess()
        self.assertFalse(healthy)
        self.assertIn("no timestamp found in data/status.json, data/runs.json or data/shows.json", lines)
        self.assertIn("status.json: missing (no run has written the heartbeat yet)", lines)

    def test_main_rejects_a_flag_without_a_value(self):
        with contextlib.redirect_stdout(io.StringIO()):
            self.assertEqual(C.main(["--max-age-hours"]), 2)
            self.assertEqual(C.main(["--max-age-hours", "soon"]), 2)


class FakeGitHub:
    """Stands in for check_freshness.gh: records every call and answers from `answers`, keyed by
    (method, path suffix) – the first matching suffix wins; anything unanswered is a 200 with {}."""

    def __init__(self, open_issues=(), answers=None):
        self.calls = []
        # The list of open issues, unless `answers` replaces it (GitHub unreachable).
        self.answers = {("GET", "state=open&per_page=5"): (200, list(open_issues)), **(answers or {})}

    def __call__(self, method, path, body=None):
        self.calls.append((method, path, body))
        for (m, suffix), answer in self.answers.items():
            if m == method and path.endswith(suffix):
                return answer
        return 200, {}

    def writes(self):
        return [(m, p, b) for m, p, b in self.calls if m != "GET"]


ISSUE = {"number": 72, "created_at": "2026-11-27T16:47:32Z", "title": C.ISSUE_TITLE}
LINES = ["data is stale: 40.0 h since the last run, limit is 30 h", "shows.json: 88 shows, source=scraper"]


class Report(unittest.TestCase):
    """The issue is the alert: one mention when it opens, quiet edits while it stays open, one comment
    without a mention when it closes – and False whenever GitHub does not end up in sync."""

    def report(self, healthy, github):
        with mock.patch.object(C, "gh", github), contextlib.redirect_stdout(io.StringIO()):
            return C.report(healthy, LINES, NOW)

    def test_unhealthy_without_an_issue_opens_one_that_mentions_the_owner(self):
        github = FakeGitHub(answers={("POST", "/issues"): (201, {"number": 80})})
        self.assertTrue(self.report(False, github))
        (label, opened) = github.writes()
        self.assertEqual(label[:2], ("POST", f"/repos/{C.REPO}/labels"))
        self.assertEqual(opened[:2], ("POST", f"/repos/{C.REPO}/issues"))
        self.assertEqual(opened[2]["title"], C.ISSUE_TITLE)
        self.assertEqual(opened[2]["labels"], [C.LABEL])
        self.assertTrue(opened[2]["body"].startswith(f"{C.MENTION} the watchdog found the scraper unhealthy"))
        self.assertIn("- " + LINES[0], opened[2]["body"])

    def test_still_unhealthy_edits_the_open_issue_without_comment_or_mention(self):
        github = FakeGitHub(open_issues=[ISSUE])
        self.assertTrue(self.report(False, github))
        self.assertEqual(len(github.writes()), 1, github.writes())
        method, path, body = github.writes()[0]
        self.assertEqual((method, path), ("PATCH", f"/repos/{C.REPO}/issues/72"))
        self.assertEqual(set(body), {"body"})  # the body only: title, label and state stay
        self.assertNotIn("@", body["body"])  # no mention, so the edit notifies nobody
        self.assertIn("unhealthy since Fri 2026-11-27 17:47 CET", body["body"])
        self.assertIn("Latest check, 2026-10-13 10:17 CEST", body["body"])
        self.assertIn("- " + LINES[0], body["body"])
        self.assertFalse(any(p.endswith("/comments") for _, p, _ in github.calls))

    def test_healthy_again_comments_once_without_a_mention_and_closes(self):
        github = FakeGitHub(open_issues=[ISSUE], answers={("POST", "/comments"): (201, {})})
        self.assertTrue(self.report(True, github))
        (comment, close) = github.writes()
        self.assertEqual(comment[:2], ("POST", f"/repos/{C.REPO}/issues/72/comments"))
        self.assertTrue(comment[2]["body"].startswith("Healthy again at 2026-10-13 10:17 CEST, closing."))
        self.assertNotIn("@", comment[2]["body"])
        self.assertEqual(
            close, ("PATCH", f"/repos/{C.REPO}/issues/72", {"state": "closed", "state_reason": "completed"})
        )

    def test_an_at_sign_in_the_data_never_becomes_a_mention(self):
        github = FakeGitHub(open_issues=[ISSUE])
        with mock.patch.object(C, "gh", github), contextlib.redirect_stdout(io.StringIO()):
            C.report(False, ["last run reported failure: push rejected for @markusbaumg"], NOW)
        body = github.writes()[0][2]["body"]
        self.assertNotRegex(body, r"@[A-Za-z0-9]")
        self.assertIn("push rejected for @\u200bmarkusbaumg", body)

    def test_healthy_without_an_issue_writes_nothing(self):
        github = FakeGitHub()
        self.assertTrue(self.report(True, github))
        self.assertEqual(github.writes(), [])

    def test_github_unreachable_is_not_in_sync(self):
        for healthy in (True, False):
            github = FakeGitHub(answers={("GET", "state=open&per_page=5"): (0, {"message": "timed out"})})
            self.assertFalse(self.report(healthy, github), healthy)
            self.assertEqual(github.writes(), [], "never open a duplicate when the list could not be read")

    def test_a_failed_write_is_not_in_sync(self):
        self.assertFalse(
            self.report(False, FakeGitHub(answers={("POST", "/issues"): (403, {"message": "no"})}))
        )
        self.assertFalse(
            self.report(False, FakeGitHub(open_issues=[ISSUE], answers={("PATCH", "/issues/72"): (403, {})}))
        )
        self.assertFalse(
            self.report(True, FakeGitHub(open_issues=[ISSUE], answers={("PATCH", "/issues/72"): (500, {})}))
        )
        # A lost closing comment does not matter once the issue is closed.
        self.assertTrue(
            self.report(True, FakeGitHub(open_issues=[ISSUE], answers={("POST", "/comments"): (500, {})}))
        )


class ExitCode(unittest.TestCase):
    """Green once the issue is in sync, also when unhealthy (the issue is the alert, a red run would only
    mail once more per check); red when the sync failed; without GitHub the code is the verdict."""

    def main(self, healthy, synced=True, token="tok", dry_run=False):
        report = mock.Mock(return_value=synced)
        with contextlib.ExitStack() as stack:
            stack.enter_context(mock.patch.object(C, "assess", lambda now, max_age: (healthy, LINES)))
            stack.enter_context(mock.patch.object(C, "report", report))
            stack.enter_context(mock.patch.object(C, "TOKEN", token))
            stack.enter_context(mock.patch.object(C, "DRY_RUN", dry_run))
            stack.enter_context(contextlib.redirect_stdout(io.StringIO()))
            return C.main([]), report.called

    def test_in_sync_is_green_whatever_the_verdict(self):
        self.assertEqual(self.main(healthy=True), (0, True))
        self.assertEqual(self.main(healthy=False), (0, True))

    def test_out_of_sync_is_red(self):
        self.assertEqual(self.main(healthy=True, synced=False), (1, True))
        self.assertEqual(self.main(healthy=False, synced=False), (1, True))

    def test_without_github_the_exit_code_is_the_verdict(self):
        for kw in ({"dry_run": True}, {"token": ""}):
            self.assertEqual(self.main(healthy=True, **kw), (0, False), kw)
            self.assertEqual(self.main(healthy=False, **kw), (1, False), kw)


class ParseTs(unittest.TestCase):
    def test_offset_z_and_naive_all_become_utc(self):
        utc = datetime(2026, 10, 13, 6, 0, tzinfo=timezone.utc)
        self.assertEqual(C.parse_ts("2026-10-13T08:00:00+02:00"), utc)
        self.assertEqual(C.parse_ts("2026-10-13T06:00:00Z"), utc)
        naive = C.parse_ts("2026-10-13T06:00:00")
        self.assertEqual(naive, utc)
        self.assertEqual(naive.tzinfo, timezone.utc)

    def test_garbage_is_none(self):
        for value in (None, "", "yesterday", 1760336062, "2026-13-40T00:00:00Z"):
            self.assertIsNone(C.parse_ts(value), value)


if __name__ == "__main__":
    unittest.main()
