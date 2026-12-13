"""Interaction cards: two photo frames on the counter (the bot puts both avatars in them) and a little pixel prop
for each action (hug hearts, a patting paw, a bonking baguette, two clinking mugs...).

Frames (cells, banner 400x160): A inside 34..82 × 58..106, B inside 104..152 × 58..106.
Props are cell-sized PNGs in bot/assets/interact/, drawn by the bot where each action needs them."""
from PIL import Image, ImageDraw
import math, os
from pets import board_scene, finish_board, shadow
from lib import TOP

FRAMES = ((170, 290, 410, 530), (520, 290, 760, 530))  # 2000-wide coordinates of the two photos
INK = (60, 36, 32, 255)


def interact_bg(sky='night', seed=37):
    im = board_scene(sky, seed, beans=True)
    shadow(im, [120, TOP - 20, 820, TOP + 24])
    d = ImageDraw.Draw(im)
    for (x0, y0, x1, y1) in FRAMES:
        d.rounded_rectangle([x0 - 34, y0 - 34, x1 + 34, y1 + 34], radius=8, fill=(120, 74, 46, 255))
        d.rounded_rectangle([x0 - 24, y0 - 24, x1 + 24, y1 + 24], radius=5, fill=(160, 104, 64, 255))
        d.rectangle([x0 - 8, y0 - 8, x1 + 8, y1 + 8], fill=(96, 60, 38, 255))
        d.rectangle([x0, y0, x1, y1], fill=(236, 226, 206, 255))
        d.polygon([(x0 + 30, y1 + 34), (x1 - 30, y1 + 34), (x1 - 8, TOP), (x0 + 8, TOP)], fill=(100, 62, 40, 255))
    return finish_board(im, sky)


# ---------------------------------------------------------------- props (drawn big, shrunk to cells)
def canvas(w=600, h=600):
    im = Image.new('RGBA', (w, h), (0, 0, 0, 0)); return im, ImageDraw.Draw(im)


def heart(d, cx, cy, r, c, outline=True):
    pts = [(cx + r * 16 * math.sin(t) ** 3 / 16, cy - r * (13 * math.cos(t) - 5 * math.cos(2 * t) - 2 * math.cos(3 * t) - math.cos(4 * t)) / 16)
           for t in [i / 60 * 2 * math.pi for i in range(60)]]
    if outline: d.polygon(pts, fill=c, outline=INK, width=10)
    else: d.polygon(pts, fill=c)
    d.ellipse([cx - r * 0.55, cy - r * 0.55, cx - r * 0.2, cy - r * 0.2], fill=(255, 255, 255, 170))


def p_hug():
    im, d = canvas()
    heart(d, 300, 330, 210, (236, 110, 140, 255)); heart(d, 470, 150, 90, (250, 170, 190, 255)); heart(d, 120, 160, 60, (250, 190, 205, 255))
    return im


def mitten(d, x, y, s, c, finger=False):
    d.rounded_rectangle([x, y, x + 200 * s, y + 230 * s], radius=90 * s, fill=c, outline=INK, width=10)
    d.ellipse([x - 60 * s, y + 90 * s, x + 50 * s, y + 180 * s], fill=c, outline=INK, width=10)  # thumb
    if finger: d.rounded_rectangle([x + 70 * s, y - 170 * s, x + 140 * s, y + 40 * s], radius=34 * s, fill=c, outline=INK, width=10)
    d.rectangle([x - 6 * s, y + 220 * s, x + 206 * s, y + 280 * s], fill=(230, 220, 200, 255), outline=INK, width=8)


def p_pat():
    im, d = canvas()
    mitten(d, 200, 120, 1.0, (246, 200, 170, 255))
    for i, (x0, y0) in enumerate(((120, 80), (90, 150), (480, 80))):
        d.arc([x0, y0, x0 + 90, y0 + 90], 200, 320, fill=(240, 200, 140, 255), width=14)
    return im


def p_poke():
    im, d = canvas()
    mitten(d, 220, 260, 0.9, (246, 200, 170, 255), finger=True)
    for k in range(3):
        a = math.radians(-120 + k * 30); d.line([(310 + math.cos(a) * 60, 80 + math.sin(a) * 60), (310 + math.cos(a) * 120, 80 + math.sin(a) * 120)], fill=(250, 220, 120, 255), width=14)
    return im


def p_bonk():
    im, d = canvas()
    b = Image.new('RGBA', (600, 600), (0, 0, 0, 0)); bd = ImageDraw.Draw(b)
    bd.rounded_rectangle([60, 240, 540, 360], radius=60, fill=(214, 150, 80, 255), outline=INK, width=10)
    for x in (150, 250, 350, 450): bd.arc([x - 40, 250, x + 40, 330], 200, 340, fill=(250, 220, 160, 255), width=12)
    b = b.rotate(35, resample=Image.BICUBIC, center=(300, 300)); im.alpha_composite(b)
    # impact star
    pts = [(470 + math.cos(math.radians(a)) * (90 if i % 2 else 40), 470 + math.sin(math.radians(a)) * (90 if i % 2 else 40)) for i, a in enumerate(range(0, 360, 36))]
    d.polygon(pts, fill=(255, 220, 90, 255), outline=INK, width=8)
    return im


