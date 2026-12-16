#!/usr/bin/env python3
"""Cut a region out of a rendered page (or system) and enlarge it.

    python3 crop.py IMAGE TOP BOTTOM [LEFT RIGHT] -o OUT [--scale N]   (default 1)

TOP/BOTTOM/LEFT/RIGHT are fractions of the image (0..1), e.g. read them off
the -preview.png: "0.44 0.62" = the band from 44% to 62% down the page.
Use it when book_pages.py missed a system, or to zoom into a dense bar
(stacked chord digits, small grace notes, bend values).
"""

import argparse

from PIL import Image

ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
ap.add_argument("image")
ap.add_argument("box", nargs="+", type=float, help="TOP BOTTOM [LEFT RIGHT] as fractions")
ap.add_argument("-o", "--out", required=True)
ap.add_argument("--scale", type=float, default=1.0)
a = ap.parse_args()

if len(a.box) not in (2, 4):
    ap.error("give TOP BOTTOM or TOP BOTTOM LEFT RIGHT")
top, bottom = a.box[:2]
left, right = a.box[2:] if len(a.box) == 4 else (0.0, 1.0)

img = Image.open(a.image)
w, h = img.size
region = img.crop((int(left * w), int(top * h), int(right * w), int(bottom * h)))
if a.scale != 1:
    region = region.resize((int(region.width * a.scale), int(region.height * a.scale)), Image.LANCZOS)
region.save(a.out)
print(f"{a.out} ({region.width}x{region.height})")
