"""Airi, the café's barista: an original character, drawn big and smooth with soft shading, then turned into
detailed pixel art (about 64×96). Chestnut hair with her bun and a coffee-bean clip, amber eyes, a knit cardigan,
the café apron and a latte. 8 outfits for the seasons (cardigan colours and accessories).
python3 airi.py → bot/assets/airi/<outfit>.png, and /tmp/airi_sheet.png to look at"""
import math, os
from PIL import Image, ImageDraw, ImageFilter, ImageChops

SW, SH = 800, 1200          # drawing size
PW, PH = 64, 96             # pixel-art size
OUT = os.path.join(os.path.dirname(__file__), '..', '..', 'bot', 'assets', 'airi')

SKIN = (255, 226, 206); SKIN_SH = (240, 190, 170); SKIN_DEEP = (222, 160, 146)
HAIR = (120, 72, 50); HAIR_SH = (86, 48, 34); HAIR_DEEP = (62, 34, 26); HAIR_HI = (176, 116, 80)
EYE_TOP = (120, 64, 30); EYE_BOT = (232, 160, 70); LASH = (52, 28, 24)
LINE = (54, 32, 26)


def mix(a, b, k): return tuple(round(a[i] + (b[i] - a[i]) * k) for i in range(3))
def dk(c, k=0.8): return tuple(max(0, min(255, round(v * k))) for v in c[:3])


class Pic:
    def __init__(self):
        self.im = Image.new('RGBA', (SW, SH), (0, 0, 0, 0))

    def shape(self, draw_fn, fill, shade=None, light=None, grad=None, clip=None):
        """A filled shape with an optional vertical gradient, a shadow side (shape shifted) and a soft light spot."""
        m = Image.new('L', (SW, SH), 0); draw_fn(ImageDraw.Draw(m), 255)
        if clip is not None: m = ImageChops.multiply(m, clip)
        col = Image.new('RGBA', (SW, SH), fill + (255,))
        if grad:
            top, bot, y0, y1 = grad
            band = Image.new('L', (1, SH)); band.putdata([max(0, min(255, round((y - y0) / max(1, y1 - y0) * 255))) for y in range(SH)])
            col = Image.composite(Image.new('RGBA', (SW, SH), bot + (255,)), Image.new('RGBA', (SW, SH), top + (255,)), band.resize((SW, SH)))
        if shade:
            c, ox, oy = shade
            lit = Image.new('L', (SW, SH), 0); draw_fn(ImageDraw.Draw(lit), 255)
            lit = ImageChops.offset(lit, -ox, -oy)
            col = Image.composite(col, Image.new('RGBA', (SW, SH), c + (255,)), lit)
        if light:
            c, box = light
            l = Image.new('L', (SW, SH), 0); ImageDraw.Draw(l).ellipse(box, fill=255); l = l.filter(ImageFilter.GaussianBlur(10))
            col = Image.composite(Image.new('RGBA', (SW, SH), c + (255,)), col, l)
        col.putalpha(m)
        self.im.alpha_composite(col)
        return m

    def raw(self, fn):
        fn(ImageDraw.Draw(self.im))


