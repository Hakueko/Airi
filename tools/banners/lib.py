"""Cozy café pixel banners: a warm scene drawn smooth, then turned into pixel art."""
from PIL import Image, ImageDraw, ImageFilter, ImageFont
import numpy as np, random, math, sys
sys.path.insert(0, __import__('os').path.dirname(__file__))
from sprites import (glass_mug, ceramic_mug, iced_cup, sprinkle, cinnamon_stick, star_anise, raspberry,
                     hazelnut, marshmallow, leaf, coconut, caramel_drizzle, heart_art, shade,
                     muffin, croissant, brownie, scones, cookies, danish, cinnamon_roll, turnover, loaf, plate)

W, H = 2000, 800
TOP = 600  # counter line
GF = '/usr/share/fonts/truetype/google-fonts/'

def gradient(w, h, top, bottom):
    t = np.linspace(0, 1, h)[:, None, None]
    a = np.array(top)[None, None, :] * (1 - t) + np.array(bottom)[None, None, :] * t
    return Image.fromarray(np.repeat(a, w, axis=1).astype('uint8'), 'RGB')

def add_glow(base, cx, cy, r, color, strength):
    yy, xx = np.mgrid[0:base.size[1], 0:base.size[0]]
    g = np.clip(1 - np.sqrt((xx - cx) ** 2 + (yy - cy) ** 2) / r, 0, 1) ** 2
    a = np.array(base, dtype=float)
    for i in range(3): a[..., i] += g * color[i] / 255 * strength
    return Image.fromarray(np.clip(a, 0, 255).astype('uint8'))

