"""Chalkboard cards (the bot writes the stats): /wallet. The /pet ones live in pets.py."""
from PIL import Image, ImageDraw
import math, random, os
from pets import board_scene, finish_board, shadow, shade
from lib import TOP

GOLD, GOLD_D, GOLD_L = (236, 186, 70), (184, 132, 40), (252, 222, 130)


def coin(d, x, y, r=34, flat=False):
    if flat:  # lying down: an ellipse with an edge
        d.ellipse([x - r, y - r * 0.35 + 8, x + r, y + r * 0.35 + 8], fill=GOLD_D + (255,))
        d.ellipse([x - r, y - r * 0.35, x + r, y + r * 0.35], fill=GOLD + (255,))
        d.ellipse([x - r * 0.6, y - r * 0.2, x + r * 0.6, y + r * 0.2], outline=GOLD_D + (255,), width=4)
    else:
        d.ellipse([x - r, y - r, x + r, y + r], fill=GOLD_D + (255,))
        d.ellipse([x - r + 5, y - r + 3, x + r - 5, y + r - 7], fill=GOLD + (255,))
        d.ellipse([x - r * 0.55, y - r * 0.55, x + r * 0.55, y + r * 0.5], outline=GOLD_D + (255,), width=5)
        d.ellipse([x - r * 0.6, y - r * 0.75, x - r * 0.1, y - r * 0.45], fill=GOLD_L + (255,))


def wallet_bg(sky='night', seed=9):
    rnd = random.Random(seed)
    im = board_scene(sky, seed, beans=False)
    shadow(im, [250, TOP - 26, 960, TOP + 30])
    d = ImageDraw.Draw(im)
    # tip jar full of coins
    jx0, jx1, jy0 = 300, 560, TOP - 330
    layer = Image.new('RGBA', im.size, (0, 0, 0, 0)); ld = ImageDraw.Draw(layer)
    for _ in range(120):
        x = rnd.randint(jx0 + 20, jx1 - 20); y = rnd.randint(jy0 + 120, TOP - 30)
        coin(ld, x, y, rnd.randint(26, 34), flat=rnd.random() < 0.5)
    mask = Image.new('L', im.size, 0); ImageDraw.Draw(mask).rounded_rectangle([jx0 + 10, jy0 + 70, jx1 - 10, TOP - 6], radius=50, fill=255)
    im.paste(layer, (0, 0), Image.composite(layer.split()[-1], Image.new('L', im.size, 0), mask))
    glass = Image.new('RGBA', im.size, (0, 0, 0, 0)); gd = ImageDraw.Draw(glass)
    gd.rounded_rectangle([jx0, jy0 + 60, jx1, TOP], radius=60, fill=(220, 236, 240, 60), outline=(236, 246, 250, 200), width=12)
    gd.rounded_rectangle([jx0 + 30, jy0 + 100, jx0 + 60, TOP - 60], radius=14, fill=(255, 255, 255, 120))
    im.alpha_composite(glass); d = ImageDraw.Draw(im)
    d.rounded_rectangle([jx0 + 20, jy0 + 10, jx1 - 20, jy0 + 70], radius=16, fill=(176, 120, 76, 255))   # cork lid
    d.rounded_rectangle([jx0 + 20, jy0 + 10, jx1 - 20, jy0 + 30], radius=10, fill=(204, 148, 98, 255))
    # tag with a heart, hanging from the lid
    d.line([(jx1 - 60, jy0 + 60), (jx1 + 10, jy0 + 140)], fill=(120, 80, 50, 255), width=6)
    d.rounded_rectangle([jx1 - 20, jy0 + 130, jx1 + 70, jy0 + 200], radius=10, fill=(250, 240, 220, 255))
    hx, hy = jx1 + 25, jy0 + 165
    d.ellipse([hx - 22, hy - 18, hx, hy + 4], fill=(230, 110, 130, 255)); d.ellipse([hx - 2, hy - 18, hx + 20, hy + 4], fill=(230, 110, 130, 255))
    d.polygon([(hx - 22, hy - 4), (hx + 20, hy - 4), (hx - 1, hy + 20)], fill=(230, 110, 130, 255))
    # pink coin purse with a gold clasp
    px0, px1, py0 = 620, 900, TOP - 240
    d.rounded_rectangle([px0, py0 + 40, px1, TOP + 4], radius=100, fill=(200, 96, 120, 255))
    d.rounded_rectangle([px0 + 12, py0 + 44, px1 - 16, TOP - 12], radius=92, fill=(236, 130, 152, 255))
    d.ellipse([px0 + 50, py0 + 80, px0 + 140, py0 + 140], fill=(248, 170, 186, 255))
    d.line([(px0 + 60, TOP - 60), (px1 - 60, TOP - 60)], fill=(214, 110, 132, 255), width=6)          # stitching
    d.rounded_rectangle([px0 + 20, py0 + 30, px1 - 20, py0 + 66], radius=16, fill=GOLD_D + (255,))   # clasp frame
    d.rounded_rectangle([px0 + 24, py0 + 32, px1 - 24, py0 + 52], radius=10, fill=GOLD + (255,))
    for x in (px0 + 122, px0 + 158):                                                               # kiss-lock
        d.ellipse([x - 22, py0 - 8, x + 22, py0 + 36], fill=GOLD_D + (255,)); d.ellipse([x - 18, py0 - 6, x + 16, py0 + 28], fill=GOLD + (255,))
        d.ellipse([x - 12, py0, x + 2, py0 + 12], fill=GOLD_L + (255,))
    # a few coins spilled on the counter, and a little stack
    for (x, y) in ((610, TOP - 4), (950, TOP - 2), (880, TOP + 8)):
        coin(d, x, y, 34, flat=True)
    for k in range(5):
        coin(d, 210, TOP - 6 - k * 18, 40, flat=True)
    return finish_board(im, sky)


if __name__ == '__main__':
    out = '../../bot/assets/cards'
    for se in ('winter', 'spring', 'summer', 'autumn'):
        d = out if se == 'winter' else f'{out}/{se}'
        os.makedirs(d, exist_ok=True)
        wallet_bg('night' if se == 'winter' else se).save(f'{d}/wallet.png')
