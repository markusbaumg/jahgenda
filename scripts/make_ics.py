#!/usr/bin/env python3
"""Build subscribable iCalendar feeds from data/shows.json.

Output (into the given directory, default the repo root):
  jahgenda.ics          all upcoming shows
  jahgenda-<CANTON>.ics one feed per canton/region that has shows (e.g. jahgenda-ZH.ics)
  ics/<id>.ics          one file per show in data/shows.json (one VEVENT): what «In meinen Kalender»
                        opens on an iPhone or iPad (src/lib/actions.js saveIcs), where a blob download is
                        unreliable in the installed app. The same entry the page builds itself
                        (src/lib/calendar.js vevent), with the show's page https://jahgenda.ch/#<short>
                        as its URL.

Subscribe with webcal://jahgenda.ch/jahgenda.ics (Apple/Google/Outlook refresh it
themselves). Generated in CI before every deploy (see .github/workflows/pages.yml), so the feed follows
the scraper. Stdlib only.

Usage: python3 scripts/make_ics.py [outdir]
"""

import json
import re
import sys
import unicodedata
from datetime import date, datetime, timedelta
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SHOWS = ROOT / "data" / "shows.json"
SITE = "https://jahgenda.ch/"
TZID = "Europe/Zurich"
# How long a timed show's entry lasts (#97): the data has a start `time` but no end. An all-night show – one
# that starts at 22:00 or later, whose `type` (data/types.json) is soundsystem or party, or whose `genres`
# (data/genres.json) include soundsystem (also without a type) – ends at 04:00 the next morning; a show that
# starts after midnight (00:00–03:59) is already in its night and, like every other show, lasts SHOW_HOURS.
# The same rule as the page (src/lib/calendar.js showSpan); see show_span.
SHOW_HOURS = 3
NIGHT_FROM = 22  # a start at this hour or later is an all-night show
NIGHT_END = 4  # an all-night show ends at this hour the next morning
NIGHT_TYPES = ("soundsystem", "party")  # types that run all night, whenever they start
NIGHT_GENRES = ("soundsystem",)  # genres that run all night, whenever they start (owner, 2026-11-30)
# A show id that may name a file in ics/: the validator's id shape (validate_shows.ID_RE), so nothing
# outside that folder is ever written, whatever the data says.
FILE_ID = re.compile(r"^\d{4}-\d{2}-\d{2}-[a-z0-9]+(?:-[a-z0-9]+)*$")
B36 = "0123456789abcdefghijklmnopqrstuvwxyz"


def esc(text):
    return (
        str(text)
        .replace("\\", "\\\\")
        .replace(";", "\\;")
        .replace(",", "\\,")
        .replace("\r\n", "\\n")
        .replace("\r", "")
        .replace("\n", "\\n")
    )


def fold(line):
    """RFC 5545: lines longer than 75 octets are folded with CRLF + space."""
    out, raw = [], line.encode("utf-8")
    while len(raw) > 75:
        cut = 75
        while cut > 0 and (raw[cut] & 0xC0) == 0x80:  # do not split a UTF-8 sequence
            cut -= 1
        out.append(raw[:cut].decode("utf-8"))
        raw = b" " + raw[cut:]
    out.append(raw.decode("utf-8"))
    return "\r\n".join(out)


def short_id(show_id):
    """The page's short per-show hash (src/lib/hash.js shortId, the link contract): FNV-1a over the id's
    UTF-16 code units, base36 – «2026-10-16-dub-collective-bern» → «1tsjh1k»."""
    raw = str(show_id).encode("utf-16-le")
    h = 0x811C9DC5
    for i in range(0, len(raw), 2):
        h ^= raw[i] | (raw[i + 1] << 8)
        h = (h * 0x01000193) & 0xFFFFFFFF
    out = ""
    while True:
        h, r = divmod(h, 36)
        out = B36[r] + out
        if not h:
            return out


DOW = ["Mo", "Di", "Mi", "Do", "Fr", "Sa", "So"]


def act_key(name):
    """Same rule as validate_shows.artist_key: «DUB INC.» in days is «Dub Inc» in acts."""
    return re.sub(r"[^a-z0-9]+", "", unicodedata.normalize("NFKD", str(name)).lower())


def lineup(s):
    """The line-up as text lines: one per day from `days` («Fr 13.11.: A, B»), then the acts without a
    day («Tag offen: …»), or the flat list when there are no days. Empty without acts."""
    acts = s.get("acts") or []
    days = s.get("days") or {}
    if not acts and not days:
        return []
    if not days:
        return [", ".join(acts)]
    out, placed = [], set()
    for key in sorted(days):
        day = datetime.strptime(key, "%Y-%m-%d")
        out.append(f"{DOW[day.weekday()]} {day.day}.{day.month}.: {', '.join(days[key])}")
        placed |= {act_key(a) for a in days[key]}
    rest = [a for a in acts if act_key(a) not in placed]
    if rest:
        out.append("Tag offen: " + ", ".join(rest))
    return out


