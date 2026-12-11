"""House drink parts: every glass, drink colour, foam and topping as its own small pixel layer.
The bot stacks them (bot/lib/drinkart.js) on a café banner with an empty chalkboard line for the name.

Layers, bottom to top:  back → base (full, or low when there is a second layer) → layer → foam → front → topping
Everything is drawn big and smooth on an 800×1000 canvas (10 px = 1 cell), then shrunk to 80×100 cells.
"""
from PIL import Image, ImageDraw, ImageFilter
import json, math, os, random

S, CELL = 10, 10
W, H = 80 * CELL, 100 * CELL
CX = W // 2

COLORS = {  # id: (name, rgb)
    'espresso': ('Espresso', (78, 44, 30)),
    'latte': ('Milky coffee', (184, 134, 92)),
    'chocolate': ('Chocolate', (112, 64, 44)),
    'matcha': ('Matcha', (146, 186, 96)),
    'strawberry': ('Strawberry milk', (242, 164, 176)),
    'chai': ('Chai', (200, 146, 100)),
    'caramel': ('Caramel', (216, 152, 72)),
    'lavender': ('Lavender', (188, 164, 222)),
    'mango': ('Mango', (250, 190, 76)),
    'milk': ('Milk', (246, 240, 228)),
    'blue': ('Butterfly pea', (110, 136, 222)),
    'berry': ('Berry', (184, 62, 84)),
}
FOAMS = {
    'milkfoam': 'Milk foam', 'whipped': 'Whipped cream', 'coldfoam': 'Cold foam',
    'heart': 'Latte art heart', 'caramelcream': 'Caramel cream',
}
TOPPINGS = {
    'cocoa': 'Cocoa dust', 'sprinkles': 'Sprinkles', 'cinnamon': 'Cinnamon stick', 'marshmallows': 'Marshmallows',
    'berries': 'Berries', 'chocodrizzle': 'Chocolate drizzle', 'carameldrizzle': 'Caramel drizzle', 'mint': 'Mint leaf',
    'anise': 'Star anise', 'cookie': 'Cookie crumble',
}


def shade(c, k):
    return tuple(max(0, min(255, int(v * k))) for v in c[:3])


# ---- glasses ----
# top: liquid surface y · hw: inner half-width at the surface · rim: rim y · see: can you see the liquid through it?
GLASSES = {
    'tall': {'name': 'Tall glass mug', 'see': True, 'top': 390, 'rim': 320, 'hw': 148, 'bottom': 960, 'bw': 130, 'hot': True},
    'iced': {'name': 'Iced cup', 'see': True, 'top': 410, 'rim': 340, 'hw': 158, 'bottom': 960, 'bw': 108, 'hot': False},
    'jar': {'name': 'Mason jar', 'see': True, 'top': 440, 'rim': 360, 'hw': 150, 'bottom': 960, 'bw': 150, 'hot': False},
    'mug': {'name': 'Ceramic mug', 'see': False, 'top': 584, 'rim': 570, 'hw': 158, 'bottom': 960, 'bw': 170, 'hot': True},
    'cappuccino': {'name': 'Cappuccino cup', 'see': False, 'top': 664, 'rim': 650, 'hw': 182, 'bottom': 900, 'bw': 110, 'hot': True},
    'teacup': {'name': 'Tea cup', 'see': False, 'top': 734, 'rim': 722, 'hw': 140, 'bottom': 900, 'bw': 90, 'hot': True},
}


def layer():
    im = Image.new('RGBA', (W, H), (0, 0, 0, 0))
    return im, ImageDraw.Draw(im)


