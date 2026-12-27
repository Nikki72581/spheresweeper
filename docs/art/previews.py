"""The pictures of each theme in Settings, cut from pictures of the game itself.

    python3 docs/art/previews.py SHOTS public/art/previews     # pillow

SHOTS holds LOOK-light.png and LOOK-dark.png for every theme: level 7 on a 402 by 874 phone, at two pixels per point.
A few turns in, so there are numbers and flags beside the covered tiles.
Make them again whenever a theme's artwork changes.
"""
import glob, os, sys
from PIL import Image

SHOTS, OUT = sys.argv[1:3]
os.makedirs(OUT, exist_ok=True)
for f in sorted(glob.glob(f'{SHOTS}/*.png')):
    Image.open(f).convert('RGB').crop((90, 428, 714, 735)).resize((402, 198), Image.LANCZOS).save(f'{OUT}/{os.path.basename(f)[:-4]}.webp', quality=82, method=6)
