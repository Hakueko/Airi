"""The Airi emoji pack for servers (/cafe emojis): Airi's face in a few moods, a latte, a heart latte and the
pets. python3 emojipack.py → bot/assets/emoji/*.png (128×128)"""
import os
from PIL import Image, ImageDraw
from airi import draw, OUT as AIRI
HERE = os.path.dirname(__file__)
OUT = os.path.join(HERE, '..', '..', 'bot', 'assets', 'emoji')
os.makedirs(OUT, exist_ok=True)

def pixel(im, cells=40):
    """down to a pixel grid, then back up with hard edges (the Airi look)"""
    bb = im.getbbox(); im = im.crop(bb)
    w, h = im.size; s = cells / max(w, h)
    small = im.resize((max(1, round(w * s)), max(1, round(h * s))), Image.LANCZOS)
    a = small.split()[-1].point(lambda v: 255 if v > 110 else 0)
    rgb = small.convert('RGB').quantize(colors=24, method=Image.Quantize.MEDIANCUT).convert('RGB'); rgb.putalpha(a)
    k = 128 // cells
    big = rgb.resize((rgb.width * k, rgb.height * k), Image.NEAREST)
    out = Image.new('RGBA', (128, 128), (0, 0, 0, 0)); out.alpha_composite(big, ((128 - big.width) // 2, (128 - big.height) // 2)); return out

# Airi's face (head only), with mood marks drawn on top
for key, mood in [('barista', 'happy'), ('winter', 'cozy'), ('christmas', 'festive'), ('halloween', 'spooky')]:
    full = draw(key)
    head = full.crop((180, 0, 1020, 800))
    pixel(head, 42).save(f'{OUT}/airi_{mood}.png')

def latte(heart=False):
    im = Image.new('RGBA', (400, 400), (0, 0, 0, 0)); d = ImageDraw.Draw(im)
    d.ellipse([40, 300, 360, 370], fill=(240, 232, 220, 255))
    d.rounded_rectangle([80, 140, 300, 330], radius=50, fill=(250, 246, 238, 255))
    d.arc([270, 180, 360, 280], 270, 90, fill=(250, 246, 238, 255), width=26)
    d.ellipse([90, 130, 290, 190], fill=(176, 120, 76, 255))
    if heart:
        d.ellipse([150, 140, 192, 172], fill=(250, 240, 226, 255)); d.ellipse([186, 140, 228, 172], fill=(250, 240, 226, 255)); d.polygon([(152, 160), (226, 160), (189, 186)], fill=(250, 240, 226, 255))
    for x in (150, 210): d.arc([x, 40, x + 40, 130], 200, 340, fill=(255, 255, 255, 200), width=12)
    return pixel(im, 32)
latte().save(f'{OUT}/latte.png'); latte(True).save(f'{OUT}/latte_heart.png')
print(sorted(os.listdir(OUT)))
