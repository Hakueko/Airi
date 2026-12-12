"""Two looks for the café Activity, in the banner style: a 2D side view and an isometric view.
Drawn big and smooth, then lit and pixelated like the banners (lib.light + lib.pixel)."""
from PIL import Image, ImageDraw, ImageFilter
import math, random
from lib import gradient, add_glow, pixel

PEOPLE = [  # shirt, hair, skin
    ((90, 140, 220), (60, 40, 32), (250, 216, 186)), ((220, 90, 120), (236, 180, 90), (252, 224, 200)),
    ((120, 186, 90), (40, 30, 30), (210, 156, 116)), ((246, 236, 216), (170, 80, 50), (250, 216, 186)),
    ((246, 190, 70), (90, 60, 40), (232, 186, 146)), ((150, 110, 210), (30, 24, 30), (252, 226, 204)),
]


def shade(c, k):
    return tuple(max(0, min(255, int(v * k))) for v in c[:3])


def fairy_lights(d, w, y0, rnd):
    pts = [(x, y0 + 30 * math.sin(x / 160)) for x in range(0, w + 40, 20)]
    d.line(pts, fill=(40, 30, 24, 255), width=4)
    for x in range(30, w, 90):
        y = y0 + 30 * math.sin(x / 160) + 14
        c = rnd.choice([(255, 210, 120), (255, 160, 140), (180, 220, 255), (255, 240, 180)])
        d.ellipse([x - 9, y - 9, x + 9, y + 11], fill=c + (255,))
    return [(x, y0 + 30 * math.sin(x / 160) + 14) for x in range(30, w, 90)]