def draw(o):
    p = Pic()
    cardi, cardi_sh, apron, shirt = o['cardigan'], dk(o['cardigan'], 0.82), o.get('apron', (132, 84, 56)), o.get('shirt', (236, 242, 250))
    # back hair (a soft bob) and the bun
    p.shape(lambda d, f: (d.ellipse([140, 150, 660, 700], fill=f), d.polygon([(150, 420), (650, 420), (668, 760), (600, 800), (520, 770), (400, 790), (280, 770), (200, 800), (132, 760)], fill=f)),
            HAIR_SH, shade=(HAIR_DEEP, 26, 0))
    p.raw(lambda d: [d.line([(x, 460), (x + (x - 400) * 0.06, 770)], fill=HAIR_DEEP + (255,), width=6) for x in (170, 210, 590, 630)])
    p.shape(lambda d, f: d.ellipse([300, 40, 500, 230], fill=f), HAIR, shade=(HAIR_SH, 18, 16), light=(HAIR_HI, [340, 70, 420, 130]))
    p.raw(lambda d: (d.arc([318, 62, 470, 214], 200, 320, fill=HAIR_HI + (255,), width=8), d.arc([330, 90, 480, 220], 20, 120, fill=HAIR_DEEP + (255,), width=6)))
    if o.get('ribbon'):
        c = o['ribbon']
        p.raw(lambda d: (d.polygon([(400, 215), (318, 170), (322, 262)], fill=c + (255,)), d.polygon([(400, 215), (482, 170), (478, 262)], fill=c + (255,)), d.ellipse([380, 196, 420, 236], fill=dk(c, 0.8) + (255,))))

    # body: cardigan with knit ribs, collar, apron, sleeves
    p.shape(lambda d, f: (d.ellipse([200, 700, 600, 860], fill=f), d.polygon([(214, 780), (586, 780), (612, 1190), (188, 1190)], fill=f)), cardi, shade=(cardi_sh, 30, 0), light=(mix(cardi, (255, 255, 255), 0.18), [210, 760, 360, 900]))
    p.raw(lambda d: [d.line([(x, 790), (x + (x - 400) * 0.08, 1190)], fill=dk(cardi, 0.9) + (255,), width=5) for x in range(214, 600, 26)])
    p.shape(lambda d, f: d.polygon([(330, 700), (470, 700), (430, 800), (400, 780), (370, 800)], fill=f), shirt, shade=(dk(shirt, 0.86), 10, 0))
    p.shape(lambda d, f: d.polygon([(318, 840), (482, 840), (520, 1190), (280, 1190)], fill=f), apron, shade=(dk(apron, 0.8), 22, 0), light=(mix(apron, (255, 255, 255), 0.12), [300, 860, 380, 960]))
    p.raw(lambda d: (d.line([(318, 840), (300, 740)], fill=dk(apron, 0.9) + (255,), width=14), d.line([(482, 840), (500, 740)], fill=dk(apron, 0.9) + (255,), width=14),
                     d.rounded_rectangle([350, 1080, 450, 1150], 12, outline=dk(apron, 0.7) + (255,), width=6)))
    for side in (-1, 1):
        cx = 400 + side * 190
        sx = 400 + side * 175
        p.shape(lambda d, f, sx=sx, side=side: (d.ellipse([sx - 62, 740, sx + 62, 880], fill=f), d.polygon([(sx - 62, 810), (sx + 62, 810), (sx - side * 40 + 46, 990), (sx - side * 40 - 46, 990)], fill=f)),
                cardi, shade=(cardi_sh, 20 * side, 0))
        cx2 = sx - side * 40
        p.shape(lambda d, f, cx2=cx2: d.rounded_rectangle([cx2 - 50, 950, cx2 + 50, 996], 16, fill=f), dk(cardi, 0.9))
        p.raw(lambda d, cx2=cx2: [d.line([(x, 954), (x, 992)], fill=dk(cardi, 0.76) + (255,), width=4) for x in range(cx2 - 40, cx2 + 44, 14)])
    # the cup with a latte heart, held in both hands, with a little steam
    p.shape(lambda d, f: d.rounded_rectangle([318, 900, 482, 1050], 26, fill=f), (250, 248, 244), shade=((222, 216, 210), 22, 0))
    p.raw(lambda d: (d.arc([462, 930, 542, 1010], 280, 80, fill=(236, 232, 226, 255), width=18),
                     d.ellipse([330, 892, 470, 936], fill=(196, 140, 96, 255)), d.ellipse([346, 898, 454, 930], fill=(214, 164, 118, 255)),
                     d.ellipse([382, 900, 402, 922], fill=(250, 240, 226, 255)), d.ellipse([398, 900, 418, 922], fill=(250, 240, 226, 255)), d.polygon([(384, 914), (416, 914), (400, 930)], fill=(250, 240, 226, 255))))
    p.raw(lambda d: (d.ellipse([382, 990, 418, 1026], fill=(196, 140, 96, 255)), d.line([(400, 994), (396, 1022)], fill=(130, 84, 56, 255), width=5)))  # bean on the cup
    for hx in (318, 482):
        p.shape(lambda d, f, hx=hx: d.ellipse([hx - 46, 950, hx + 46, 1036], fill=f), SKIN, shade=(SKIN_SH, 10 if hx < 400 else -10, 8))
    p.raw(lambda d: [d.arc([368 + k * 34, 790 - k * 12, 404 + k * 34, 880 - k * 12], 200, 340, fill=(255, 255, 255, 150), width=7) for k in range(2)])

    # neck and face, with the fringe's shadow on the forehead
    p.shape(lambda d, f: d.rectangle([350, 640, 450, 740], fill=f), SKIN_SH)
    face_mask = p.shape(lambda d, f: (d.ellipse([200, 260, 600, 690], fill=f), d.polygon([(232, 560), (568, 560), (470, 700), (400, 728), (330, 700)], fill=f)),
                        SKIN, light=(mix(SKIN, (255, 255, 255), 0.4), [270, 520, 360, 600]))
    p.shape(lambda d, f: d.ellipse([190, 330, 610, 500], fill=f), mix(SKIN, SKIN_SH, 0.6), clip=face_mask)
    p.shape(lambda d, f: d.ellipse([196, 330, 604, 500], fill=f), SKIN, clip=face_mask)
    for bx in (275, 525):
        p.raw(lambda d, bx=bx: (d.ellipse([bx - 50, 578, bx + 50, 618], fill=(250, 168, 160, 150)), [d.line([(bx - 26 + k * 18, 588), (bx - 34 + k * 18, 608)], fill=(232, 120, 118, 200), width=5) for k in range(4)]))
    # eyes: white, amber iris brightening downward, pupil, two lights, a lash line with a flick
    for ex, flip in ((300, 1), (500, -1)):
        p.shape(lambda d, f, ex=ex: d.ellipse([ex - 54, 448, ex + 54, 578], fill=f), (255, 255, 255))
        p.shape(lambda d, f, ex=ex: d.ellipse([ex - 44, 452, ex + 44, 576], fill=f), EYE_BOT, grad=(EYE_TOP, EYE_BOT, 460, 570))
        p.raw(lambda d, ex=ex, flip=flip: (d.ellipse([ex - 20, 478, ex + 20, 536], fill=(70, 34, 20, 255)),
                                           d.ellipse([ex - 30, 466, ex + 2, 500], fill=(255, 255, 255, 255)), d.ellipse([ex + 12, 530, ex + 28, 548], fill=(255, 250, 230, 230)),
                                           d.arc([ex - 62, 440, ex + 62, 560], 195, 345, fill=LASH + (255,), width=16),
                                           d.line([(ex - 58 * flip, 470), (ex - 76 * flip, 452)], fill=LASH + (255,), width=12),
                                           d.arc([ex - 40, 552, ex + 40, 590], 30, 150, fill=(160, 100, 90, 200), width=5)))
    p.raw(lambda d: (d.arc([240, 400, 350, 440], 200, 330, fill=HAIR_SH + (255,), width=9), d.arc([450, 400, 560, 440], 210, 340, fill=HAIR_SH + (255,), width=9),
                     d.ellipse([394, 590, 404, 598], fill=SKIN_DEEP + (255,)),
                     d.arc([366, 610, 400, 640], 20, 160, fill=(150, 70, 66, 255), width=7), d.arc([400, 610, 434, 640], 20, 160, fill=(150, 70, 66, 255), width=7)))

    # fringe and side locks, a sheen band and strand lines
    def fringe(d, f):
        d.pieslice([170, 170, 630, 640], 180, 360, fill=f)
        d.rectangle([170, 400, 630, 410], fill=f)
        tips = [(200, 470), (258, 440), (300, 500), (352, 446), (404, 486), (450, 440), (500, 494), (548, 446), (600, 472)]
        for k in range(len(tips) - 1):
            (x0, y0), (x1, y1) = tips[k], tips[k + 1]
            d.polygon([(x0 - 28, 380), (x1 + 28, 380), ((x0 + x1) / 2, max(y0, y1) + 16)], fill=f)
        d.polygon([(160, 330), (236, 330), (254, 560), (236, 680), (250, 760), (200, 800), (168, 740), (150, 600)], fill=f)
        d.polygon([(564, 330), (640, 330), (650, 600), (632, 740), (600, 800), (550, 760), (564, 680), (546, 560)], fill=f)
    hair_m = p.shape(fringe, HAIR, shade=(HAIR_SH, 22, 0))
    p.shape(lambda d, f: d.ellipse([200, 232, 600, 400], fill=f), mix(HAIR, HAIR_HI, 0.55), clip=hair_m)
    p.shape(lambda d, f: d.ellipse([196, 252, 604, 424], fill=f), HAIR, clip=hair_m)
    p.raw(lambda d: [d.line([(x, 250 + abs(x - 400) * 0.25), (x + (x - 400) * 0.1, 420)], fill=HAIR_SH + (255,), width=6) for x in range(240, 580, 56)])
    # coffee-bean hair clip
    p.raw(lambda d: (d.ellipse([520, 360, 580, 400], fill=(110, 64, 40, 255)), d.ellipse([528, 364, 556, 380], fill=(150, 94, 60, 255)), d.line([(530, 386), (572, 372)], fill=(70, 40, 26, 255), width=5)))

    for acc in o.get('extras', []): acc(p)
    return p.im