# ---------------- the room ----------------
def room(rnd, sky='night'):
    im = gradient(W, H, (92, 60, 44), (64, 42, 32)).convert('RGBA'); d = ImageDraw.Draw(im)
    for x in range(0, W, 70):
        d.line([(x, 0), (x, H)], fill=(58, 38, 28, 255), width=5)
        for _ in range(5):
            y = rnd.randint(0, H); d.line([(x + rnd.randint(8, 60), y), (x + rnd.randint(8, 60), y + rnd.randint(30, 90))], fill=(100, 68, 50, 60), width=2)
    wx0, wy0, wx1, wy1 = 120, 90, 820, 560
    season = {'night': 'winter', 'day': 'winter-day'}.get(sky, sky)
    SKY = {
        'winter': ((26, 34, 70), (70, 84, 130)), 'winter-day': ((150, 196, 236), (214, 230, 246)),
        'spring': ((150, 200, 240), (226, 236, 248)), 'summer': ((90, 170, 236), (190, 226, 250)),
        'autumn': ((214, 140, 96), (246, 206, 150)),
    }[season]
    skyim = gradient(wx1 - wx0, wy1 - wy0, *SKY).convert('RGBA')
    sd = ImageDraw.Draw(skyim)
    snowy = season.startswith('winter')
    hill = {'winter': (214, 224, 240), 'winter-day': (246, 248, 252), 'spring': (150, 200, 120),
            'summer': (110, 180, 90), 'autumn': (176, 140, 80)}[season]
    sd.polygon([(0, 330), (160, 280), (330, 320), (520, 270), (700, 310), (700, 470), (0, 470)], fill=hill + (255,))
    if season in ('spring', 'summer', 'autumn'):  # trees on the hill
        leaf = {'spring': (244, 180, 200), 'summer': (80, 150, 70), 'autumn': (220, 120, 50)}[season]
        for tx in (40, 330, 640):
            sd.rectangle([tx - 6, 250, tx + 6, 320], fill=(110, 76, 50, 255))
            for (dx, dy, r) in [(0, -10, 50), (-34, 10, 36), (34, 10, 36)]:
                sd.ellipse([tx + dx - r, 230 + dy - r, tx + dx + r, 230 + dy + r], fill=leaf + (255,))
    night = season == 'winter'
    for hx in (90, 230, 420, 520):
        hh = rnd.randint(80, 120)
        sd.rectangle([hx, 330 - hh, hx + 90, 330], fill=(48, 40, 58, 255) if night else (150, 96, 80, 255))
        roof = (236, 240, 248) if snowy else {'spring': (190, 90, 90), 'summer': (170, 80, 70), 'autumn': (120, 70, 50)}[season]
        sd.polygon([(hx - 12, 330 - hh), (hx + 45, 330 - hh - 60), (hx + 102, 330 - hh)], fill=roof + (255,))
        for k in range(2):
            sd.rectangle([hx + 14 + k * 40, 330 - hh + 26, hx + 34 + k * 40, 330 - hh + 50], fill=(255, 206, 120, 255) if night or season == 'autumn' else (120, 150, 190, 255))
    ground = (232, 238, 248) if snowy else {'spring': (130, 186, 104), 'summer': (96, 166, 80), 'autumn': (150, 116, 70)}[season]
    sd.rectangle([0, 380, 700, 470], fill=ground + (255,))
    if night:
        sd.ellipse([520, 40, 600, 120], fill=(250, 244, 220, 255))
    elif season == 'autumn':
        sd.ellipse([480, 120, 600, 240], fill=(255, 214, 150, 255))
    else:
        sd.ellipse([500, 30, 610, 140], fill=(255, 246, 200, 255))
        for cx in (140, 230): sd.ellipse([cx - 70, 60, cx + 70, 110], fill=(255, 255, 255, 230))
    # falling things: snow, petals, rain + leaves, or summer butterflies
    if snowy:
        for _ in range(420 if night else 160):
            x = rnd.randint(0, 700); y = rnd.randint(0, 470); sz = rnd.choice([2, 3, 3, 4, 5])
            sd.ellipse([x - sz, y - sz, x + sz, y + sz], fill=(255, 255, 255, rnd.randint(150, 255)))
    elif season == 'spring':
        for _ in range(140):
            x = rnd.randint(0, 700); y = rnd.randint(0, 470)
            sd.ellipse([x - 4, y - 2, x + 4, y + 3], fill=(250, 196, 214, 230))
    elif season == 'autumn':
        for _ in range(220):
            x = rnd.randint(0, 700); y = rnd.randint(0, 470); sd.line([(x, y), (x - 4, y + 12)], fill=(250, 236, 220, 120), width=2)
        for _ in range(60):
            x = rnd.randint(0, 700); y = rnd.randint(0, 470)
            sd.ellipse([x - 5, y - 3, x + 5, y + 3], fill=rnd.choice([(220, 120, 50), (200, 80, 40), (236, 170, 60)]) + (255,))
    else:
        for _ in range(8):
            x = rnd.randint(20, 680); y = rnd.randint(150, 360)
            sd.ellipse([x - 6, y - 4, x, y + 4], fill=(250, 220, 120, 255)); sd.ellipse([x, y - 4, x + 6, y + 4], fill=(250, 220, 120, 255))
    im.alpha_composite(skyim, (wx0, wy0)); d = ImageDraw.Draw(im)
    d.rectangle([wx0 - 24, wy0 - 24, wx1 + 24, wy1 + 24], outline=(70, 44, 30, 255), width=30)
    d.line([((wx0 + wx1) // 2, wy0), ((wx0 + wx1) // 2, wy1)], fill=(70, 44, 30, 255), width=22)
    d.line([(wx0, (wy0 + wy1) // 2 - 40), (wx1, (wy0 + wy1) // 2 - 40)], fill=(70, 44, 30, 255), width=18)
    if snowy:
        for (x, y) in [(wx0, wy1), ((wx0 + wx1) // 2 + 10, wy1), (wx0, (wy0 + wy1) // 2 - 30), ((wx0 + wx1) // 2 + 10, (wy0 + wy1) // 2 - 30)]:
            d.pieslice([x - 4, y - 26, x + 70, y + 16], 180, 360, fill=(240, 244, 252, 255))
    d.rectangle([wx0 - 40, wy1 + 20, wx1 + 40, wy1 + 46], fill=(96, 62, 42, 255))
    d.rectangle([wx0 - 40, wy1 + 20, wx1 + 40, wy1 + 28], fill=(130, 88, 60, 255))
    pts = [(x, 40 + int(28 * math.sin(x / 170))) for x in range(0, W, 10)]
    d.line(pts, fill=(40, 30, 24, 255), width=4)
    for x in range(40, W, 95):
        y = 40 + int(28 * math.sin(x / 170)) + 14; d.ellipse([x - 9, y - 9, x + 9, y + 11], fill=(255, 214, 140, 255))
    # shelf
    d.rectangle([1380, 250, 1940, 272], fill=(80, 52, 36, 255)); d.rectangle([1380, 250, 1940, 258], fill=(120, 82, 56, 255))
    bx = 1400
    for (w, h, c) in [(34, 120, (150, 70, 64)), (28, 100, (80, 100, 140)), (40, 130, (196, 164, 96)), (30, 110, (100, 130, 90))]:
        d.rectangle([bx, 250 - h, bx + w, 250], fill=c + (255,)); d.rectangle([bx + 4, 250 - h + 16, bx + w - 4, 250 - h + 24], fill=shade(c, 1.4) + (255,)); bx += w + 6
    for (jx, c) in [(1600, (120, 72, 40)), (1680, (214, 170, 90)), (1760, (70, 44, 30))]:
        d.rounded_rectangle([jx, 150, jx + 64, 250], radius=14, fill=(220, 228, 232, 200)); d.rounded_rectangle([jx + 6, 180, jx + 58, 246], radius=10, fill=c + (255,))
        d.rectangle([jx + 8, 136, jx + 56, 154], fill=(150, 110, 80, 255))
    d.polygon([(1850, 250), (1910, 250), (1900, 200), (1860, 200)], fill=(176, 100, 64, 255))
    for a in range(-70, 80, 20):
        r = math.radians(a - 90); d.ellipse([1880 + math.cos(r) * 60 - 22, 190 + math.sin(r) * 50 - 14, 1880 + math.cos(r) * 60 + 22, 190 + math.sin(r) * 50 + 14], fill=(84, 150, 70, 255))
    d.rounded_rectangle([1460, 330, 1880, 560], radius=16, fill=(110, 74, 50, 255)); d.rounded_rectangle([1478, 348, 1862, 542], radius=10, fill=(46, 52, 48, 255))
    # counter
    d.rectangle([0, TOP, W, TOP + 22], fill=(170, 118, 78, 255)); d.rectangle([0, TOP, W, TOP + 6], fill=(206, 152, 104, 255))
    body = gradient(W, H - TOP - 22, (120, 80, 54), (78, 50, 34)).convert('RGBA'); im.alpha_composite(body, (0, TOP + 22)); d = ImageDraw.Draw(im)
    for x in range(0, W, 110): d.line([(x, TOP + 22), (x, H)], fill=(66, 42, 28, 255), width=4)
    for _ in range(90):
        x = rnd.randint(0, W); y = rnd.randint(TOP + 30, H); d.line([(x, y), (x + rnd.randint(30, 90), y)], fill=(136, 92, 62, 140), width=2)
    return im

def props(im, rnd, candle=True, cookie=True, beans=True, pot=True):
    d = ImageDraw.Draw(im); t = TOP
    if candle:
        d.rounded_rectangle([1240, t - 110, 1310, t], radius=12, fill=(230, 236, 240, 170)); d.rectangle([1252, t - 80, 1298, t - 4], fill=(246, 236, 214, 255))
        d.line([(1275, t - 80), (1275, t - 92)], fill=(40, 30, 20, 255), width=4); d.ellipse([1266, t - 122, 1284, t - 90], fill=(255, 200, 90, 255)); d.ellipse([1270, t - 114, 1280, t - 98], fill=(255, 244, 200, 255))
    if cookie:
        d.polygon([(1380, t + 2), (1560, t + 2), (1520, t - 26), (1410, t - 26)], fill=(240, 232, 220, 255))
        d.ellipse([1410, t - 50, 1520, t - 8], fill=(196, 136, 70, 255)); d.ellipse([1420, t - 48, 1500, t - 20], fill=(220, 166, 96, 255))
        for (x, y) in [(1440, t - 36), (1470, t - 28), (1490, t - 40), (1455, t - 20)]: d.ellipse([x - 6, y - 5, x + 6, y + 5], fill=(70, 40, 26, 255))
    if beans:
        for _ in range(9):
            x = rnd.randint(380, 640); y = rnd.randint(t - 10, t + 6)
            d.ellipse([x - 14, y - 9, x + 14, y + 9], fill=(84, 52, 32, 255)); d.line([(x - 8, y), (x + 8, y)], fill=(44, 26, 16, 255), width=3)
    if pot:
        d.polygon([(200, t + 2), (300, t + 2), (288, t - 70), (212, t - 70)], fill=(196, 120, 84, 255)); d.rectangle([206, t - 78, 294, t - 64], fill=(214, 140, 100, 255))
        for a in range(-60, 70, 30):
            r = math.radians(a - 90); d.ellipse([250 + math.cos(r) * 42 - 24, t - 96 + math.sin(r) * 36 - 16, 250 + math.cos(r) * 42 + 24, t - 96 + math.sin(r) * 36 + 16], fill=(92, 160, 86, 255))

def board(im, text, sub='~ today ~', name_slot=False):
    d = ImageDraw.Draw(im)
    size = 44 if name_slot else 56
    while True:
        f = ImageFont.truetype(GF + 'ComicRelief-Bold.ttf', size)
        words = text.upper().split(); lines = []; cur = ''
        for w in words:
            t = (cur + ' ' + w).strip()
            if d.textlength(t, font=f) > 350 and cur: lines.append(cur); cur = w
            else: cur = t
        lines.append(cur)
        if (len(lines) <= 3 and max(d.textlength(l, font=f) for l in lines) <= 360) or size <= 34: break
        size -= 4
    lh = size + 6
    y = 440 - (len(lines) * lh) / 2 + lh / 2 - (14 if sub else 0)
    if name_slot: y = 366 + lh / 2  # text sits high; the bot writes the name below it
    for l in lines:
        d.text((1670, y), l, font=f, fill=(236, 232, 220, 255), anchor='mm', stroke_width=3, stroke_fill=(20, 26, 24, 140)); y += lh
    if sub:
        d.text((1670, y + 2), sub, font=ImageFont.truetype(GF + 'ComicRelief-Regular.ttf', 30), fill=(240, 200, 140, 255), anchor='mm', stroke_width=2, stroke_fill=(20, 26, 24, 140))

def rim_y(sp):
    """Top of the cup body (first row that's mostly filled), to start the steam there."""
    a = np.array(sp.split()[-1]) > 100
    widths = a.sum(axis=1); full = widths.max()
    rows = np.where(widths > full * 0.55)[0]
    return int(rows[0]) if len(rows) else 0

def place(im, sprite, x, h, steam_on=False):
    sp = sprite.crop(sprite.getbbox())
    r = h / sp.height; sp = sp.resize((int(sp.width * r), h), Image.LANCZOS)
    sh = Image.new('RGBA', im.size, (0, 0, 0, 0))
    ImageDraw.Draw(sh).ellipse([x - sp.width * 0.42, TOP - 18, x + sp.width * 0.42, TOP + 26], fill=(30, 18, 10, 150))
    im.alpha_composite(sh.filter(ImageFilter.GaussianBlur(10)))
    left, top = int(x - sp.width / 2), TOP + 12 - h
    im.alpha_composite(sp, (left, top))
    if steam_on: steam(im, x - sp.width * 0.08, top + rim_y(sp) - 10)

def steam(im, x, top_y):
    st = Image.new('RGBA', im.size, (0, 0, 0, 0)); d = ImageDraw.Draw(st)
    for i, dx in enumerate((-60, 0, 60)):
        for k in range(22):
            y = top_y - k * 7; xx = x + dx + 18 * math.sin(k / 4 + i * 1.7); a = int(170 * (1 - k / 22))
            d.ellipse([xx - 9, y - 9, xx + 9, y + 9], fill=(255, 250, 244, a))
    im.alpha_composite(st.filter(ImageFilter.GaussianBlur(5)))

def confetti(im, rnd, n=260):
    c = Image.new('RGBA', im.size, (0, 0, 0, 0)); d = ImageDraw.Draw(c)
    cols = [(240, 200, 90), (230, 120, 140), (140, 190, 220), (160, 210, 140), (250, 240, 220)]
    for _ in range(n):
        x = rnd.randint(0, W); y = rnd.randint(0, TOP - 20); s = rnd.randint(5, 10); a = rnd.random() * 3
        d.polygon([(x, y), (x + s * math.cos(a), y + s * math.sin(a)), (x + s * math.cos(a) + 4, y + s * math.sin(a) + 6), (x + 4, y + 6)], fill=rnd.choice(cols) + (255,))
    im.alpha_composite(c)

def bunting(im, y0=70):
    d = ImageDraw.Draw(im); cols = [(214, 120, 110), (230, 190, 100), (150, 180, 130), (240, 226, 200), (130, 170, 210)]
    pts = [(x, y0 + int(40 * math.sin((x - 300) / 460 * math.pi))) for x in range(300, 1400, 10)]
    d.line(pts, fill=(230, 220, 200, 255), width=4)
    for i, x in enumerate(range(320, 1380, 70)):
        y = y0 + int(40 * math.sin((x - 300) / 460 * math.pi))
        d.polygon([(x - 26, y), (x + 26, y), (x, y + 56)], fill=cols[i % 5] + (255,))

def ribbon(im):
    d = ImageDraw.Draw(im)
    d.rectangle([0, 300, W, 330], fill=(196, 52, 64, 255)); d.rectangle([0, 300, W, 308], fill=(226, 92, 100, 255))
    cx = 1000
    d.polygon([(cx, 315), (cx - 110, 250), (cx - 110, 380)], fill=(210, 64, 76, 255)); d.polygon([(cx, 315), (cx + 110, 250), (cx + 110, 380)], fill=(210, 64, 76, 255))
    d.ellipse([cx - 30, 288, cx + 30, 342], fill=(236, 100, 110, 255))

def light(im, glows):
    rgb = im.convert('RGB')
    for (x, y, r, c, s) in glows: rgb = add_glow(rgb, x, y, r, c, s)
    for x in range(40, W, 95): rgb = add_glow(rgb, x, 60 + int(28 * math.sin(x / 170)), 70, (255, 190, 110), 40)
    yy, xx = np.mgrid[0:H, 0:W]; v = 1 - 0.45 * (((xx - W / 2) / (W / 2)) ** 2 + ((yy - H / 2) / (H / 1.3)) ** 2)
    a = np.array(rgb, dtype=float) * v[..., None]
    return Image.fromarray(np.clip(a, 0, 255).astype('uint8'))

def pixel(img, px=2.5, colors=110, size=(1000, 400)):
    w, h = img.size; small = img.resize((int(w / (px * 2)), int(h / (px * 2))), Image.LANCZOS)
    q = small.quantize(colors=colors, method=Image.Quantize.MEDIANCUT, dither=Image.Dither.NONE).convert('RGB')
    return q.resize(size, Image.NEAREST)

def pumpkins(im):
    d = ImageDraw.Draw(im)
    for (x, r) in ((330, 70), (1420, 56)):
        y = TOP - r
        for dx in (-r * 0.55, r * 0.55, 0):
            d.ellipse([x + dx - r * 0.6, y - r * 0.8, x + dx + r * 0.6, y + r * 0.8], fill=(226, 120, 40, 255) if dx else (240, 140, 50, 255))
        d.rectangle([x - 8, y - r * 0.8 - 26, x + 8, y - r * 0.8 + 4], fill=(90, 110, 50, 255))
        for ex in (-r * 0.35, r * 0.35):
            d.polygon([(x + ex - 14, y - 6), (x + ex + 14, y - 6), (x + ex, y - 28)], fill=(255, 220, 110, 255))
        d.chord([x - r * 0.5, y - 10, x + r * 0.5, y + r * 0.5], 0, 180, fill=(255, 220, 110, 255))


def hearts(im, rnd):
    d = ImageDraw.Draw(im)
    for _ in range(14):
        x, y, r = rnd.randint(120, 1400), rnd.randint(60, 420), rnd.randint(16, 26)
        c = rnd.choice([(236, 110, 140, 230), (250, 170, 190, 230), (210, 70, 100, 230)])
        d.ellipse([x - r, y - r, x, y], fill=c); d.ellipse([x, y - r, x + r, y], fill=c)
        d.polygon([(x - r, y - r // 2), (x + r, y - r // 2), (x, y + r)], fill=c)


def banner(heroes, board_text, sub='~ today ~', sky='night', seed=7, extras=(), candle=True, cookie=True, beans=True, pot=True, name_slot=False, xmas=None):
    """heroes: list of (sprite, x, height, steam?). The room comes from scene.py (pixel art + light pass)."""
    from scene import Scene
    rnd = random.Random(seed)
    sc = Scene(sky, seed, 'banner', xmas)
    layer = Image.new('RGBA', (W, H), (0, 0, 0, 0))
    props(layer, rnd, candle=candle, cookie=cookie, beans=beans, pot=pot)
    if 'bunting' in extras: bunting(layer)
    if 'hearts' in extras: hearts(layer, rnd)
    if 'pumpkins' in extras: pumpkins(layer)
    if 'ribbon' in extras: ribbon(layer)
    for (sp, x, h, st) in heroes: place(layer, sp, x, h, st)
    if 'confetti' in extras: confetti(layer, rnd)
    sc.add_layer(layer)
    sc.glow_at(200, 60, 190, (255, 180, 110), 0.7)   # the warm lamp over the counter
    if 'pumpkins' in extras:
        sc.glow_at(66, 106, 30, (255, 170, 70), 0.7); sc.glow_at(284, 108, 26, (255, 170, 70), 0.7)
    if candle:
        sc.glow_at(255, 96, 40, (255, 170, 80), 0.8); sc.e.rectangle([254, 96, 256, 99], fill=(255, 190, 90))
    text = Image.new('RGBA', (W, H), (0, 0, 0, 0))
    board(text, board_text, None if name_slot else sub, name_slot)
    return sc.render(text)