def body_poly(g, y0=None, y1=None, inset=0):
    """Inside of a see-through glass between y0 (top) and y1 (bottom), as a polygon."""
    y0 = g['rim'] if y0 is None else y0
    y1 = g['bottom'] if y1 is None else y1
    def half(y):  # straight sides from rim (hw+14) to bottom (bw)
        t = (y - g['rim']) / (g['bottom'] - g['rim'])
        return (g['hw'] + 14) * (1 - t) + g['bw'] * t - inset
    if g is GLASSES['jar']:
        return [(CX - half(y0), y0), (CX + half(y0), y0), (CX + half(y1), y1 - 30), (CX + half(y1) - 30, y1), (CX - half(y1) + 30, y1), (CX - half(y1), y1 - 30)]
    return [(CX - half(y0), y0), (CX + half(y0), y0), (CX + half(y1), y1), (CX - half(y1), y1)]


def half_at(g, y):
    t = (y - g['rim']) / (g['bottom'] - g['rim'])
    return (g['hw'] + 14) * (1 - t) + g['bw'] * t


def liquid(g, color, y0, y1, surface=True):
    """See-through glasses: a band of liquid from y0 to y1 with a lighter left side; opaque cups: just the surface."""
    im, d = layer()
    if g['see']:
        d.polygon(body_poly(g, y0, y1, inset=16), fill=color + (255,))
        hw = half_at(g, y0) - 16
        d.polygon([(CX + hw * 0.45, y0), (CX + hw, y0), (CX + half_at(g, y1) - 16, y1), (CX + (half_at(g, y1) - 16) * 0.45, y1)], fill=shade(color, 0.84) + (255,))
        d.polygon([(CX - hw, y0), (CX - hw * 0.7, y0), (CX - (half_at(g, y1) - 16) * 0.7, y1), (CX - half_at(g, y1) + 16, y1)], fill=shade(color, 1.1) + (255,))
        if surface:
            d.ellipse([CX - hw, y0 - 18, CX + hw, y0 + 18], fill=shade(color, 1.12) + (255,))
    else:
        hw = g['hw']; y = g['top']
        d.ellipse([CX - hw, y - 26, CX + hw, y + 26], fill=shade(color, 0.85) + (255,))
        d.ellipse([CX - hw + 10, y - 22, CX + hw - 14, y + 18], fill=color + (255,))
        d.ellipse([CX - hw * 0.6, y - 16, CX - hw * 0.1, y - 4], fill=shade(color, 1.12) + (255,))
    return im