# ------------- accessories -------------
def beanie(c, pom=(250, 250, 250)):
    def f(p):
        p.shape(lambda d, fl: d.pieslice([180, 150, 620, 560], 180, 360, fill=fl), c, shade=(dk(c, 0.82), 26, 0), light=(mix(c, (255, 255, 255), 0.2), [250, 200, 350, 280]))
        p.shape(lambda d, fl: d.rounded_rectangle([170, 320, 630, 400], 30, fill=fl), dk(c, 0.88), shade=(dk(c, 0.72), 20, 0))
        p.raw(lambda d: [d.line([(x, 330), (x, 392)], fill=dk(c, 0.75) + (255,), width=6) for x in range(196, 620, 30)])
        p.shape(lambda d, fl: d.ellipse([340, 80, 460, 200], fill=fl), pom, shade=(dk(pom, 0.85), 12, 10))
    return f
def scarf(c):
    def f(p):
        p.shape(lambda d, fl: d.rounded_rectangle([250, 690, 550, 790], 46, fill=fl), c, shade=(dk(c, 0.8), 20, 0))
        p.shape(lambda d, fl: d.rounded_rectangle([450, 740, 530, 900], 24, fill=fl), dk(c, 0.92), shade=(dk(c, 0.75), 12, 0))
        p.raw(lambda d: [d.line([(456, y), (524, y)], fill=(255, 255, 255, 160), width=6) for y in (820, 850)])
    return f