def categories(s):
    """The genres (or «reggae»), led by the optional event type of data/types.json when the show has one
    («party», «soundsystem» …; a type that is also a genre is named once)."""
    genres = s.get("genres") or ["reggae"]
    typ = s.get("type")
    return list(dict.fromkeys([typ, *genres])) if typ else genres


def show_span(s):
    """(start, end) of a timed show as naive Zurich wall-clock times (the rule above SHOW_HOURS): 04:00 the
    next morning for an all-night show, else start + SHOW_HOURS. A show without a time stays all-day and a
    festival spans its days; the callers handle those."""
    h, m = (int(x) for x in s["time"].split(":"))
    start = datetime.strptime(s["date"], "%Y-%m-%d").replace(hour=h, minute=m)
    nightly = s.get("type") in NIGHT_TYPES or any(g in NIGHT_GENRES for g in s.get("genres") or [])
    if h >= NIGHT_END and (h >= NIGHT_FROM or nightly):
        return start, (start + timedelta(days=1)).replace(hour=NIGHT_END, minute=0)
    return start, start + timedelta(hours=SHOW_HOURS)


def vevent(s, stamp):
    uid = f"{s['id']}@jahgenda"
    d = s["date"].replace("-", "")
    lines = ["BEGIN:VEVENT", f"UID:{uid}", f"DTSTAMP:{stamp}"]
    if s.get("end_date"):
        # A festival (design/festival-spec.md): all-day over the whole range, DTEND exclusive = last day + 1.
        last = datetime.strptime(s["end_date"], "%Y-%m-%d") + timedelta(days=1)
        lines.append(f"DTSTART;VALUE=DATE:{d}")
        lines.append(f"DTEND;VALUE=DATE:{last.strftime('%Y%m%d')}")
    elif s.get("time"):
        start, end = show_span(s)
        lines.append(f"DTSTART;TZID={TZID}:{start.strftime('%Y%m%dT%H%M%S')}")
        lines.append(f"DTEND;TZID={TZID}:{end.strftime('%Y%m%dT%H%M%S')}")
    else:
        nxt = datetime.strptime(s["date"], "%Y-%m-%d") + timedelta(days=1)
        lines.append(f"DTSTART;VALUE=DATE:{d}")
        lines.append(f"DTEND;VALUE=DATE:{nxt.strftime('%Y%m%d')}")
    acts = " · ".join(s.get("acts") or [])
    summary = s["title"] if s.get("end_date") or not acts or acts == s["title"] else f"{s['title']} ({acts})"
    lines.append(f"SUMMARY:{esc(summary)}")
    lines.append(f"LOCATION:{esc(s['venue'] + ', ' + s['city'])}")
    desc = [", ".join(g for g in s.get("genres") or [])]
    if s.get("end_date"):
        desc += lineup(s)
    if s.get("url"):
        desc.append(s["url"])
    if s.get("tickets"):
        desc.append("Tickets: " + s["tickets"])
    desc.append(SITE + "#" + s["id"])
    lines.append(f"DESCRIPTION:{esc(chr(10).join(x for x in desc if x))}")
    lines.append(f"URL:{s.get('url') or SITE}")
    if isinstance(s.get("lat"), (int, float)) and isinstance(s.get("lon"), (int, float)):
        lines.append(f"GEO:{s['lat']};{s['lon']}")
    lines.append("CATEGORIES:" + esc(",".join(categories(s))))
    lines.append("END:VEVENT")
    return lines


def calendar(name, shows, stamp):
    """A subscribable feed: named, with the refresh hints the calendar apps poll by."""
    props = [
        f"X-WR-CALNAME:{esc(name)}",
        f"X-WR-TIMEZONE:{TZID}",
        "REFRESH-INTERVAL;VALUE=DURATION:PT12H",
        "X-PUBLISHED-TTL:PT12H",
    ]
    body = []
    for s in shows:
        body += vevent(s, stamp)
    return envelope(props, body)


def safe_url(u):
    """src/lib/text.js safeUrl: only an http(s) address is a link."""
    u = str(u or "")
    return u if re.match(r"https?://", u, re.I) else ""


