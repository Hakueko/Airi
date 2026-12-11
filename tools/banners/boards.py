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


def cafe_tall_bg(sky='night', seed=11, extra=300, hero=None):
    """/cafe, taller: more wall above the window, and a tall chalkboard that holds everything."""
    from lib import room, props, gradient, pixel
    rnd = random.Random(seed)
    base = room(rnd, sky)
    props(base, rnd, candle=False, cookie=False, beans=True, pot=False)
    W, H = base.size
    im = gradient(W, H + extra, (92, 60, 44), (64, 42, 32)).convert('RGBA'); d = ImageDraw.Draw(im)
    for x in range(0, W, 70):
        d.line([(x, 0), (x, extra)], fill=(58, 38, 28, 255), width=5)
    im.alpha_composite(base, (0, extra))
    d = ImageDraw.Draw(im)
    # a little shelf above the window: jars of beans and a trailing plant
    sy = extra + 40
    d.rectangle([140, sy, 800, sy + 22], fill=(120, 82, 56, 255)); d.rectangle([140, sy + 22, 800, sy + 30], fill=(84, 56, 38, 255))
    for (x, c) in ((210, (110, 70, 40)), (300, (236, 220, 190)), (390, (90, 120, 70))):
        d.rounded_rectangle([x - 34, sy - 110, x + 34, sy], radius=12, fill=(220, 232, 236, 150))
        d.rounded_rectangle([x - 28, sy - 80, x + 28, sy - 4], radius=8, fill=c + (255,))
        d.rounded_rectangle([x - 38, sy - 124, x + 38, sy - 106], radius=6, fill=(176, 120, 76, 255))
    d.rounded_rectangle([600, sy - 90, 700, sy], radius=10, fill=(196, 110, 80, 255))
    for i in range(9):
        a = math.radians(200 + i * 18); r = 70
        d.ellipse([650 + math.cos(a) * r - 26, sy - 90 + math.sin(a) * 50 - 18, 650 + math.cos(a) * r + 26, sy - 90 + math.sin(a) * 50 + 18], fill=(96, 150, 90, 255))
    for k in range(6):
        d.ellipse([690 + k * 6 - 16, sy + k * 40 - 12, 690 + k * 6 + 16, sy + k * 40 + 12], fill=(110, 166, 100, 255))
    # the brass till on the counter (same as the short card)
    reg = Image.new('RGBA', (W, H), (0, 0, 0, 0))
    tmp = (hero or register_layer)(W, H)
    im.alpha_composite(tmp, (0, extra))
    d = ImageDraw.Draw(im)
    glows = [(560, 330 + extra, 520, (255, 180, 100), 60)]
    if sky != 'night': glows.append((470, 300 + extra, 500, (255, 240, 210), 40))
    out = tall_light(im, glows, 60 + extra)
    im = out.convert('RGBA'); d = ImageDraw.Draw(im)  # the board goes on after the lights, so they don't shine through it
    # tall chalkboard
    y0, y1 = 90, 586 + extra
    d.rounded_rectangle([1040, y0, 1960, y1], radius=22, fill=(104, 70, 46, 255))
    d.rounded_rectangle([1040, y0, 1960, y0 + 18], radius=10, fill=(140, 98, 66, 255))
    d.rounded_rectangle([1066, y0 + 26, 1934, y1 - 26], radius=12, fill=(44, 52, 47, 255))
    for _ in range(40):
        x, y = rnd.randint(1090, 1900), rnd.randint(y0 + 50, y1 - 50)
        d.ellipse([x - 60, y - 14, x + 60, y + 14], fill=(50, 59, 54, 255))
    d.rectangle([1120, y1, 1880, y1 + 14], fill=(120, 82, 56, 255))
    d.rounded_rectangle([1700, y1 - 16, 1760, y1], radius=6, fill=(240, 236, 226, 255))
    d.rounded_rectangle([1780, y1 - 14, 1830, y1], radius=6, fill=(240, 170, 180, 255))
    out = im.convert('RGB')
    return pixel(out, size=(1000, (H + extra) // 2))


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


if __name__ == '__main__':
    out = '../../bot/assets/cards'
    for se in ('winter', 'spring', 'summer', 'autumn'):
        d = out if se == 'winter' else f'{out}/{se}'
        os.makedirs(d, exist_ok=True)
        wallet_bg('night' if se == 'winter' else se).save(f'{d}/wallet.png')
        loyalty_bg('night' if se == 'winter' else se).save(f'{d}/loyalty.png')
        cafe_tall_bg('night' if se == 'winter' else se).save(f'{d}/cafe.png')
        cafe_tall_bg('night' if se == 'winter' else se, hero=settings_layer).save(f'{d}/start.png')