def santa(p):
    c = (206, 50, 60)
    p.shape(lambda d, fl: d.polygon([(190, 360), (610, 360), (470, 150), (330, 140), (250, 220)], fill=fl), c, shade=(dk(c, 0.8), 24, 0), light=(mix(c, (255, 255, 255), 0.2), [300, 190, 400, 260]))
    p.shape(lambda d, fl: d.polygon([(330, 140), (470, 150), (560, 230), (590, 300), (540, 270)], fill=fl), dk(c, 0.9))
    p.shape(lambda d, fl: d.rounded_rectangle([170, 330, 630, 410], 36, fill=fl), (250, 248, 244), shade=((222, 218, 214), 14, 0))
    p.shape(lambda d, fl: d.ellipse([550, 260, 640, 350], fill=fl), (250, 248, 244), shade=((222, 218, 214), 10, 8))
def flowers(cols):
    def f(p):
        for k, (x, y) in enumerate([(230, 300), (300, 250), (380, 228), (460, 236), (540, 270), (590, 320)]):
            c = cols[k % len(cols)]
            for a in range(5):
                px, py = x + math.cos(a * 1.257) * 22, y + math.sin(a * 1.257) * 22
                p.raw(lambda d, px=px, py=py, c=c: d.ellipse([px - 18, py - 18, px + 18, py + 18], fill=c + (255,)))
            p.raw(lambda d, x=x, y=y: d.ellipse([x - 12, y - 12, x + 12, y + 12], fill=(250, 214, 100, 255)))
    return f
def straw_hat(p):
    c = (236, 204, 130)
    p.shape(lambda d, fl: d.ellipse([80, 280, 720, 440], fill=fl), c, shade=(dk(c, 0.84), 0, 16))
    p.shape(lambda d, fl: d.pieslice([230, 130, 570, 470], 180, 360, fill=fl), mix(c, (255, 255, 255), 0.06), shade=(dk(c, 0.86), 22, 0))
    p.shape(lambda d, fl: d.rectangle([232, 270, 568, 306], fill=fl), (90, 160, 200))
    p.raw(lambda d: [d.line([(100 + k * 40, 350 + (k % 2) * 6), (130 + k * 40, 356)], fill=dk(c, 0.8) + (255,), width=4) for k in range(15)])