def show_vevent(s, stamp, link):
    """One show's VEVENT exactly as the page builds it (src/lib/calendar.js vevent with the show's link and
    no status), so «In meinen Kalender» gives the same entry whether it opens ics/<id>.ics (an iPhone,
    online) or downloads the page's own file (offline, a Mac): the title alone, venue and town, the
    festival line-up, the organiser's page and the link, which is also the event URL. The feeds' vevent()
    adds the acts to the title, genres, tickets and GEO. A festival line-up is German here; the page writes
    its own in the page's language (the only difference, and only for festivals with days)."""
    d = s["date"].replace("-", "")
    lines = ["BEGIN:VEVENT", f"UID:{s['id']}@jahgenda", f"DTSTAMP:{stamp}"]
    if s.get("end_date"):
        last = datetime.strptime(s["end_date"], "%Y-%m-%d") + timedelta(days=1)
        lines += [f"DTSTART;VALUE=DATE:{d}", f"DTEND;VALUE=DATE:{last:%Y%m%d}"]
    elif s.get("time"):
        start, end = show_span(s)
        lines += [f"DTSTART;TZID={TZID}:{start:%Y%m%dT%H%M%S}", f"DTEND;TZID={TZID}:{end:%Y%m%dT%H%M%S}"]
    else:
        lines.append(f"DTSTART;VALUE=DATE:{d}")  # an all-day show: one day, no DTEND (as the page)
    desc = [*(lineup(s) if s.get("end_date") else []), safe_url(s.get("url")), link]
    return lines + [
        f"SUMMARY:{esc(s['title'])}",
        f"LOCATION:{esc(s['venue'] + ', ' + s['city'])}",
        f"DESCRIPTION:{esc(chr(10).join(x for x in desc if x))}",
        f"URL:{link}",
        "END:VEVENT",
    ]


def show_file(s, stamp):
    """ics/<id>.ics: one show to add once – no calendar name and no refresh hints (the phone would offer
    a subscription or a new calendar) – with the page's own VEVENT and the show's #<short> link."""
    return envelope([f"X-WR-TIMEZONE:{TZID}"], show_vevent(s, stamp, SITE + "#" + short_id(s["id"])))


def envelope(props, events):
    head = [
        "BEGIN:VCALENDAR",
        "VERSION:2.0",
        "PRODID:-//Jahgenda//Reggae-Agenda Schweiz//DE",
        "CALSCALE:GREGORIAN",
        "METHOD:PUBLISH",
        *props,
        "BEGIN:VTIMEZONE",
        f"TZID:{TZID}",
        "BEGIN:STANDARD",
        "DTSTART:19701025T030000",
        "RRULE:FREQ=YEARLY;BYMONTH=10;BYDAY=-1SU",
        "TZOFFSETFROM:+0200",
        "TZOFFSETTO:+0100",
        "END:STANDARD",
        "BEGIN:DAYLIGHT",
        "DTSTART:19700329T020000",
        "RRULE:FREQ=YEARLY;BYMONTH=3;BYDAY=-1SU",
        "TZOFFSETFROM:+0100",
        "TZOFFSETTO:+0200",
        "END:DAYLIGHT",
        "END:VTIMEZONE",
    ]
    return "\r\n".join(fold(x) for x in head + events + ["END:VCALENDAR"]) + "\r\n"


def main(argv):
    outdir = Path(argv[0]) if argv else ROOT
    data = json.loads(SHOWS.read_text(encoding="utf-8"))
    today = date.today().isoformat()
    shows = sorted(
        (s for s in data.get("shows", []) if (s.get("end_date") or s.get("date", "")) >= today),
        key=lambda s: (s["date"], s.get("time", "")),
    )
    stamp = datetime.utcnow().strftime("%Y%m%dT%H%M%SZ")
    (outdir / "jahgenda.ics").write_text(
        calendar("Jahgenda – Reggae, Dub & Ska in der Schweiz", shows, stamp), encoding="utf-8"
    )
    regions = sorted({s["canton"] for s in shows})
    for c in regions:
        (outdir / f"jahgenda-{c}.ics").write_text(
            calendar(f"Jahgenda – {c}", [s for s in shows if s["canton"] == c], stamp), encoding="utf-8"
        )
    files = write_show_files(outdir / "ics", data.get("shows", []), stamp)
    print(
        f"ics: {len(shows)} shows → jahgenda.ics + {len(regions)} regional feeds in {outdir}"
        f" + {files} show files in {outdir / 'ics'}"
    )
    return 0


def write_show_files(folder, shows, stamp):
    """ics/<id>.ics for every show in the data, past ones too (a past row can still be on screen): the
    folder holds exactly these files, so a show the scraper dropped loses its file. Returns the count."""
    folder.mkdir(exist_ok=True)
    for old in folder.glob("*.ics"):
        old.unlink()
    n = 0
    for s in shows:
        if not FILE_ID.match(str(s.get("id", ""))):
            continue
        (folder / f"{s['id']}.ics").write_text(show_file(s, stamp), encoding="utf-8")
        n += 1
    return n


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
