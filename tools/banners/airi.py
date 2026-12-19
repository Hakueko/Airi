"""Airi herself, as a little chibi barista in the same family style as the pets, with 8 outfits for the seasons.
python3 airi.py → bot/assets/airi/<outfit>.png (and a sheet in /tmp/airi_sheet.png)"""
import math, os
from PIL import Image, ImageDraw
from pets import layer, blob, outline, shade, face

SKIN = (255, 224, 204)
HAIR = (92, 58, 46)
OUT = os.path.join(os.path.dirname(__file__), '..', '..', 'bot', 'assets', 'airi')


def base(d, shirt=(250, 246, 240), apron=(150, 96, 62), hair=HAIR):
    # hair behind (a soft bob with a little bun)
    d.ellipse([250, 160, 950, 820], fill=shade(hair, 0.9) + (255,))
    d.ellipse([520, 40, 700, 220], fill=hair + (255,))
    # body: shirt, apron, arms holding a cup
    d.rounded_rectangle([380, 700, 820, 1080], radius=150, fill=shirt + (255,))
    d.polygon([(450, 760), (750, 760), (790, 1080), (410, 1080)], fill=apron + (255,))
    d.rectangle([450, 760, 750, 790], fill=shade(apron, 1.15) + (255,))
    d.line([(450, 770), (390, 720)], fill=apron + (255,), width=18); d.line([(750, 770), (810, 720)], fill=apron + (255,), width=18)
    d.ellipse([560, 860, 640, 930], fill=(250, 240, 220, 255))  # the cup logo on the apron
    for x in (430, 770):
        d.ellipse([x - 60, 860, x + 60, 1000], fill=SKIN + (255,))
    d.rounded_rectangle([520, 900, 680, 1010], radius=20, fill=(246, 242, 236, 255))  # the cup she's holding
    d.rectangle([530, 905, 670, 925], fill=(150, 98, 60, 255))
    d.arc([660, 925, 720, 985], 270, 90, fill=(246, 242, 236, 255), width=16)
    for k in (0, 1): d.arc([560 + k * 40, 820, 600 + k * 40, 900], 200, 340, fill=(255, 255, 255, 160), width=8)  # steam
    # head and fringe
    blob(d, (300, 220, 900, 780), SKIN)
    d.pieslice([290, 190, 910, 700], 180, 360, fill=hair + (255,))
    for x in range(330, 880, 90): d.polygon([(x, 430), (x + 90, 430), (x + 45, 520)], fill=hair + (255,))
    d.ellipse([280, 380, 360, 760], fill=hair + (255,)); d.ellipse([840, 380, 920, 760], fill=hair + (255,))
    face(d, {'fur': SKIN}, eye_y=560, nose=None)


def hat_beanie(d, c):
    d.pieslice([300, 140, 900, 560], 180, 360, fill=c + (255,)); d.rectangle([300, 330, 900, 400], fill=shade(c, 0.85) + (255,))
    d.ellipse([550, 90, 650, 190], fill=(250, 250, 250, 255))


def scarf(d, c):
    d.rounded_rectangle([380, 720, 820, 800], radius=40, fill=c + (255,)); d.polygon([(700, 760), (780, 760), (770, 900), (700, 900)], fill=shade(c, 0.9) + (255,))


OUTFITS = {
    'barista': ('Barista apron', 'default', lambda d: base(d)),
    'winter': ('Snowy beanie', 'winter', lambda d: (base(d, shirt=(200, 70, 70)), hat_beanie(d, (90, 130, 190)), scarf(d, (240, 240, 245)))),
    'christmas': ('Santa\'s helper', 'christmas', lambda d: (base(d, shirt=(200, 50, 60), apron=(60, 120, 80)), hat_beanie(d, (200, 40, 50)))),
    'valentine': ('Sweetheart bow', 'valentine', lambda d: (base(d, shirt=(250, 210, 220), apron=(220, 110, 140)), bow(d, (220, 70, 110)))),
    'spring': ('Sakura cardigan', 'spring', lambda d: (base(d, shirt=(246, 200, 214)), flower_pin(d))),
    'summer': ('Straw hat', 'summer', lambda d: (base(d, shirt=(150, 200, 240), apron=(240, 200, 120)), straw_hat(d))),
    'autumn': ('Cozy sweater', 'autumn', lambda d: (base(d, shirt=(200, 120, 60)), scarf(d, (150, 60, 50)))),
    'halloween': ('Little witch', 'halloween', lambda d: (base(d, shirt=(90, 60, 110), apron=(60, 40, 70)), witch_hat(d))),
}


def bow(d, c):
    d.polygon([(600, 200), (480, 130), (480, 270)], fill=c + (255,)); d.polygon([(600, 200), (720, 130), (720, 270)], fill=c + (255,))
    d.ellipse([570, 170, 630, 230], fill=shade(c, 0.85) + (255,))


def flower_pin(d):
    for a in range(5):
        x = 820 + math.cos(a * 1.26) * 34; y = 330 + math.sin(a * 1.26) * 34
        d.ellipse([x - 28, y - 28, x + 28, y + 28], fill=(250, 190, 210, 255))
    d.ellipse([800, 310, 840, 350], fill=(250, 220, 120, 255))


def straw_hat(d):
    d.ellipse([200, 260, 1000, 420], fill=(236, 200, 120, 255)); d.pieslice([360, 120, 840, 480], 180, 360, fill=(240, 210, 130, 255))
    d.rectangle([360, 290, 840, 320], fill=(220, 90, 90, 255))


def witch_hat(d):
    d.ellipse([220, 300, 980, 420], fill=(60, 40, 70, 255)); d.polygon([(380, 360), (820, 360), (660, 0), (560, 60)], fill=(70, 46, 84, 255))
    d.rectangle([400, 320, 800, 360], fill=(240, 160, 60, 255))


def draw(key):
    im, d = layer()
    OUTFITS[key][2](d)
    return outline(im)


if __name__ == '__main__':
    os.makedirs(OUT, exist_ok=True)
    sheet = Image.new('RGBA', (4 * 300, 2 * 380), (90, 62, 46, 255))
    for i, k in enumerate(OUTFITS):
        sp = draw(k).crop(draw(k).getbbox())
        h = 120; small = sp.resize((round(sp.width * h / sp.height), h), Image.LANCZOS)
        a = small.split()[-1].point(lambda v: 255 if v > 100 else 0)
        rgb = small.convert('RGB').quantize(colors=40, method=Image.Quantize.MEDIANCUT).convert('RGB'); rgb.putalpha(a)
        rgb.save(f'{OUT}/{k}.png')  # pixel art at card-cell size (the cards draw it as it is)
        sheet.alpha_composite(rgb.resize((rgb.width * 3, rgb.height * 3), Image.NEAREST), ((i % 4) * 300 + 20, (i // 4) * 380 + 10))
    sheet.save('/tmp/airi_sheet.png')
    print('ok')
