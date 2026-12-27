"""Winter Frost: the ice on the covered tiles.

    python3 docs/art/winter.py ../untangle/public/art/winter public/art/winter     # numpy, opencv-python-headless, pillow

block.webp  looking into Untangle's ice: soft clouds, a few bubbles, colored blue. The frost on the edges is
            drawn by src/ball.ts, as it follows the shape of each tile
ice.webp, snowflakes.webp are the same pictures as Untangle's, so they aren't made here
"""
import cv2, sys, numpy as np
from PIL import Image

SRC, OUT = sys.argv[1:3]
a = np.asarray(Image.open(f'{SRC}/inside.webp').convert('L').resize((512, 512), Image.LANCZOS)).astype(np.float32) / 255
soft = cv2.GaussianBlur(a, (0, 0), 14); a = soft + (a - soft) * .7
a = np.clip((a - a.mean()) / a.std() * .17 + .42, 0, 1)[..., None]
deep, mid, pale = (np.array(c, np.float32) for c in ((84, 138, 178), (128, 178, 210), (206, 231, 244)))
c = np.where(a < .5, deep + (mid - deep) * a * 2, mid + (pale - mid) * (a - .5) * 2)
Image.fromarray(np.clip(c, 0, 255).astype(np.uint8)).save(f'{OUT}/block.webp', quality=78, method=6)