def witch(p):
    c = (70, 52, 96)
    p.shape(lambda d, fl: d.ellipse([110, 300, 690, 420], fill=fl), c, shade=(dk(c, 0.78), 0, 14))
    p.shape(lambda d, fl: d.polygon([(250, 360), (550, 360), (470, 140), (520, 20), (400, 110), (330, 200)], fill=fl), dk(c, 1.08), shade=(c, 24, 0))
    p.shape(lambda d, fl: d.rectangle([258, 310, 544, 350], fill=fl), (236, 150, 60))
    p.raw(lambda d: d.rectangle([386, 312, 416, 348], outline=(250, 220, 120, 255), width=6))
def bow(c):
    def f(p):
        p.shape(lambda d, fl: (d.polygon([(400, 230), (290, 160), (290, 300)], fill=fl), d.polygon([(400, 230), (510, 160), (510, 300)], fill=fl)), c, shade=(dk(c, 0.8), 0, 14))
        p.shape(lambda d, fl: d.ellipse([370, 200, 430, 260], fill=fl), dk(c, 0.85))
    return f
def leaf_pin(p):
    for x, y, c in [(530, 330, (210, 110, 50)), (570, 300, (230, 160, 60)), (500, 300, (180, 80, 50))]:
        p.raw(lambda d, x=x, y=y, c=c: (d.polygon([(x, y - 34), (x + 24, y), (x, y + 34), (x - 24, y)], fill=c + (255,)), d.line([(x, y - 30), (x, y + 30)], fill=dk(c, 0.7) + (255,), width=4)))


OUTFITS = {
    'barista': {'cardigan': (238, 226, 204), 'ribbon': (196, 120, 96)},
    'winter': {'cardigan': (120, 160, 206), 'extras': [beanie((96, 136, 196)), scarf((244, 244, 248))]},
    'christmas': {'cardigan': (196, 62, 70), 'apron': (70, 120, 86), 'extras': [santa]},
    'valentine': {'cardigan': (246, 196, 210), 'apron': (206, 104, 132), 'extras': [bow((222, 76, 116))]},
    'spring': {'cardigan': (200, 226, 176), 'extras': [flowers([(250, 196, 214), (255, 255, 255), (250, 214, 150)])]},
    'summer': {'cardigan': (250, 240, 220), 'shirt': (150, 206, 236), 'apron': (220, 170, 90), 'extras': [straw_hat]},
    'autumn': {'cardigan': (204, 128, 70), 'extras': [scarf((150, 64, 54)), leaf_pin]},
    'halloween': {'cardigan': (96, 72, 120), 'apron': (60, 44, 70), 'extras': [witch]},
}


def pixelate(im):
    """Big drawing → pixel art: box-downscale, hard alpha, a reduced palette, then a dark outline round the shape."""
    im = im.crop(im.getbbox())
    k = min(PW / im.width, PH / im.height)
    small = im.resize((max(1, round(im.width * k)), max(1, round(im.height * k))), Image.BOX)
    a = small.getchannel('A').point(lambda v: 255 if v > 110 else 0)
    rgb = small.convert('RGB').quantize(colors=56, method=Image.Quantize.MEDIANCUT, dither=Image.Dither.NONE).convert('RGB')
    out = Image.new('RGBA', (small.width + 2, small.height + 2), (0, 0, 0, 0))
    body = rgb.copy(); body.putalpha(a)
    m = Image.new('L', out.size, 0); m.paste(a, (1, 1))
    edge = ImageChops.subtract(m.filter(ImageFilter.MaxFilter(3)), m)
    out.paste(Image.new('RGBA', out.size, LINE + (255,)), (0, 0), edge)
    out.alpha_composite(body, (1, 1))
    return out


if __name__ == '__main__':
    os.makedirs(OUT, exist_ok=True)
    sheet = Image.new('RGBA', (4 * 300, 2 * 440), (90, 62, 46, 255))
    for i, (key, o) in enumerate(OUTFITS.items()):
        pa = pixelate(draw(o)); pa.save(f'{OUT}/{key}.png')
        sheet.alpha_composite(pa.resize((pa.width * 4, pa.height * 4), Image.NEAREST), ((i % 4) * 300 + 20, (i // 4) * 440 + 20))
    sheet.save('/tmp/airi_sheet.png')
    draw(OUTFITS['barista']).save('/tmp/airi_big.png')
    print('ok', pa.size)
