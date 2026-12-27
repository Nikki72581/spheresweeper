"""Neon: the glass of the covered tiles. src/ball.ts draws the glowing tubes, as they follow the shape of each tile.

    python3 docs/art/neon.py public/art/neon     # numpy, pillow

glass.webp   nearly even, with soft clouds. src/themes.ts gives it its colors. Repeats without a seam
smooth.webp  its surface: flat
"""
import sys, numpy as np
from PIL import Image

N = 256
rng = np.random.default_rng(5)
f = np.fft.fft2(rng.normal(size=(N, N))); r = np.hypot(np.fft.fftfreq(N)[None], np.fft.fftfreq(N)[:, None])
g = np.fft.ifft2(f * np.exp(-(r * 60) ** 2) * (1 - np.exp(-(r * 200) ** 2))).real
v = 232 + 7 * g / g.std()
Image.fromarray(np.repeat(np.clip(v, 0, 255)[..., None], 3, 2).astype(np.uint8)).save(f'{sys.argv[1]}/glass.webp', quality=80, method=6)
Image.new('RGB', (16, 16), (128, 128, 255)).save(f'{sys.argv[1]}/smooth.webp', lossless=True)
