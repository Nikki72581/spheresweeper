"""Classic Paper: the sage card on the covered tiles.

    python3 docs/art/classic.py public/art/classic     # numpy, opencv-python-headless, pillow

card.webp          handmade paper in sage, with a few paler fibers. Repeats without a seam
paper-relief.webp  its surface. The same picture as Untangle's Classic Paper, so it isn't drawn here
"""
import cv2, math, sys, numpy as np
from PIL import Image

OUT, N = sys.argv[1], 512
rng = np.random.default_rng(6)

def band(lo, hi):
    f = np.fft.fft2(rng.normal(size=(N, N))); r = np.hypot(np.fft.fftfreq(N)[None], np.fft.fftfreq(N)[:, None])
    g = np.fft.ifft2(f * np.exp(-(r * lo) ** 2) * (1 - np.exp(-(r * hi) ** 2))).real
    return (g / g.std()).astype(np.float32)

strands = np.zeros((N * 3, N * 3), np.float32)
for _ in range(150):
    x, y = rng.uniform(0, N, 2); a = rng.uniform(0, 6.28); bend = rng.normal(0, .16); p = []
    for _ in range(10): p.append((x, y)); x += math.cos(a) * 4; y += math.sin(a) * 4; a += bend
    v = float(rng.uniform(.2, 1))
    for ox in range(3):
        for oy in range(3): cv2.polylines(strands, [np.int32([[(px + ox * N) * 16, (py + oy * N) * 16] for px, py in p])], False, v, 1, cv2.LINE_AA, 4)
strands = cv2.GaussianBlur(strands, (0, 0), .8)[N:2 * N, N:2 * N]
c = np.array([128, 173, 161], np.float32) * (1 + .007 * band(60, 200) + .008 * band(10, 40) + .034 * band(1.2, 4))[..., None]
c += (np.array([176, 208, 197], np.float32) - c) * (.42 * strands)[..., None]
Image.fromarray(np.clip(c, 0, 255).astype(np.uint8)).save(f'{OUT}/card.webp', quality=74, method=6)
