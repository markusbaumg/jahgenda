#!/usr/bin/env python3
"""Freshness watchdog for the Jahgenda scraper.

Reads data/status.json (heartbeat written by every scraper run), data/runs.json and
data/shows.json, decides whether the scraper is healthy, and keeps exactly one GitHub
issue labelled `scraper-failed` in sync with that verdict. The issue is the alert, and it
notifies the owner once per problem:

  unhealthy, no open issue  -> open one that @-mentions the owner (the one notification)
  unhealthy, issue open     -> rewrite its body in place with the latest check (an edit
                               notifies nobody; no comment, no second mention)
  healthy, issue open       -> one short comment without a mention, then close it
  healthy, no open issue    -> nothing

Exit code 0 once the issue is in sync, also when unhealthy: a red run would only mail a
second "workflow failed" alert for every check while the issue is open. Exit code 1 when
GitHub could not be reached or the issue could not be opened, updated or closed (a broken
watchdog must show). Without GitHub (DRY_RUN=1 or no GITHUB_TOKEN, e.g. `make watchdog`)
the exit code is the verdict: 1 when unhealthy.

Stdlib only. Needs GITHUB_TOKEN (issues: write) and GITHUB_REPOSITORY in the environment.
Set DRY_RUN=1 to print the verdict without touching GitHub.

Usage: python3 scripts/check_freshness.py [--max-age-hours 30]
"""

import json
import os
import sys
from datetime import datetime, timedelta, timezone
from pathlib import Path

from ghapi import DRY_RUN, REPO, SITE, TOKEN, parse_ts  # noqa: F401 (parse_ts is part of this module's API)
from ghapi import gh as _gh

try:
    from zoneinfo import ZoneInfo

    ZURICH = ZoneInfo("Europe/Zurich")
except Exception:  # pragma: no cover
    ZURICH = timezone.utc

ROOT = Path(__file__).resolve().parent.parent
DATA = ROOT / "data"
LABEL = "scraper-failed"
LABEL_COLOR = "d73a4a"
ISSUE_TITLE = "Scraper is not delivering (watchdog)"
MENTION = "@" + REPO.split("/")[0]  # an @-mention always notifies, whatever the watch settings
# Under every text the watchdog writes into the issue, so whoever reads it knows why it stays quiet.
HOW = (
    "_The watchdog keeps this issue up to date: while the scraper stays unhealthy it rewrites this text "
    "on every check (edits send no notification), and it closes the issue with one comment once the "
    "scraper is healthy again._"
)


def load(path):
    try:
        return json.loads(path.read_text(encoding="utf-8"))
    except FileNotFoundError:
        return None
    except (OSError, ValueError) as e:
        return {"__error__": f"{path.name}: {e}"}


def fmt(dt):
    return dt.astimezone(ZURICH).strftime("%a %Y-%m-%d %H:%M %Z") if dt else "never"


def hours(td):
    return td.total_seconds() / 3600


