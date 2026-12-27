"""Woodland Cabin: the boards on the covered tiles.

    python3 docs/art/cabin.py ../untangle/public/art/cabin public/art/cabin     # numpy, pillow

walnut.webp, maple.webp  Untangle's boards, smaller and with quieter grain so numbers and flags stand out
grain.webp, maple-shadow.webp are the same pictures as Untangle's, so they aren't made here
"""
import sys, numpy as np
from PIL import Image

SRC, OUT = sys.argv[1:3]
for name, keep, lift in (('walnut', .62, 1.16), ('maple', .72, 1.02)):
    a = np.asarray(Image.open(f'{SRC}/{name}.webp').convert('RGB').resize((640, 640), Image.LANCZOS)).astype(np.float32)
    mean = a.mean((0, 1)); a = (mean + (a - mean) * keep) * lift
    Image.fromarray(np.clip(a, 0, 255).astype(np.uint8)).save(f'{OUT}/{name}.webp', quality=78, method=6)