def back(g):
    im, d = layer()
    gid = [k for k, v in GLASSES.items() if v is g][0]
    if g['see']:
        d.polygon(body_poly(g), fill=(214, 232, 240, 70))
        d.ellipse([CX - g['hw'] - 14, g['rim'] - 22, CX + g['hw'] + 14, g['rim'] + 22], outline=(236, 246, 250, 200), width=8)
        if gid == 'iced':  # straw goes in behind the front
            d.polygon([(CX + 40, 120), (CX + 70, 120), (CX + 10, 760), (CX - 20, 760)], fill=(120, 196, 160, 255))
            for k in range(6):
                y = 130 + k * 100
                d.polygon([(CX + 40 - (y - 120) * 0.094, y), (CX + 70 - (y - 120) * 0.094, y), (CX + 66 - (y + 40 - 120) * 0.094, y + 40), (CX + 36 - (y + 40 - 120) * 0.094, y + 40)], fill=(250, 250, 250, 255))
        return im
    # opaque cups: the whole cup is the back, the drink sits in its mouth
    hw = g['hw']; rim = g['rim']
    if gid == 'mug':
        c = (236, 222, 200)
        d.rounded_rectangle([CX + hw - 10, 640, CX + hw + 90, 860], radius=60, outline=shade(c, 0.85) + (255,), width=34)
        d.rounded_rectangle([CX - hw - 14, rim, CX + hw + 14, g['bottom']], radius=40, fill=shade(c, 0.88) + (255,))
        d.rounded_rectangle([CX - hw - 14, rim, CX + hw - 30, g['bottom'] - 12], radius=36, fill=c + (255,))
        d.rectangle([CX - hw - 14, 760, CX + hw + 14, 800], fill=(196, 110, 96, 255))  # a red stripe
        d.ellipse([CX - hw - 14, rim - 30, CX + hw + 14, rim + 30], fill=shade(c, 0.95) + (255,))
        d.ellipse([CX - hw, rim - 22, CX + hw, rim + 22], fill=(90, 60, 44, 255))
        return im
    c = (248, 246, 242) if gid == 'cappuccino' else (250, 244, 240)
    sw = 260 if gid == 'cappuccino' else 220  # saucer
    d.ellipse([CX - sw, g['bottom'] - 10, CX + sw, g['bottom'] + 70], fill=shade(c, 0.8) + (255,))
    d.ellipse([CX - sw + 10, g['bottom'] - 12, CX + sw - 10, g['bottom'] + 56], fill=c + (255,))
    hx = CX + hw - 10
    d.ellipse([hx, rim + 40, hx + 110, rim + 150], outline=shade(c, 0.82) + (255,), width=26)
    d.chord([CX - hw - 14, rim - 200, CX + hw + 14, g['bottom'] + 20], 0, 180, fill=shade(c, 0.86) + (255,))
    d.chord([CX - hw - 14, rim - 200, CX + hw - 26, g['bottom'] + 6], 0, 180, fill=c + (255,))
    d.rectangle([CX - hw - 14, rim, CX + hw + 14, rim + 4], fill=c + (255,))
    if gid == 'teacup':
        for k in range(5):  # little pink flowers
            x = CX - hw + 50 + k * 50; y = rim + 60 + (k % 2) * 30
            for a in range(0, 360, 72):
                d.ellipse([x + math.cos(math.radians(a)) * 9 - 7, y + math.sin(math.radians(a)) * 9 - 7, x + math.cos(math.radians(a)) * 9 + 7, y + math.sin(math.radians(a)) * 9 + 7], fill=(240, 160, 180, 255))
        d.ellipse([CX - hw - 14, rim - 22, CX + hw + 14, rim + 22], fill=(236, 190, 120, 255))
    else:
        d.ellipse([CX - hw - 14, rim - 22, CX + hw + 14, rim + 22], fill=shade(c, 0.94) + (255,))
    d.ellipse([CX - hw, rim - 16, CX + hw, rim + 16], fill=(90, 60, 44, 255))
    return im


def front(g):
    im, d = layer()
    gid = [k for k, v in GLASSES.items() if v is g][0]
    if not g['see']:
        return im
    if gid == 'iced':
        rnd = random.Random(3)
        for _ in range(7):
            x = CX + rnd.randint(-100, 100); y = rnd.randint(g['top'] + 40, 860); s = rnd.randint(44, 60)
            d.rounded_rectangle([x - s, y - s, x + s, y + s], radius=16, fill=(240, 250, 255, 70), outline=(255, 255, 255, 120), width=4)
    poly = body_poly(g)
    d.line(poly + [poly[0]], fill=(236, 246, 250, 210), width=10)
    d.ellipse([CX - g['hw'] - 14, g['rim'] - 22, CX + g['hw'] + 14, g['rim'] + 22], outline=(246, 252, 255, 230), width=8)
    x0 = CX - half_at(g, g['rim'] + 60) + 30
    d.line([(x0, g['rim'] + 70), (CX - half_at(g, 880) + 30, 880)], fill=(255, 255, 255, 170), width=14)
    if gid == 'tall':
        d.rounded_rectangle([CX + half_at(g, 500) - 20, 480, CX + half_at(g, 500) + 100, 800], radius=60, outline=(226, 240, 246, 210), width=26)
    if gid == 'jar':
        d.rounded_rectangle([CX - g['hw'] - 26, g['rim'] - 40, CX + g['hw'] + 26, g['rim'] + 36], radius=10, fill=(196, 170, 120, 255))
        for k in range(3):
            d.line([(CX - g['hw'] - 20, g['rim'] - 26 + k * 22), (CX + g['hw'] + 20, g['rim'] - 26 + k * 22)], fill=(160, 134, 90, 255), width=5)
        d.rounded_rectangle([CX + g['hw'] + 10, 520, CX + g['hw'] + 110, 780], radius=50, outline=(226, 240, 246, 210), width=24)
    return im


