"""Decode the QR of sticker C from the preview, from small renders (phone-like resolutions), blurred, and
from the mockup (rotated, on the lid). Exit 1 if any expected decode fails."""

import subprocess
import sys
from pathlib import Path

import cv2
import numpy as np
import zxingcpp
from PIL import Image, ImageFilter

HERE = Path(__file__).resolve().parent
OUT = HERE.parent
WANT = "https://jahgenda.ch"
cases = [OUT / "c-ticket-square-50-preview.png", OUT / "c-ticket-square-50-mockup.png"]
for px in (600, 400, 300):
    p = HERE / f"qr-{px}.png"
    subprocess.run(["rsvg-convert", "-w", str(px), "-h", str(px), str(OUT / "c-ticket-square-50.svg"), "-o", str(p)], check=True)
    cases.append(p)
bad = 0
det = cv2.QRCodeDetector()
for f in cases:
    im = Image.open(f).convert("RGB")
    for label, img in (("sharp", im), ("blur 1.2px", im.filter(ImageFilter.GaussianBlur(1.2)))):
        z = [r.text for r in zxingcpp.read_barcodes(img) if r.format == zxingcpp.BarcodeFormat.QRCode]
        cv_text, _, _ = det.detectAndDecode(cv2.cvtColor(np.array(img), cv2.COLOR_RGB2BGR))
        ok = WANT in z
        bad += not ok
        print(f"{f.name:34s} {im.size[0]:5d}px {label:10s} zxing-cpp: {'OK' if ok else 'FAIL'}  opencv: {'OK' if cv_text == WANT else '-'}")
sys.exit(1 if bad else 0)