def p_kiss():
    im, d = canvas()
    heart(d, 300, 320, 200, (220, 60, 90, 255))
    d.chord([200, 260, 400, 400], 0, 180, fill=(250, 200, 210, 255))
    d.chord([200, 220, 300, 320], 180, 360, fill=(250, 200, 210, 255)); d.chord([300, 220, 400, 320], 180, 360, fill=(250, 200, 210, 255))
    d.line([(205, 300), (395, 300)], fill=(180, 40, 70, 255), width=8)
    for (x, y) in ((110, 120), (500, 140), (470, 470)): heart(d, x, y, 40, (250, 170, 190, 255), outline=False)
    return im


def mug(d, x, y, c, tilt=0):
    d.rounded_rectangle([x, y, x + 170, y + 210], radius=24, fill=c, outline=INK, width=10)
    d.arc([x + 130, y + 50, x + 230, y + 160], 270, 90, fill=INK, width=28)
    d.arc([x + 130, y + 50, x + 230, y + 160], 270, 90, fill=c, width=14)
    d.ellipse([x + 10, y - 10, x + 160, y + 30], fill=(250, 246, 236, 255), outline=INK, width=8)


def p_cheers():
    im, d = canvas(700, 600)
    a = Image.new('RGBA', (700, 600), (0, 0, 0, 0)); mug(ImageDraw.Draw(a), 330, 240, (200, 80, 80, 255))
    a = a.transpose(Image.FLIP_LEFT_RIGHT).rotate(-16, resample=Image.BICUBIC, center=(250, 400))   # handle on the left, leaning right
    b = Image.new('RGBA', (700, 600), (0, 0, 0, 0)); mug(ImageDraw.Draw(b), 360, 240, (80, 120, 190, 255))
    b = b.rotate(16, resample=Image.BICUBIC, center=(450, 400))                                       # handle on the right, leaning left
    im.alpha_composite(a); im.alpha_composite(b)
    for (x, y) in ((350, 170), (385, 130), (318, 128), (352, 98)): d.ellipse([x - 16, y - 16, x + 16, y + 16], fill=(250, 246, 236, 255))
    for k in range(5):
        an = math.radians(-160 + k * 35); d.line([(350 + math.cos(an) * 150, 210 + math.sin(an) * 150), (350 + math.cos(an) * 210, 210 + math.sin(an) * 210)], fill=(255, 220, 120, 255), width=12)
    return im


def p_latteart():
    im, d = canvas()
    d.ellipse([60, 120, 540, 540], fill=(240, 236, 228, 255), outline=INK, width=12)
    d.ellipse([110, 170, 490, 490], fill=(150, 92, 56, 255))
    d.ellipse([150, 210, 450, 450], fill=(196, 140, 92, 255))
    heart(d, 300, 340, 120, (250, 240, 226, 255), outline=False)
    d.line([(300, 240), (300, 430)], fill=(196, 140, 92, 255), width=10)
    return im


def p_ring():
    im, d = canvas()
    d.ellipse([140, 230, 460, 550], outline=INK, width=60); d.ellipse([150, 240, 450, 540], outline=(236, 196, 80, 255), width=40)
    d.arc([180, 270, 420, 510], 200, 300, fill=(255, 240, 170, 255), width=12)
    d.polygon([(240, 170), (360, 170), (400, 210), (300, 300), (200, 210)], fill=(190, 230, 255, 255), outline=INK, width=8)
    d.polygon([(240, 170), (300, 210), (360, 170)], fill=(230, 250, 255, 255))
    for (x, y) in ((140, 120), (470, 140), (500, 300)):
        d.polygon([(x, y - 34), (x + 10, y - 10), (x + 34, y), (x + 10, y + 10), (x, y + 34), (x - 10, y + 10), (x - 34, y), (x - 10, y - 10)], fill=(255, 240, 170, 255))
    return im


def p_bestie():
    im, d = canvas()
    beads = [(236, 110, 140), (250, 210, 90), (120, 190, 230), (150, 210, 150), (200, 150, 230)]
    for i in range(14):
        a = math.radians(i * 360 / 14); x = 300 + math.cos(a) * 190; y = 330 + math.sin(a) * 130
        d.ellipse([x - 40, y - 40, x + 40, y + 40], fill=beads[i % 5] + (255,), outline=INK, width=8)
    d.rounded_rectangle([190, 290, 410, 370], radius=20, fill=(250, 246, 236, 255), outline=INK, width=8)
    for k, x in enumerate((220, 290, 360)):
        d.rectangle([x, 305, x + 40, 355], fill=(236, 110, 140, 255) if k != 1 else (120, 190, 230, 255))
    return im


PROPS = {'hug': p_hug, 'pat': p_pat, 'poke': p_poke, 'bonk': p_bonk, 'kiss': p_kiss, 'cheers': p_cheers, 'latteart': p_latteart, 'ring': p_ring, 'bestie': p_bestie}


def gen(out_assets='../../bot/assets'):
    os.makedirs(f'{out_assets}/interact', exist_ok=True)
    for k, fn in PROPS.items():
        im = fn(); im = im.crop(im.getbbox())
        h = 34; small = im.resize((round(im.width * h / im.height), h), Image.LANCZOS)
        al = small.split()[-1].point(lambda v: 255 if v > 110 else 0)
        rgb = small.convert('RGB').quantize(colors=24, method=Image.Quantize.MEDIANCUT).convert('RGB'); rgb.putalpha(al)
        rgb.save(f'{out_assets}/interact/{k}.png')
    for se in ('winter', 'spring', 'summer', 'autumn'):
        d = f'{out_assets}/cards' if se == 'winter' else f'{out_assets}/cards/{se}'
        interact_bg('night' if se == 'winter' else se).save(f'{d}/interact.png')


if __name__ == '__main__':
    gen()