# ---- foam: sits on the surface; returns (image, lift in cells for the topping) ----
FOAM_COL = {'milkfoam': (246, 238, 224), 'whipped': (252, 250, 244), 'coldfoam': (232, 214, 186), 'heart': (246, 236, 218), 'caramelcream': (240, 200, 140)}


def foam(g, kind):
    im, d = layer()
    c = FOAM_COL[kind]
    hw = (g['hw'] if not g['see'] else half_at(g, g['top']) - 14)
    top = g['top'] if not g['see'] else g['rim'] + 6
    if g['see'] and kind != 'heart':  # a band of foam down to the liquid
        d.polygon(body_poly(g, g['rim'] + 10, g['top'] + 40, inset=16), fill=shade(c, 0.95) + (255,))
    if kind in ('milkfoam', 'coldfoam', 'heart'):
        d.ellipse([CX - hw - 6, top - 30, CX + hw + 6, top + 26], fill=shade(c, 0.9) + (255,))
        d.ellipse([CX - hw, top - 34, CX + hw - 8, top + 18], fill=c + (255,))
        if kind == 'heart':
            x, y = CX, top - 8
            d.ellipse([x - 44, y - 30, x, y + 6], fill=(170, 116, 76, 255)); d.ellipse([x - 4, y - 30, x + 40, y + 6], fill=(170, 116, 76, 255))
            d.polygon([(x - 42, y - 8), (x + 38, y - 8), (x - 2, y + 30)], fill=(170, 116, 76, 255))
            return im, 0
        return im, 1
    # whipped / caramel cream: a swirly dome
    for i, (w, y) in enumerate([(1.0, 0), (0.82, -46), (0.6, -88), (0.36, -124)]):
        r = hw * w
        d.ellipse([CX - r - 8, top + y - 46, CX + r + 8, top + y + 30], fill=shade(c, 0.86) + (255,))
        d.ellipse([CX - r, top + y - 50, CX + r - 10, top + y + 20], fill=c + (255,))
    d.polygon([(CX - 20, top - 160), (CX + 20, top - 160), (CX + 2, top - 210)], fill=c + (255,))
    return im, 15


