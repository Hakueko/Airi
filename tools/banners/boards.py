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


def register_bg(sky='night', seed=11):
    """/cafe: a vintage brass till on the counter, a service bell and a little coin stack."""
    im = board_scene(sky, seed, beans=True)
    shadow(im, [250, TOP - 26, 960, TOP + 30])
    d = ImageDraw.Draw(im)
    BR, BR_D, BR_L = (196, 146, 70), (140, 96, 44), (236, 200, 120)
    x0, x1 = 300, 760
    # drawer and base
    d.rounded_rectangle([x0 - 30, TOP - 120, x1 + 30, TOP + 4], radius=14, fill=BR_D + (255,))
    d.rounded_rectangle([x0 - 20, TOP - 112, x1 + 20, TOP - 10], radius=10, fill=BR + (255,))
    d.rounded_rectangle([x0 + 150, TOP - 80, x1 - 150, TOP - 50], radius=8, fill=BR_D + (255,))   # drawer handle
    # body (a little narrower at the top)
    d.polygon([(x0, TOP - 120), (x1, TOP - 120), (x1 - 40, TOP - 330), (x0 + 40, TOP - 330)], fill=BR_D + (255,))
    d.polygon([(x0 + 12, TOP - 126), (x1 - 12, TOP - 126), (x1 - 50, TOP - 322), (x0 + 50, TOP - 322)], fill=BR + (255,))
    for k in range(4):                                   # rows of round keys
        y = TOP - 150 - k * 44; n = 7 - (k > 1)
        for i in range(n):
            x = x0 + 70 + k * 10 + i * ((x1 - x0 - 140 - k * 20) / (n - 1))
            d.ellipse([x - 17, y - 17, x + 17, y + 17], fill=(60, 44, 36, 255)); d.ellipse([x - 13, y - 15, x + 13, y + 9], fill=(246, 236, 214, 255))
    # number display with pop-up tabs
    d.rounded_rectangle([x0 + 60, TOP - 440, x1 - 60, TOP - 318], radius=16, fill=BR_D + (255,))
    d.rounded_rectangle([x0 + 74, TOP - 430, x1 - 74, TOP - 330], radius=10, fill=BR + (255,))
    d.rounded_rectangle([x0 + 110, TOP - 410, x1 - 110, TOP - 350], radius=6, fill=(40, 34, 30, 255))
    for i, c in enumerate((236, 236, 236, 236)):
        tx = x0 + 140 + i * 48; d.rectangle([tx, TOP - 400, tx + 36, TOP - 360], fill=(246, 236, 214, 255))
        d.rectangle([tx + 14, TOP - 392, tx + 22, TOP - 368], fill=(150, 60, 50, 255))
    d.ellipse([x0 + 200, TOP - 490, x1 - 200, TOP - 420], fill=BR_D + (255,)); d.ellipse([x0 + 210, TOP - 484, x1 - 210, TOP - 428], fill=BR_L + (255,))   # crest
    # crank on the side
    d.rectangle([x1 - 10, TOP - 230, x1 + 50, TOP - 210], fill=BR_D + (255,))
    d.ellipse([x1 + 30, TOP - 250, x1 + 70, TOP - 190], fill=BR_D + (255,)); d.rectangle([x1 + 44, TOP - 300, x1 + 58, TOP - 220], fill=BR_D + (255,))
    d.ellipse([x1 + 34, TOP - 330, x1 + 70, TOP - 290], fill=(150, 60, 50, 255))
    # highlights
    d.line([(x0 + 60, TOP - 310), (x0 + 30, TOP - 140)], fill=BR_L + (255,), width=10)
    # service bell
    bx = 880
    d.ellipse([bx - 70, TOP - 16, bx + 70, TOP + 8], fill=(150, 150, 160, 255))
    d.chord([bx - 56, TOP - 110, bx + 56, TOP + 10], 180, 360, fill=(220, 220, 228, 255))
    d.ellipse([bx - 30, TOP - 96, bx - 6, TOP - 76], fill=(255, 255, 255, 255))
    d.ellipse([bx - 10, TOP - 128, bx + 10, TOP - 104], fill=(200, 200, 210, 255))
    for k in range(4):
        coin(d, 200, TOP - 6 - k * 18, 40, flat=True)
    return finish_board(im, sky)


