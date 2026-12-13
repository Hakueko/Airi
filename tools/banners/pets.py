"""Airi's café pets: little chibi animals sitting up, drawn smooth and big, then turned into pixel art.
Every pet shares the same body, so they look like one family; ears, tail, markings and scarf differ."""
from PIL import Image, ImageDraw, ImageFilter
import math

S = 1200
OUTLINE = (58, 36, 30)


def shade(c, k):
    return tuple(max(0, min(255, int(v * k))) for v in c[:3])


def layer():
    im = Image.new('RGBA', (S, S), (0, 0, 0, 0))
    return im, ImageDraw.Draw(im)


def blob(d, box, c, light=True):
    """An ellipse with a soft lit top-left, so it reads round once pixelated."""
    x0, y0, x1, y1 = box
    d.ellipse(box, fill=shade(c, 0.86) + (255,))
    w, h = x1 - x0, y1 - y0
    d.ellipse([x0 + w * 0.03, y0 + h * 0.02, x1 - w * 0.07, y1 - h * 0.08], fill=c + (255,))
    if light:
        d.ellipse([x0 + w * 0.16, y0 + h * 0.08, x0 + w * 0.55, y0 + h * 0.36], fill=shade(c, 1.07) + (255,))


def tri(d, pts, c, inner=None, k=0.55):
    d.polygon(pts, fill=c + (255,))
    if inner:
        cx = sum(p[0] for p in pts) / 3; cy = sum(p[1] for p in pts) / 3
        d.polygon([(cx + (x - cx) * k, cy + (y - cy) * k + 18) for (x, y) in pts], fill=inner + (255,))


def ring(d, cx, cy, r, w, a0, a1, c, n=40):
    """A thick curved band (for tails) as many small circles along an arc."""
    for i in range(n + 1):
        a = math.radians(a0 + (a1 - a0) * i / n)
        x, y = cx + math.cos(a) * r, cy + math.sin(a) * r
        rr = w * (0.6 + 0.4 * math.sin(math.pi * i / n)) if n > 1 else w
        d.ellipse([x - rr, y - rr, x + rr, y + rr], fill=c + (255,))


# ---- shared parts ----
HEAD = (290, 230, 910, 770)
BODY = (390, 610, 810, 1060)


def face(d, sp, eye_y=520, nose=None, mouth=True):
    ex = (478, 722)
    for x in ex:
        if sp.get('eyes') == 'cat':
            d.ellipse([x - 48, eye_y - 52, x + 48, eye_y + 52], fill=sp['iris'] + (255,))
            d.ellipse([x - 14, eye_y - 46, x + 14, eye_y + 46], fill=(26, 20, 24, 255))
        else:
            d.ellipse([x - 40, eye_y - 50, x + 40, eye_y + 50], fill=(34, 24, 26, 255))
        d.ellipse([x - 22, eye_y - 34, x + 2, eye_y - 8], fill=(255, 255, 255, 255))
        d.ellipse([x + 10, eye_y + 10, x + 24, eye_y + 24], fill=(255, 255, 255, 220))
    for x in (410, 790):
        d.ellipse([x - 52, eye_y + 58, x + 52, eye_y + 96], fill=(246, 150, 150, 200))
    if nose:
        d.polygon([(578, eye_y + 50), (622, eye_y + 50), (600, eye_y + 76)], fill=nose + (255,))
    if mouth:
        d.arc([548, eye_y + 64, 602, eye_y + 112], 20, 160, fill=(60, 36, 32, 255), width=10)
        d.arc([598, eye_y + 64, 652, eye_y + 112], 20, 160, fill=(60, 36, 32, 255), width=10)


def scarf(d, c, y=740):
    d.rounded_rectangle([420, y - 30, 780, y + 34], radius=30, fill=c + (255,))
    d.rounded_rectangle([420, y - 30, 780, y - 8], radius=12, fill=shade(c, 1.15) + (255,))
    d.polygon([(560, y + 10), (680, y + 10), (630, y + 140)], fill=shade(c, 0.9) + (255,))
    d.polygon([(560, y + 10), (620, y + 10), (630, y + 140)], fill=c + (255,))