# ---- toppings: drawn around the crown at y = cy (the runtime lifts them by the foam) ----
def topping(g, kind):
    im, d = layer()
    rnd = random.Random(hash(kind) & 0xffff)
    hw = (g['hw'] if not g['see'] else half_at(g, g['top']) - 14)
    cy = (g['top'] if not g['see'] else g['rim'] + 6) - 10
    if kind == 'cocoa':
        for _ in range(140):
            x = CX + rnd.uniform(-hw * 0.8, hw * 0.8); y = cy + rnd.uniform(-22, 14)
            d.ellipse([x - 5, y - 5, x + 5, y + 5], fill=(96, 56, 38, 255))
    elif kind == 'sprinkles':
        for _ in range(36):
            x = CX + rnd.uniform(-hw * 0.75, hw * 0.75); y = cy + rnd.uniform(-24, 12); a = rnd.uniform(0, math.pi)
            col = rnd.choice([(240, 110, 140), (120, 190, 230), (250, 220, 90), (140, 210, 140), (250, 250, 250)])
            d.line([(x - 14 * math.cos(a), y - 6 * math.sin(a)), (x + 14 * math.cos(a), y + 6 * math.sin(a))], fill=col + (255,), width=10)
    elif kind == 'cinnamon':
        for dx in (0, 34):
            d.polygon([(CX + 30 + dx, cy - 250), (CX + 62 + dx, cy - 244), (CX + 22 + dx, cy + 10), (CX - 10 + dx, cy + 4)], fill=(150, 86, 50, 255))
            d.line([(CX + 46 + dx, cy - 246), (CX + 6 + dx, cy + 6)], fill=(110, 60, 36, 255), width=6)
    elif kind == 'marshmallows':
        for (x, y) in [(-60, -6), (10, -20), (70, -2), (-16, 10), (40, 14)]:
            d.rounded_rectangle([CX + x - 34, cy + y - 28, CX + x + 34, cy + y + 22], radius=12, fill=(236, 226, 222, 255))
            d.rounded_rectangle([CX + x - 30, cy + y - 30, CX + x + 30, cy + y + 12], radius=12, fill=(255, 252, 250, 255))
    elif kind == 'berries':
        for (x, y, c) in [(-50, -10, (90, 90, 170)), (0, -26, (200, 50, 70)), (44, -6, (90, 90, 170)), (-10, 6, (200, 50, 70))]:
            d.ellipse([CX + x - 26, cy + y - 26, CX + x + 26, cy + y + 26], fill=c + (255,))
            d.ellipse([CX + x - 14, cy + y - 18, CX + x - 2, cy + y - 6], fill=(255, 255, 255, 170))
        d.polygon([(CX - 6, cy - 52), (CX + 22, cy - 70), (CX + 10, cy - 44)], fill=(100, 170, 90, 255))
    elif kind in ('chocodrizzle', 'carameldrizzle'):
        c = (90, 50, 34) if kind == 'chocodrizzle' else (210, 140, 50)
        for k in range(3):  # three wavy lines across the top
            y = cy - 30 + k * 20; w = hw * (0.55 - k * 0.08)
            pts = [(CX - w + i * w / 4, y + (8 if i % 2 else -6)) for i in range(9)]
            d.line(pts, fill=c + (255,), width=12, joint='curve')
        for x in (CX - hw * 0.42, CX + hw * 0.3):
            d.line([(x, cy + 6), (x, cy + 50)], fill=c + (255,), width=12); d.ellipse([x - 9, cy + 42, x + 9, cy + 62], fill=c + (255,))
    elif kind == 'mint':
        for (x, a) in [(-20, -30), (26, 30)]:
            leaf = Image.new('RGBA', (120, 60), (0, 0, 0, 0)); ld = ImageDraw.Draw(leaf)
            ld.ellipse([0, 6, 120, 54], fill=(96, 170, 96, 255)); ld.line([(10, 30), (110, 30)], fill=(70, 130, 70, 255), width=5)
            leaf = leaf.rotate(a, expand=True)
            im.alpha_composite(leaf, (int(CX + x - leaf.width / 2), int(cy - 40 - leaf.height / 2)))
    elif kind == 'anise':
        x, y = CX, cy - 12
        for a in range(0, 360, 45):
            r = math.radians(a)
            d.polygon([(x, y), (x + math.cos(r - 0.3) * 24, y + math.sin(r - 0.3) * 14), (x + math.cos(r) * 54, y + math.sin(r) * 30), (x + math.cos(r + 0.3) * 24, y + math.sin(r + 0.3) * 14)], fill=(130, 70, 44, 255))
        d.ellipse([x - 10, y - 8, x + 10, y + 8], fill=(200, 150, 90, 255))
    elif kind == 'cookie':
        for _ in range(16):
            x = CX + rnd.uniform(-hw * 0.7, hw * 0.7); y = cy + rnd.uniform(-20, 12); s = rnd.randint(10, 20)
            d.polygon([(x - s, y), (x, y - s), (x + s, y + 2), (x + 2, y + s)], fill=(196, 140, 80, 255))
        x, y = CX + hw * 0.55, cy - 40  # a cookie on the rim
        d.ellipse([x - 50, y - 50, x + 50, y + 50], fill=(180, 120, 64, 255)); d.ellipse([x - 44, y - 46, x + 42, y + 40], fill=(206, 150, 86, 255))
        for (a, b) in [(-20, -14), (14, 0), (-6, 20), (24, -24)]:
            d.ellipse([x + a - 8, y + b - 8, x + a + 8, y + b + 8], fill=(80, 46, 30, 255))
    return im