def window(im, x0, y0, x1, y1, rnd):
    d = ImageDraw.Draw(im)
    sky = gradient(x1 - x0, y1 - y0, (26, 34, 70), (70, 84, 130)).convert('RGBA'); sd = ImageDraw.Draw(sky)
    w, h = x1 - x0, y1 - y0
    sd.polygon([(0, h * 0.7), (w * 0.3, h * 0.6), (w * 0.6, h * 0.68), (w, h * 0.58), (w, h), (0, h)], fill=(214, 224, 240, 255))
    for hx in (w * 0.12, w * 0.5):
        hh = h * 0.2
        sd.rectangle([hx, h * 0.68 - hh, hx + w * 0.16, h * 0.68], fill=(48, 40, 58, 255))
        sd.polygon([(hx - 10, h * 0.68 - hh), (hx + w * 0.08, h * 0.68 - hh - 50), (hx + w * 0.16 + 10, h * 0.68 - hh)], fill=(236, 240, 248, 255))
        sd.rectangle([hx + 18, h * 0.68 - hh + 20, hx + 40, h * 0.68 - hh + 42], fill=(255, 206, 120, 255))
    sd.ellipse([w * 0.75, h * 0.08, w * 0.75 + 70, h * 0.08 + 70], fill=(250, 244, 220, 255))
    for _ in range(int(w * h / 900)):
        x = rnd.randint(0, w); y = rnd.randint(0, h); s = rnd.choice([2, 3, 4])
        sd.ellipse([x - s, y - s, x + s, y + s], fill=(255, 255, 255, rnd.randint(150, 255)))
    im.alpha_composite(sky, (x0, y0))
    fr = (120, 82, 56, 255)
    d.rectangle([x0 - 22, y0 - 22, x1 + 22, y1 + 22], outline=fr, width=26)
    d.rectangle([(x0 + x1) // 2 - 9, y0, (x0 + x1) // 2 + 9, y1], fill=fr)
    d.rectangle([x0, (y0 + y1) // 2 - 9, x1, (y0 + y1) // 2 + 9], fill=fr)
    d.rectangle([x0 - 50, y1 + 20, x1 + 50, y1 + 48], fill=(140, 98, 66, 255))  # sill
    for x in (x0 + 30, x1 - 90):  # little pots on the sill
        d.rounded_rectangle([x, y1 - 30, x + 60, y1 + 20], radius=8, fill=(196, 110, 80, 255))
        d.ellipse([x - 14, y1 - 80, x + 74, y1 - 16], fill=(96, 150, 90, 255))
    for x in (x0 - 70, x1 + 20):  # curtains
        d.rectangle([x, y0 - 40, x + 50, y1 + 30], fill=(150, 56, 54, 255)); d.rectangle([x + 8, y0 - 40, x + 18, y1 + 30], fill=(176, 72, 66, 255))


def chalkboard(d, x0, y0, x1, y1):
    d.rounded_rectangle([x0, y0, x1, y1], radius=14, fill=(104, 70, 46, 255))
    d.rounded_rectangle([x0 + 20, y0 + 20, x1 - 20, y1 - 20], radius=8, fill=(44, 52, 47, 255))
    for k in range(7):
        y = y0 + 70 + k * 46
        d.line([(x0 + 60, y), (x0 + 60 + (k * 53) % 140 + 160, y)], fill=(220, 220, 206, 255), width=8)
        d.line([(x1 - 120, y), (x1 - 70, y)], fill=(240, 196, 90, 255), width=8)


def person(d, x, seat_y, facing, v, back=False, scale=1.0):
    shirt, hair, skin = PEOPLE[v % len(PEOPLE)]
    s = scale
    bx, by = x, seat_y - 60 * s
    d.rounded_rectangle([bx - 36 * s, by - 20 * s, bx + 36 * s, seat_y], radius=int(20 * s), fill=shirt + (255,))
    d.rounded_rectangle([bx - 36 * s, by - 20 * s, bx - 18 * s, seat_y], radius=int(10 * s), fill=shade(shirt, 1.1) + (255,))
    hy = by - 48 * s
    d.ellipse([bx - 38 * s, hy - 38 * s, bx + 38 * s, hy + 38 * s], fill=skin + (255,))
    if back:
        d.ellipse([bx - 40 * s, hy - 42 * s, bx + 40 * s, hy + 34 * s], fill=hair + (255,))
        return
    d.chord([bx - 42 * s, hy - 46 * s, bx + 42 * s, hy + 26 * s], 180, 360, fill=hair + (255,))
    d.ellipse([bx - 44 * s, hy - 30 * s, bx - 26 * s, hy + 14 * s], fill=hair + (255,))
    d.ellipse([bx + 26 * s, hy - 30 * s, bx + 44 * s, hy + 14 * s], fill=hair + (255,))
    off = 8 * s * facing
    for e in (-13, 13):
        d.ellipse([bx + e * s + off - 5 * s, hy - 2 * s, bx + e * s + off + 5 * s, hy + 10 * s], fill=(40, 28, 26, 255))
    for e in (-22, 22):
        d.ellipse([bx + e * s + off - 7 * s, hy + 14 * s, bx + e * s + off + 7 * s, hy + 21 * s], fill=(246, 150, 150, 255))


def chair(d, x, y, side, empty=True):
    """side: +1 = facing right (back on the left), -1 = facing left, 0 = back to us (front row)."""
    c, cd = (150, 96, 60), (110, 70, 44)
    d.rectangle([x - 34, y, x + 34, y + 14], fill=c + (255,))
    d.rectangle([x - 30, y + 14, x - 22, y + 80], fill=cd + (255,)); d.rectangle([x + 22, y + 14, x + 30, y + 80], fill=cd + (255,))
    if side == 0:
        d.rounded_rectangle([x - 34, y - 90, x + 34, y + 4], radius=10, fill=c + (255,))
        d.rectangle([x - 20, y - 74, x + 20, y - 62], fill=cd + (255,)); d.rectangle([x - 20, y - 46, x + 20, y - 34], fill=cd + (255,))
    else:
        bx = x - 34 * side
        d.rounded_rectangle([bx - 8, y - 90, bx + 8, y + 10], radius=6, fill=c + (255,))


def table(d, x, y):
    d.ellipse([x - 120, y - 26, x + 120, y + 26], fill=(120, 76, 48, 255))
    d.ellipse([x - 116, y - 30, x + 116, y + 18], fill=(170, 112, 70, 255))
    d.rectangle([x - 10, y + 10, x + 10, y + 110], fill=(96, 62, 40, 255))
    d.ellipse([x - 50, y + 100, x + 50, y + 120], fill=(96, 62, 40, 255))
    d.rounded_rectangle([x - 10, y - 50, x + 10, y - 20], radius=4, fill=(246, 240, 228, 255))  # candle
    d.ellipse([x - 6, y - 66, x + 6, y - 48], fill=(255, 210, 120, 255))


def armchair(d, x, y, side, c=(160, 60, 56)):
    d.rounded_rectangle([x - 70, y - 40, x + 70, y + 40], radius=18, fill=c + (255,))
    d.rounded_rectangle([x - 70 * side - 20, y - 120, x - 70 * side + 20, y + 40], radius=16, fill=shade(c, 0.85) + (255,))
    d.rounded_rectangle([x - 76, y - 10, x - 50, y + 44], radius=10, fill=shade(c, 0.9) + (255,))
    d.rounded_rectangle([x + 50, y - 10, x + 76, y + 44], radius=10, fill=shade(c, 0.9) + (255,))
    for lx in (x - 60, x + 52): d.rectangle([lx, y + 40, lx + 8, y + 70], fill=(80, 52, 36, 255))


def stool(d, x, y):
    d.ellipse([x - 34, y - 12, x + 34, y + 12], fill=(170, 60, 60, 255))
    d.rectangle([x - 5, y + 8, x + 5, y + 120], fill=(70, 54, 46, 255))
    d.ellipse([x - 30, y + 112, x + 30, y + 126], fill=(70, 54, 46, 255))


def two_d(path, seed=3):
    rnd = random.Random(seed)
    W, H = 3000, 1650
    FLOOR = 840
    im = gradient(W, H, (92, 60, 44), (64, 42, 32)).convert('RGBA'); d = ImageDraw.Draw(im)
    for x in range(0, W, 70):  # wall planks
        d.line([(x, 0), (x, FLOOR)], fill=(58, 38, 28, 255), width=5)
    d.rectangle([0, FLOOR - 160, W, FLOOR], fill=(78, 50, 36, 255))  # wainscot
    for x in range(0, W, 140): d.rectangle([x + 10, FLOOR - 140, x + 130, FLOOR - 20], outline=(64, 40, 30, 255), width=5)
    d.rectangle([0, FLOOR - 170, W, FLOOR - 156], fill=(120, 82, 56, 255))
    floor = gradient(W, H - FLOOR, (178, 120, 78), (132, 86, 56)).convert('RGBA'); fd = ImageDraw.Draw(floor)
    for y in range(0, H - FLOOR, 46):
        fd.line([(0, y), (W, y)], fill=(120, 78, 50, 255), width=4)
        for x in range(rnd.randint(0, 300), W, 380): fd.line([(x, y), (x, y + 46)], fill=(120, 78, 50, 255), width=4)
    im.alpha_composite(floor, (0, FLOOR)); d = ImageDraw.Draw(im)
    d.rounded_rectangle([40, 940, 640, 1260], radius=40, fill=(214, 176, 120, 255)); d.rounded_rectangle([70, 960, 610, 1240], radius=30, outline=(220, 170, 90, 255), width=8)
    d.rounded_rectangle([560, 1060, 2240, 1640], radius=40, fill=(70, 110, 120, 255)); d.rounded_rectangle([590, 1080, 2210, 1620], radius=30, outline=(120, 160, 160, 255), width=8)
    bulbs = fairy_lights(d, W, 40, rnd)

    # fireplace on the left
    d.rectangle([90, 300, 560, FLOOR], fill=(150, 64, 50, 255))
    for y in range(310, FLOOR, 40):
        for x in range(90 + (20 if (y // 40) % 2 else 0), 560, 80): d.rectangle([x, y, x + 70, y + 32], outline=(120, 50, 40, 255), width=4)
    d.rectangle([60, 270, 590, 310], fill=(236, 226, 206, 255))
    d.rounded_rectangle([200, 520, 450, FLOOR], radius=60, fill=(40, 26, 22, 255))
    for (x, c) in ((270, (255, 150, 60)), (325, (255, 200, 90)), (380, (255, 140, 60))):
        d.polygon([(x - 40, FLOOR - 20), (x + 40, FLOOR - 20), (x, FLOOR - 170)], fill=c + (255,))
    d.rectangle([210, FLOOR - 30, 440, FLOOR - 10], fill=(110, 70, 44, 255))
    for (x, c) in ((140, (240, 200, 120)), (480, (150, 180, 120))): d.rounded_rectangle([x, 220, x + 50, 270], radius=6, fill=c + (255,))

    window(im, 700, 150, 1260, 600, rnd); d = ImageDraw.Draw(im)
    chalkboard(d, 1360, 140, 1800, 560)
    window(im, 1900, 150, 2300, 520, rnd); d = ImageDraw.Draw(im)
    # shelf with jars above the counter
    d.rectangle([2400, 300, 2960, 320], fill=(120, 82, 56, 255))
    for k, x in enumerate(range(2420, 2940, 70)):
        c = [(110, 70, 40), (236, 220, 190), (90, 120, 70), (200, 150, 90)][k % 4]
        d.rounded_rectangle([x, 220, x + 50, 300], radius=10, fill=(220, 232, 236, 160)); d.rounded_rectangle([x + 6, 246, x + 44, 296], radius=6, fill=c + (255,))
    # clock
    d.ellipse([2600, 380, 2720, 500], fill=(246, 240, 228, 255), outline=(110, 70, 44, 255), width=10)
    d.line([(2660, 440), (2660, 400)], fill=(60, 40, 30, 255), width=6); d.line([(2660, 440), (2690, 450)], fill=(60, 40, 30, 255), width=6)

    # the counter, baristas behind it
    for (x, v) in ((2600, 1), (2780, 5)):
        person(d, x, 720, 0, v, scale=1.15)
        d.rounded_rectangle([x - 34, 640, x + 34, 722], radius=8, fill=(246, 240, 228, 255))  # apron
    d.rectangle([2380, 740, 2990, 1010], fill=(120, 76, 48, 255))
    d.rectangle([2360, 720, 3000, 750], fill=(176, 120, 76, 255))
    for x in range(2400, 2990, 120): d.rectangle([x, 780, x + 100, 990], outline=(96, 60, 38, 255), width=6)
    d.rounded_rectangle([2400, 640, 2530, 722], radius=10, fill=(200, 200, 208, 255)); d.rectangle([2420, 660, 2510, 690], fill=(60, 60, 66, 255))  # espresso machine
    d.rounded_rectangle([2690, 680, 2740, 722], radius=8, fill=(190, 70, 64, 255))  # till
    d.rounded_rectangle([2860, 650, 2980, 722], radius=8, fill=(200, 230, 240, 180)); d.ellipse([2880, 680, 2940, 716], fill=(220, 160, 90, 255))  # cake display

    # seats: fireside armchairs, counter stools, 12 tables (3 rows of 4)
    sits = []
    for k, x in enumerate((130, 330, 520)):
        sits.append(('arm', x, 1010, 1)); sits.append(('arm', x + 40, 1170, 1))
    for x in range(2440, 2990, 92): sits.append(('stool', x, 1020, 0))
    rows = [(1120, (860, 1260, 1660, 2060)), (1320, (760, 1160, 1560, 1960)), (1520, (860, 1260, 1660, 2060))]
    tables = []
    for y, xs in rows:
        for x in xs: tables.append((x, y))
    rndp = random.Random(11)
    taken = set(rndp.sample(range(48), 18))
    you = 25
    i = 0
    # draw back to front
    for (kind, x, y, side) in sorted(sits, key=lambda s: s[2]):
        if kind == 'arm':
            armchair(d, x, y, side)
            if i in taken: person(d, x + 6, y - 20, 1, i % 6)
        else:
            stool(d, x, y)
            if i in taken: person(d, x, y - 6, 0, i % 6, back=True)
        i += 1
    labels = []
    for (x, y) in sorted(tables, key=lambda t: t[1]):
        seats = [(x, y - 40, 0, 'back'), (x - 150, y + 6, 1, 'left'), (x + 150, y + 6, -1, 'right')]
        for (sx, sy, side, where) in seats:
            if where == 'back':
                chair(d, sx, sy - 30, 0)
                if i in taken: person(d, sx, sy - 40, 0, i % 6)
            else:
                chair(d, sx, sy, side)
                if i in taken or i == you: person(d, sx, sy - 6, side, i % 6)
                if i == you: labels.append((sx, sy - 190))
            i += 1
        table(d, x, y)
        for k in range(2):  # cups on the table
            cx = x - 40 + k * 70
            d.rounded_rectangle([cx - 14, y - 40, cx + 14, y - 14], radius=5, fill=(246, 240, 228, 255))
    for (x, y) in labels:  # "you" tag
        d.rounded_rectangle([x - 50, y - 26, x + 50, y + 14], radius=6, fill=(46, 32, 25, 255), outline=(230, 180, 80, 255), width=5)
        d.polygon([(x - 12, y + 14), (x + 12, y + 14), (x, y + 30)], fill=(230, 180, 80, 255))

    glows = [(325, 700, 420, (255, 150, 70), 70), (980, 380, 520, (200, 210, 255), 25), (2700, 650, 500, (255, 190, 110), 40)]
    glows += [(x, y, 70, (255, 190, 110), 40) for (x, y) in bulbs[::2]]
    glows += [(x, y - 58, 120, (255, 200, 120), 30) for (x, y) in tables]
    rgb = im.convert('RGB')
    for g in glows: rgb = add_glow(rgb, *g)
    out = pixel(rgb, size=(W // 2, H // 2))
    out.save(path)


if __name__ == '__main__':
    two_d('/tmp/act_2d.png')


# ---------------- isometric, banner style ----------------
def iso_view(path, seed=5):
    rnd = random.Random(seed)
    W, H = 3000, 2180
    S = 1400
    BX, BY = 1500, 700  # back corner on the floor
    WALL = 620

    def P(u, v, z=0):  # floor point (u along the right wall, v along the left wall) -> screen
        return (BX + (u - v), BY + (u + v) / 2 - z)

    im = Image.new('RGBA', (W, H), (34, 23, 15, 255))
    # floor: flat planks, then turned into a diamond
    fl = gradient(S, S, (182, 124, 80), (140, 92, 60)).convert('RGBA'); fd = ImageDraw.Draw(fl)
    for y in range(0, S, 56):
        fd.line([(0, y), (S, y)], fill=(126, 82, 52, 255), width=5)
        for x in range(rnd.randint(0, 200), S, 340): fd.line([(x, y), (x, y + 56)], fill=(126, 82, 52, 255), width=5)
    fd.rounded_rectangle([480, 420, 1300, 1340], radius=40, fill=(70, 110, 120, 255)); fd.rounded_rectangle([510, 450, 1270, 1310], radius=30, outline=(120, 160, 160, 255), width=10)
    fd.rounded_rectangle([60, 120, 470, 640], radius=30, fill=(214, 176, 120, 255)); fd.rounded_rectangle([90, 150, 440, 610], radius=20, outline=(150, 60, 56, 255), width=10)
    floor = fl.transform((W, H), Image.AFFINE, (0.5, 1, -(0.5 * BX + BY) + 0 , -0.5, 1, 0.5 * BX - BY), resample=Image.BICUBIC)
    im.alpha_composite(floor)

    # walls: flat pictures sheared onto the two back walls
    def wall_img():
        w = gradient(S, WALL, (92, 60, 44), (70, 46, 34)).convert('RGBA'); wd = ImageDraw.Draw(w)
        for x in range(0, S, 70): wd.line([(x, 0), (x, WALL)], fill=(58, 38, 28, 255), width=5)
        wd.rectangle([0, WALL - 150, S, WALL], fill=(78, 50, 36, 255)); wd.rectangle([0, WALL - 160, S, WALL - 146], fill=(120, 82, 56, 255))
        return w, wd
    left, ld = wall_img()   # along v (from the back corner towards the left corner)
    right, rd = wall_img()  # along u
    # left wall: fireplace near the back, a big window
    ld.rectangle([150, 160, 560, WALL], fill=(150, 64, 50, 255))
    for y in range(170, WALL, 40):
        for x in range(150 + (20 if (y // 40) % 2 else 0), 560, 80): ld.rectangle([x, y, x + 70, y + 32], outline=(120, 50, 40, 255), width=4)
    ld.rectangle([120, 130, 590, 170], fill=(236, 226, 206, 255))
    ld.rounded_rectangle([250, 380, 460, WALL], radius=50, fill=(40, 26, 22, 255))
    for (x, c) in ((300, (255, 150, 60)), (355, (255, 200, 90)), (410, (255, 140, 60))):
        ld.polygon([(x - 36, WALL - 10), (x + 36, WALL - 10), (x, WALL - 150)], fill=c + (255,))
    window(left, 760, 110, 1220, 440, rnd)
    rd = ImageDraw.Draw(right)
    chalkboard(rd, 170, 90, 560, 420)
    rd.rectangle([700, 250, 1300, 268], fill=(120, 82, 56, 255))
    for k, x in enumerate(range(720, 1290, 64)):
        c = [(110, 70, 40), (236, 220, 190), (90, 120, 70), (200, 150, 90)][k % 4]
        rd.rounded_rectangle([x, 176, x + 46, 250], radius=10, fill=(220, 232, 236, 160)); rd.rounded_rectangle([x + 6, 200, x + 40, 246], radius=6, fill=c + (255,))
    rd.ellipse([1180, 60, 1290, 170], fill=(246, 240, 228, 255), outline=(110, 70, 44, 255), width=10)
    lbulbs = fairy_lights(ld, S, 30, rnd); rbulbs = fairy_lights(rd, S, 30, rnd)
    # left wall: x runs from the back corner (v=0) to v=S; screen X goes left as v grows
    lw = left.transpose(Image.FLIP_LEFT_RIGHT)  # so the flat picture reads left to right on screen
    # screen (X, Y) -> flat (x, y): x = X - (BX - S), y = Y - (BY - WALL) - 0.5 * (x - S) * -1 ...
    lw_t = lw.transform((W, H), Image.AFFINE, (1, 0, -(BX - S), 0.5, 1, -(BY - WALL) - 0.5 * (BX - S) - 0.5 * S + 0), resample=Image.BICUBIC)
    rw_t = right.transform((W, H), Image.AFFINE, (1, 0, -BX, -0.5, 1, -(BY - WALL) + 0.5 * BX), resample=Image.BICUBIC)
    im.alpha_composite(lw_t); im.alpha_composite(rw_t)
    d = ImageDraw.Draw(im)
    d.line([(BX, BY - WALL), (BX, BY)], fill=(50, 32, 24, 255), width=8)

    things = []  # (depth, draw function)

    def box(u0, v0, u1, v1, h, top, side_l, side_r):
        def f():
            a, b, c, e = P(u0, v1, h), P(u1, v1, h), P(u1, v0, h), P(u0, v0, h)
            d.polygon([P(u0, v1), P(u1, v1), P(u1, v1, h), P(u0, v1, h)], fill=side_l + (255,))
            d.polygon([P(u1, v1), P(u1, v0), P(u1, v0, h), P(u1, v1, h)], fill=side_r + (255,))
            d.polygon([a, b, c, e], fill=top + (255,))
        return f

    # counter along the right wall, baristas behind it
    for (u, v) in ((560, 40), (860, 40)):
        things.append((u + v, (lambda u=u, v=v: person(d, *P(u, v, 150), 0, 1 if u < 700 else 5, scale=0.95))))
    things.append((300 + 260, box(300, 140, 1150, 260, 190, (190, 132, 86), (120, 76, 48), (100, 64, 40))))
    things.append((300 + 260 + 1, lambda: (d.rounded_rectangle([P(420, 200, 190)[0] - 60, P(420, 200, 190)[1] - 90, P(420, 200, 190)[0] + 60, P(420, 200, 190)[1]], radius=10, fill=(200, 200, 208, 255)),
                                          d.rounded_rectangle([P(980, 200, 190)[0] - 50, P(980, 200, 190)[1] - 60, P(980, 200, 190)[0] + 50, P(980, 200, 190)[1]], radius=8, fill=(190, 70, 64, 255)))))
    for k in range(6):
        u = 380 + k * 140
        def stool_f(u=u):
            x, y = P(u, 340); d.rectangle([x - 5, y - 110, x + 5, y], fill=(70, 54, 46, 255)); d.ellipse([x - 32, y - 124, x + 32, y - 100], fill=(170, 60, 60, 255))
        things.append((u + 340, stool_f))
        if k in (1, 4): things.append((u + 341, (lambda u=u: person(d, *P(u, 340, 118), 0, 2 + u % 3, back=True, scale=0.85))))
    # fireside armchairs
    for k, (u, v) in enumerate(((180, 300), (180, 460), (340, 300), (340, 460))):
        def arm(u=u, v=v):
            x, y = P(u, v); d.rounded_rectangle([x - 70, y - 70, x + 70, y], radius=18, fill=(160, 60, 56, 255)); d.rounded_rectangle([x - 70, y - 140, x - 30, y - 10], radius=14, fill=(136, 50, 48, 255))
        things.append((u + v, arm))
        if k in (0, 3): things.append((u + v + 1, (lambda u=u, v=v, k=k: person(d, *P(u, v, 60), -1, k + 3, scale=0.85))))
    # tables: 3 × 4, with 4 chairs each
    taken = random.Random(7)
    for tu in (620, 880, 1140):
        for tv in (560, 800, 1040, 1280):
            for (du, dv, f) in ((-110, 0, 1), (0, -110, 1), (110, 0, -1), (0, 110, -1)):
                u, v = tu + du, tv + dv
                sit = taken.random() < 0.22
                def ch(u=u, v=v, sit=sit, f=f):
                    x, y = P(u, v)
                    d.polygon([(x - 34, y - 46), (x, y - 62), (x + 34, y - 46), (x, y - 30)], fill=(150, 96, 60, 255))
                    d.rectangle([x - 4, y - 40, x + 4, y], fill=(96, 62, 40, 255))
                    if sit: person(d, x, y - 44, f, (u + v) // 50, scale=0.8)
                things.append((u + v, ch))
            def tb(tu=tu, tv=tv):
                x, y = P(tu, tv)
                d.rectangle([x - 8, y - 70, x + 8, y], fill=(96, 62, 40, 255))
                d.ellipse([x - 110, y - 120, x + 110, y - 64], fill=(120, 76, 48, 255)); d.ellipse([x - 106, y - 126, x + 106, y - 72], fill=(170, 112, 70, 255))
                d.rounded_rectangle([x - 8, y - 140, x + 8, y - 104], radius=4, fill=(246, 240, 228, 255)); d.ellipse([x - 6, y - 156, x + 6, y - 138], fill=(255, 210, 120, 255))
                for k in (-1, 1): d.rounded_rectangle([x + k * 50 - 12, y - 116, x + k * 50 + 12, y - 92], radius=5, fill=(246, 240, 228, 255))
            things.append((tu + tv, tb))
    for _, f in sorted(things, key=lambda t: t[0]): f()

    glows = [(P(0, 340)[0], P(0, 340)[1] - 120, 420, (255, 150, 70), 70), (P(380, 200)[0], P(380, 200)[1] - 300, 500, (255, 190, 110), 40)]
    for tu in (620, 880, 1140):
        for tv in (560, 800, 1040, 1280): glows.append((P(tu, tv)[0], P(tu, tv)[1] - 150, 130, (255, 200, 120), 35))
    rgb = im.convert('RGB')
    for g in glows: rgb = add_glow(rgb, *g)
    pixel(rgb, size=(W // 2, H // 2)).save(path)


if __name__ == '__main__':
    iso_view('/tmp/act_iso.png')