def register_layer(W, H):
    """The brass till, service bell and coins, on a transparent layer the size of the room."""
    im = Image.new('RGBA', (W, H), (0, 0, 0, 0))
    shadow(im, [250, TOP - 26, 960, TOP + 30])
    d = ImageDraw.Draw(im)
    BR, BR_D, BR_L = (196, 146, 70), (140, 96, 44), (236, 200, 120)
    x0, x1 = 300, 760
    # drawer and base
    d.rounded_rectangle([x0 - 30, TOP - 120, x1 + 30, TOP + 4], radius=14, fill=BR_D + (255,))
    d.rounded_rectangle([x0 - 20, TOP - 112, x1 + 20, TOP - 10], radius=10, fill=BR + (255,))
    d.rounded_rectangle([x0 + 150, TOP - 80, x1 - 150, TOP - 50], radius=8, fill=BR_D + (255,))   # drawer handle
    # body (a little narrower at the top)
    d.polygon([(x0, TOP - 120), (x1, TOP - 120), (x1 - 40, TOP - 330), (x0 + 40, TOP - 330)], fill=BR_D + (255,))
    d.polygon([(x0 + 12, TOP - 126), (x1 - 12, TOP - 126), (x1 - 50, TOP - 322), (x0 + 50, TOP - 322)], fill=BR + (255,))
    for k in range(4):                                   # rows of round keys
        y = TOP - 150 - k * 44; n = 7 - (k > 1)
        for i in range(n):
            x = x0 + 70 + k * 10 + i * ((x1 - x0 - 140 - k * 20) / (n - 1))
            d.ellipse([x - 17, y - 17, x + 17, y + 17], fill=(60, 44, 36, 255)); d.ellipse([x - 13, y - 15, x + 13, y + 9], fill=(246, 236, 214, 255))
    # number display with pop-up tabs
    d.rounded_rectangle([x0 + 60, TOP - 440, x1 - 60, TOP - 318], radius=16, fill=BR_D + (255,))
    d.rounded_rectangle([x0 + 74, TOP - 430, x1 - 74, TOP - 330], radius=10, fill=BR + (255,))
    d.rounded_rectangle([x0 + 110, TOP - 410, x1 - 110, TOP - 350], radius=6, fill=(40, 34, 30, 255))
    for i, c in enumerate((236, 236, 236, 236)):
        tx = x0 + 140 + i * 48; d.rectangle([tx, TOP - 400, tx + 36, TOP - 360], fill=(246, 236, 214, 255))
        d.rectangle([tx + 14, TOP - 392, tx + 22, TOP - 368], fill=(150, 60, 50, 255))
    d.ellipse([x0 + 200, TOP - 490, x1 - 200, TOP - 420], fill=BR_D + (255,)); d.ellipse([x0 + 210, TOP - 484, x1 - 210, TOP - 428], fill=BR_L + (255,))   # crest
    # crank on the side
    d.rectangle([x1 - 10, TOP - 230, x1 + 50, TOP - 210], fill=BR_D + (255,))
    d.ellipse([x1 + 30, TOP - 250, x1 + 70, TOP - 190], fill=BR_D + (255,)); d.rectangle([x1 + 44, TOP - 300, x1 + 58, TOP - 220], fill=BR_D + (255,))
    d.ellipse([x1 + 34, TOP - 330, x1 + 70, TOP - 290], fill=(150, 60, 50, 255))
    # highlights
    d.line([(x0 + 60, TOP - 310), (x0 + 30, TOP - 140)], fill=BR_L + (255,), width=10)
    # service bell
    bx = 880
    d.ellipse([bx - 70, TOP - 16, bx + 70, TOP + 8], fill=(150, 150, 160, 255))
    d.chord([bx - 56, TOP - 110, bx + 56, TOP + 10], 180, 360, fill=(220, 220, 228, 255))
    d.ellipse([bx - 30, TOP - 96, bx - 6, TOP - 76], fill=(255, 255, 255, 255))
    d.ellipse([bx - 10, TOP - 128, bx + 10, TOP - 104], fill=(200, 200, 210, 255))
    for k in range(4):
        coin(d, 200, TOP - 6 - k * 18, 40, flat=True)
    return im



