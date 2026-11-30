#!/bin/bash
# Mac fallback (launchd, `make cron-install`): run the scraper on this Mac only when the cloud
# routine has not delivered in the last 20 h. Logs go to ~/Library/Logs/jahgenda/ via the plist.
set -euo pipefail
cd "$(dirname "$0")/.."
# launchd starts with a bare PATH; claude, gh and node live here.
export PATH="$HOME/.local/bin:/opt/homebrew/bin:/usr/local/bin:$PATH"
git pull -q --rebase origin main
if python3 - <<'PY'
import json, sys
from datetime import datetime, timezone, timedelta
try:
    at = datetime.fromisoformat(json.load(open("data/status.json"))["at"])
    if at.tzinfo is None:
        at = at.replace(tzinfo=timezone.utc)
    sys.exit(0 if datetime.now(timezone.utc) - at < timedelta(hours=20) else 1)
except Exception:
    sys.exit(1)
PY
then echo "$(date -Iseconds) cloud scraper ran in the last 20 h, skipping"; exit 0; fi
echo "$(date -Iseconds) data older than 20 h, running the scraper on this Mac"
JAHGENDA_RUNNER="${JAHGENDA_RUNNER:-launchd}" make scrape