# ---- shrink to cells (pixel art) ----
def cells(im):
    small = im.resize((W // CELL, H // CELL), Image.LANCZOS)
    a = small.split()[-1]
    keep = a.point(lambda v: 255 if v > 110 else 0)
    soft = a.point(lambda v: v if 40 < v <= 110 else 0)  # glass keeps a little see-through
    alpha = Image.eval(Image.merge('L', [keep]), lambda v: v)
    alpha = Image.composite(keep, soft, keep)
    rgb = small.convert('RGB').quantize(colors=24, method=Image.Quantize.MEDIANCUT).convert('RGB')
    rgb.putalpha(alpha)
    return rgb


def build(out):
    meta = {'glasses': {}, 'colors': {k: v[0] for k, v in COLORS.items()}, 'foams': FOAMS, 'toppings': TOPPINGS, 'lift': {}, 'liftk': {'chocodrizzle': 0.55, 'carameldrizzle': 0.55}, 'cell': [160, 20]}
    for gid, g in GLASSES.items():
        d = f'{out}/{gid}'; os.makedirs(d, exist_ok=True)
        meta['glasses'][gid] = {'name': g['name'], 'hot': g['hot']}
        cells(back(g)).save(f'{d}/back.png'); cells(front(g)).save(f'{d}/front.png')
        mid = (g['top'] + g['bottom']) // 2 + 40
        for cid, (_, c) in COLORS.items():
            cells(liquid(g, c, g['top'], g['bottom'] - 24)).save(f'{d}/base_{cid}.png')
            cells(liquid(g, c, mid, g['bottom'] - 24, surface=False) if g['see'] else liquid(g, c, 0, 0)).save(f'{d}/low_{cid}.png')
            cells(liquid(g, c, g['top'], mid + 2)).save(f'{d}/layer_{cid}.png')
        meta['lift'][gid] = {}
        for fid in FOAMS:
            im, lift = foam(g, fid)
            cells(im).save(f'{d}/foam_{fid}.png'); meta['lift'][gid][fid] = lift
        for tid in TOPPINGS:
            cells(topping(g, tid)).save(f'{d}/top_{tid}.png')
    with open(f'{out}/meta.json', 'w') as f: json.dump(meta, f, indent=1)


def preview(path, recipes):
    """Stack a few recipes the way the bot will, for checking by eye."""
    out = '../../bot/assets/drinks'
    meta = json.load(open(f'{out}/meta.json'))
    sheet = Image.new('RGBA', (80 * len(recipes), 130), (60, 42, 32, 255))
    for i, r in enumerate(recipes):
        d = f"{out}/{r['glass']}"
        parts = ['back.png', f"low_{r['base']}.png" if r.get('layer') else f"base_{r['base']}.png"]
        if r.get('layer'): parts.append(f"layer_{r['layer']}.png")
        if r.get('foam'): parts.append(f"foam_{r['foam']}.png")
        parts.append('front.png')
        for p in parts: sheet.alpha_composite(Image.open(f'{d}/{p}'), (i * 80, 30))
        if r.get('topping'):
            lift = round(meta['lift'][r['glass']].get(r.get('foam') or '', 0) * meta['liftk'].get(r['topping'], 1))
            sheet.alpha_composite(Image.open(f"{d}/top_{r['topping']}.png"), (i * 80, 30 - lift))
    sheet.resize((sheet.width * 4, sheet.height * 4), Image.NEAREST).save(path)


if __name__ == '__main__':
    build('../../bot/assets/drinks')