def body(d, sp, chest=None):
    blob(d, BODY, sp['fur'])
    if chest:
        d.ellipse([480, 700, 720, 1030], fill=chest + (255,))
    feet = sp.get('feet', sp['fur'])
    for x in (480, 720):
        d.ellipse([x - 70, 990, x + 70, 1075], fill=shade(feet, 0.9) + (255,))
        d.ellipse([x - 64, 990, x + 64, 1062], fill=feet + (255,))
        for t in (-30, 0, 30):
            d.line([(x + t, 1040), (x + t, 1062)], fill=shade(feet, 0.75) + (255,), width=6)


def outline(im, width=21):
    a = im.split()[-1].point(lambda v: 255 if v > 60 else 0)
    big = a.filter(ImageFilter.MaxFilter(width))
    out = Image.new('RGBA', im.size, OUTLINE + (0,))
    out.putalpha(big)
    out.alpha_composite(im)
    return out


# ---- the pets ----
def gingercat():
    fur, cream, stripe = (236, 152, 74), (252, 238, 216), (204, 110, 46)
    im, d = layer(); sp = {'fur': fur, 'eyes': 'cat', 'iris': (120, 176, 90)}
    ring(d, 760, 900, 170, 44, 100, -60, fur, 50)                     # tail curling up the side
    for a in (60, 20, -20):
        x, y = 760 + math.cos(math.radians(a)) * 170, 900 + math.sin(math.radians(a)) * 170
        d.ellipse([x - 34, y - 14, x + 34, y + 14], fill=stripe + (255,))
    body(d, sp, chest=cream)
    for y in (700, 770): d.line([(400, y), (450, y + 20)], fill=stripe + (255,), width=22); d.line([(800, y), (750, y + 20)], fill=stripe + (255,), width=22)
    tri(d, [(330, 420), (360, 150), (530, 290)], fur, (246, 170, 160))
    tri(d, [(870, 420), (840, 150), (670, 290)], fur, (246, 170, 160))
    blob(d, HEAD, fur)
    for dx in (-50, 0, 50): d.line([(600 + dx, 240), (600 + dx * 0.6, 330)], fill=stripe + (255,), width=26)
    d.ellipse([490, 560, 710, 700], fill=cream + (255,))
    face(d, sp, nose=(232, 120, 120))
    for s in (-1, 1):
        for k in (0, 34): d.line([(600 + s * 150, 610 + k), (600 + s * 250, 590 + k * 1.4)], fill=(250, 240, 230, 255), width=6)
    scarf(d, (86, 160, 156))
    return outline(im)


def blackcat():
    fur = (56, 50, 68)
    im, d = layer(); sp = {'fur': fur, 'eyes': 'cat', 'iris': (236, 200, 80), 'feet': (70, 64, 84)}
    ring(d, 440, 900, 170, 44, 80, 240, fur, 50)
    body(d, sp)
    tri(d, [(330, 420), (360, 150), (530, 290)], fur, (200, 130, 150))
    tri(d, [(870, 420), (840, 150), (670, 290)], fur, (200, 130, 150))
    blob(d, HEAD, fur)
    d.ellipse([470, 560, 730, 690], fill=(74, 68, 88, 255))
    face(d, sp, nose=(210, 120, 140))
    d.polygon([(760, 250), (800, 200), (830, 260), (800, 280)], fill=(190, 70, 80, 255))   # little bow
    d.polygon([(760, 250), (720, 210), (700, 270), (740, 280)], fill=(190, 70, 80, 255))
    d.ellipse([742, 238, 778, 274], fill=(220, 100, 100, 255))
    scarf(d, (190, 70, 80))
    return outline(im)


def corgi():
    fur, white = (230, 146, 72), (252, 244, 232)
    im, d = layer(); sp = {'fur': fur, 'feet': white}
    d.ellipse([770, 930, 860, 1010], fill=fur + (255,))                # stubby tail
    body(d, sp, chest=white)
    tri(d, [(300, 460), (300, 90), (520, 300)], fur, (244, 180, 160))  # big ears
    tri(d, [(900, 460), (900, 90), (680, 300)], fur, (244, 180, 160))
    blob(d, HEAD, fur)
    d.polygon([(570, 250), (630, 250), (700, 600), (500, 600)], fill=white + (255,))
    d.ellipse([440, 540, 760, 740], fill=white + (255,))
    face(d, sp, nose=(44, 32, 34))
    d.ellipse([582, 640, 618, 690], fill=(240, 120, 130, 255))           # tongue
    scarf(d, (80, 120, 200))
    return outline(im)


