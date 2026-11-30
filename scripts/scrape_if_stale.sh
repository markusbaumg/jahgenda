#!/bin/bash
# Mac fallback (launchd, `make cron-install`, 08:40): run the scraper on this Mac only when no
# scrape-shows run landed in the last 12 h, i.e. the cloud run at 06:07 (07:07 in summer) did not deliver this morning.
# Only scrape-shows counts: a harvest-bands run also writes status.json but brings no new shows.
# Logs go to ~/Library/Logs/jahgenda/ via the plist.
set -euo pipefail
cd "$(dirname "$0")/.."
# launchd starts with a bare PATH; claude, gh and node live here.
export PATH="$HOME/.local/bin:/opt/homebrew/bin:/usr/local/bin:$PATH"
git pull -q --rebase origin main
if python3 - <<'PY'
import json, sys
from datetime import datetime, timezone, timedelta
def stamp(entry):
    # Entries without `skill` predate the field and were all scrape-shows runs.
    if not isinstance(entry, dict) or entry.get("skill", "scrape-shows") != "scrape-shows":
        return None
    try:
        at = datetime.fromisoformat(entry["at"])
    except Exception:
        return None
    return at if at.tzinfo else at.replace(tzinfo=timezone.utc)

entries = []
for path, pick in (("data/status.json", lambda d: [d]), ("data/runs.json", lambda d: d.get("runs", []))):
    try:
        entries += pick(json.load(open(path)))
    except Exception:
        pass
stamps = [s for s in map(stamp, entries) if s]
fresh = bool(stamps) and datetime.now(timezone.utc) - max(stamps) < timedelta(hours=12)
sys.exit(0 if fresh else 1)
PY
then echo "$(date -Iseconds) a scrape-shows run landed in the last 12 h, skipping"; exit 0; fi
echo "$(date -Iseconds) no scrape-shows run in the last 12 h, running the scraper on this Mac"
JAHGENDA_RUNNER="${JAHGENDA_RUNNER:-launchd}" make scrape
