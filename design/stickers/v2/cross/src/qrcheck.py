import sys, subprocess
import numpy as np, cv2, zxingcpp
from PIL import Image, ImageFilter
svg, outdir = sys.argv[1], sys.argv[2]
res = []
def dec(img, label):
    z = zxingcpp.read_barcodes(img)
    zt = [b.text for b in z]
    arr = np.array(img.convert("RGB"))[:, :, ::-1]
    ok, *_ = (None,)
    t, pts, _ = cv2.QRCodeDetector().detectAndDecode(arr)
    res.append((label, zt, t))
for px in (1200, 600, 300, 220):
    out = f"{outdir}/qr-{px}.png"
    subprocess.run(["rsvg-convert", "-w", str(px), "-h", str(px), "-o", out, svg], check=True)
    im = Image.open(out).convert("RGB")
    dec(im, f"{px}px ({px/56:.1f} px/mm)")
im = Image.open(f"{outdir}/qr-600.png").convert("RGB")
dec(im.filter(ImageFilter.GaussianBlur(1.2)), "600px + blur 1.2")
# perspective tilt ~25 deg
a = np.array(im); h, w = a.shape[:2]
M = cv2.getPerspectiveTransform(np.float32([[0,0],[w,0],[w,h],[0,h]]), np.float32([[40,20],[w-10,0],[w-60,h],[0,h-30]]))
warp = cv2.warpPerspective(a, M, (w, h), borderValue=(200,200,200))
dec(Image.fromarray(warp), "600px tilted")
# grey, low contrast (matte vinyl in dim light)
g = np.array(im.convert("L")).astype(float); g = 60 + g * 0.55
dec(Image.fromarray(g.clip(0,255).astype("uint8")).convert("RGB"), "600px low contrast")
for r in res: print(r)