def loyalty_bg(sky='night', seed=13):
    """/loyalty: an ink pad, a rubber stamp and a little pile of stamp cards."""
    rnd = random.Random(seed)
    im = board_scene(sky, seed, beans=True)
    shadow(im, [260, TOP - 24, 940, TOP + 26])
    d = ImageDraw.Draw(im)
    # pile of cards
    for k, (dx, a) in enumerate(((0, -6), (20, 4), (-10, -2))):
        card = Image.new('RGBA', (300, 170), (0, 0, 0, 0)); cd = ImageDraw.Draw(card)
        cd.rounded_rectangle([0, 0, 299, 169], radius=14, fill=(246, 236, 214, 255), outline=(200, 180, 150, 255), width=4)
        cd.rounded_rectangle([14, 14, 286, 44], radius=8, fill=(167, 138, 115, 255))
        for i in range(5):
            for j in range(2):
                x, y = 40 + i * 54, 80 + j * 50
                cd.ellipse([x - 18, y - 18, x + 18, y + 18], outline=(190, 160, 130, 255), width=4)
                if k == 2 and i + j * 5 < 6: cd.ellipse([x - 14, y - 14, x + 14, y + 14], fill=(196, 86, 80, 255))
        card = card.rotate(a, expand=True, resample=Image.BICUBIC)
        sq = Image.new('RGBA', (card.width, card.height // 2 + 20), (0, 0, 0, 0))
        flat = card.resize((card.width, int(card.height * 0.45)), Image.BICUBIC)
        im.alpha_composite(flat, (300 + dx, TOP - flat.height + 6 - k * 6))
    d = ImageDraw.Draw(im)
    # ink pad
    d.rounded_rectangle([700, TOP - 44, 900, TOP + 4], radius=10, fill=(60, 50, 50, 255))
    d.rounded_rectangle([712, TOP - 52, 888, TOP - 26], radius=8, fill=(176, 60, 64, 255))
    # rubber stamp standing next to it
    d.rounded_rectangle([600, TOP - 40, 680, TOP + 2], radius=6, fill=(176, 60, 64, 255))
    d.rounded_rectangle([596, TOP - 64, 684, TOP - 36], radius=6, fill=(150, 104, 70, 255))
    d.rounded_rectangle([626, TOP - 150, 654, TOP - 60], radius=10, fill=(180, 130, 86, 255))
    d.ellipse([608, TOP - 200, 672, TOP - 136], fill=(196, 146, 100, 255)); d.ellipse([620, TOP - 192, 646, TOP - 168], fill=(220, 176, 130, 255))
    # a cup of coffee
    d.ellipse([170, TOP - 20, 290, TOP + 6], fill=(240, 236, 228, 255))
    d.rounded_rectangle([186, TOP - 110, 274, TOP - 8], radius=20, fill=(246, 240, 230, 255))
    d.ellipse([186, TOP - 122, 274, TOP - 98], fill=(110, 70, 46, 255))
    d.ellipse([266, TOP - 90, 306, TOP - 40], outline=(246, 240, 230, 255), width=10)
    return finish_board(im, sky)


def tall_light(im, glows, lights_y):
    import numpy as np
    from lib import add_glow
    w, h = im.size
    rgb = im.convert('RGB')
    for (x, y, r, c, st) in glows: rgb = add_glow(rgb, x, y, r, c, st)
    for x in range(40, w, 95): rgb = add_glow(rgb, x, lights_y + int(28 * math.sin(x / 170)), 70, (255, 190, 110), 40)
    yy, xx = np.mgrid[0:h, 0:w]; v = 1 - 0.45 * (((xx - w / 2) / (w / 2)) ** 2 + ((yy - h / 2) / (h / 1.3)) ** 2)
    a = np.array(rgb, dtype=float) * v[..., None]
    return Image.fromarray(np.clip(a, 0, 255).astype('uint8'))


def espresso_layer(W, H):
    """A vintage espresso machine: cream enamel with copper trim, a gauge, two group heads, cups warming on top."""
    im = Image.new('RGBA', (W, H), (0, 0, 0, 0))
    shadow(im, [230, TOP - 26, 940, TOP + 30])
    d = ImageDraw.Draw(im)
    CR, CR_D, CR_L = (204, 182, 150), (150, 126, 96), (226, 208, 178)
    CU, CU_D, CU_L = (192, 104, 62), (140, 70, 40), (236, 160, 110)
    CH, CH_D = (210, 214, 222), (130, 134, 146)
    x0, x1 = 300, 720
    # feet and drip tray
    for fx in (x0 + 20, x1 - 60): d.rounded_rectangle([fx, TOP - 24, fx + 40, TOP], radius=6, fill=CH_D + (255,))
    d.rounded_rectangle([x0 - 10, TOP - 70, x1 + 10, TOP - 22], radius=8, fill=CH_D + (255,))
    d.rounded_rectangle([x0, TOP - 66, x1, TOP - 30], radius=6, fill=CH + (255,))
    for gx in range(x0 + 20, x1 - 10, 26): d.line([(gx, TOP - 60), (gx, TOP - 36)], fill=CH_D + (255,), width=6)
    # body
    d.rounded_rectangle([x0, TOP - 330, x1, TOP - 70], radius=30, fill=CR_D + (255,))
    d.rounded_rectangle([x0 + 12, TOP - 322, x1 - 12, TOP - 80], radius=24, fill=CR + (255,))
    d.rounded_rectangle([x0 + 24, TOP - 312, x0 + 60, TOP - 100], radius=16, fill=CR_L + (255,))      # shine
    d.rectangle([x0 + 12, TOP - 200, x1 - 12, TOP - 176], fill=CU + (255,)); d.rectangle([x0 + 12, TOP - 200, x1 - 12, TOP - 194], fill=CU_L + (255,))
    # badge + pressure gauge
    gx, gy = (x0 + x1) // 2, TOP - 262
    d.ellipse([gx - 52, gy - 52, gx + 52, gy + 52], fill=CU_D + (255,)); d.ellipse([gx - 42, gy - 42, gx + 42, gy + 42], fill=(250, 246, 236, 255))
    for a in range(200, 341, 28):
        r = math.radians(a); d.line([(gx + math.cos(r) * 30, gy + math.sin(r) * 30), (gx + math.cos(r) * 38, gy + math.sin(r) * 38)], fill=(80, 60, 50, 255), width=4)
    d.line([(gx, gy), (gx + 22, gy - 18)], fill=(190, 50, 50, 255), width=6); d.ellipse([gx - 7, gy - 7, gx + 7, gy + 7], fill=(80, 60, 50, 255))
    # two group heads with portafilters (handles out to the sides)
    for i, hx in enumerate((x0 + 120, x1 - 120)):
        d.rounded_rectangle([hx - 44, TOP - 176, hx + 44, TOP - 140], radius=8, fill=CH_D + (255,))
        d.rounded_rectangle([hx - 36, TOP - 140, hx + 36, TOP - 116], radius=6, fill=CH + (255,))
        side = -1 if i == 0 else 1
        d.line([(hx + side * 30, TOP - 128), (hx + side * 120, TOP - 120)], fill=(50, 36, 30, 255), width=20)
        # a little cup under each
        d.rounded_rectangle([hx - 30, TOP - 112, hx + 30, TOP - 72], radius=10, fill=(250, 246, 236, 255))
        d.rectangle([hx - 26, TOP - 112, hx + 26, TOP - 104], fill=(120, 72, 46, 255))
        d.line([(hx, TOP - 114), (hx, TOP - 116)], fill=(120, 72, 46, 255), width=4)
    # steam wand on the right
    d.line([(x1 - 10, TOP - 230), (x1 + 50, TOP - 230), (x1 + 60, TOP - 110)], fill=CH_D + (255,), width=14)
    d.ellipse([x1 + 40, TOP - 250, x1 + 80, TOP - 210], fill=CU + (255,))
    # cup warmer on top: rail + cups
    d.rounded_rectangle([x0 + 10, TOP - 350, x1 - 10, TOP - 326], radius=8, fill=CH_D + (255,))
    d.rectangle([x0 + 20, TOP - 360, x1 - 20, TOP - 350], fill=CH + (255,))
    for k, cx in enumerate(range(x0 + 70, x1 - 40, 90)):
        c = [(250, 246, 236), (200, 90, 80), (120, 160, 200), (250, 246, 236)][k % 4]
        d.rounded_rectangle([cx - 30, TOP - 420, cx + 30, TOP - 362], radius=10, fill=c + (255,))
        d.arc([cx + 18, TOP - 410, cx + 50, TOP - 378], 270, 90, fill=c + (255,), width=9)
    # steam puffs
    for (sx, sy, r) in ((x1 + 60, TOP - 90, 20), (x1 + 76, TOP - 60, 14)):
        d.ellipse([sx - r, sy - r, sx + r, sy + r], fill=(250, 250, 250, 110))
    # a stack of coins (the till money) and a jar of beans
    for k in range(4): coin(d, 200, TOP - 6 - k * 18, 40, flat=True)
    d.rounded_rectangle([830, TOP - 130, 930, TOP], radius=20, fill=(200, 214, 220, 255))
    d.rounded_rectangle([840, TOP - 110, 920, TOP - 10], radius=14, fill=(110, 70, 44, 255))
    for (bx, by) in ((856, TOP - 90), (888, TOP - 70), (868, TOP - 40), (900, TOP - 30)): d.ellipse([bx - 10, by - 7, bx + 10, by + 7], fill=(70, 42, 28, 255))
    d.rectangle([826, TOP - 146, 934, TOP - 126], fill=(150, 106, 72, 255))
    return im



def cafe_tall_bg(sky='night', seed=11, extra=300, hero=None, place=None):
    """/cafe and /start, taller: more wall with a shelf above the window, and a tall chalkboard that holds everything.
    place: the view from the window follows the café's place on the Café Road (v1.3)"""
    from lib import props, W, H
    from scene import Scene
    sc = Scene(sky, seed, 'tall', place=place)
    layer = Image.new('RGBA', (W, H), (0, 0, 0, 0))
    props(layer, random.Random(seed), candle=False, cookie=False, beans=True, pot=False)
    layer.alpha_composite((hero or espresso_layer)(W, H))
    sc.add_layer(layer, y=sc.off)
    sc.glow_at(112, 64 + sc.off, 150, (255, 180, 110), 0.7)
    return sc.render()


def settings_layer(W, H):
    """/start: an open ledger with a pen, a key ring and a hanging sign in the window (the bot writes OPEN/CLOSED on it)."""
    im = Image.new('RGBA', (W, H), (0, 0, 0, 0)); d = ImageDraw.Draw(im)
    # hanging sign in the window
    sx0, sx1, sy0, sy1 = 290, 650, 170, 320
    for x in (sx0 + 60, sx1 - 60):
        d.line([(x, 92), (470, 120)], fill=(70, 50, 36, 255), width=6)
        d.line([(470, 120), (x, sy0 + 8)], fill=(70, 50, 36, 255), width=6)
    d.ellipse([458, 106, 482, 130], fill=(196, 146, 70, 255))
    d.rounded_rectangle([sx0, sy0, sx1, sy1], radius=20, fill=(110, 72, 46, 255))
    d.rounded_rectangle([sx0 + 12, sy0 + 12, sx1 - 12, sy1 - 12], radius=14, fill=(242, 228, 200, 255))
    for x in (sx0 + 60, sx1 - 60): d.ellipse([x - 9, sy0 + 2, x + 9, sy0 + 20], fill=(196, 146, 70, 255))
    # open ledger lying on the counter
    lx, ly = 470, TOP
    d.polygon([(lx - 310, ly + 4), (lx + 310, ly + 4), (lx + 270, ly - 74), (lx - 270, ly - 74)], fill=(140, 56, 48, 255))   # cover
    d.polygon([(lx - 290, ly - 8), (lx - 6, ly - 2), (lx - 6, ly - 74), (lx - 256, ly - 80)], fill=(230, 214, 186, 255))
    d.polygon([(lx + 6, ly - 2), (lx + 290, ly - 8), (lx + 256, ly - 80), (lx + 6, ly - 74)], fill=(222, 204, 176, 255))
    d.line([(lx, ly - 2), (lx, ly - 76)], fill=(150, 120, 96, 255), width=6)
    for k in range(3):
        y = ly - 22 - k * 18
        d.line([(lx - 262 + k * 10, y), (lx - 40, y + 3)], fill=(150, 130, 110, 255), width=5)
        d.line([(lx + 40, y + 3), (lx + 252 - k * 10, y)], fill=(150, 130, 110, 255), width=5)
    d.polygon([(lx + 110, ly - 30), (lx + 300, ly - 120), (lx + 312, ly - 104), (lx + 122, ly - 16)], fill=(60, 80, 130, 255))  # pen
    d.polygon([(lx + 110, ly - 30), (lx + 122, ly - 16), (lx + 92, ly - 12)], fill=(236, 200, 120, 255))
    d.polygon([(lx + 270, ly - 106), (lx + 300, ly - 120), (lx + 312, ly - 104), (lx + 282, ly - 90)], fill=(196, 146, 70, 255))
    # key ring
    kx = 880
    d.ellipse([kx - 44, TOP - 70, kx + 44, TOP - 4], outline=(196, 146, 70, 255), width=10)
    for (dx, c) in ((-30, (196, 146, 70)), (20, (170, 170, 180))):
        d.rounded_rectangle([kx + dx - 10, TOP - 30, kx + dx + 10, TOP + 6], radius=4, fill=c + (255,))
        d.ellipse([kx + dx - 22, TOP - 20, kx + dx + 22, TOP + 12], fill=c + (255,))
    # little cactus
    d.rounded_rectangle([140, TOP - 70, 230, TOP], radius=8, fill=(196, 110, 80, 255))
    d.rounded_rectangle([166, TOP - 170, 204, TOP - 64], radius=18, fill=(96, 150, 90, 255))
    d.rounded_rectangle([140, TOP - 140, 168, TOP - 100], radius=12, fill=(96, 150, 90, 255))
    d.ellipse([178, TOP - 184, 196, TOP - 166], fill=(240, 140, 170, 255))
    return im


def passport_bg(sky='night', seed=19):
    """/passport: a passport standing open on the counter, a postcard and a cup of coffee."""
    im = board_scene(sky, seed, beans=True)
    shadow(im, [200, TOP - 24, 960, TOP + 26])
    d = ImageDraw.Draw(im)
    # the open passport, standing like a little book
    cx, base = 560, TOP - 6
    d.polygon([(cx - 250, base - 20), (cx, base), (cx, base - 300), (cx - 240, base - 330)], fill=(120, 34, 44, 255))
    d.polygon([(cx + 250, base - 20), (cx, base), (cx, base - 300), (cx + 240, base - 330)], fill=(120, 34, 44, 255))
    d.polygon([(cx - 236, base - 30), (cx - 6, base - 12), (cx - 6, base - 290), (cx - 226, base - 316)], fill=(244, 236, 216, 255))
    d.polygon([(cx + 236, base - 30), (cx + 6, base - 12), (cx + 6, base - 290), (cx + 226, base - 316)], fill=(236, 228, 206, 255))
    d.line([(cx, base), (cx, base - 300)], fill=(90, 24, 32, 255), width=8)
    # stamps on the pages
    for (x, y, c, r) in ((cx - 150, base - 220, (190, 70, 80), 46), (cx - 90, base - 110, (70, 110, 170), 40), (cx + 110, base - 200, (90, 140, 90), 44),
                         (cx + 160, base - 90, (200, 130, 60), 36)):
        d.ellipse([x - r, y - r, x + r, y + r], outline=c + (220,), width=7)
        d.ellipse([x - r + 14, y - r + 14, x + r - 14, y + r - 14], outline=c + (150,), width=4)
        d.line([(x - r + 18, y), (x + r - 18, y)], fill=c + (200,), width=6)
    # gold crest on the cover edge
    d.ellipse([cx - 22, base - 340, cx + 22, base - 296], fill=(214, 176, 90, 255))
    # a postcard leaning on the passport, and a cup
    d.polygon([(cx + 260, base), (cx + 420, base - 8), (cx + 400, base - 120), (cx + 250, base - 110)], fill=(246, 230, 200, 255))
    d.rectangle([cx + 275, base - 98, cx + 330, base - 50], fill=(120, 170, 210, 255))
    d.line([(cx + 345, base - 90), (cx + 395, base - 92)], fill=(150, 120, 100, 255), width=4)
    d.line([(cx + 345, base - 70), (cx + 390, base - 72)], fill=(150, 120, 100, 255), width=4)
    d.ellipse([150, TOP - 20, 270, TOP + 6], fill=(240, 236, 228, 255))
    d.rounded_rectangle([160, TOP - 110, 260, TOP - 4], radius=18, fill=(236, 230, 222, 255))
    d.ellipse([166, TOP - 120, 254, TOP - 98], fill=(120, 74, 50, 255))
    d.arc([240, TOP - 90, 290, TOP - 40], 270, 90, fill=(236, 230, 222, 255), width=12)
    return finish_board(im, sky)


# The profile card: the bot puts the avatar in the frame (cells 62..126 × 48..112) and the pet on the cushion (centre x 172)
PHOTO = (310, 240, 630, 560)  # 2000-wide coordinates of the photo inside the frame


def profile_bg(sky='night', seed=29):
    im = board_scene(sky, seed, beans=True)
    x0, y0, x1, y1 = PHOTO
    shadow(im, [x0 - 70, TOP - 20, x1 + 70, TOP + 24])
    shadow(im, [760, TOP - 20, 960, TOP + 24])
    d = ImageDraw.Draw(im)
    # a standing wooden photo frame with a little gold plaque
    d.rounded_rectangle([x0 - 44, y0 - 44, x1 + 44, y1 + 44], radius=10, fill=(120, 74, 46, 255))
    d.rounded_rectangle([x0 - 32, y0 - 32, x1 + 32, y1 + 32], radius=6, fill=(160, 104, 64, 255))
    d.rectangle([x0 - 10, y0 - 10, x1 + 10, y1 + 10], fill=(96, 60, 38, 255))
    d.rectangle([x0, y0, x1, y1], fill=(236, 226, 206, 255))
    d.polygon([(x0 + 40, y1 + 44), (x1 - 40, y1 + 44), (x1 - 10, TOP), (x0 + 10, TOP)], fill=(100, 62, 40, 255))
    d.rounded_rectangle([(x0 + x1) // 2 - 50, y1 + 18, (x0 + x1) // 2 + 50, y1 + 38], radius=4, fill=(220, 180, 90, 255))
    # a round cushion for the pet
    cx = 860
    d.ellipse([cx - 110, TOP - 46, cx + 110, TOP + 10], fill=(150, 64, 60, 255))
    d.ellipse([cx - 104, TOP - 52, cx + 104, TOP - 8], fill=(190, 88, 80, 255))
    d.ellipse([cx - 70, TOP - 48, cx + 40, TOP - 30], fill=(214, 116, 104, 255))
    return finish_board(im, sky)


def leaderboard_bg(sky='night', seed=31):
    """/leaderboard: a gold trophy on a small podium, and ribbons."""
    im = board_scene(sky, seed, beans=True)
    shadow(im, [250, TOP - 20, 900, TOP + 26])
    d = ImageDraw.Draw(im)
    # podium 2-1-3
    for (x, h, c, n) in ((330, 110, (170, 176, 186), '2'), (470, 170, (226, 186, 80), '1'), (610, 80, (196, 130, 80), '3')):
        d.rectangle([x, TOP - h, x + 140, TOP], fill=c + (255,)); d.rectangle([x, TOP - h, x + 140, TOP - h + 12], fill=tuple(min(255, v + 30) for v in c) + (255,))
        d.ellipse([x + 46, TOP - h + 30, x + 94, TOP - h + 78], fill=(250, 246, 236, 255))
    # trophy on the top step
    tx, ty = 540, TOP - 170
    d.rectangle([tx - 40, ty - 24, tx + 40, ty], fill=(150, 100, 50, 255))
    d.rectangle([tx - 10, ty - 80, tx + 10, ty - 24], fill=(214, 170, 60, 255))
    d.chord([tx - 80, ty - 250, tx + 80, ty - 70], 0, 180, fill=(236, 190, 70, 255))
    d.rectangle([tx - 80, ty - 200, tx + 80, ty - 160], fill=(236, 190, 70, 255))
    d.arc([tx - 130, ty - 200, tx - 50, ty - 120], 90, 270, fill=(214, 170, 60, 255), width=14)
    d.arc([tx + 50, ty - 200, tx + 130, ty - 120], 270, 90, fill=(214, 170, 60, 255), width=14)
    d.ellipse([tx - 52, ty - 192, tx - 20, ty - 150], fill=(255, 236, 160, 255))
    # ribbons
    for (x, c) in ((780, (200, 60, 70)), (860, (70, 110, 190))):
        d.ellipse([x - 30, TOP - 120, x + 30, TOP - 60], fill=c + (255,)); d.ellipse([x - 16, TOP - 106, x + 16, TOP - 74], fill=(250, 230, 160, 255))
        d.polygon([(x - 20, TOP - 70), (x - 34, TOP - 6), (x - 8, TOP - 20)], fill=c + (255,)); d.polygon([(x + 20, TOP - 70), (x + 34, TOP - 6), (x + 8, TOP - 20)], fill=c + (255,))
    return finish_board(im, sky)


def help_bg(sky='night', seed=53):
    """/help: an open café guidebook on a little stand, a service bell and a mug by the window."""
    im = board_scene(sky, seed, beans=False)
    shadow(im, [150, TOP - 16, 960, TOP + 26])
    d = ImageDraw.Draw(im)
    # mug with steam
    mx = 240
    d.rectangle([mx - 50, TOP - 110, mx + 50, TOP], fill=(214, 120, 110, 255)); d.rectangle([mx - 50, TOP - 110, mx + 50, TOP - 96], fill=(236, 150, 136, 255))
    d.arc([mx + 30, TOP - 92, mx + 90, TOP - 28], 270, 90, fill=(214, 120, 110, 255), width=14)
    d.rectangle([mx - 40, TOP - 106, mx + 40, TOP - 98], fill=(120, 76, 50, 255))
    for i, sx in enumerate((mx - 22, mx + 14)):
        for k in range(5):
            y = TOP - 140 - k * 22; x = sx + (8 if (k + i) % 2 else -8)
            d.rectangle([x, y, x + 10, y + 14], fill=(240, 236, 228, 150 - k * 22))
    # book stand
    bx = 520
    d.polygon([(bx - 150, TOP), (bx - 120, TOP - 40), (bx + 120, TOP - 40), (bx + 150, TOP)], fill=(120, 78, 46, 255))
    d.rectangle([bx - 150, TOP - 8, bx + 150, TOP], fill=(96, 60, 36, 255))
    # open book: cover, then two pages
    d.polygon([(bx - 200, TOP - 52), (bx - 186, TOP - 262), (bx, TOP - 236), (bx + 186, TOP - 262), (bx + 200, TOP - 52), (bx, TOP - 30)], fill=(150, 56, 60, 255))
    d.polygon([(bx - 184, TOP - 64), (bx - 172, TOP - 254), (bx - 6, TOP - 232), (bx - 6, TOP - 44)], fill=(246, 238, 218, 255))
    d.polygon([(bx + 184, TOP - 64), (bx + 172, TOP - 254), (bx + 6, TOP - 232), (bx + 6, TOP - 44)], fill=(238, 228, 204, 255))
    d.rectangle([bx - 6, TOP - 236, bx + 6, TOP - 38], fill=(200, 186, 160, 255))
    # page contents: a little cup drawing and text lines
    d.rectangle([bx - 140, TOP - 216, bx - 90, TOP - 176], fill=(196, 140, 96, 255)); d.rectangle([bx - 140, TOP - 216, bx - 90, TOP - 208], fill=(236, 220, 190, 255))
    for k in range(6):
        y = TOP - 160 + k * 18; w = (120, 140, 100, 130, 90, 120)[k]
        d.rectangle([bx - 150, y, bx - 150 + w, y + 6], fill=(170, 150, 130, 255))
    for k in range(9):
        y = TOP - 222 + k * 18; w = (130, 100, 140, 120, 90, 136, 110, 80, 124)[k]
        d.rectangle([bx + 30, y, bx + 30 + w, y + 6], fill=(170, 150, 130, 255))
    # ribbon bookmark
    d.polygon([(bx + 120, TOP - 254), (bx + 140, TOP - 254), (bx + 140, TOP - 20), (bx + 130, TOP - 34), (bx + 120, TOP - 20)], fill=(200, 60, 70, 255))
    # service bell
    sx = 820
    d.rectangle([sx - 70, TOP - 18, sx + 70, TOP], fill=(120, 80, 46, 255))
    d.chord([sx - 60, TOP - 110, sx + 60, TOP + 10], 180, 360, fill=(226, 186, 80, 255))
    d.rectangle([sx - 64, TOP - 26, sx + 64, TOP - 18], fill=(200, 160, 64, 255))
    d.rectangle([sx - 8, TOP - 70 - 22, sx + 8, TOP - 70 + 2], fill=(200, 160, 64, 255)); d.rectangle([sx - 18, TOP - 100, sx + 18, TOP - 90], fill=(236, 200, 100, 255))
    d.ellipse([sx - 40, TOP - 84, sx - 16, TOP - 60], fill=(255, 240, 180, 255))
    return finish_board(im, sky)


def vote_bg(sky='night', seed=41):
    """/wyr and /nhie: an empty counter in front of the window; the bot draws two mugs that fill with votes."""
    return finish_board(board_scene(sky, seed, beans=True), sky)


if __name__ == '__main__':
    out = '../../bot/assets/cards'
    for se in ('winter', 'spring', 'summer', 'autumn'):
        d = out if se == 'winter' else f'{out}/{se}'
        os.makedirs(d, exist_ok=True)
        wallet_bg('night' if se == 'winter' else se).save(f'{d}/wallet.png')
        loyalty_bg('night' if se == 'winter' else se).save(f'{d}/loyalty.png')
        passport_bg('night' if se == 'winter' else se).save(f'{d}/passport.png')
        profile_bg('night' if se == 'winter' else se).save(f'{d}/profile.png')
        vote_bg('night' if se == 'winter' else se).save(f'{d}/vote.png')
        help_bg('night' if se == 'winter' else se).save(f'{d}/help.png')
        leaderboard_bg('night' if se == 'winter' else se).save(f'{d}/leaderboard.png')
        cafe_tall_bg('night' if se == 'winter' else se).save(f'{d}/cafe.png')
        cafe_tall_bg('night' if se == 'winter' else se, hero=settings_layer).save(f'{d}/start.png')
