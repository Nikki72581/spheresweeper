"""Zen Stone: the stone on the covered tiles.

    python3 docs/art/zen.py public/art/zen     # numpy, opencv-python-headless, pillow

pebble.webp  river stone: soft clouds of gray with small flecks. src/themes.ts tints it three ways. Repeats without a seam
grit.webp, ripples.webp and bamboo-shadow.webp are the same pictures as Untangle's, so they aren't made here
"""
import cv2, sys, numpy as np
from PIL import Image

N = 512
rng = np.random.default_rng(9)
def band(lo, hi):
    f = np.fft.fft2(rng.normal(size=(N, N))); r = np.hypot(np.fft.fftfreq(N)[None], np.fft.fftfreq(N)[:, None])
    g = np.fft.ifft2(f * np.exp(-(r * lo) ** 2) * (1 - np.exp(-(r * hi) ** 2))).real
    return g / g.std()
v = 160 + 4 * band(50, 160) + 2.5 * band(8, 30)
flecks = np.zeros((N * 3, N * 3), np.float32)
for _ in range(520):
    x, y = rng.uniform(0, N, 2); a, b = rng.uniform(.8, 2.4), rng.uniform(.7, 1.5); t = rng.uniform(0, 180); s = float(rng.choice([-1, -1, 1]) * rng.uniform(.3, 1))
    for ox in range(3):
        for oy in range(3): cv2.ellipse(flecks, (int((x + ox * N) * 16), int((y + oy * N) * 16)), (int(a * 16), int(b * 16)), t, 0, 360, s, -1, cv2.LINE_AA, 4)
v = v + 36 * cv2.GaussianBlur(flecks, (0, 0), .7)[N:2 * N, N:2 * N]
Image.fromarray(np.clip(np.stack([v + 1, v + 1, v - 4], 2), 0, 255).astype(np.uint8)).save(f'{sys.argv[1]}/pebble.webp', quality=74, method=6)
