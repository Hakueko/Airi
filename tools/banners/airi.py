"""Airi as a flat icon: a simple white figure on a solid-colour circle, in crisp pixel art, 48×48. Her own
silhouette: a bob with the bun on top, happy closed eyes, a little blush. Each outfit is a background colour
plus a white accessory.
python3 airi.py → bot/assets/airi/<outfit>.png, and /tmp/airi_sheet.png to look at"""
import os
from PIL import Image, ImageDraw, ImageFilter, ImageChops

N = 48            # pixel grid
K = 10            # drawing scale (480×480), then snapped to the grid
S = N * K
OUT = os.path.join(os.path.dirname(__file__), '..', '..', 'bot', 'assets', 'airi')
WHITE = (255, 255, 255)


def snap(mask):
    """480 → 48: a pixel is on when most of its 10×10 block is on (crisp, no blur)."""
    return mask.resize((N, N), Image.BOX).point(lambda v: 255 if v >= 128 else 0)


def layer(fn):
    m = Image.new('L', (S, S), 0); fn(ImageDraw.Draw(m)); return snap(m)


def hair(d):
    d.ellipse([200, 44, 280, 124], fill=255)                 # the bun
    d.ellipse([104, 96, 376, 360], fill=255)                 # head with hair
    d.rounded_rectangle([100, 220, 192, 380], 46, fill=255)  # bob, left
    d.rounded_rectangle([288, 220, 380, 380], 46, fill=255)  # bob, right


def skin(d):
    d.ellipse([150, 176, 330, 356], fill=255)                # the face
    d.rectangle([214, 340, 266, 380], fill=255)              # neck


def body(d):
    d.pieslice([96, 360, 384, 580], 180, 360, fill=255)      # shoulders


def fringe(d):  # the fringe over the forehead, with a parting
    d.pieslice([140, 130, 340, 330], 180, 360, fill=255)
    for x in (156, 196, 236, 276):
        d.polygon([(x, 228), (x + 48, 228), (x + 24, 258)], fill=255)


def strands(d):  # a few lines between strands, and the parting
    for x in (204, 252):
        d.line([(x, 150), (x - 6, 226)], fill=255, width=9)
    d.line([(122, 250), (134, 350)], fill=255, width=8); d.line([(358, 250), (346, 350)], fill=255, width=8)


def sheen(d):  # light on the hair and the bun
    d.arc([140, 120, 300, 260], 200, 260, fill=255, width=14)
    d.arc([212, 56, 268, 112], 200, 270, fill=255, width=10)


def ribbon(d):  # a little ribbon where the bun meets the head
    d.polygon([(240, 118), (204, 100), (206, 136)], fill=255); d.polygon([(240, 118), (276, 100), (274, 136)], fill=255)
    d.ellipse([230, 108, 250, 128], fill=255)


def shade(d):  # a soft crescent in the lower right of the circle, for depth
    d.ellipse([0, 0, S - 1, S - 1], fill=255)


def figure(d):
    hair(d); body(d)


def face(d):  # happy closed eyes and a small smile
    d.arc([172, 262, 226, 306], 200, 340, fill=255, width=16)
    d.arc([254, 262, 308, 306], 200, 340, fill=255, width=16)
    d.arc([222, 300, 258, 330], 20, 160, fill=255, width=12)


def blush(d):
    d.ellipse([160, 304, 196, 324], fill=255); d.ellipse([284, 304, 320, 324], fill=255)


def beanie(d):
    d.pieslice([108, 64, 372, 300], 180, 360, fill=255); d.ellipse([206, 34, 274, 102], fill=255)
def beanie_cut(d):
    d.line([(112, 172), (368, 172)], fill=255, width=12)
def santa(d):
    d.polygon([(112, 180), (368, 180), (300, 70), (210, 60), (160, 110)], fill=255); d.ellipse([340, 120, 400, 180], fill=255)
def santa_cut(d):
    d.line([(112, 168), (368, 168)], fill=255, width=12); d.line([(330, 150), (300, 80)], fill=255, width=10)
def bow(d):
    d.polygon([(240, 60), (170, 20), (170, 100)], fill=255); d.polygon([(240, 60), (310, 20), (310, 100)], fill=255)
def bow_cut(d):
    d.ellipse([224, 44, 256, 76], fill=255)
def flowers(d):
    for x, y in [(150, 130), (196, 104), (284, 104), (330, 130)]:
        for dx, dy in [(-18, 0), (18, 0), (0, -18), (0, 18)]: d.ellipse([x + dx - 16, y + dy - 16, x + dx + 16, y + dy + 16], fill=255)
def flowers_cut(d):
    for x, y in [(150, 130), (196, 104), (284, 104), (330, 130)]: d.ellipse([x - 9, y - 9, x + 9, y + 9], fill=255)
def straw(d):
    d.ellipse([48, 140, 432, 210], fill=255); d.pieslice([140, 50, 340, 250], 180, 360, fill=255)
def straw_cut(d):
    d.line([(144, 138), (336, 138)], fill=255, width=14)
def witch(d):
    d.ellipse([60, 150, 420, 212], fill=255); d.polygon([(150, 180), (330, 180), (280, 60), (320, 0), (230, 40), (190, 100)], fill=255)
def witch_cut(d):
    d.line([(164, 150), (316, 150)], fill=255, width=14)
