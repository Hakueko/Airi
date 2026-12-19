"""Airi's profile banners: top-view pixel-art flat-lays on a table, one per season/event, each with a little
polaroid of Airi in that outfit. Objects are drawn big with soft shading, then turned into pixel art with a
selective outline; the table gets the objects' soft shadows.
python3 flatlay.py [name ...] → /tmp/banners/airi_banner_<name>.png (1356×480) and a sheet"""
import math, os, random, sys
from PIL import Image, ImageDraw, ImageFilter, ImageChops

GW, GH = 340, 120      # pixel grid (17:6, a Discord banner)
W, H = 1808, 640       # drawing size (positions below are in these pixels)
UP = 4                 # final size: 1360×480
SCALE = 1.3            # objects a bit bigger than drawn
OUT = '/tmp/banners'
ICONS = os.path.join(os.path.dirname(__file__), '..', '..', 'bot', 'assets', 'airi')


def dk(c, k): return tuple(max(0, min(255, round(v * k))) for v in c[:3])
def mix(a, b, k): return tuple(round(a[i] + (b[i] - a[i]) * k) for i in range(3))


def shifted(m, dx, dy):
    out = Image.new('L', m.size, 0); out.paste(m, (dx, dy)); return out


class Obj:
    """A local drawing for one object (top view, light from the top left)."""
    def __init__(self, w, h):
        self.im = Image.new('RGBA', (w, h), (0, 0, 0, 0)); self.w, self.h = w, h

    def mask(self, fn):
        m = Image.new('L', (self.w, self.h), 0); fn(ImageDraw.Draw(m)); return m

    def fill(self, fn, c, rim=0.0, lit=0.0, s=None, glow=None):
        """fn draws the shape; rim darkens the bottom-right edge, lit brightens the top-left edge; glow = a soft spot."""
        m = self.mask(fn) if callable(fn) else fn
        s = s or max(6, int(min(self.w, self.h) * 0.06))
        col = Image.new('RGBA', (self.w, self.h), c + (255,))
        if rim:
            band = ImageChops.subtract(m, shifted(m, -s, -s))
            col.paste(dk(c, 1 - rim) + (255,), (0, 0), band)
        if lit:
            band = ImageChops.subtract(m, shifted(m, s, s))
            col.paste(mix(c, (255, 255, 255), lit) + (255,), (0, 0), band)
        if glow:
            gc, box = glow
            g = Image.new('L', (self.w, self.h), 0); ImageDraw.Draw(g).ellipse(box, fill=255); g = g.filter(ImageFilter.GaussianBlur(max(4, (box[2] - box[0]) // 5)))
            col = Image.composite(Image.new('RGBA', (self.w, self.h), gc + (255,)), col, g)
        col.putalpha(m)
        self.im.alpha_composite(col)
        return m

    def raw(self, fn):
        fn(ImageDraw.Draw(self.im))


# ---------------- objects ----------------
def cup(r=150, liquid=(150, 92, 56), art='heart', cupc=(246, 240, 230), saucer=True, extra=None):
    S = int(r * 2.9); o = Obj(S, S); c = S // 2
    if saucer: o.fill(lambda d: d.ellipse([c - r * 1.38, c - r * 1.38, c + r * 1.38, c + r * 1.38], fill=255), dk(cupc, 0.97), rim=0.14, lit=0.3)
    if saucer: o.fill(lambda d: d.ellipse([c - r * 1.08, c - r * 1.08, c + r * 1.08, c + r * 1.08], fill=255), dk(cupc, 0.9), rim=0.0)
    o.fill(lambda d: d.rounded_rectangle([c + r * 0.8, c - r * 0.28, c + r * 1.42, c + r * 0.28], r * 0.26, fill=255), cupc, rim=0.18, lit=0.2)  # handle
    o.fill(lambda d: d.ellipse([c - r, c - r, c + r, c + r], fill=255), cupc, rim=0.16, lit=0.35)
    o.fill(lambda d: d.ellipse([c - r * 0.8, c - r * 0.8, c + r * 0.8, c + r * 0.8], fill=255), liquid, rim=-0.12, lit=0.0, s=int(r * 0.12),
           glow=(mix(liquid, (255, 230, 190), 0.35), [c - r * 0.5, c - r * 0.55, c + r * 0.15, c + r * 0.05]))
    cream = mix(liquid, (255, 246, 230), 0.82)
    if art == 'heart':
        o.raw(lambda d: (d.ellipse([c - r * 0.42, c - r * 0.36, c + r * 0.02, c + r * 0.08], fill=cream + (255,)), d.ellipse([c - r * 0.02, c - r * 0.36, c + r * 0.42, c + r * 0.08], fill=cream + (255,)),
                         d.polygon([(c - r * 0.4, c - r * 0.06), (c + r * 0.4, c - r * 0.06), (c, c + r * 0.42)], fill=cream + (255,))))
    elif art == 'leaf':
        o.raw(lambda d: (d.ellipse([c - r * 0.22, c - r * 0.5, c + r * 0.22, c + r * 0.5], fill=cream + (255,)),
                         [d.line([(c, c - r * 0.42 + k * r * 0.16), (c + r * (0.2 if k % 2 else -0.2), c - r * 0.5 + k * r * 0.16)], fill=liquid + (255,), width=max(3, int(r * 0.05))) for k in range(6)],
                         d.line([(c, c - r * 0.5), (c, c + r * 0.56)], fill=liquid + (255,), width=max(3, int(r * 0.05)))))
    elif art == 'tulip':
        for k, y in enumerate((0.3, 0.02, -0.26)):
            o.raw(lambda d, y=y, k=k: d.ellipse([c - r * (0.36 - k * 0.07), c + r * (y - 0.18), c + r * (0.36 - k * 0.07), c + r * (y + 0.16)], fill=cream + (255,)))
    elif art == 'marsh':
        rr = random.Random(3)
        for k in range(7):
            x, y = c + rr.uniform(-0.45, 0.45) * r, c + rr.uniform(-0.45, 0.45) * r; s2 = r * 0.17
            o.fill(lambda d, x=x, y=y, s2=s2: d.rounded_rectangle([x - s2, y - s2, x + s2, y + s2], s2 * 0.4, fill=255), (252, 244, 238) if k % 2 else (250, 206, 214), rim=0.12, lit=0.3, s=4)
    elif art == 'foam':
        o.raw(lambda d: d.ellipse([c - r * 0.6, c - r * 0.6, c + r * 0.6, c + r * 0.6], fill=cream + (255,)))
        o.raw(lambda d: [d.ellipse([c + dx * r - 8, c + dy * r - 8, c + dx * r + 8, c + dy * r + 8], fill=(150, 90, 50, 255)) for dx, dy in [(-0.2, -0.1), (0.15, 0.2), (0.05, -0.3), (0.3, -0.05)]])
    if extra: extra(o, c, r)
    return o.im


def cookie(r=80, base=(222, 176, 112), chips=(92, 54, 36), seed=1, icing=None):
    S = int(r * 2.3); o = Obj(S, S); c = S // 2; rr = random.Random(seed)
    pts = [(c + math.cos(a) * r * (0.93 + rr.uniform(0, 0.07)), c + math.sin(a) * r * (0.93 + rr.uniform(0, 0.07))) for a in [k * math.pi / 10 for k in range(20)]]
    o.fill(lambda d: d.polygon(pts, fill=255), base, rim=0.2, lit=0.18, glow=(mix(base, (255, 255, 255), 0.18), [c - r * 0.6, c - r * 0.6, c, c]))
    if icing:
        o.fill(lambda d: d.ellipse([c - r * 0.7, c - r * 0.7, c + r * 0.7, c + r * 0.7], fill=255), icing, rim=0.1, lit=0.3)
    for _ in range(0 if icing else 7):
        x, y = c + rr.uniform(-0.6, 0.6) * r, c + rr.uniform(-0.6, 0.6) * r; s2 = r * rr.uniform(0.12, 0.19)
        o.fill(lambda d, x=x, y=y, s2=s2: d.ellipse([x - s2, y - s2 * 0.8, x + s2, y + s2 * 0.8], fill=255), chips, rim=0.3, lit=0.25, s=4)
    return o.im


def beans(n=12, seed=2, size=26):
    o = Obj(size * 12, size * 12); rr = random.Random(seed); c = size * 6
    for _ in range(n):
        x, y = c + rr.uniform(-4.5, 4.5) * size, c + rr.uniform(-4.5, 4.5) * size; a = rr.uniform(0, math.pi)
        b = Obj(size * 2, size * 2)
        b.fill(lambda d: d.ellipse([size * 0.3, size * 0.55, size * 1.7, size * 1.45], fill=255), (110, 64, 40), rim=0.3, lit=0.25, s=4)
        b.raw(lambda d: d.arc([size * 0.5, size * 0.75, size * 1.5, size * 1.3], 190, 350, fill=(70, 38, 24, 255), width=4))
        bi = b.im.rotate(math.degrees(a), expand=False, resample=Image.BICUBIC)
        o.im.alpha_composite(bi, (int(x - size), int(y - size)))
    return o.im


def cinnamon_roll(r=90):
    S = int(r * 2.3); o = Obj(S, S); c = S // 2
    o.fill(lambda d: d.ellipse([c - r, c - r, c + r, c + r], fill=255), (214, 150, 90), rim=0.22, lit=0.2)
    pts = [(c + math.cos(t) * r * t / 14, c + math.sin(t) * r * t / 14) for t in [k * 0.12 for k in range(1, 112)]]
    o.raw(lambda d: d.line(pts, fill=(150, 88, 50, 255), width=int(r * 0.12)))
    o.raw(lambda d: [d.line([(c - r * 0.6 + k * r * 0.3, c - r * 0.6), (c - r * 0.3 + k * r * 0.3, c + r * 0.6)], fill=(250, 244, 236, 210), width=int(r * 0.07)) for k in range(4)])
    return o.im


def croissant(L=220):
    o = Obj(int(L * 1.2), int(L * 0.8)); cx, cy = o.w // 2, int(o.h * 0.35)
    for k in range(-3, 4):
        a = math.pi / 2 + k * 0.32; rr = L * 0.42; w = L * (0.2 - abs(k) * 0.03)
        x, y = cx + math.cos(a) * rr, cy + math.sin(a) * rr * 0.75
        o.fill(lambda d, x=x, y=y, w=w: d.ellipse([x - w, y - w * 0.8, x + w, y + w * 0.8], fill=255), mix((214, 144, 70), (240, 190, 110), 0.3 if k % 2 else 0), rim=0.25, lit=0.25, s=6)
    return o.im


def leaf(L=150, c=(206, 96, 44), seed=0):
    o = Obj(int(L * 1.3), int(L * 1.3)); cx, cy = o.w // 2, o.h // 2
    pts = []
    for k in range(360):  # a maple leaf: five pointed lobes (the top three bigger) with little teeth
        a = math.radians(k - 90)
        rel = (a + math.pi / 2) % (2 * math.pi)  # 0 at the top
        lobe = abs(math.cos(rel * 2.5)) ** 2.2
        size = 1.0 if (rel < 1.6 or rel > 4.7) else 0.78
        if 2.6 < rel < 3.7: size = 0.35  # the gap at the stem
        teeth = 0.06 * (1 if (k // 9) % 2 else 0)
        rr = L * 0.56 * size * (0.42 + 0.58 * lobe + teeth)
        pts.append((cx + math.cos(a) * rr, cy + math.sin(a) * rr))
    o.fill(lambda d: d.polygon(pts, fill=255), c, rim=0.2, lit=0.2)
    o.raw(lambda d: [d.line([(cx, cy), (cx + math.cos(-math.pi / 2 + k * 2 * math.pi / 5) * L * 0.5, cy + math.sin(-math.pi / 2 + k * 2 * math.pi / 5) * L * 0.5)], fill=dk(c, 0.72) + (255,), width=5) for k in range(5)])
    o.raw(lambda d: d.line([(cx, cy), (cx, cy + L * 0.6)], fill=dk(c, 0.6) + (255,), width=7))
    return o.im


def pumpkin(r=120, c=(224, 120, 46)):
    S = int(r * 2.4); o = Obj(S, S); m = S // 2
    for k in range(8):
        a = k * math.pi / 4; x, y = m + math.cos(a) * r * 0.45, m + math.sin(a) * r * 0.45
        o.fill(lambda d, x=x, y=y: d.ellipse([x - r * 0.62, y - r * 0.62, x + r * 0.62, y + r * 0.62], fill=255), c if k % 2 else dk(c, 0.92), rim=0.2, lit=0.25)
    o.fill(lambda d: d.ellipse([m - r * 0.5, m - r * 0.5, m + r * 0.5, m + r * 0.5], fill=255), mix(c, (255, 200, 120), 0.2), rim=0.15, lit=0.2)
    o.fill(lambda d: d.polygon([(m - r * 0.12, m - r * 0.1), (m + r * 0.12, m - r * 0.12), (m + r * 0.36, m - r * 0.36), (m + r * 0.22, m - r * 0.42)], fill=255), (90, 110, 60), rim=0.25, lit=0.2, s=5)
    return o.im


def acorn(L=60):
    o = Obj(int(L * 2), int(L * 2)); c = o.w // 2
    o.fill(lambda d: d.ellipse([c - L * 0.5, c - L * 0.42, c + L * 0.5, c + L * 0.58], fill=255), (186, 128, 70), rim=0.22, lit=0.25)
    o.fill(lambda d: d.ellipse([c - L * 0.56, c - L * 0.62, c + L * 0.56, c + L * 0.1], fill=255), (120, 80, 50), rim=0.2, lit=0.15)
    o.raw(lambda d: [d.point((c + dx, c + dy), fill=(90, 58, 36, 255)) for dx in range(-int(L * 0.45), int(L * 0.45), 8) for dy in range(-int(L * 0.5), 0, 8)])
    o.fill(lambda d: d.rectangle([c - 5, c - L * 0.82, c + 5, c - L * 0.58], fill=255), (100, 66, 40))
    return o.im


def candle(r=60, c=(246, 236, 214), lit_=True):
    S = int(r * 3.4); o = Obj(S, S); m = S // 2
    if lit_:
        g = Image.new('L', (S, S), 0); ImageDraw.Draw(g).ellipse([m - r * 1.6, m - r * 1.6, m + r * 1.6, m + r * 1.6], fill=150); g = g.filter(ImageFilter.GaussianBlur(r * 0.5))
        glow = Image.new('RGBA', (S, S), (255, 210, 120, 0)); glow.putalpha(g); o.im.alpha_composite(glow)
    o.fill(lambda d: d.ellipse([m - r, m - r, m + r, m + r], fill=255), c, rim=0.16, lit=0.25)
    o.fill(lambda d: d.ellipse([m - r * 0.7, m - r * 0.7, m + r * 0.7, m + r * 0.7], fill=255), dk(c, 0.93), rim=-0.05)
    if lit_:
        o.fill(lambda d: d.ellipse([m - r * 0.22, m - r * 0.34, m + r * 0.22, m + r * 0.22], fill=255), (255, 190, 80))
        o.raw(lambda d: d.ellipse([m - r * 0.1, m - r * 0.2, m + r * 0.1, m + r * 0.08], fill=(255, 248, 210, 255)))
    return o.im


def ornament(r=55, c=(206, 50, 60)):
    S = int(r * 2.6); o = Obj(S, S); m = S // 2
    o.fill(lambda d: d.ellipse([m - r, m - r, m + r, m + r], fill=255), c, rim=0.3, lit=0.0, glow=(mix(c, (255, 255, 255), 0.5), [m - r * 0.6, m - r * 0.6, m - r * 0.05, m - r * 0.05]))
    o.fill(lambda d: d.rectangle([m - r * 0.25, m - r * 1.25, m + r * 0.25, m - r * 0.85], fill=255), (220, 190, 100), rim=0.2, lit=0.3, s=4)
    o.raw(lambda d: d.arc([m - r * 0.95, m - r * 0.3, m + r * 0.95, m + r * 0.3], 0, 180, fill=(250, 230, 160, 255), width=6))
    return o.im


def candy_cane(L=200):
    o = Obj(int(L * 0.8), int(L * 1.2)); x = o.w * 0.35
    path = [(x, o.h - 20)] + [(x, o.h * 0.35)] + [(x + math.cos(math.pi - t) * L * 0.18 + L * 0.18, o.h * 0.35 - math.sin(t) * L * 0.18) for t in [k * 0.15 for k in range(22)]]
    m = o.mask(lambda d: d.line(path, fill=255, width=int(L * 0.11), joint='curve'))
    o.fill(m, (250, 246, 240), rim=0.15, lit=0.2, s=5)
    stripes = o.mask(lambda d: [d.line([(0, y), (o.w, y - 60)], fill=255, width=14) for y in range(0, o.h + 80, 36)])
    o.fill(ImageChops.multiply(m, stripes), (214, 52, 60))
    return o.im


def gingerbread(L=150):
    o = Obj(int(L * 1.2), int(L * 1.3)); c = o.w // 2; t = int(L * 0.1)
    def body(d):
        d.ellipse([c - L * 0.22, t, c + L * 0.22, t + L * 0.44], fill=255)
        d.rounded_rectangle([c - L * 0.26, t + L * 0.36, c + L * 0.26, t + L * 0.86], L * 0.12, fill=255)
        d.line([(c - L * 0.2, t + L * 0.48), (c - L * 0.5, t + L * 0.62)], fill=255, width=int(L * 0.17))
        d.line([(c + L * 0.2, t + L * 0.48), (c + L * 0.5, t + L * 0.62)], fill=255, width=int(L * 0.17))
        d.line([(c - L * 0.14, t + L * 0.8), (c - L * 0.3, t + L * 1.1)], fill=255, width=int(L * 0.18))
        d.line([(c + L * 0.14, t + L * 0.8), (c + L * 0.3, t + L * 1.1)], fill=255, width=int(L * 0.18))
    o.fill(body, (184, 112, 60), rim=0.22, lit=0.2)
    o.raw(lambda d: (d.ellipse([c - 16, t + L * 0.16, c - 4, t + L * 0.28], fill=(70, 40, 30, 255)), d.ellipse([c + 4, t + L * 0.16, c + 16, t + L * 0.28], fill=(70, 40, 30, 255)),
                     d.arc([c - 18, t + L * 0.22, c + 18, t + L * 0.36], 20, 160, fill=(250, 246, 240, 255), width=5),
                     [d.ellipse([c - 8, t + L * y - 8, c + 8, t + L * y + 8], fill=(220, 60, 70, 255)) for y in (0.52, 0.66)],
                     [d.line([(c + sx * L * 0.36, t + L * 0.5), (c + sx * L * 0.36, t + L * 0.64)], fill=(250, 246, 240, 255), width=5) for sx in (-1, 1)]))
    return o.im


def gift(s=170, c=(70, 130, 90), ribbon=(214, 52, 60)):
    o = Obj(int(s * 1.3), int(s * 1.3)); m = o.w // 2
    o.fill(lambda d: d.rounded_rectangle([m - s / 2, m - s / 2, m + s / 2, m + s / 2], 10, fill=255), c, rim=0.22, lit=0.18)
    o.fill(lambda d: (d.rectangle([m - s * 0.08, m - s / 2, m + s * 0.08, m + s / 2], fill=255), d.rectangle([m - s / 2, m - s * 0.08, m + s / 2, m + s * 0.08], fill=255)), ribbon, rim=0.15, lit=0.2, s=4)
    o.fill(lambda d: (d.ellipse([m - s * 0.34, m - s * 0.2, m, m + s * 0.06], fill=255), d.ellipse([m, m - s * 0.2, m + s * 0.34, m + s * 0.06], fill=255)), dk(ribbon, 1.05), rim=0.25, lit=0.2, s=5)
    return o.im


def sprig(L=260, c=(60, 110, 76), seed=4, berries=None):
    o = Obj(int(L * 1.1), int(L * 0.7)); rr = random.Random(seed); y0 = o.h // 2
    o.raw(lambda d: d.line([(10, y0), (L, y0 - 20)], fill=(100, 70, 46, 255), width=8))
    for k in range(int(L / 9)):
        x = 20 + k * 9; y = y0 - (x / L) * 20
        for sgn in (-1, 1):
            a = sgn * rr.uniform(0.5, 1.1); ln = rr.uniform(L * 0.12, L * 0.2) * (1 - x / L * 0.4)
            o.raw(lambda d, x=x, y=y, a=a, ln=ln: d.line([(x, y), (x + math.cos(a) * ln * 0.5, y + math.sin(a) * ln)], fill=(mix(c, (150, 200, 150), rr.uniform(0, 0.35))) + (255,), width=6))
    if berries:
        for k in range(5):
            x, y = L * rr.uniform(0.3, 0.9), y0 + rr.uniform(-30, 30)
            o.fill(lambda d, x=x, y=y: d.ellipse([x - 16, y - 16, x + 16, y + 16], fill=255), berries, rim=0.3, lit=0.0, glow=(mix(berries, (255, 255, 255), 0.5), [x - 10, y - 10, x, y]))
    return o.im


def heart_shape(d, cx, cy, s):
    d.ellipse([cx - s, cy - s * 0.75, cx + s * 0.06, cy + s * 0.3], fill=255); d.ellipse([cx - s * 0.06, cy - s * 0.75, cx + s, cy + s * 0.3], fill=255)
    d.polygon([(cx - s * 0.96, cy - s * 0.1), (cx + s * 0.96, cy - s * 0.1), (cx, cy + s * 1.05)], fill=255)


def heart_cookie(s=70, icing=(240, 120, 150)):
    o = Obj(int(s * 2.4), int(s * 2.4)); c = o.w // 2
    o.fill(lambda d: heart_shape(d, c, c - s * 0.1, s), (224, 178, 116), rim=0.22, lit=0.2)
    o.fill(lambda d: heart_shape(d, c, c - s * 0.1, s * 0.78), icing, rim=0.1, lit=0.3)
    o.raw(lambda d: [d.ellipse([c + dx * s - 4, c + dy * s - 4, c + dx * s + 4, c + dy * s + 4], fill=(255, 255, 255, 255)) for dx, dy in [(-0.3, -0.3), (0.2, -0.2), (0, 0.2), (0.35, 0.05), (-0.15, 0)]])
    return o.im


def rose(r=70, c=(206, 50, 80)):
    S = int(r * 2.6); o = Obj(S, S); m = S // 2
    for k in range(5):
        a = k * 1.256; x, y = m + math.cos(a) * r * 0.55, m + math.sin(a) * r * 0.55
        o.fill(lambda d, x=x, y=y: d.ellipse([x - r * 0.62, y - r * 0.62, x + r * 0.62, y + r * 0.62], fill=255), dk(c, 0.9), rim=0.25, lit=0.15)
    for k in range(4):
        rr = r * (0.7 - k * 0.15)
        o.fill(lambda d, rr=rr: d.ellipse([m - rr, m - rr, m + rr, m + rr], fill=255), mix(c, (255, 160, 180), k * 0.1), rim=0.3, lit=0.0, s=6)
    o.raw(lambda d: d.arc([m - r * 0.3, m - r * 0.3, m + r * 0.3, m + r * 0.3], 30, 300, fill=dk(c, 0.6) + (255,), width=5))
    for a in (2.4, 4.0):
        x, y = m + math.cos(a) * r * 1.05, m + math.sin(a) * r * 1.05
        o.fill(lambda d, x=x, y=y: d.ellipse([x - r * 0.3, y - r * 0.16, x + r * 0.3, y + r * 0.16], fill=255), (80, 130, 70), rim=0.25, lit=0.2, s=4)
    return o.im


def chocolates(n=3, m=2, s=46):
    o = Obj(int(s * (n * 2.2 + 1)), int(s * (m * 2.2 + 1)))
    o.fill(lambda d: d.rounded_rectangle([8, 8, o.w - 8, o.h - 8], 18, fill=255), (196, 60, 80), rim=0.25, lit=0.2)
    o.fill(lambda d: d.rounded_rectangle([24, 24, o.w - 24, o.h - 24], 12, fill=255), (120, 40, 50))
    cols = [(92, 52, 36), (210, 170, 130), (130, 70, 46), (250, 236, 216)]
    for i in range(n):
        for j in range(m):
            x, y = s * (1.1 + i * 2.2) + 8, s * (1.1 + j * 2.2) + 8
            o.fill(lambda d, x=x, y=y: d.ellipse([x - s * 0.8, y - s * 0.8, x + s * 0.8, y + s * 0.8], fill=255), cols[(i + j * n) % 4], rim=0.28, lit=0.25, s=5)
    return o.im


def envelope(w=220, h=150, c=(246, 236, 220), seal=(214, 60, 90)):
    o = Obj(w + 20, h + 20)
    o.fill(lambda d: d.rectangle([10, 10, w + 10, h + 10], fill=255), c, rim=0.12, lit=0.25)
    o.raw(lambda d: (d.line([(10, 10), (w / 2 + 10, h * 0.6 + 10), (w + 10, 10)], fill=dk(c, 0.82) + (255,), width=5)))
    o.fill(lambda d: heart_shape(d, w / 2 + 10, h * 0.55, 24), seal, rim=0.25, lit=0.2, s=4)
    return o.im


def macaron(r=46, c=(246, 176, 196)):
    S = int(r * 2.5); o = Obj(S, S); m = S // 2
    o.fill(lambda d: d.ellipse([m - r * 1.06, m - r * 1.06, m + r * 1.06, m + r * 1.06], fill=255), mix(c, (255, 250, 240), 0.5), rim=0.2)
    o.fill(lambda d: d.ellipse([m - r, m - r, m + r, m + r], fill=255), c, rim=0.18, lit=0.0, glow=(mix(c, (255, 255, 255), 0.4), [m - r * 0.6, m - r * 0.6, m, m]))
    return o.im


def flower(r=50, petal=(255, 255, 255), center=(250, 200, 70), n=8):
    S = int(r * 2.6); o = Obj(S, S); m = S // 2
    for k in range(n):
        a = k * 2 * math.pi / n; x, y = m + math.cos(a) * r * 0.62, m + math.sin(a) * r * 0.62
        o.fill(lambda d, x=x, y=y, a=a: d.ellipse([x - r * 0.42, y - r * 0.42, x + r * 0.42, y + r * 0.42], fill=255), petal, rim=0.15, lit=0.2, s=4)
    o.fill(lambda d: d.ellipse([m - r * 0.34, m - r * 0.34, m + r * 0.34, m + r * 0.34], fill=255), center, rim=0.25, lit=0.3, s=4)
    return o.im


def petals(n=14, seed=5, c=(250, 196, 210), spread=300):
    o = Obj(spread * 2, spread * 2); rr = random.Random(seed)
    for _ in range(n):
        x, y = spread + rr.uniform(-1, 1) * spread * 0.9, spread + rr.uniform(-1, 1) * spread * 0.9; s = rr.uniform(14, 22)
        o.fill(lambda d, x=x, y=y, s=s: d.ellipse([x - s, y - s * 0.65, x + s, y + s * 0.65], fill=255), mix(c, (255, 255, 255), rr.uniform(0, 0.3)), rim=0.18, lit=0.0, s=3)
    return o.im


def strawberry(L=70):
    o = Obj(int(L * 2), int(L * 2)); c = o.w // 2
    o.fill(lambda d: d.polygon([(c - L * 0.6, c - L * 0.3), (c + L * 0.6, c - L * 0.3), (c + L * 0.4, c + L * 0.4), (c, c + L * 0.8), (c - L * 0.4, c + L * 0.4)], fill=255), (220, 50, 60), rim=0.25, lit=0.2)
    o.raw(lambda d: [d.ellipse([c + dx * L - 3, c + dy * L - 3, c + dx * L + 3, c + dy * L + 3], fill=(250, 230, 140, 255)) for dx, dy in [(-0.3, 0), (0, 0.1), (0.3, 0), (-0.15, 0.35), (0.15, 0.35), (0, 0.6), (-0.4, -0.15), (0.4, -0.15)]])
    o.fill(lambda d: [d.ellipse([c + math.cos(a) * L * 0.28 - L * 0.2, c - L * 0.35 + math.sin(a) * L * 0.12 - L * 0.1, c + math.cos(a) * L * 0.28 + L * 0.2, c - L * 0.35 + math.sin(a) * L * 0.12 + L * 0.1], fill=255) for a in (0, 1.6, 3.14, 4.7)], (80, 140, 70), rim=0.2, lit=0.2, s=4)
    return o.im


def lemonade(r=110):
    S = int(r * 2.6); o = Obj(S, S); m = S // 2
    o.fill(lambda d: d.ellipse([m - r, m - r, m + r, m + r], fill=255), (226, 240, 244), rim=0.12, lit=0.4)
    o.fill(lambda d: d.ellipse([m - r * 0.86, m - r * 0.86, m + r * 0.86, m + r * 0.86], fill=255), (250, 232, 140), rim=-0.05, glow=((255, 248, 200), [m - r * 0.6, m - r * 0.6, m, m]))
    for dx, dy in [(-0.35, 0.25), (0.3, 0.35), (0.05, -0.4)]:
        o.fill(lambda d, dx=dx, dy=dy: d.rounded_rectangle([m + dx * r - r * 0.2, m + dy * r - r * 0.2, m + dx * r + r * 0.2, m + dy * r + r * 0.2], 8, fill=255), (236, 248, 250), rim=0.15, lit=0.3, s=4)
    o.raw(lambda d: (d.pieslice([m - r * 0.1, m - r * 0.7, m + r * 0.7, m + r * 0.1], 180, 360, fill=(250, 220, 70, 255)), d.pieslice([m - r * 0.02, m - r * 0.62, m + r * 0.62, m + r * 0.02], 180, 360, fill=(255, 244, 170, 255))))
    o.raw(lambda d: d.line([(m - r * 0.2, m + r * 0.1), (m - r * 1.1, m + r * 0.9)], fill=(240, 120, 130, 255), width=int(r * 0.12)))
    return o.im


def lemon_half(r=60):
    S = int(r * 2.4); o = Obj(S, S); m = S // 2
    o.fill(lambda d: d.ellipse([m - r, m - r, m + r, m + r], fill=255), (246, 206, 60), rim=0.2, lit=0.2)
    o.fill(lambda d: d.ellipse([m - r * 0.84, m - r * 0.84, m + r * 0.84, m + r * 0.84], fill=255), (255, 246, 196))
    o.fill(lambda d: d.ellipse([m - r * 0.74, m - r * 0.74, m + r * 0.74, m + r * 0.74], fill=255), (250, 226, 110), glow=((255, 248, 200), [m - r * 0.5, m - r * 0.5, m, m]))
    o.raw(lambda d: [d.line([(m, m), (m + math.cos(a) * r * 0.74, m + math.sin(a) * r * 0.74)], fill=(255, 246, 196, 255), width=5) for a in [k * math.pi / 4 for k in range(8)]])
    return o.im


def watermelon(r=120):
    o = Obj(int(r * 2.4), int(r * 1.5)); m = o.w // 2; top = int(r * 0.2)
    o.fill(lambda d: d.pieslice([m - r, top - r, m + r, top + r], 0, 180, fill=255), (70, 140, 70), rim=0.25, lit=0.15)
    o.fill(lambda d: d.pieslice([m - r * 0.9, top - r * 0.9, m + r * 0.9, top + r * 0.9], 0, 180, fill=255), (240, 246, 220))
    o.fill(lambda d: d.pieslice([m - r * 0.82, top - r * 0.82, m + r * 0.82, top + r * 0.82], 0, 180, fill=255), (234, 84, 96), glow=((246, 140, 150), [m - r * 0.5, top, m, top + r * 0.3]))
    o.raw(lambda d: [d.ellipse([m + dx * r - 6, top + dy * r - 9, m + dx * r + 6, top + dy * r + 9], fill=(50, 36, 34, 255)) for dx, dy in [(-0.4, 0.3), (0, 0.45), (0.4, 0.3), (-0.2, 0.6), (0.2, 0.6)]])
    return o.im


def shell(r=50, c=(250, 214, 200)):
    o = Obj(int(r * 2.4), int(r * 2.4)); m = o.w // 2
    o.fill(lambda d: d.pieslice([m - r, m - r * 0.9, m + r, m + r * 1.1], 200, 340, fill=255), c, rim=0.2, lit=0.2)
    o.fill(lambda d: d.pieslice([m - r, m - r * 0.9, m + r, m + r * 1.1], 180, 360, fill=255), c, rim=0.2, lit=0.2)
    o.raw(lambda d: [d.line([(m, m + r * 0.2), (m + math.cos(a) * r * 0.95, m + r * 0.1 + math.sin(a) * r * 0.95)], fill=dk(c, 0.82) + (255,), width=5) for a in [math.pi + k * math.pi / 7 for k in range(1, 7)]])
    o.fill(lambda d: d.rectangle([m - r * 0.25, m + r * 0.1, m + r * 0.25, m + r * 0.35], fill=255), dk(c, 0.92), rim=0.2, s=3)
    return o.im


def starfish(r=60, c=(240, 150, 90)):
    o = Obj(int(r * 2.4), int(r * 2.4)); m = o.w // 2
    pts = [(m + math.cos(-math.pi / 2 + k * math.pi / 5) * r * (1 if k % 2 == 0 else 0.42), m + math.sin(-math.pi / 2 + k * math.pi / 5) * r * (1 if k % 2 == 0 else 0.42)) for k in range(10)]
    o.fill(lambda d: d.polygon(pts, fill=255), c, rim=0.22, lit=0.25)
    o.raw(lambda d: [d.ellipse([m + math.cos(-math.pi / 2 + k * 2 * math.pi / 5) * r * t - 3, m + math.sin(-math.pi / 2 + k * 2 * math.pi / 5) * r * t - 3, m + math.cos(-math.pi / 2 + k * 2 * math.pi / 5) * r * t + 3, m + math.sin(-math.pi / 2 + k * 2 * math.pi / 5) * r * t + 3], fill=(255, 220, 190, 255)) for k in range(5) for t in (0.3, 0.55, 0.78)])
    return o.im


def ghost(s=70):
    o = Obj(int(s * 2.2), int(s * 2.4)); c = o.w // 2
    o.fill(lambda d: (d.ellipse([c - s * 0.8, 20, c + s * 0.8, 20 + s * 1.6], fill=255), d.rectangle([c - s * 0.8, 20 + s * 0.8, c + s * 0.8, 20 + s * 1.7], fill=255),
                      [d.ellipse([c - s * 0.8 + k * s * 0.4, 20 + s * 1.5, c - s * 0.4 + k * s * 0.4, 20 + s * 1.9], fill=255) for k in range(4)]), (250, 248, 244), rim=0.14, lit=0.2)
    o.raw(lambda d: (d.ellipse([c - s * 0.36, 20 + s * 0.62, c - s * 0.12, 20 + s * 0.92], fill=(50, 40, 50, 255)), d.ellipse([c + s * 0.12, 20 + s * 0.62, c + s * 0.36, 20 + s * 0.92], fill=(50, 40, 50, 255)),
                     d.ellipse([c - s * 0.12, 20 + s * 1.0, c + s * 0.12, 20 + s * 1.24], fill=(50, 40, 50, 255))))
    return o.im


def wrapped_candy(L=70, c=(240, 140, 60)):
    o = Obj(int(L * 2.6), int(L * 1.4)); m = (o.w // 2, o.h // 2)
    o.fill(lambda d: (d.polygon([(m[0] - L * 0.5, m[1]), (m[0] - L * 1.2, m[1] - L * 0.45), (m[0] - L * 1.2, m[1] + L * 0.45)], fill=255),
                      d.polygon([(m[0] + L * 0.5, m[1]), (m[0] + L * 1.2, m[1] - L * 0.45), (m[0] + L * 1.2, m[1] + L * 0.45)], fill=255)), mix(c, (255, 255, 255), 0.25), rim=0.2, lit=0.2, s=4)
    o.fill(lambda d: d.ellipse([m[0] - L * 0.6, m[1] - L * 0.45, m[0] + L * 0.6, m[1] + L * 0.45], fill=255), c, rim=0.25, lit=0.3)
    o.raw(lambda d: [d.line([(m[0] - L * 0.4 + k * L * 0.27, m[1] - L * 0.4), (m[0] - L * 0.2 + k * L * 0.27, m[1] + L * 0.4)], fill=(255, 255, 255, 150), width=6) for k in range(4)])
    return o.im


def bat_cookie(s=80):
    o = Obj(int(s * 2.6), int(s * 1.6)); c = (o.w // 2, o.h // 2)
    def bat(d):
        d.ellipse([c[0] - s * 0.3, c[1] - s * 0.3, c[0] + s * 0.3, c[1] + s * 0.4], fill=255)
        for sx in (-1, 1):
            d.polygon([(c[0], c[1] - s * 0.1), (c[0] + sx * s * 1.2, c[1] - s * 0.5), (c[0] + sx * s * 1.05, c[1] + s * 0.05), (c[0] + sx * s * 0.8, c[1] - s * 0.05), (c[0] + sx * s * 0.6, c[1] + s * 0.25), (c[0] + sx * s * 0.35, c[1] + s * 0.05)], fill=255)
            d.polygon([(c[0] + sx * s * 0.12, c[1] - s * 0.25), (c[0] + sx * s * 0.3, c[1] - s * 0.55), (c[0] + sx * s * 0.3, c[1] - s * 0.15)], fill=255)
    o.fill(bat, (60, 44, 56), rim=0.2, lit=0.25)
    o.raw(lambda d: (d.ellipse([c[0] - 14, c[1] - 6, c[0] - 4, c[1] + 4], fill=(250, 200, 90, 255)), d.ellipse([c[0] + 4, c[1] - 6, c[0] + 14, c[1] + 4], fill=(250, 200, 90, 255))))
    return o.im


def web_doily(r=200):
    o = Obj(int(r * 2.2), int(r * 2.2)); m = o.w // 2
    col = (235, 230, 240, 170)
    o.raw(lambda d: [d.line([(m, m), (m + math.cos(a) * r, m + math.sin(a) * r)], fill=col, width=5) for a in [k * math.pi / 4 for k in range(8)]])
    for k in range(1, 5):
        rr = r * k / 4.4
        pts = [(m + math.cos(a) * rr, m + math.sin(a) * rr) for a in [j * math.pi / 4 for j in range(9)]]
        o.raw(lambda d, pts=pts: d.line(pts, fill=col, width=5))
    return o.im


def mitten(L=150, c=(196, 70, 80)):
    o = Obj(int(L * 1.2), int(L * 1.4)); x0 = int(L * 0.25)
    o.fill(lambda d: (d.rounded_rectangle([x0, 20, x0 + L * 0.6, 20 + L * 0.95], L * 0.3, fill=255), d.ellipse([x0 + L * 0.42, 20 + L * 0.3, x0 + L * 0.78, 20 + L * 0.62], fill=255)), c, rim=0.22, lit=0.18)
    o.fill(lambda d: d.rounded_rectangle([x0 - 8, 20 + L * 0.9, x0 + L * 0.6 + 8, 20 + L * 1.15], 14, fill=255), (246, 240, 232), rim=0.15, lit=0.2, s=4)
    o.raw(lambda d: [d.line([(x0 + 14, 20 + L * y), (x0 + L * 0.6 - 14, 20 + L * y)], fill=(250, 240, 236, 255), width=8) for y in (0.42, 0.62)])
    o.raw(lambda d: [d.line([(x0 + L * x, 20 + L * 0.46), (x0 + L * x, 20 + L * 0.58)], fill=(250, 240, 236, 255), width=6) for x in (0.15, 0.3, 0.45)])
    return o.im


def snowflake_cookie(r=60):
    im = cookie(r, base=(226, 184, 124), icing=(240, 244, 250), seed=9)
    o = Obj(im.width, im.height); o.im = im; m = im.width // 2
    o.raw(lambda d: [d.line([(m, m), (m + math.cos(a) * r * 0.55, m + math.sin(a) * r * 0.55)], fill=(140, 180, 220, 255), width=6) for a in [k * math.pi / 3 for k in range(6)]])
    return o.im


def lights(length=W, seed=1, cols=((255, 214, 120), (255, 160, 150), (170, 220, 255), (190, 240, 170))):
    o = Obj(length, 260); rr = random.Random(seed)
    pts = [(x, 130 + math.sin(x / length * math.pi * 3 + 0.6) * 70) for x in range(0, length, 12)]
    o.raw(lambda d: d.line(pts, fill=(60, 74, 56, 255), width=5))
    for k, (x, y) in enumerate(pts[4::9]):
        c = cols[k % len(cols)]
        g = Image.new('L', o.im.size, 0); ImageDraw.Draw(g).ellipse([x - 44, y - 44, x + 44, y + 44], fill=120); g = g.filter(ImageFilter.GaussianBlur(18))
        gl = Image.new('RGBA', o.im.size, c + (0,)); gl.putalpha(g); o.im.alpha_composite(gl)
        o.fill(lambda d, x=x, y=y: d.ellipse([x - 14, y - 18, x + 14, y + 18], fill=255), c, rim=0.15, lit=0.4, s=4)
    return o.im


def polaroid(icon_name):
    """Airi's icon (pixel art, 32×32, kept 1:1 on the grid) in a little paper frame: returned at GRID size."""
    import airi as A
    A.N, A.K = 32, 15; A.S = A.N * A.K
    ic = A.icon(icon_name, square=True)
    f = Image.new('RGBA', (ic.width + 6, ic.height + 12), (250, 246, 238, 255))
    d = ImageDraw.Draw(f); d.rectangle([0, 0, f.width - 1, f.height - 1], outline=(214, 204, 190, 255))
    f.alpha_composite(ic, (3, 3))
    return f


# ---------------- tables ----------------
def table(kind):
    rr = random.Random(11)
    im = Image.new('RGB', (W, H))
    d = ImageDraw.Draw(im)
    if kind.startswith('wood'):
        base = {'wood': (74, 46, 34), 'wood_light': (186, 140, 98), 'wood_cool': (70, 60, 62), 'wood_dark': (52, 34, 30)}[kind]
        d.rectangle([0, 0, W, H], fill=base)
        k = 0; y = -H
        while y < H * 2:  # diagonal planks
            pw = rr.randint(150, 220); c = dk(base, rr.uniform(0.9, 1.08))
            d.polygon([(0, y), (W, y - W * 0.35), (W, y - W * 0.35 + pw), (0, y + pw)], fill=c)
            for _ in range(10):  # grain
                gy = y + rr.uniform(10, pw - 10); gl = rr.uniform(200, 700); gx = rr.uniform(0, W)
                d.line([(gx, gy - gx * 0.35), (gx + gl, gy - (gx + gl) * 0.35 + rr.uniform(-6, 6))], fill=dk(c, rr.choice([0.86, 1.1])), width=rr.choice([4, 6, 8]))
            d.line([(0, y), (W, y - W * 0.35)], fill=dk(base, 0.7), width=8)
            y += pw; k += 1
    elif kind == 'plaid':
        base = (176, 52, 58); d.rectangle([0, 0, W, H], fill=base)
        for x in range(-H, W + H, 160):
            d.rectangle([x, 0, x + 50, H], fill=dk(base, 0.82)); d.rectangle([x + 70, 0, x + 80, H], fill=(230, 214, 190))
        for y in range(0, H, 160):
            band = Image.new('RGBA', (W, 50), dk(base, 0.7) + (110,)); im.paste(band, (0, y), band)
            d.rectangle([0, y + 70, W, y + 80], fill=(222, 206, 184))
    elif kind == 'linen':
        base = (246, 222, 222); d.rectangle([0, 0, W, H], fill=base)
        for _ in range(3000):
            x, y = rr.uniform(0, W), rr.uniform(0, H); d.line([(x, y), (x + rr.uniform(10, 30), y)], fill=dk(base, rr.choice([0.96, 1.02])), width=3)
    elif kind == 'knit':
        base = (214, 222, 232); d.rectangle([0, 0, W, H], fill=base)
        for y in range(0, H, 36):
            for x in range(0, W, 40):
                d.polygon([(x, y), (x + 20, y + 18), (x + 20, y + 36), (x, y + 18)], fill=dk(base, 0.94)); d.polygon([(x + 40, y), (x + 20, y + 18), (x + 20, y + 36), (x + 40, y + 18)], fill=dk(base, 0.98))
    return im


# ---------------- scenes ----------------
# each item: (picture, x, y, rotation); x, y are the centre in drawing pixels (W×H = 1808×640)
def scene(name):
    if name == 'barista':
        return 'wood', 'barista', [
            (beans(16, 2), 260, 330, 0), (cup(150, art='heart'), 470, 300, -12), (croissant(260), 820, 180, 15), (cinnamon_roll(100), 1060, 470, 0),
            (beans(12, 7), 1240, 200, 0), (cup(110, liquid=(120, 70, 40), art='leaf', cupc=(150, 196, 214)), 1520, 400, 20), (cookie(70, seed=3), 1720, 120, 0), (cookie(64, seed=4), 120, 570, 0), (cup(120, liquid=(70, 40, 28), art='foam', cupc=(240, 236, 226), saucer=False), 60, 100, 0), (croissant(220), 1780, 560, -40)], (700, 380)
    if name == 'winter':
        return 'knit', 'winter', [
            (cup(150, liquid=(110, 66, 46), art='marsh', cupc=(236, 92, 96)), 420, 300, 8), (mitten(170, (90, 130, 196)), 120, 140, -25), (mitten(170, (90, 130, 196)), 760, 520, 155),
            (snowflake_cookie(64), 980, 160, 0), (snowflake_cookie(56), 1120, 420, 20), (candle(64), 1380, 240, 0), (sprig(300, (70, 110, 90), 4), 1640, 520, -30), (snowflake_cookie(60), 1700, 120, 0), (candle(54), 1000, 600, 0), (sprig(280, (70, 110, 90), 9), 60, 520, 20)], (1200, 60)
    if name == 'christmas':
        return 'plaid', 'christmas', [
            (lights(W, 1), W // 2, 70, 0), (cup(140, liquid=(110, 64, 44), art='marsh', cupc=(246, 240, 230)), 360, 360, 0), (gingerbread(170), 700, 380, -15),
            (candy_cane(220), 960, 300, 30), (ornament(56, (214, 52, 60)), 140, 560, 0), (ornament(50, (220, 180, 80)), 1130, 560, 0), (gift(180), 1430, 370, 12),
            (sprig(320, (52, 104, 70), 6, (210, 40, 50)), 1700, 520, 200), (ornament(48, (60, 120, 90)), 1700, 240, 0), (gingerbread(140), 1200, 160, 20)], (1080, 300)
    if name == 'valentine':
        return 'linen', 'valentine', [
            (petals(18, 3, (232, 90, 120)), 900, 320, 0), (cup(140, liquid=(140, 84, 60), art='heart', cupc=(246, 190, 200)), 330, 330, -6), (rose(80), 700, 160, 0),
            (heart_cookie(70), 660, 500, 15), (chocolates(3, 2, 44), 1040, 320, -8), (envelope(240, 160), 1400, 200, 10), (heart_cookie(60, (250, 246, 240)), 1440, 520, -20),
            (rose(66, (240, 140, 170)), 1720, 380, 0), (heart_cookie(54, (220, 70, 100)), 90, 120, 25), (candle(50, (250, 220, 230)), 1180, 600, 0)], (1180, 60)
    if name == 'spring':
        return 'wood_light', 'spring', [
            (petals(20, 8), 900, 320, 0), (cup(140, liquid=(196, 150, 80), art='tulip', cupc=(250, 250, 246)), 340, 320, 10), (flower(54), 660, 140, 0), (flower(46, (250, 200, 214)), 760, 470, 0),
            (macaron(46, (246, 176, 196)), 1000, 200, 0), (macaron(46, (190, 222, 170)), 1110, 280, 0), (macaron(46, (250, 226, 150)), 1000, 360, 0), (strawberry(70), 1500, 480, 20),
            (flower(50, (255, 255, 255)), 1700, 200, 0), (strawberry(60), 90, 560, -30), (flower(40, (200, 220, 250)), 110, 120, 0), (cup(100, liquid=(190, 200, 120), art='leaf', cupc=(236, 220, 236)), 1260, 220, -10)], (720, 330)
    if name == 'summer':
        return 'wood_light', 'summer', [
            (lemonade(120), 380, 320, 0), (lemon_half(64), 700, 140, 0), (lemon_half(56), 760, 500, 0), (watermelon(140), 1060, 300, 160),
            (shell(54), 1400, 160, 20), (starfish(66), 1480, 460, 15), (lemonade(96), 1740, 250, 0), (shell(44, (240, 236, 220)), 100, 560, -30), (starfish(50, (250, 190, 120)), 90, 110, 0), (lemon_half(50), 1220, 560, 0), (shell(46, (250, 200, 170)), 600, 600, 50)], (1200, 60)
    if name == 'autumn':
        return 'wood', 'autumn', [
            (leaf(200, (206, 96, 44)), 130, 140, -20), (cup(140, liquid=(176, 112, 64), art='leaf'), 440, 340, 6), (acorn(64), 720, 140, 30), (acorn(58), 800, 230, -20),
            (pumpkin(110, (222, 128, 50)), 1030, 380, 0), (leaf(170, (226, 160, 60)), 1300, 160, 25), (cookie(70, seed=6), 1380, 500, 0), (leaf(190, (180, 70, 50)), 1720, 420, 160),
            (acorn(60), 1640, 120, 10), (leaf(140, (214, 120, 60)), 760, 560, 80), (cinnamon_roll(80), 1560, 220, 0)], (640, 60)
    if name == 'halloween':
        return 'wood_dark', 'halloween', [
            (web_doily(230), 1500, 320, 0), (cup(140, liquid=(110, 170, 90), art='foam', cupc=(60, 50, 66)), 1500, 320, 0), (pumpkin(96, (226, 120, 40)), 330, 400, 0),
            (candle(56, (236, 222, 200)), 120, 140, 0), (ghost(70), 640, 200, -10), (bat_cookie(84), 900, 470, 8), (wrapped_candy(64, (240, 140, 60)), 1040, 170, 30),
            (wrapped_candy(56, (140, 90, 200)), 1180, 560, -20), (pumpkin(70, (240, 160, 60)), 1760, 120, 0), (candle(48, (190, 120, 200)), 1760, 560, 0), (ghost(56), 140, 560, 15), (bat_cookie(70), 520, 600, -10)], (780, 60)
    raise KeyError(name)


def pixelate(layer, colors=72):
    small = layer.resize((GW, GH), Image.BOX)
    a = small.getchannel('A').point(lambda v: 255 if v > 120 else 0)
    rgb = small.convert('RGB').quantize(colors=colors, method=Image.Quantize.MEDIANCUT, dither=Image.Dither.NONE).convert('RGB')
    out = rgb.convert('RGBA'); out.putalpha(a)
    # selective outline: the object's own edge pixels, darkened
    inner = a.filter(ImageFilter.MinFilter(3))
    edge = ImageChops.subtract(a, inner)
    darker = Image.eval(rgb, lambda v: int(v * 0.6)).convert('RGBA')
    out.paste(darker, (0, 0), edge)
    return out


def banner(name):
    kind, icon, items, pol = scene(name)
    objs = Image.new('RGBA', (W, H), (0, 0, 0, 0))
    for im, x, y, rot in items:
        im = im.resize((round(im.width * SCALE), round(im.height * SCALE)), Image.BICUBIC) if im.width < W * 0.9 else im
        if rot: im = im.rotate(rot, resample=Image.BICUBIC, expand=True)
        objs.alpha_composite(im, (int(x - im.width / 2), int(y - im.height / 2)))
    # soft shadows on the table (down-right), only where something solid is
    sh = objs.getchannel('A').point(lambda v: 255 if v > 200 else 0).filter(ImageFilter.GaussianBlur(10))
    sh = shifted(sh, 26, 32).point(lambda v: int(v * 0.45))
    t = table(kind).convert('RGBA')
    t.paste((18, 10, 8, 255), (0, 0), sh)
    bg = t.convert('RGB').resize((GW, GH), Image.BOX).quantize(colors=40, method=Image.Quantize.MEDIANCUT, dither=Image.Dither.NONE).convert('RGBA')
    px = pixelate(objs)
    bg.alpha_composite(px)
    # Airi's polaroid, 1:1 on the grid, with its own little shadow
    p = polaroid(icon); gx, gy = round(pol[0] * GW / W), round(pol[1] * GH / H)
    shadow = Image.new('RGBA', (p.width, p.height), (20, 12, 10, 110)); bg.alpha_composite(shadow, (gx + 3, gy + 3))
    bg.alpha_composite(p, (gx, gy))
    os.makedirs(OUT, exist_ok=True)
    big = bg.convert('RGB').resize((GW * UP, GH * UP), Image.NEAREST); big.save(f'{OUT}/airi_banner_{name}.png')
    return big


NAMES = ['barista', 'winter', 'christmas', 'valentine', 'spring', 'summer', 'autumn', 'halloween']
if __name__ == '__main__':
    names = sys.argv[1:] or NAMES
    ims = [banner(n) for n in names]
    sheet = Image.new('RGB', (GW * 2 * 2 + 10, (GH * 2 + 10) * ((len(ims) + 1) // 2)), (30, 30, 34))
    for i, im in enumerate(ims): sheet.paste(im.resize((GW * 2, GH * 2), Image.NEAREST), ((i % 2) * (GW * 2 + 10), (i // 2) * (GH * 2 + 10)))
    sheet.save(f'{OUT}/sheet.png'); print('ok', len(ims))
