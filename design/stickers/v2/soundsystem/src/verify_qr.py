"""Decode the QR in sticker PNGs with two independent decoders (OpenCV, zxing-cpp) under stress:
downscaling (phone at distance), blur (focus / ink spread), perspective tilt, JPEG, low contrast."""

import io
import sys

import cv2
import numpy as np
import zxingcpp
from PIL import Image, ImageFilter

EXPECT = "https://jahgenda.ch"


def decoders(img_rgb):
    arr = np.array(img_rgb.convert("RGB"))
    bgr = cv2.cvtColor(arr, cv2.COLOR_RGB2BGR)
    out = {}
    try:
        val, _, _ = cv2.QRCodeDetector().detectAndDecode(bgr)
        out["opencv"] = val or None
    except cv2.error:
        out["opencv"] = None
    try:
        aruco = cv2.QRCodeDetectorAruco()
        val, _, _ = aruco.detectAndDecode(bgr)
        out["opencv-aruco"] = val or None
    except Exception:
        out["opencv-aruco"] = None
    res = zxingcpp.read_barcodes(arr)
    out["zxing"] = res[0].text if res else None
    return out


def tilt(img, k=0.12):
    w, h = img.size
    arr = np.array(img.convert("RGB"))
    src = np.float32([[0, 0], [w, 0], [w, h], [0, h]])
    dst = np.float32([[w * k, h * k * 0.5], [w * (1 - k * 0.3), 0], [w, h], [0, h * (1 - k * 0.4)]])
    m = cv2.getPerspectiveTransform(src, dst)
    warped = cv2.warpPerspective(arr, m, (w, h), borderValue=(138, 138, 134))
    return Image.fromarray(warped)


def jpeg(img, q=55):
    b = io.BytesIO()
    img.convert("RGB").save(b, "JPEG", quality=q)
    return Image.open(io.BytesIO(b.getvalue()))


def low_contrast(img):
    arr = np.array(img.convert("RGB")).astype(np.float32)
    arr = 70 + arr * 0.55  # washed out, like matte vinyl under a lamp
    return Image.fromarray(arr.clip(0, 255).astype(np.uint8))


def run(path):
    base = Image.open(path).convert("RGB")
    w = base.size[0]
    tests = {
        "full 1200 px": base,
        "300 px (≈5.4 px/mm)": base.resize((300, 300), Image.LANCZOS),
        "200 px (≈3.6 px/mm)": base.resize((200, 200), Image.LANCZOS),
        "150 px (≈2.7 px/mm)": base.resize((150, 150), Image.LANCZOS),
        "blur r=3 @1200": base.filter(ImageFilter.GaussianBlur(3)),
        "blur r=6 @1200": base.filter(ImageFilter.GaussianBlur(6)),
        "tilt + 400 px": tilt(base).resize((400, 400), Image.LANCZOS),
        "jpeg q55 @400": jpeg(base.resize((400, 400), Image.LANCZOS)),
        "low contrast @400": low_contrast(base.resize((400, 400), Image.LANCZOS)),
        "rotated 33° @500": base.rotate(33, expand=True, fillcolor=(138, 138, 134)).resize((500, 500)),
    }
    ok_all = True
    print(f"== {path}")
    for name, im in tests.items():
        r = decoders(im)
        good = [k for k, v in r.items() if v == EXPECT]
        bad = {k: v for k, v in r.items() if v and v != EXPECT}
        flag = "OK " if good else "FAIL"
        if bad:
            flag = "WRONG"
            ok_all = False
        if not good and name in ("full 1200 px", "300 px (≈5.4 px/mm)"):
            ok_all = False
        print(f"  {flag:5} {name:22} decoded by: {', '.join(good) or '-'}")
    return ok_all


if __name__ == "__main__":
    results = [run(p) for p in sys.argv[1:]]
    sys.exit(0 if all(results) else 1)