def shiba():
    fur, cream = (226, 148, 78), (252, 236, 210)
    im, d = layer(); sp = {'fur': fur, 'feet': cream}
    ring(d, 790, 760, 90, 52, 200, 520, fur, 60)                       # curly tail
    d.ellipse([760, 730, 820, 790], fill=cream + (255,))
    body(d, sp, chest=cream)
    tri(d, [(320, 400), (350, 170), (510, 280)], fur, cream)
    tri(d, [(880, 400), (850, 170), (690, 280)], fur, cream)
    blob(d, HEAD, fur)
    d.ellipse([390, 520, 810, 770], fill=cream + (255,))
    d.ellipse([440, 420, 500, 450], fill=cream + (255,)); d.ellipse([700, 420, 760, 450], fill=cream + (255,))  # eyebrows
    face(d, sp, nose=(44, 32, 34))
    scarf(d, (200, 64, 64))
    return outline(im)


def bunny():
    fur, pink = (246, 242, 238), (246, 176, 186)
    im, d = layer(); sp = {'fur': fur}
    d.ellipse([740, 940, 850, 1040], fill=(255, 255, 255, 255))         # pom tail
    body(d, sp)
    d.ellipse([400, 0, 520, 380], fill=shade(fur, 0.9) + (255,)); d.ellipse([410, 10, 510, 370], fill=fur + (255,))
    d.ellipse([435, 50, 485, 330], fill=pink + (255,))
    d.polygon([(680, 300), (720, 40), (800, 30), (780, 120), (750, 300)], fill=fur + (255,))   # one ear flops
    d.polygon([(800, 30), (930, 140), (900, 190), (780, 120)], fill=shade(fur, 0.92) + (255,))
    d.polygon([(710, 270), (735, 80), (770, 80), (740, 270)], fill=pink + (255,))
    blob(d, HEAD, fur)
    face(d, sp, nose=(236, 140, 150))
    scarf(d, (236, 140, 170))
    return outline(im)


def hamster():
    fur, white = (236, 176, 104), (254, 246, 232)
    im, d = layer(); sp = {'fur': fur, 'feet': (246, 196, 180)}
    blob(d, (330, 560, 870, 1070), fur)                                  # round, all one piece
    d.ellipse([440, 720, 760, 1050], fill=white + (255,))
    for x in (480, 720):
        d.ellipse([x - 56, 1010, x + 56, 1075], fill=(246, 196, 180, 255))
    for (x, y) in ((360, 300), (840, 300)):
        d.ellipse([x - 80, y - 80, x + 80, y + 80], fill=fur + (255,)); d.ellipse([x - 46, y - 46, x + 46, y + 46], fill=(246, 170, 170, 255))
    blob(d, (270, 250, 930, 800), fur)
    d.ellipse([300, 540, 560, 790], fill=white + (255,)); d.ellipse([640, 540, 900, 790], fill=white + (255,))   # chubby cheeks
    d.ellipse([500, 560, 700, 720], fill=white + (255,))
    face(d, sp, eye_y=500, nose=(236, 130, 140))
    d.ellipse([560, 800, 640, 880], fill=(150, 96, 50, 255)); d.ellipse([570, 808, 616, 840], fill=(196, 140, 80, 255))   # holds a cookie
    for (x, y) in ((585, 850), (612, 830)): d.ellipse([x - 7, y - 7, x + 7, y + 7], fill=(70, 40, 26, 255))
    for x in (540, 660): d.ellipse([x - 40, 820, x + 40, 880], fill=(246, 196, 180, 255))
    return outline(im)