def scarf(d):
    d.rounded_rectangle([150, 330, 330, 372], 20, fill=255); d.rounded_rectangle([272, 350, 310, 430], 12, fill=255)
def scarf_cut(d):
    d.line([(150, 330), (330, 330)], fill=255, width=10); d.line([(150, 374), (330, 374)], fill=255, width=10); d.line([(272, 360), (272, 430)], fill=255, width=8)
def apron_cut(d):  # apron straps and a little cup on the chest
    d.line([(190, 430), (176, 370)], fill=255, width=12); d.line([(290, 430), (304, 370)], fill=255, width=12)
    d.rounded_rectangle([212, 410, 268, 454], 8, fill=255)
def leaf(d):
    d.polygon([(330, 110), (370, 70), (390, 120), (350, 150)], fill=255)
def leaf_cut(d):
    d.line([(334, 140), (380, 84)], fill=255, width=8)


OUTFITS = {
    'barista': ((214, 128, 84), [], [apron_cut]),
    'winter': ((92, 146, 222), [beanie, scarf], [beanie_cut, scarf_cut]),
    'christmas': ((216, 74, 82), [santa], [santa_cut, apron_cut]),
    'valentine': ((236, 120, 162), [bow], [bow_cut, apron_cut]),
    'spring': ((104, 190, 130), [flowers], [flowers_cut, apron_cut]),
    'summer': ((242, 176, 60), [straw], [straw_cut, apron_cut]),
    'autumn': ((190, 110, 60), [scarf, leaf], [scarf_cut, leaf_cut]),
    'halloween': ((128, 96, 186), [witch], [witch_cut, apron_cut]),
}


def icon(key, square=False):
    bg, adds, cuts = OUTFITS[key]
    deep = tuple(round(v * 0.84) for v in bg)
    circle = layer(lambda d: d.rectangle([0, 0, S - 1, S - 1], fill=255) if square else d.ellipse([0, 0, S - 1, S - 1], fill=255))
    zero = Image.new('L', (N, N), 0)
    clip = lambda m: Image.composite(m, zero, circle)
    ring = layer(lambda d: d.rectangle([0, 0, S - 1, S - 1], outline=255, width=20) if square else d.ellipse([0, 0, S - 1, S - 1], outline=255, width=20))
    tint = tuple(round(255 + (v - 255) * 0.3) for v in bg)   # hair: white with a little of the background
    im = Image.new('RGBA', (N, N), (0, 0, 0, 0))
    im.paste(bg + (255,), (0, 0), circle)
    lower = ImageChops.subtract(circle, layer(lambda d: d.ellipse([-30, -40, S - 40, S - 30], fill=255) if not square else d.rectangle([0, 0, S - 31, S - 31], fill=255)))
    im.paste(tuple(round(v * 0.93) for v in bg) + (255,), (0, 0), lower)
    im.paste(deep + (255,), (0, 0), ring)
    # a thin darker edge round the whole figure so it stands out from the background
    fig = clip(layer(lambda d: (hair(d), body(d), [a(d) for a in adds])))
    edge = ImageChops.subtract(fig.filter(ImageFilter.MaxFilter(3)), fig)
    im.paste(deep + (255,), (0, 0), Image.composite(edge, zero, circle))
    im.paste(tint + (255,), (0, 0), clip(layer(hair)))
    im.paste(WHITE + (255,), (0, 0), clip(layer(body)))
    im.paste((255, 250, 246, 255), (0, 0), clip(layer(skin)))
    im.paste(tint + (255,), (0, 0), clip(layer(fringe)))
    line = tuple(round(255 + (v - 255) * 0.55) for v in bg)
    im.paste(line + (255,), (0, 0), clip(layer(strands)))
    im.paste(WHITE + (255,), (0, 0), clip(layer(sheen)))
    if key in ('barista', 'spring', 'autumn'):
        im.paste(deep + (255,), (0, 0), clip(layer(ribbon)))
    im.paste(WHITE + (255,), (0, 0), clip(layer(lambda d: [a(d) for a in adds])))
    im.paste(deep + (255,), (0, 0), clip(layer(face)))
    im.paste((255, 186, 196, 255), (0, 0), clip(layer(blush)))
    im.paste(bg + (255,), (0, 0), clip(layer(lambda d: [c(d) for c in cuts])))
    return im


if __name__ == '__main__':
    os.makedirs(OUT, exist_ok=True)
    sheet = Image.new('RGBA', (4 * 230, 2 * 230), (54, 57, 63, 255))
    for i, k in enumerate(OUTFITS):
        im = icon(k); im.save(f'{OUT}/{k}.png')
        sq = icon(k, square=True); os.makedirs(f'{OUT}/square', exist_ok=True); sq.save(f'{OUT}/square/{k}.png')
        os.makedirs('/tmp/airi_big', exist_ok=True)
        im.resize((N * 16, N * 16), Image.NEAREST).save(f'/tmp/airi_big/airi_{k}_round.png')
        sq.resize((N * 16, N * 16), Image.NEAREST).save(f'/tmp/airi_big/airi_{k}_square.png')
        sheet.alpha_composite(im.resize((N * 4, N * 4), Image.NEAREST), ((i % 4) * 230 + 19, (i // 4) * 230 + 19))
    sheet.save('/tmp/airi_sheet.png'); print('ok')