def assess(now, max_age):
    """Return (healthy: bool, lines: list[str]) describing the verdict."""
    problems, info = [], []

    status = load(DATA / "status.json")
    runs = load(DATA / "runs.json")
    shows = load(DATA / "shows.json")
    for d in (status, runs, shows):
        if isinstance(d, dict) and "__error__" in d:
            problems.append("unreadable file: " + d["__error__"])

    # Only the daily scraper counts as a sign of life: a harvest-bands run (monthly, or by hand) and a
    # hand correction logged with runner "manual" must not hide a stopped or failed scrape-shows.
    scrape_status = status if is_scrape(status) else None
    scrape_runs = []
    if isinstance(runs, dict) and isinstance(runs.get("runs"), list):
        scrape_runs = [r for r in runs["runs"] if is_scrape(r) and parse_ts(r.get("at"))]
        scrape_runs.sort(key=lambda r: parse_ts(r.get("at")), reverse=True)

    stamps = {}
    if scrape_status:
        stamps["status.json at"] = parse_ts(scrape_status.get("at"))
    if isinstance(runs, dict) and isinstance(runs.get("runs"), list):
        stamps["runs.json newest scrape-shows at"] = parse_ts(scrape_runs[0]["at"]) if scrape_runs else None
    if isinstance(shows, dict):
        stamps["shows.json updated"] = parse_ts(shows.get("updated"))

    known = {k: v for k, v in stamps.items() if v}
    if not known:
        problems.append("no timestamp found in data/status.json, data/runs.json or data/shows.json")
    else:
        key, newest = max(known.items(), key=lambda kv: kv[1])
        age = now - newest
        info.append(f"last sign of life: {fmt(newest)} ({hours(age):.1f} h ago, from {key})")
        if age > max_age:
            problems.append(
                f"data is stale: {hours(age):.1f} h since the last run, limit is {hours(max_age):.0f} h"
            )
        if newest > now + timedelta(hours=2):
            problems.append(
                f"last timestamp lies in the future ({fmt(newest)}): clock or timezone bug in the scraper"
            )

    if isinstance(status, dict) and "__error__" not in status:
        ok = status.get("ok")
        # status.json is written by a prompt, not by code: never trust its shape.
        counts = status.get("counts") if isinstance(status.get("counts"), dict) else {}
        info.append(
            f"status.json: ok={ok} runner={status.get('runner', '?')} skill={status.get('skill', '?')} "
            f"total={counts.get('total', '?')} +{counts.get('added', 0)} "
            f"~{counts.get('updated', 0)} -{counts.get('removed', 0)}"
        )
    else:
        info.append("status.json: missing (no run has written the heartbeat yet)")

    failed = last_scrape_failure(scrape_status, scrape_runs[0] if scrape_runs else None)
    if failed is not None:
        problems.append(f"last run reported failure: {failed}")
        # A failed run (e.g. the cloud routine without network) does not mean the agenda is stale:
        # say how old the data itself is, so the owner knows whether visitors are affected.
        data_at = stamps.get("shows.json updated")
        if data_at:
            data_age = now - data_at
            verdict = "still fresh" if data_age <= max_age else "also stale"
            info.append(f"agenda data itself: {fmt(data_at)} ({hours(data_age):.1f} h ago) — {verdict}")

    if isinstance(shows, dict) and "__error__" not in shows:
        n = len(shows.get("shows") or [])
        info.append(f"shows.json: {n} shows, source={shows.get('source')}")
        if shows.get("source") == "mock":
            info.append("note: shows.json is still mock data, the site shows the mock notice")
        elif n == 0:
            problems.append("shows.json contains zero shows")

    if (
        scrape_runs
        and isinstance(scrape_runs[0].get("failed_sources"), list)
        and scrape_runs[0]["failed_sources"]
    ):
        info.append(f"last scrape-shows run: {len(scrape_runs[0]['failed_sources'])} source(s) unreachable")

    return (not problems), problems + info


def is_scrape(entry):
    """A status.json or runs.json entry written by a scrape-shows run (an entry without `skill` predates the
    field and was one). Hand corrections logged with runner "manual" are not runs of the scraper."""
    return (
        isinstance(entry, dict)
        and "__error__" not in entry
        and entry.get("skill", "scrape-shows") == "scrape-shows"
        and entry.get("runner") != "manual"
    )


def last_scrape_failure(status, run):
    """The error of the newest scrape-shows verdict, or None when it was ok. Two places carry it: status.json
    (only while no other skill has overwritten it) and the run's own runs.json entry (`ok: false` + `error`,
    which survives a harvest-bands run). The newer one wins; a tie goes to status.json."""
    epoch = datetime(1970, 1, 1, tzinfo=timezone.utc)
    cands = [e for e in (status, run) if e]
    if not cands:
        return None
    newest = max(cands, key=lambda e: (parse_ts(e.get("at")) or epoch, e is status))
    if newest.get("ok") is not False:
        return None
    return newest.get("error") or newest.get("message") or "no reason given"


def gh(method, path, body=None):
    return _gh(method, path, body, agent="jahgenda-watchdog")


def open_issue():
    """The open scraper-failed issue, None when there is none - or False when GitHub could not
    be asked, which must not be mistaken for "none" (that would open a duplicate issue)."""
    code, issues = gh("GET", f"/repos/{REPO}/issues?labels={LABEL}&state=open&per_page=5")
    if code != 200:
        print(f"WARN cannot list issues: HTTP {code} {issues}")
        return False
    issues = [i for i in issues if "pull_request" not in i]
    return issues[0] if issues else None


def ensure_label():
    code, _ = gh(
        "POST",
        f"/repos/{REPO}/labels",
        {"name": LABEL, "color": LABEL_COLOR, "description": "Opened by the freshness watchdog"},
    )
    if code not in (201, 422):  # 422 = already exists
        print(f"WARN cannot create label: HTTP {code}")


