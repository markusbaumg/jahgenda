#!/bin/sh
# Rebuild the three gig-poster stickers (print SVG/PDF with and without cut line, previews, mockups) into ..
# and decode the QR on sticker C. Needs the scratch venv (fonttools, uharfbuzz, shapely, segno, zxing-cpp,
# opencv-python-headless, pillow) and rsvg-convert.
set -e
cd "$(dirname "$0")"
PY=../../.venv/bin/python
$PY run.py a_soundclash b_tanzplakat c_ticket
$PY mockup.py a_soundclash b_tanzplakat c_ticket
$PY qr_check.py
