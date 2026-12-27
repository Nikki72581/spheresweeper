"""Candy Shop: the sugar on the covered tiles.

    python3 docs/art/candy.py public/art/candy     # numpy, pillow

sugar.webp   grains of sugar, bright on a paler gray. src/themes.ts gives the jelly under it its colors,
             and src/ball.ts shows the grains. Repeats without a seam
grains.webp  their surface: which way it faces
"""
import sys, numpy as np
from PIL import Image

N = 512
rng = np.random.default_rng(3)
j, i = np.meshgrid(np.arange(N), np.arange(N))
# Every grain is a little cell around a random point; its height falls off towards its edges.
cells = 104; p = (np.stack(np.meshgrid(np.arange(cells), np.arange(cells)), 2) + rng.uniform(.1, .9, (cells, cells, 2))) * N / cells
tall = rng.uniform(0, 1, (cells, cells)) ** 1.6; tilt = rng.normal(0, .5, (cells, cells, 2))
best = np.full((N, N), 1e9); h = np.zeros((N, N)); nx = np.zeros((N, N)); ny = np.zeros((N, N))
ci, cj = i * cells // N, j * cells // N
for a in (-1, 0, 1):
    for b in (-1, 0, 1):
        q, r = (ci + a) % cells, (cj + b) % cells
        dx = (j - p[q, r, 0] + N / 2) % N - N / 2; dy = (i - p[q, r, 1] + N / 2) % N - N / 2
        d = np.hypot(dx, dy); near = d < best; best = np.where(near, d, best)
        h = np.where(near, tall[q, r], h); nx = np.where(near, tilt[q, r, 0], nx); ny = np.where(near, tilt[q, r, 1], ny)
edge = np.clip(1 - best / (N / cells * .72), 0, 1); shape = np.clip(edge * 2.2, 0, 1)
some = rng.uniform(0, 1, (cells, cells)) < .10; keep = np.zeros((N, N)); best[:] = 1e9
for a in (-1, 0, 1):
    for b in (-1, 0, 1):
        q, r = (ci + a) % cells, (cj + b) % cells
        d = np.hypot((j - p[q, r, 0] + N / 2) % N - N / 2, (i - p[q, r, 1] + N / 2) % N - N / 2); near = d < best; best = np.where(near, d, best); keep = np.where(near, some[q, r], keep)
shape = shape * keep; h = .5 + .5 * h
v = 232 + 23 * h * shape
Image.fromarray(np.repeat(np.clip(v, 0, 255)[..., None], 3, 2).astype(np.uint8)).save(f'{sys.argv[1]}/sugar.webp', quality=70, method=6)
k = (h * shape)[..., None]; n = np.concatenate([np.stack([nx, ny], 2) * k, np.ones((N, N, 1))], 2); n /= np.linalg.norm(n, axis=2, keepdims=True)
Image.fromarray(np.round((n * .5 + .5) * 255).astype(np.uint8)).save(f'{sys.argv[1]}/grains.webp', quality=70, method=6)
