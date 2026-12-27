"""Garden: the leaf on the covered tiles.

    python3 docs/art/garden.py LEAF public/art/garden     # numpy, opencv-python-headless, pillow

LEAF is Untangle's public/art/garden/leaf.webp, so both gardens grow the same plant.
leaf.webp        a leaf with its midrib through the middle: each tile shows a round patch of it
leaf-relief.webp which way that surface faces, with the veins raised
"""
import cv2, sys, numpy as np
from PIL import Image

src = np.asarray(Image.open(sys.argv[1]).convert('RGB'), np.float32)
OUT, N = sys.argv[2], 512
VEINS = .36  # how much paler the veins are than the leaf
# The midrib runs corner to corner. Stand it upright.
M = cv2.getRotationMatrix2D((511, 511), -45, .52); M[:, 2] += (N / 2 - 511, N / 2 - 511)
a = cv2.warpAffine(src, M, (N, N), flags=cv2.INTER_AREA, borderMode=cv2.BORDER_REFLECT)
lum = a @ np.array([.3, .59, .11], np.float32)
even = cv2.GaussianBlur(lum, (0, 0), 60)
vein = cv2.GaussianBlur(lum, (0, 0), 1.2) - cv2.GaussianBlur(lum, (0, 0), 14)
k = np.clip(vein / 42, -.35, 1); ridge = np.clip((k - .16) / .84, 0, 1)
base = np.array([118, 160, 62], np.float32); tip = np.array([186, 210, 118], np.float32)
o = base * (1 + .55 * (lum - even) / 128 * .6)[..., None]
o += (tip - o) * np.clip(k, 0, 1)[..., None] * VEINS
o *= (1 + .5 * np.clip(k, -.35, 0))[..., None]
Image.fromarray(np.clip(o, 0, 255).astype(np.uint8)).save(f'{OUT}/leaf.webp', quality=80, method=6)
h = cv2.GaussianBlur(ridge, (0, 0), 1.8) * 2 + cv2.GaussianBlur(ridge, (0, 0), 6) * 3
# Between the side veins the leaf puffs up a little.
h -= 1.2 * cv2.GaussianBlur(ridge, (0, 0), 16)
dx, dy = [(np.roll(h, -1, ax) - np.roll(h, 1, ax)) * 1.5 for ax in (1, 0)]
n = np.stack([-dx, dy, np.ones_like(h)], 2); n /= np.linalg.norm(n, axis=2, keepdims=True)
Image.fromarray(((n * .5 + .5) * 255).astype(np.uint8)).save(f'{OUT}/leaf-relief.webp', quality=78, method=6)
