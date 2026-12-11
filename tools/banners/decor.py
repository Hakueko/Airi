"""Café decorations (bought with the till) and personal mugs, as small pixel sprites the bot lays over banners.
Drawn big and smooth (10 px = 1 cell), then shrunk to cells like the drink parts."""
from PIL import Image, ImageDraw
import math, os, random
from drinks import cells as _cells

C = 10


def canvas(wc, hc):
    im = Image.new('RGBA', (wc * C, hc * C), (0, 0, 0, 0))
    return im, ImageDraw.Draw(im)


def cells(im):
    small = im.resize((im.width // C, im.height // C), Image.LANCZOS)
    a = small.split()[-1].point(lambda v: 255 if v > 110 else 0)
    rgb = small.convert('RGB').quantize(colors=24, method=Image.Quantize.MEDIANCUT).convert('RGB')
    rgb.putalpha(a)
    return rgb


def shade(c, k):
    return tuple(max(0, min(255, int(v * k))) for v in c[:3])


def plant():  # hanging plant, 24×46
    im, d = canvas(24, 46)
    d.line([(120, 0), (120, 180)], fill=(90, 66, 46, 255), width=22)
    for a in (-1, 1): d.line([(120, 180), (120 + a * 80, 236)], fill=(90, 66, 46, 255), width=12)
    d.chord([30, 190, 210, 330], 0, 180, fill=(196, 110, 80, 255)); d.rectangle([30, 250, 210, 270], fill=(222, 136, 100, 255))
    rnd = random.Random(2)
    for (x0, n) in ((50, 8), (120, 10), (190, 7)):  # trailing vines
        for k in range(n):
            x = x0 + math.sin(k * 0.9) * 16; y = 280 + k * 18
            d.ellipse([x - 20, y - 13, x + 20, y + 13], fill=rnd.choice([(96, 150, 90), (120, 176, 104), (84, 136, 80)]) + (255,))
    for k in range(9):
        a = math.radians(196 + k * 18); d.ellipse([120 + math.cos(a) * 84 - 24, 236 + math.sin(a) * 56 - 16, 120 + math.cos(a) * 84 + 24, 236 + math.sin(a) * 56 + 16], fill=(120, 176, 104, 255))
    return cells(im)


def lamp():  # pendant lamp, 22×40
    im, d = canvas(22, 40)
    d.line([(110, 0), (110, 220)], fill=(60, 48, 40, 255), width=22)
    d.polygon([(20, 330), (200, 330), (150, 210), (70, 210)], fill=(176, 120, 70, 255))
    d.polygon([(28, 324), (110, 324), (98, 216), (76, 216)], fill=(210, 156, 100, 255))
    d.rectangle([20, 322, 200, 334], fill=(140, 92, 50, 255))
    d.ellipse([76, 316, 144, 384], fill=(255, 226, 150, 255)); d.ellipse([90, 326, 120, 356], fill=(255, 248, 220, 255))
    return cells(im)


def garland():  # flower garland over the window, 140×10
    im, d = canvas(140, 10)
    pts = [(x, 20 + math.sin(x / 1400 * math.pi * 3) ** 2 * 50) for x in range(0, 1400, 10)]
    d.line(pts, fill=(96, 150, 90, 255), width=10)
    rnd = random.Random(5)
    for x in range(30, 1400, 70):
        y = 20 + math.sin(x / 1400 * math.pi * 3) ** 2 * 50
        c = rnd.choice([(240, 160, 180), (250, 220, 120), (250, 250, 246), (200, 170, 230)])
        for a in range(0, 360, 72):
            r = math.radians(a); d.ellipse([x + math.cos(r) * 12 - 10, y + math.sin(r) * 12 - 10, x + math.cos(r) * 12 + 10, y + math.sin(r) * 12 + 10], fill=c + (255,))
        d.ellipse([x - 7, y - 7, x + 7, y + 7], fill=(250, 200, 80, 255))
        d.ellipse([x + 26, y + 4, x + 50, y + 16], fill=(110, 166, 100, 255))
    return cells(im)


def frame():  # a small painting, 26×22
    im, d = canvas(26, 22)
    d.rectangle([0, 0, 259, 219], fill=(150, 104, 60, 255)); d.rectangle([16, 16, 243, 203], fill=(236, 200, 120, 255))
    d.rectangle([30, 30, 229, 189], fill=(150, 196, 230, 255))
    d.polygon([(30, 150), (100, 80), (170, 150)], fill=(110, 150, 100, 255)); d.polygon([(110, 160), (170, 100), (229, 160)], fill=(90, 130, 90, 255))
    d.rectangle([30, 150, 229, 189], fill=(120, 170, 100, 255)); d.ellipse([170, 44, 210, 84], fill=(255, 236, 150, 255))
    return cells(im)


def cat():  # a cat asleep in a basket, 30×14
    im, d = canvas(30, 14)
    d.chord([0, 40, 300, 180], 0, 180, fill=(176, 126, 76, 255))
    for x in range(10, 300, 26): d.line([(x, 110), (x + 12, 136)], fill=(140, 96, 56, 255), width=5)
    d.ellipse([10, 60, 290, 120], fill=(200, 150, 96, 255)); d.ellipse([30, 70, 270, 112], fill=(196, 86, 80, 255))  # cushion
    d.ellipse([60, 20, 240, 100], fill=(236, 152, 74, 255))  # curled ginger cat
    d.ellipse([170, 20, 250, 86], fill=(240, 160, 84, 255))
    d.polygon([(180, 30), (190, 4), (204, 28)], fill=(236, 152, 74, 255)); d.polygon([(220, 28), (236, 4), (244, 34)], fill=(236, 152, 74, 255))
    for x in (196, 224): d.arc([x - 8, 46, x + 8, 58], 0, 180, fill=(60, 36, 30, 255), width=4)
    d.ellipse([60, 60, 120, 96], fill=(236, 152, 74, 255))
    for x in (100, 130, 160): d.line([(x, 30), (x + 10, 60)], fill=(204, 110, 46, 255), width=8)
    return cells(im)


def books():  # a stack of books, 18×22
    im, d = canvas(18, 22)
    for k, c in enumerate([(120, 70, 60), (70, 110, 140), (196, 160, 90), (110, 140, 90)]):
        y = 210 - k * 40; x = 10 + (k % 2) * 14
        d.rounded_rectangle([x, y - 38, x + 150, y], radius=6, fill=c + (255,))
        d.rectangle([x + 6, y - 32, x + 140, y - 26], fill=shade(c, 1.3) + (255,))
    d.rounded_rectangle([60, 20, 110, 60], radius=8, fill=(196, 110, 80, 255))  # tiny cactus on top
    d.rounded_rectangle([74, 0, 96, 30], radius=10, fill=(96, 150, 90, 255))
    return cells(im)


DECOR = {'plant': plant, 'lamp': lamp, 'garland': garland, 'frame': frame, 'cat': cat, 'books': books}

# ---- personal mugs: 18×18 cells; a body per colour, a pattern on top ----
MUG_COLORS = {
    'cream': (240, 228, 206), 'rose': (236, 160, 170), 'sky': (150, 190, 230), 'mint': (160, 210, 170),
    'butter': (246, 214, 120), 'lilac': (190, 170, 226), 'cocoa': (150, 104, 76), 'night': (70, 76, 110),
}


def mug_body(c):
    im, d = canvas(18, 18)
    d.ellipse([110, 60, 176, 140], outline=shade(c, 0.85) + (255,), width=16)
    d.rounded_rectangle([20, 30, 140, 176], radius=18, fill=shade(c, 0.86) + (255,))
    d.rounded_rectangle([20, 30, 126, 170], radius=16, fill=c + (255,))
    d.rectangle([34, 40, 46, 156], fill=shade(c, 1.1) + (255,))
    d.ellipse([20, 18, 140, 44], fill=shade(c, 0.94) + (255,)); d.ellipse([30, 22, 130, 40], fill=(110, 70, 46, 255))
    return cells(im)


def mug_pattern(p):
    im, d = canvas(18, 18)
    w = (255, 255, 255, 230)
    if p == 'stripes':
        for y in (70, 110): d.rectangle([20, y, 140, y + 14], fill=w)
    elif p == 'dots':
        for (x, y) in [(50, 70), (90, 70), (70, 104), (110, 104), (50, 138), (90, 138)]: d.ellipse([x - 9, y - 9, x + 9, y + 9], fill=w)
    elif p == 'heart':
        x, y = 80, 100
        d.ellipse([x - 32, y - 26, x, y + 6], fill=(220, 80, 100, 255)); d.ellipse([x - 4, y - 26, x + 28, y + 6], fill=(220, 80, 100, 255))
        d.polygon([(x - 30, y - 6), (x + 26, y - 6), (x - 2, y + 30)], fill=(220, 80, 100, 255))
    elif p == 'star':
        x, y = 80, 100
        pts = [(x + math.cos(math.radians(-90 + i * 36)) * (34 if i % 2 == 0 else 14), y + math.sin(math.radians(-90 + i * 36)) * (34 if i % 2 == 0 else 14)) for i in range(10)]
        d.polygon(pts, fill=(250, 210, 80, 255))
    elif p == 'paw':
        x, y = 80, 110
        d.ellipse([x - 20, y - 12, x + 20, y + 20], fill=(90, 60, 50, 255))
        for (dx, dy) in [(-26, -24), (-9, -36), (9, -36), (26, -24)]: d.ellipse([x + dx - 8, y + dy - 8, x + dx + 8, y + dy + 8], fill=(90, 60, 50, 255))
    return cells(im)


MUG_PATTERNS = ['plain', 'stripes', 'dots', 'heart', 'star', 'paw']

if __name__ == '__main__':
    out = '../../bot/assets'
    os.makedirs(f'{out}/decor', exist_ok=True); os.makedirs(f'{out}/mugs', exist_ok=True)
    for k, fn in DECOR.items(): fn().save(f'{out}/decor/{k}.png')
    for k, c in MUG_COLORS.items(): mug_body(c).save(f'{out}/mugs/body_{k}.png')
    for p in MUG_PATTERNS:
        if p != 'plain': mug_pattern(p).save(f'{out}/mugs/pat_{p}.png')