def redpanda():
    fur, dark, white = (200, 92, 50), (78, 44, 36), (252, 244, 232)
    im, d = layer(); sp = {'fur': fur, 'feet': dark}
    for i, a in enumerate(range(100, -70, -12)):                         # bushy striped tail
        x, y = 820 + math.cos(math.radians(a)) * 170, 880 + math.sin(math.radians(a)) * 170
        c = fur if (i // 2) % 2 == 0 else (150, 64, 36)
        d.ellipse([x - 70, y - 70, x + 70, y + 70], fill=c + (255,))
    blob(d, BODY, dark)
    d.ellipse([470, 640, 730, 760], fill=fur + (255,))
    for x in (480, 720):
        d.ellipse([x - 70, 990, x + 70, 1075], fill=dark + (255,))
    tri(d, [(310, 420), (330, 170), (520, 280)], white, fur, 0.6)
    tri(d, [(890, 420), (870, 170), (680, 280)], white, fur, 0.6)
    blob(d, HEAD, fur)
    d.ellipse([400, 560, 800, 770], fill=white + (255,))
    d.ellipse([420, 380, 520, 440], fill=white + (255,)); d.ellipse([680, 380, 780, 440], fill=white + (255,))
    for x in (478, 722): d.polygon([(x - 30, 560), (x + 30, 560), (x + 10, 700), (x - 40, 690)], fill=(150, 60, 34, 255))   # tear marks
    face(d, sp, nose=(44, 32, 34))
    scarf(d, (96, 150, 104))
    return outline(im)


def hedgehog():
    spike, face_c = (126, 92, 66), (242, 218, 182)
    im, d = layer(); sp = {'fur': face_c, 'feet': (230, 190, 160)}
    pts = []                                                              # spiky coat behind
    for i in range(29):
        a = math.radians(170 + i * (380 - 170) / 28)
        r = 470 if i % 2 == 0 else 360
        pts.append((600 + math.cos(a) * r, 640 + math.sin(a) * r * 1.02))
    d.polygon(pts, fill=spike + (255,))
    for i in range(0, 28, 2):
        a = math.radians(175 + i * 7.5)
        d.line([(600 + math.cos(a) * 300, 640 + math.sin(a) * 300), (600 + math.cos(a) * 430, 640 + math.sin(a) * 430)], fill=shade(spike, 1.25) + (255,), width=12)
    body(d, sp)
    for x in (350, 850): d.ellipse([x - 60, 290, x + 60, 400], fill=face_c + (255,)); d.ellipse([x - 32, 315, x + 32, 375], fill=(236, 160, 160, 255))
    blob(d, (300, 300, 900, 790), face_c)
    d.polygon([(330, 420), (420, 280), (600, 250), (780, 280), (870, 420), (760, 360), (600, 330), (440, 360)], fill=spike + (255,))   # spiky fringe
    face(d, sp, nose=(44, 32, 34))
    d.ellipse([620, 950, 700, 1030], fill=(250, 220, 70, 255)); d.ellipse([636, 966, 684, 1014], fill=(252, 236, 140, 255))   # a lemon slice
    scarf(d, (90, 140, 200))
    return outline(im)


def duckling():
    fur, beak = (252, 214, 84), (240, 150, 56)
    im, d = layer(); sp = {'fur': fur, 'feet': beak}
    body(d, sp)
    for s in (-1, 1):                                                     # little wings
        cx = 600 + s * 230
        d.ellipse([cx - 80, 720, cx + 80, 940], fill=shade(fur, 0.9) + (255,))
    for (x, y, r) in ((560, 220, 50), (610, 190, 60), (660, 230, 46)):   # tuft
        d.ellipse([x - r, y - r, x + r, y + r], fill=fur + (255,))
    blob(d, HEAD, fur)
    face(d, sp, mouth=False)
    d.ellipse([520, 580, 680, 680], fill=beak + (255,)); d.ellipse([530, 585, 670, 630], fill=shade(beak, 1.12) + (255,))
    d.line([(540, 632), (660, 632)], fill=shade(beak, 0.75) + (255,), width=8)
    scarf(d, (120, 170, 220))
    return outline(im)


PETS = {
    'gingercat': gingercat, 'blackcat': blackcat, 'corgi': corgi, 'shiba': shiba, 'bunny': bunny,
    'hamster': hamster, 'redpanda': redpanda, 'hedgehog': hedgehog, 'duckling': duckling,
}


def emoji_png(im, size=128):
    """Discord emoji: square, transparent, chunky pixels."""
    im = im.crop(im.getbbox())
    side = max(im.size) + 40
    sq = Image.new('RGBA', (side, side), (0, 0, 0, 0)); sq.alpha_composite(im, ((side - im.width) // 2, side - im.height - 20))
    cells = size // 2
    small = sq.resize((cells, cells), Image.LANCZOS)
    a = small.split()[-1].point(lambda v: 255 if v > 100 else 0)
    rgb = small.convert('RGB').quantize(colors=40, method=Image.Quantize.MEDIANCUT).convert('RGB'); rgb.putalpha(a)
    return rgb.resize((size, size), Image.NEAREST)


if __name__ == '__main__':
    import sys, os
    out = sys.argv[1] if len(sys.argv) > 1 else '/tmp/pets'
    os.makedirs(out, exist_ok=True)
    sheet = Image.new('RGBA', (3 * 300, 3 * 300), (90, 62, 46, 255))
    for i, (k, fn) in enumerate(PETS.items()):
        im = fn(); im.save(f'{out}/{k}_big.png')
        e = emoji_png(im); e.save(f'{out}/{k}.png')
        sheet.alpha_composite(e.resize((256, 256), Image.NEAREST), ((i % 3) * 300 + 22, (i // 3) * 300 + 22))
    sheet.save(f'{out}/sheet.png')


# ---- the /pet card background: the pet on a cushion by the window, a big empty chalkboard for the bot ----
def board_scene(sky='night', seed=5, beans=True):
    """A clear 2000×800 layer with the counter props; finish_board() puts it in the room (scene.py) with the big chalkboard."""
    import random
    from lib import props, W, H
    im = Image.new('RGBA', (W, H), (0, 0, 0, 0))
    props(im, random.Random(seed), candle=False, cookie=False, beans=beans, pot=False)
    return im


def finish_board(im, sky):
    from scene import Scene
    sc = Scene(sky, 5, 'board')
    sc.add_layer(im)
    sc.glow_at(112, 64, 150, (255, 180, 110), 0.7)
    return sc.render()


def shadow(im, box, blur=12):
    from lib import TOP
    sh = Image.new('RGBA', im.size, (0, 0, 0, 0))
    ImageDraw.Draw(sh).ellipse(box, fill=(30, 18, 10, 150))
    im.alpha_composite(sh.filter(ImageFilter.GaussianBlur(blur)))


# ---- the /pet card background: the pet on a cushion by the window ----
# ---------------------------------------------------------------- accessories from the pet shop
# Every pet shares the head: centre x 600, top of the head near y 250, eyes at y 520 (hamster 500), neck at y 740.
def _o(d, shape, box_or_pts, fill, w=14, **kw):
    """Draw a shape with the same dark outline the pets have."""
    ink = (60, 36, 32, 255)
    if shape == 'ellipse':
        x0, y0, x1, y1 = box_or_pts; d.ellipse([x0 - w // 2, y0 - w // 2, x1 + w // 2, y1 + w // 2], fill=ink); d.ellipse(box_or_pts, fill=fill)
    else:
        d.polygon(box_or_pts, fill=fill, outline=ink, width=w // 2 + 2)


def wear(sp, acc, kind):
    im = sp.copy(); d = ImageDraw.Draw(im)
    eye_y = 500 if kind == 'hamster' else 520
    if acc == 'santa':
        _o(d, 'poly', [(450, 300), (750, 290), (790, 120), (700, 60), (560, 150)], (200, 40, 50, 255))
        d.polygon([(470, 290), (560, 160), (600, 160), (520, 290)], fill=(230, 70, 76, 255))
        _o(d, 'ellipse', [740, 60, 840, 160], (250, 250, 250, 255))
        _o(d, 'ellipse', [420, 260, 780, 340], (250, 250, 250, 255))
        for x in range(450, 760, 50): d.ellipse([x, 270, x + 40, 300], fill=(226, 230, 238, 255))
    elif acc == 'beret':
        _o(d, 'ellipse', [420, 200, 760, 320], (150, 40, 60, 255))
        d.ellipse([460, 214, 640, 270], fill=(186, 64, 84, 255))
        _o(d, 'ellipse', [600, 176, 640, 216], (150, 40, 60, 255))
    elif acc == 'crown':
        for i, a in enumerate(range(212, 334, 17)):
            r = math.radians(a); x = 600 + math.cos(r) * 250; y = 480 + math.sin(r) * 250
            if i % 2: d.ellipse([x - 30, y - 14, x + 30, y + 14], fill=(110, 170, 90, 255))
            c = [(250, 180, 200), (255, 236, 150), (190, 170, 250), (250, 200, 160)][i % 4]
            for k in range(5):
                q = math.radians(k * 72); d.ellipse([x + math.cos(q) * 20 - 18, y + math.sin(q) * 20 - 18, x + math.cos(q) * 20 + 18, y + math.sin(q) * 20 + 18], fill=c + (255,))
            d.ellipse([x - 12, y - 12, x + 12, y + 12], fill=(250, 200, 80, 255))
    elif acc == 'glasses':
        glass = Image.new('RGBA', im.size, (0, 0, 0, 0)); gd = ImageDraw.Draw(glass)
        for x in (478, 722):
            gd.ellipse([x - 66, eye_y - 64, x + 66, eye_y + 64], fill=(210, 230, 255, 46))
            gd.arc([x - 52, eye_y - 52, x + 6, eye_y + 6], 190, 250, fill=(255, 255, 255, 190), width=9)
        im.alpha_composite(glass); d = ImageDraw.Draw(im)
        for x in (478, 722):
            d.ellipse([x - 80, eye_y - 78, x + 80, eye_y + 78], outline=(70, 44, 36, 255), width=16)
        d.arc([560, eye_y - 30, 640, eye_y + 30], 200, 340, fill=(70, 44, 36, 255), width=14)
    elif acc == 'bowtie':
        y = 712 if kind == 'hamster' else 750
        _o(d, 'poly', [(600, y), (470, y - 70), (470, y + 70)], (200, 50, 70, 255))
        _o(d, 'poly', [(600, y), (730, y - 70), (730, y + 70)], (200, 50, 70, 255))
        for (x, yy) in ((505, y - 25), (520, y + 30), (690, y - 20), (680, y + 32), (548, y + 2), (650, y)):
            d.ellipse([x - 10, yy - 10, x + 10, yy + 10], fill=(250, 220, 230, 255))
        _o(d, 'ellipse', [565, y - 38, 635, y + 38], (170, 36, 56, 255))
    return im


ACCESSORIES = ('santa', 'crown', 'glasses', 'bowtie', 'beret')


def card_bg(kind, sky='night', seed=5, acc=None):
    from lib import TOP
    im = board_scene(sky, seed, beans=True)
    cx = 560
    shadow(im, [cx - 250, TOP - 30, cx + 250, TOP + 30]); d = ImageDraw.Draw(im)
    d.ellipse([cx - 240, TOP - 90, cx + 240, TOP + 10], fill=(150, 64, 60, 255))
    d.ellipse([cx - 230, TOP - 96, cx + 230, TOP - 14], fill=(190, 88, 80, 255))
    d.ellipse([cx - 160, TOP - 90, cx + 100, TOP - 50], fill=(214, 116, 104, 255))
    for a in range(0, 360, 45):
        r = math.radians(a); d.ellipse([cx + math.cos(r) * 200 - 10, TOP - 55 + math.sin(r) * 34 - 10, cx + math.cos(r) * 200 + 10, TOP - 55 + math.sin(r) * 34 + 10], fill=(240, 200, 120, 255))
    sp = PETS[kind]()
    if acc: sp = wear(sp, acc, kind)
    sp = sp.crop(sp.getbbox())
    h = 420; r = h / sp.height; sp = sp.resize((int(sp.width * r), h), Image.LANCZOS)
    im.alpha_composite(sp, (int(cx - sp.width / 2), TOP - 60 - h))
    return finish_board(im, sky)


def gen_cards(out_dir, seasons=('winter', 'spring', 'summer', 'autumn')):
    import os
    for se in seasons:
        d = out_dir if se == 'winter' else f'{out_dir}/{se}'
        os.makedirs(d, exist_ok=True)
        for k in PETS:
            card_bg(k, 'night' if se == 'winter' else se).save(f'{d}/{k}.png')
            for a in ACCESSORIES:
                card_bg(k, 'night' if se == 'winter' else se, acc=a).save(f'{d}/{k}-{a}.png')


def gen_activity(out_dir):
    """Small pets for the café Activity (they sit next to their owner's chair)."""
    import os
    os.makedirs(out_dir, exist_ok=True)
    for k in PETS:
        sp = PETS[k](); sp = sp.crop(sp.getbbox())
        h = 64; sp.resize((round(sp.width * h / sp.height), h), Image.LANCZOS).save(f'{out_dir}/{k}.png')


def gen_mini(out_dir, height=34):
    """Little pixel pets for the /profile card (cell-sized, the card's grid draws them as they are)."""
    import os
    os.makedirs(out_dir, exist_ok=True)
    for k in PETS:
        for a in (None,) + ACCESSORIES:
            sp = PETS[k]()
            if a: sp = wear(sp, a, k)
            sp = sp.crop(sp.getbbox())
            small = sp.resize((round(sp.width * height / sp.height), height), Image.LANCZOS)
            al = small.split()[-1].point(lambda v: 255 if v > 110 else 0)
            rgb = small.convert('RGB').quantize(colors=32, method=Image.Quantize.MEDIANCUT).convert('RGB'); rgb.putalpha(al)
            rgb.save(f"{out_dir}/{k}{'-' + a if a else ''}.png")
