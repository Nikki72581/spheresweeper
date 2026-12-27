"""Candy Shop: the sugar on the covered tiles.

    python3 docs/art/candy.py public/art/candy     # numpy, pillow

sugar.webp    pulled sugar, nearly white, in soft folds. src/themes.ts gives it its colors. Repeats without a seam
fondant.webp  its surface. The same picture as Untangle's, so it isn't made here
"""
import sys, numpy as np
from PIL import Image

N = 384
rng = np.random.default_rng(3)
def band(lo, hi):
    f = np.fft.fft2(rng.normal(size=(N, N))); r = np.hypot(np.fft.fftfreq(N)[None], np.fft.fftfreq(N)[:, None])
    g = np.fft.ifft2(f * np.exp(-(r * lo) ** 2) * (1 - np.exp(-(r * hi) ** 2))).real
    return g / g.std()
y, x = np.mgrid[:N, :N] / N
folds = np.sin(2 * np.pi * (3 * x + 2 * y) + 1.5 * band(120, 400))
v = 240 + 3.5 * folds + 1.2 * band(20, 80)
Image.fromarray(np.clip(np.stack([v + 3, v, v - 2], 2), 0, 255).astype(np.uint8)).save(f'{sys.argv[1]}/sugar.webp', quality=80, method=6)