def report(healthy, lines, now):
    """Bring the scraper-failed issue in line with the verdict (see the module docstring). True when
    GitHub has it right afterwards, False when it could not be asked or a write failed."""
    run_url = ""
    if os.environ.get("GITHUB_SERVER_URL") and os.environ.get("GITHUB_RUN_ID"):
        run_url = f"{os.environ['GITHUB_SERVER_URL']}/{REPO}/actions/runs/{os.environ['GITHUB_RUN_ID']}"
    stamp = now.astimezone(ZURICH).strftime("%Y-%m-%d %H:%M %Z")
    # The lines quote status.json, which a prompt writes from web pages: an «@name» in there must not turn
    # into a mention (a zero-width space after the @ keeps the text and drops the ping).
    bullets = "\n".join(f"- {line}" for line in lines).replace("@", "@\u200b")
    links = (
        f"\n\nCheck: https://claude.ai/code/routines (last run and its log) · "
        f"{SITE}mischpult.html#status (Mischpult: status, runs) · "
        f"[watchdog run]({run_url})"
        if run_url
        else ""
    )
    issue = open_issue()
    if issue is False:
        print("WARN cannot sync the scraper-failed issue: GitHub could not be asked")
        return False
    if not healthy and not issue:
        ensure_label()
        body = f"{MENTION} the watchdog found the scraper unhealthy at {stamp}:\n\n{bullets}{links}\n\n{HOW}"
        code, created = gh(
            "POST", f"/repos/{REPO}/issues", {"title": ISSUE_TITLE, "body": body, "labels": [LABEL]}
        )
        if code != 201:
            print(f"WARN cannot open issue: HTTP {code} {created}")
            return False
        print(f"opened issue #{created.get('number')}")
        return True
    if not healthy:
        # No comment and no mention: the owner was told when the issue opened. The body says since when.
        since = parse_ts(issue.get("created_at"))
        body = (
            f"The watchdog has found the scraper unhealthy since {fmt(since)}. "
            f"Latest check, {stamp}:\n\n{bullets}{links}\n\n{HOW}"
        )
        code, resp = gh("PATCH", f"/repos/{REPO}/issues/{issue['number']}", {"body": body})
        if code != 200:
            print(f"WARN cannot update issue #{issue['number']}: HTTP {code} {resp}")
            return False
        print(f"still unhealthy: updated issue #{issue['number']} in place (no notification)")
        return True
    if not issue:
        print("healthy, no open issue")
        return True
    # One short comment, no mention: the close is what matters, a missing comment only costs the note.
    code, resp = gh(
        "POST",
        f"/repos/{REPO}/issues/{issue['number']}/comments",
        {"body": f"Healthy again at {stamp}, closing.\n\n{bullets}{links}"},
    )
    if code != 201:
        print(f"WARN cannot comment on issue #{issue['number']}: HTTP {code} {resp}")
    code, resp = gh(
        "PATCH",
        f"/repos/{REPO}/issues/{issue['number']}",
        {"state": "closed", "state_reason": "completed"},
    )
    if code != 200:
        print(f"WARN cannot close issue #{issue['number']}: HTTP {code} {resp}")
        return False
    print(f"closed issue #{issue['number']}")
    return True


def main(argv):
    max_h = 30.0
    if "--max-age-hours" in argv:
        i = argv.index("--max-age-hours") + 1
        try:
            max_h = float(argv[i])
        except (IndexError, ValueError):
            print("usage: check_freshness.py [--max-age-hours N]")
            return 2
    now = datetime.now(timezone.utc)
    healthy, lines = assess(now, timedelta(hours=max_h))
    print(("HEALTHY" if healthy else "UNHEALTHY") + f" (checked {fmt(now)})")
    for line in lines:
        print("  " + line)
    if DRY_RUN or not TOKEN:
        # Nothing was reported anywhere, so the exit code carries the verdict (make watchdog).
        print("dry run: GitHub not contacted" if DRY_RUN else "no GITHUB_TOKEN: GitHub not contacted")
        return 0 if healthy else 1
    if not report(healthy, lines, now):
        print("FAILED: the scraper-failed issue is not in sync with the verdict")
        return 1
    # The issue carries the alert; a red run would only add a "workflow failed" mail per check.
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
