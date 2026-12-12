"""The café Activity scene: a 3D room in one-point perspective, drawn in the banner style.
Everything is placed in metres (x across, y up, z depth from the camera) and projected, so tables,
chairs and people shrink with distance and stand on the floor properly. Then lit and pixelated.

Room: 13.3 m wide, 3.4 m high, the back wall 10 m away. 60 seats: 12 tables of 4, 6 counter stools,
6 fireside armchairs (same seats as the Cozy Corner, so /table keeps working)."""
from PIL import Image, ImageDraw, ImageFont, ImageFilter
import math, random, json
from lib import gradient, add_glow

W, H = 3600, 2000
F = 1800            # focal length (px)
CX, HOR = 1800, 718  # vanishing point
CAM = 2.4           # camera height (m): a little above the guests, looking over the tables
HALF, CEIL, BACK, FRONT = 6.67, 3.4, 10.0, 2.2
FONT = '../../bot/assets/fonts/ComicRelief-Bold.ttf'


def P(x, y, z):
    return (CX + F * x / z, HOR + F * (CAM - y) / z)


def k(z):  # pixels per metre at depth z
    return F / z


def shade(c, f):
    return tuple(max(0, min(255, int(v * f))) for v in c[:3])


def A(c, a=255):
    return tuple(c[:3]) + (a,)


def quad(d, pts, c):
    d.polygon([P(*p) for p in pts], fill=A(c))


def circle_pts(x, y, z, r, n=36):
    return [P(x + r * math.cos(t), y, z + r * math.sin(t)) for t in [i * 2 * math.pi / n for i in range(n)]]


def cyl(d, x, z, r, y0, y1, top, side):
    """A vertical cylinder (table leg, stool seat, plant pot): side band then the top."""
    pts_top = circle_pts(x, y1, z, r); pts_bot = circle_pts(x, y0, z, r)
    xs = [p[0] for p in pts_top]
    l, rr = min(xs), max(xs)
    yb = max(p[1] for p in pts_bot); yt = P(x, y1, z)[1]
    d.polygon(pts_bot, fill=A(side))
    d.rectangle([l, yt, rr, P(x, y0, z)[1]], fill=A(side))
    d.polygon(pts_top, fill=A(top))
    return yb


def box(d, x0, x1, y0, y1, z0, z1, top, front, side):
    """An axis-aligned box seen from the camera: draw the faces that face us."""
    if y1 < CAM: quad(d, [(x0, y1, z0), (x1, y1, z0), (x1, y1, z1), (x0, y1, z1)], top)
    if x1 < 0: quad(d, [(x1, y0, z0), (x1, y0, z1), (x1, y1, z1), (x1, y1, z0)], side)
    if x0 > 0: quad(d, [(x0, y0, z0), (x0, y0, z1), (x0, y1, z1), (x0, y1, z0)], side)
    quad(d, [(x0, y0, z0), (x1, y0, z0), (x1, y1, z0), (x0, y1, z0)], front)


# ---------------------------------------------------------------- room shell
def shell(rnd):
    im = Image.new('RGBA', (W, H), (30, 20, 14, 255)); d = ImageDraw.Draw(im)
    wood, wood_d, plank = (104, 68, 48), (78, 50, 36), (66, 42, 30)
    # ceiling with beams
    quad(d, [(-HALF, CEIL, FRONT), (HALF, CEIL, FRONT), (HALF, CEIL, BACK), (-HALF, CEIL, BACK)], (70, 46, 34))
    for x in [i * 1.33 - HALF for i in range(11)]:
        quad(d, [(x - 0.12, CEIL, FRONT), (x + 0.12, CEIL, FRONT), (x + 0.12, CEIL, BACK), (x - 0.12, CEIL, BACK)], (96, 64, 44))
    for z in (3.2, 5.0, 7.2):
        quad(d, [(-HALF, CEIL, z), (HALF, CEIL, z), (HALF, CEIL, z + 0.25), (-HALF, CEIL, z + 0.25)], (110, 74, 50))
    # side walls (planks run up, joints recede)
    for sx in (-HALF, HALF):
        quad(d, [(sx, 0, FRONT), (sx, 0, BACK), (sx, CEIL, BACK), (sx, CEIL, FRONT)], wood if sx < 0 else shade(wood, 0.92))
        z = FRONT
        while z < BACK:
            d.line([P(sx, 0, z), P(sx, CEIL, z)], fill=A(plank), width=max(2, int(k(z) * 0.03)))
            z += 0.35
        quad(d, [(sx, 0, FRONT), (sx, 0, BACK), (sx, 1.0, BACK), (sx, 1.0, FRONT)], wood_d)  # wainscot
        quad(d, [(sx, 1.0, FRONT), (sx, 1.0, BACK), (sx, 1.06, BACK), (sx, 1.06, FRONT)], (130, 90, 62))
    # back wall
    x0, y0 = P(-HALF, CEIL, BACK); x1, y1 = P(HALF, 0, BACK)
    d.rectangle([x0, y0, x1, y1], fill=A(wood))
    for x in range(int(x0), int(x1), 30):
        d.line([(x, y0), (x, y1)], fill=A(plank), width=3)
        for _ in range(3):
            y = rnd.uniform(y0, y1); d.line([(x + rnd.randint(4, 26), y), (x + rnd.randint(4, 26), y + rnd.randint(10, 40))], fill=A((120, 80, 56), 120), width=1)
    wy = P(0, 1.0, BACK)[1]
    d.rectangle([x0, wy, x1, y1], fill=A(wood_d))
    for x in range(int(x0) + 8, int(x1) - 60, 66): d.rectangle([x, wy + 12, x + 56, y1 - 10], outline=A((64, 40, 30)), width=3)
    d.rectangle([x0, wy - 6, x1, wy + 4], fill=A((130, 90, 62)))
    # floor: planks run towards the back, a soft gradient, rugs
    fl = gradient(W, H - int(y1), (150, 100, 66), (190, 132, 86)).convert('RGBA')
    im.alpha_composite(fl, (0, int(y1))); d = ImageDraw.Draw(im)
    quad(d, [(-HALF - 3, 0, FRONT - 1), (-HALF, 0, BACK), (HALF, 0, BACK), (HALF + 3, 0, FRONT - 1)], (176, 120, 78))
    for x in [i * 0.32 - HALF for i in range(43)]:
        d.line([P(x, 0, BACK), P(x * 1.0, 0, 1.2)], fill=A((140, 92, 60)), width=2)
    for z in [BACK - i * 0.9 for i in range(10)]:
        for x in [rnd.uniform(-HALF, HALF) for _ in range(9)]:
            a, b = P(x, 0, z), P(x, 0, z - 0.6)
            d.line([a, b], fill=A((196, 140, 92)), width=2)
    return im


def rug(d, x0, x1, z0, z1, c, border):
    quad(d, [(x0, 0.005, z0), (x1, 0.005, z0), (x1, 0.005, z1), (x0, 0.005, z1)], border)
    quad(d, [(x0 + 0.15, 0.006, z0 + 0.15), (x1 - 0.15, 0.006, z0 + 0.15), (x1 - 0.15, 0.006, z1 - 0.15), (x0 + 0.15, 0.006, z1 - 0.15)], c)
    quad(d, [(x0 + 0.35, 0.007, z0 + 0.35), (x1 - 0.35, 0.007, z0 + 0.35), (x1 - 0.35, 0.007, z1 - 0.35), (x0 + 0.35, 0.007, z1 - 0.35)], shade(c, 1.12))
    quad(d, [(x0 + 0.45, 0.008, z0 + 0.45), (x1 - 0.45, 0.008, z0 + 0.45), (x1 - 0.45, 0.008, z1 - 0.45), (x0 + 0.45, 0.008, z1 - 0.45)], c)


# ---------------------------------------------------------------- back wall details
def snow_window(im, x0, y0, x1, y1, rnd, arch=True):
    w, h = int(x1 - x0), int(y1 - y0)
    sky = gradient(w, h, (22, 30, 66), (74, 88, 138)).convert('RGBA'); sd = ImageDraw.Draw(sky)
    sd.ellipse([w * 0.7, h * 0.1, w * 0.7 + h * 0.16, h * 0.26], fill=(250, 244, 220, 255))
    for _ in range(40): x, y = rnd.randint(0, w), rnd.randint(0, int(h * 0.45)); sd.point((x, y), fill=(255, 255, 240, 200))
    sd.polygon([(0, h * 0.72), (w * 0.25, h * 0.62), (w * 0.55, h * 0.7), (w, h * 0.6), (w, h), (0, h)], fill=(208, 220, 238, 255))
    for i, hx in enumerate((w * 0.08, w * 0.36, w * 0.66)):
        hh = h * (0.16 + 0.05 * (i % 2)); hw = w * 0.2; base = h * 0.7
        sd.rectangle([hx, base - hh, hx + hw, base], fill=(52, 42, 60, 255))
        sd.polygon([(hx - 8, base - hh), (hx + hw / 2, base - hh - h * 0.1), (hx + hw + 8, base - hh)], fill=(236, 240, 248, 255))
        for j in range(2): sd.rectangle([hx + hw * (0.2 + 0.4 * j), base - hh * 0.7, hx + hw * (0.35 + 0.4 * j), base - hh * 0.4], fill=(255, 200, 110, 255))
    for t in (w * 0.2, w * 0.85):  # snowy pine trees
        for j in range(3):
            sd.polygon([(t - 40 + j * 8, h * 0.74 - j * 30), (t + 40 - j * 8, h * 0.74 - j * 30), (t, h * 0.6 - j * 34)], fill=(60, 90, 80, 255))
            sd.line([(t - 30 + j * 8, h * 0.74 - j * 30), (t + 30 - j * 8, h * 0.74 - j * 30)], fill=(236, 242, 250, 255), width=4)
    for _ in range(int(w * h / 500)):
        x, y = rnd.randint(0, w), rnd.randint(0, h); s = rnd.choice([1, 2, 2, 3])
        sd.ellipse([x - s, y - s, x + s, y + s], fill=(255, 255, 255, rnd.randint(140, 255)))
    mask = Image.new('L', (w, h), 0); md = ImageDraw.Draw(mask)
    if arch: md.rectangle([0, w // 2, w, h], fill=255); md.ellipse([0, 0, w, w], fill=255)
    else: md.rectangle([0, 0, w, h], fill=255)
    im.paste(sky, (int(x0), int(y0)), mask)
    d = ImageDraw.Draw(im)
    fr = (120, 82, 56, 255)
    if arch:
        d.arc([x0 - 10, y0 - 10, x1 + 10, y0 + w + 10], 180, 360, fill=fr, width=22)
        d.line([(x0 - 10, y0 + w / 2), (x0 - 10, y1 + 10)], fill=fr, width=22); d.line([(x1 + 10, y0 + w / 2), (x1 + 10, y1 + 10)], fill=fr, width=22)
    else:
        d.rectangle([x0 - 12, y0 - 12, x1 + 12, y1 + 12], outline=fr, width=22)
    d.line([((x0 + x1) / 2, y0), ((x0 + x1) / 2, y1)], fill=fr, width=10)
    for yy in (y0 + (y1 - y0) * 0.45,): d.line([(x0, yy), (x1, yy)], fill=fr, width=10)
    d.rectangle([x0 - 34, y1 + 6, x1 + 34, y1 + 28], fill=(150, 104, 70, 255)); d.rectangle([x0 - 34, y1 + 28, x1 + 34, y1 + 36], fill=(100, 66, 44, 255))


def chalk_menu(im, x0, y0, x1, y1):
    d = ImageDraw.Draw(im)
    d.rounded_rectangle([x0 - 16, y0 - 16, x1 + 16, y1 + 16], radius=10, fill=(110, 74, 48, 255))
    d.rectangle([x0, y0, x1, y1], fill=(42, 52, 46, 255))
    for i in range(30):
        rx = x0 + (i * 53) % int(x1 - x0); ry = y0 + (i * 37) % int(y1 - y0)
        d.ellipse([rx - 30, ry - 6, rx + 30, ry + 6], fill=(50, 61, 54, 255))
    big = ImageFont.truetype(FONT, 46); sm = ImageFont.truetype(FONT, 24)
    d.text(((x0 + x1) / 2, y0 + 44), '~ menu ~', font=big, fill=(240, 220, 170), anchor='mm')
    items = [('Matcha latte', 15), ('Chai tea latte', 15), ('Caramel macchiato', 18), ('Hot chocolate', 14), ('Cold brew', 12), ('Cinnamon roll', 10), ('Blueberry muffin', 9)]
    for i, (n, p) in enumerate(items):
        y = y0 + 100 + i * 34
        d.text((x0 + 28, y), n, font=sm, fill=(232, 228, 216), anchor='lm')
        d.text((x1 - 28, y), str(p), font=sm, fill=(240, 196, 90), anchor='rm')
        d.line([(x0 + 40 + d.textlength(n, font=sm), y + 8), (x1 - 64, y + 8)], fill=(110, 120, 112), width=2)
    for (cx, cy) in ((x0 + 40, y1 - 30), (x1 - 40, y1 - 30)):  # little chalk doodles
        d.arc([cx - 18, cy - 14, cx + 18, cy + 14], 0, 180, fill=(240, 170, 180), width=3)


def frame_pic(d, x0, y0, w, h, kind):
    d.rectangle([x0, y0, x0 + w, y0 + h], fill=(150, 104, 60, 255)); d.rectangle([x0 + 8, y0 + 8, x0 + w - 8, y0 + h - 8], fill=(236, 210, 150, 255))
    d.rectangle([x0 + 16, y0 + 16, x0 + w - 16, y0 + h - 16], fill=(150, 196, 230, 255) if kind == 0 else (246, 226, 214, 255))
    if kind == 0:
        d.polygon([(x0 + 16, y0 + h - 16), (x0 + w * 0.4, y0 + h * 0.45), (x0 + w * 0.7, y0 + h - 16)], fill=(110, 150, 100, 255))
        d.ellipse([x0 + w * 0.65, y0 + 24, x0 + w * 0.65 + 20, y0 + 44], fill=(255, 230, 150, 255))
    else:  # a coffee cup drawing
        cx, cy = x0 + w / 2, y0 + h / 2 + 6
        d.rounded_rectangle([cx - 20, cy - 14, cx + 20, cy + 18], radius=6, fill=(196, 110, 90, 255)); d.arc([cx + 12, cy - 8, cx + 30, cy + 10], 270, 90, fill=(196, 110, 90, 255), width=5)
        for s in (-8, 4): d.arc([cx + s - 6, cy - 40, cx + s + 6, cy - 18], 90, 270, fill=(160, 140, 130, 255), width=3)


def back_wall(im, rnd):
    d = ImageDraw.Draw(im)
    # big arched window (left of centre) and a smaller one (right)
    a0 = P(-4.2, 2.9, BACK); a1 = P(-1.6, 1.15, BACK)
    snow_window(im, a0[0], a0[1], a1[0], a1[1], rnd)
    b0 = P(2.0, 2.6, BACK); b1 = P(3.4, 1.3, BACK)
    snow_window(im, b0[0], b0[1], b1[0], b1[1], rnd, arch=False)
    d = ImageDraw.Draw(im)
    c0 = P(-1.1, 2.95, BACK); c1 = P(1.6, 1.25, BACK)
    chalk_menu(im, c0[0], c0[1], c1[0], c1[1])
    d = ImageDraw.Draw(im)
    for (x, kind) in ((3.9, 0), (4.8, 1)):
        p = P(x, 2.5, BACK); frame_pic(d, p[0], p[1], 120, 96, kind)
    # curtains on the arched window
    for x in (-4.45, -1.45):
        p0 = P(x, 3.0, BACK); p1 = P(x + 0.25, 1.1, BACK)
        d.rectangle([p0[0], p0[1], p1[0], p1[1]], fill=(150, 56, 54, 255))
        for i in range(3): d.line([(p0[0] + 8 + i * 14, p0[1]), (p0[0] + 8 + i * 14, p1[1])], fill=(122, 44, 44, 255), width=3)
        d.rectangle([p0[0] - 4, p1[1] - 140, p1[0] + 4, p1[1] - 124], fill=(220, 180, 100, 255))
    rp0, rp1 = P(-4.6, 3.05, BACK), P(-1.2, 3.05, BACK)
    d.rectangle([rp0[0], rp0[1] - 6, rp1[0], rp0[1] + 4], fill=(90, 62, 44, 255))
    # plant pots on the sill
    for x in (-3.9, -2.9, -2.0):
        p = P(x, 1.2, BACK)
        d.rounded_rectangle([p[0] - 16, p[1] - 30, p[0] + 16, p[1]], radius=5, fill=(196, 110, 80, 255))
        for a in range(-60, 61, 30): d.ellipse([p[0] + a * 0.4 - 12, p[1] - 58 + abs(a) * 0.2, p[0] + a * 0.4 + 12, p[1] - 30 + abs(a) * 0.2], fill=(96, 150, 90, 255))


# ---------------------------------------------------------------- side walls
def left_wall(im, rnd):
    d = ImageDraw.Draw(im)
    x = -HALF
    # fireplace: a brick chimney breast that sticks out of the wall, with the fire on its face
    z0, z1, fx = 9.85, 8.15, x + 0.55
    box(d, x, fx, 0, CEIL, z1, z0, (140, 60, 48), (150, 64, 50), (164, 70, 54))
    for yy in [i * 0.14 for i in range(25)]:
        d.line([P(fx, yy, z0), P(fx, yy, z1)], fill=A((126, 52, 42)), width=2)
        zz = z1 + (0.0 if int(yy / 0.14) % 2 else 0.12)
        while zz < z0:
            d.line([P(fx, yy, zz), P(fx, yy + 0.14, zz)], fill=A((126, 52, 42)), width=2); zz += 0.24
    box(d, x, fx + 0.22, 1.18, 1.28, z1 - 0.2, z0 + 0.2, (236, 226, 206), (220, 210, 190), (210, 200, 180))  # mantel
    quad(d, [(fx + 0.01, 0, z0 - 0.4), (fx + 0.01, 0, z1 + 0.4), (fx + 0.01, 0.85, z1 + 0.4), (fx + 0.01, 0.85, z0 - 0.4)], (34, 22, 18))
    quad(d, [(fx + 0.01, 0.85, z0 - 0.4), (fx + 0.01, 0.85, z1 + 0.4), (fx + 0.01, 0.95, z1 + 0.4), (fx + 0.01, 0.95, z0 - 0.4)], (110, 46, 36))
    quad(d, [(fx + 0.02, 0.04, 9.35), (fx + 0.02, 0.04, 8.65), (fx + 0.02, 0.13, 8.65), (fx + 0.02, 0.13, 9.35)], (110, 70, 44))
    for (zz, c, hh) in ((9.25, (255, 140, 60), 0.5), (9.0, (255, 200, 90), 0.66), (8.75, (255, 150, 60), 0.48)):
        d.polygon([P(fx + 0.02, 0.1, zz + 0.18), P(fx + 0.02, 0.1, zz - 0.18), P(fx + 0.02, hh, zz)], fill=A(c))
    d.polygon([P(fx + 0.03, 0.1, 9.1), P(fx + 0.03, 0.1, 8.9), P(fx + 0.03, 0.38, 9.0)], fill=A((255, 244, 190)))
    for (zz, c) in ((9.6, (240, 200, 120)), (8.4, (150, 180, 120)), (9.0, (196, 110, 80))):  # things on the mantel
        p = P(fx + 0.1, 1.28, zz); s = k(zz) * 0.14
        d.rounded_rectangle([p[0] - s * 0.5, p[1] - s, p[0] + s * 0.5, p[1]], radius=4, fill=A(c))
    x = fx  # the garland hangs from the mantel's edge
    # garland on the mantel
    pts = [P(x + 0.22, 1.2 - 0.08 * math.sin(i / 2), z1 - 0.2 + i * 0.1) for i in range(21)]
    d.line(pts, fill=A((80, 130, 80)), width=10)
    for i in range(0, 21, 3): q = pts[i]; d.ellipse([q[0] - 6, q[1] - 6, q[0] + 6, q[1] + 6], fill=A((220, 60, 60)))
    x = -HALF
    # bookshelf in front of the fireplace
    quad(d, [(x, 0, 7.9), (x, 0, 6.5), (x, 2.4, 6.5), (x, 2.4, 7.9)], (96, 62, 40))
    colors = [(176, 70, 60), (70, 110, 150), (200, 160, 80), (100, 140, 90), (150, 100, 160), (220, 200, 170)]
    for s in range(5):
        yy = 0.2 + s * 0.45
        quad(d, [(x + 0.02, yy, 7.85), (x + 0.02, yy, 6.55), (x + 0.02, yy + 0.04, 6.55), (x + 0.02, yy + 0.04, 7.85)], (130, 88, 58))
        zz = 6.6
        while zz < 7.8:
            wdt = rnd.uniform(0.05, 0.09); hh = rnd.uniform(0.28, 0.38)
            quad(d, [(x + 0.03, yy + 0.04, zz), (x + 0.03, yy + 0.04, zz + wdt), (x + 0.03, yy + 0.04 + hh, zz + wdt), (x + 0.03, yy + 0.04 + hh, zz)], rnd.choice(colors))
            zz += wdt + 0.01
    # a window near the front with snow
    quad(d, [(x, 1.1, 4.6), (x, 1.1, 3.0), (x, 2.7, 3.0), (x, 2.7, 4.6)], (120, 82, 56))
    quad(d, [(x + 0.01, 1.2, 4.5), (x + 0.01, 1.2, 3.1), (x + 0.01, 2.6, 3.1), (x + 0.01, 2.6, 4.5)], (40, 52, 96))
    quad(d, [(x + 0.01, 1.2, 4.5), (x + 0.01, 1.2, 3.1), (x + 0.01, 1.6, 3.1), (x + 0.01, 1.6, 4.5)], (210, 222, 240))
    for _ in range(160):
        zz = rnd.uniform(3.1, 4.5); yy = rnd.uniform(1.2, 2.6); p = P(x + 0.02, yy, zz); s = rnd.choice([1, 2, 3])
        d.ellipse([p[0] - s, p[1] - s, p[0] + s, p[1] + s], fill=(255, 255, 255, 220))
    for zz in (3.8,): d.line([P(x + 0.02, 1.2, zz), P(x + 0.02, 2.6, zz)], fill=A((120, 82, 56)), width=14)
    d.line([P(x + 0.02, 1.9, 4.5), P(x + 0.02, 1.9, 3.1)], fill=A((120, 82, 56)), width=14)


def right_wall(im, rnd):
    d = ImageDraw.Draw(im)
    x = HALF
    # shelves with jars behind the counter
    for yy in (1.65, 2.2):
        quad(d, [(x, yy, 9.6), (x, yy, 4.4), (x - 0.3, yy, 4.4), (x - 0.3, yy, 9.6)], (130, 88, 58))
        quad(d, [(x - 0.3, yy - 0.05, 4.4), (x - 0.3, yy - 0.05, 9.6), (x - 0.3, yy, 9.6), (x - 0.3, yy, 4.4)], (100, 66, 44))
        zz = 4.6
        while zz < 9.4:
            c = rnd.choice([(110, 70, 40), (236, 220, 190), (90, 120, 70), (200, 150, 90), (150, 60, 50)])
            p = P(x - 0.15, yy, zz); s = k(zz) * 0.18
            d.rounded_rectangle([p[0] - s * 0.4, p[1] - s, p[0] + s * 0.4, p[1]], radius=3, fill=A((220, 232, 236), 170))
            d.rounded_rectangle([p[0] - s * 0.32, p[1] - s * 0.7, p[0] + s * 0.32, p[1] - 2], radius=2, fill=A(c))
            d.rectangle([p[0] - s * 0.42, p[1] - s * 1.1, p[0] + s * 0.42, p[1] - s * 0.95], fill=A((176, 120, 76)))
            zz += 0.32
    # menu boards above the shelves
    for (z0, z1) in ((8.8, 7.2), (6.6, 5.0)):
        quad(d, [(x - 0.01, 2.5, z0), (x - 0.01, 2.5, z1), (x - 0.01, 3.15, z1), (x - 0.01, 3.15, z0)], (110, 74, 48))
        quad(d, [(x - 0.02, 2.56, z0 - 0.08), (x - 0.02, 2.56, z1 + 0.08), (x - 0.02, 3.09, z1 + 0.08), (x - 0.02, 3.09, z0 - 0.08)], (44, 52, 47))
        for i in range(4):
            yy = 3.0 - i * 0.12
            d.line([P(x - 0.03, yy, z0 - 0.2), P(x - 0.03, yy, (z0 + z1) / 2)], fill=A((226, 222, 210)), width=3)
            d.line([P(x - 0.03, yy, z1 + 0.35), P(x - 0.03, yy, z1 + 0.2)], fill=A((240, 196, 90)), width=3)
    # a clock near the front
    p = P(x - 0.02, 2.5, 3.6); r = k(3.6) * 0.22
    d.ellipse([p[0] - r * 0.6, p[1] - r, p[0] + r * 0.6, p[1] + r], fill=A((246, 240, 228)), outline=A((110, 70, 44)), width=8)
    d.line([p, (p[0], p[1] - r * 0.7)], fill=A((60, 40, 30)), width=5); d.line([p, (p[0] + r * 0.35, p[1] + r * 0.1)], fill=A((60, 40, 30)), width=5)


def fairy_lights(d, rnd):
    lights = []
    for (a, b) in (((-HALF, CEIL - 0.05, FRONT + 0.3), (-HALF, CEIL - 0.05, BACK)), ((-HALF, CEIL - 0.05, BACK), (HALF, CEIL - 0.05, BACK)), ((HALF, CEIL - 0.05, BACK), (HALF, CEIL - 0.05, FRONT + 0.3))):
        n = 40
        pts = []
        for i in range(n + 1):
            t = i / n
            x = a[0] + (b[0] - a[0]) * t; z = a[2] + (b[2] - a[2]) * t
            y = a[1] - 0.18 * abs(math.sin(t * math.pi * 5))
            pts.append(P(x, y, z))
        d.line(pts, fill=A((40, 30, 24)), width=3)
        for i in range(1, n, 2):
            q = pts[i]; c = rnd.choice([(255, 210, 120), (255, 160, 140), (180, 220, 255), (255, 240, 180)])
            d.ellipse([q[0] - 6, q[1] - 6, q[0] + 6, q[1] + 8], fill=A(c)); lights.append(q)
    return lights


# ---------------------------------------------------------------- furniture and people
PEOPLE = [  # shirt, hair, skin, hairstyle
    ((90, 140, 220), (60, 40, 32), (250, 216, 186), 'short'), ((220, 90, 120), (236, 180, 90), (252, 224, 200), 'bun'),
    ((120, 186, 90), (40, 30, 30), (210, 156, 116), 'short'), ((246, 236, 216), (170, 80, 50), (250, 216, 186), 'long'),
    ((246, 190, 70), (90, 60, 40), (232, 186, 146), 'cap'), ((150, 110, 210), (30, 24, 30), (252, 226, 204), 'long'),
]
OUT = (52, 34, 28)


def person(d, x, y, z, facing, v, back=False, barista=False):
    """A seated (or standing behind the counter) chibi, feet/hips at world (x, y, z). facing: -1 left, 0 us, +1 right."""
    shirt, hair, skin, style = PEOPLE[v % len(PEOPLE)]
    if barista: shirt = (246, 240, 228)
    s = k(z)
    hx, hy = P(x, y, z)
    bw, bh = 0.2 * s, 0.34 * s
    # body with a darker side and an outline
    d.rounded_rectangle([hx - bw - 2, hy - bh - 2, hx + bw + 2, hy + 2], radius=int(bw * 0.6), fill=A(OUT))
    d.rounded_rectangle([hx - bw, hy - bh, hx + bw, hy], radius=int(bw * 0.6), fill=A(shirt))
    d.rounded_rectangle([hx + bw * 0.2, hy - bh, hx + bw, hy], radius=int(bw * 0.6), fill=A(shade(shirt, 0.86)))
    if barista: d.rounded_rectangle([hx - bw * 0.7, hy - bh * 0.7, hx + bw * 0.7, hy], radius=int(bw * 0.3), fill=A((150, 90, 60)))
    if not back and not barista:  # hands holding a cup
        cx = hx + facing * bw * 0.6
        d.rounded_rectangle([cx - bw * 0.35, hy - bh * 0.55, cx + bw * 0.35, hy - bh * 0.15], radius=4, fill=A((246, 240, 228)))
        d.ellipse([cx - bw * 0.45, hy - bh * 0.45, cx - bw * 0.15, hy - bh * 0.2], fill=A(skin)); d.ellipse([cx + bw * 0.15, hy - bh * 0.45, cx + bw * 0.45, hy - bh * 0.2], fill=A(skin))
    r = 0.17 * s
    cy = hy - bh - r * 0.85
    d.ellipse([hx - r - 2, cy - r - 2, hx + r + 2, cy + r + 2], fill=A(OUT))
    d.ellipse([hx - r, cy - r, hx + r, cy + r], fill=A(skin))
    if back:
        d.ellipse([hx - r - 1, cy - r - 2, hx + r + 1, cy + r * 0.9], fill=A(hair))
        d.ellipse([hx - r * 0.5, cy - r * 0.9, hx + r * 0.1, cy - r * 0.4], fill=A(shade(hair, 1.2)))
        if style == 'bun': d.ellipse([hx - r * 0.4, cy - r * 1.6, hx + r * 0.4, cy - r * 0.8], fill=A(hair))
        return
    # hair
    d.chord([hx - r - 2, cy - r - 3, hx + r + 2, cy + r * 0.2], 180, 360, fill=A(hair))
    d.ellipse([hx - r - 2, cy - r * 0.6, hx - r * 0.7, cy + r * 0.35], fill=A(hair)); d.ellipse([hx + r * 0.7, cy - r * 0.6, hx + r + 2, cy + r * 0.35], fill=A(hair))
    if style == 'bun': d.ellipse([hx - r * 0.45, cy - r * 1.75, hx + r * 0.45, cy - r * 0.9], fill=A(hair))
    if style == 'long':
        d.rounded_rectangle([hx - r * 1.05, cy - r * 0.2, hx - r * 0.7, cy + r * 1.3], radius=6, fill=A(hair)); d.rounded_rectangle([hx + r * 0.7, cy - r * 0.2, hx + r * 1.05, cy + r * 1.3], radius=6, fill=A(hair))
    if style == 'cap':
        d.chord([hx - r * 1.05, cy - r * 1.15, hx + r * 1.05, cy + r * 0.3], 180, 360, fill=A((200, 70, 60))); d.ellipse([hx + facing * r * 0.5 - r * 0.6, cy - r * 0.45, hx + facing * r * 0.5 + r * 0.6, cy - r * 0.15], fill=A((170, 56, 50)))
    d.ellipse([hx - r * 0.55, cy - r * 0.85, hx - r * 0.05, cy - r * 0.5], fill=A(shade(hair, 1.25)))
    off = r * 0.25 * facing
    for e in (-0.38, 0.38):
        ex = hx + e * r + off
        d.ellipse([ex - r * 0.12, cy + r * 0.02, ex + r * 0.12, cy + r * 0.32], fill=A((40, 28, 26)))
        d.ellipse([ex - r * 0.06, cy + r * 0.05, ex + r * 0.01, cy + r * 0.13], fill=A((255, 255, 255)))
    for e in (-0.62, 0.62): d.ellipse([hx + e * r + off - r * 0.15, cy + r * 0.38, hx + e * r + off + r * 0.15, cy + r * 0.52], fill=A((246, 150, 150), 220))
    d.arc([hx + off - r * 0.12, cy + r * 0.36, hx + off + r * 0.12, cy + r * 0.56], 20, 160, fill=A((90, 50, 40)), width=max(2, int(r * 0.06)))


def chair(d, x, z, facing):
    """facing: +1 looks right (backrest on the left), -1 looks left, 0 looks at us (backrest behind), 2 = back to us."""
    c, cd = (156, 100, 62), (112, 72, 46)
    for (dx, dz) in ((-0.18, -0.18), (0.18, -0.18), (-0.18, 0.18), (0.18, 0.18)):
        d.line([P(x + dx, 0, z + dz), P(x + dx, 0.45, z + dz)], fill=A(cd), width=max(3, int(k(z) * 0.035)))
    if facing == 0: box(d, x - 0.2, x + 0.2, 0.45, 0.95, z + 0.17, z + 0.21, c, shade(c, 0.95), cd)
    if facing in (1, -1):
        bx = x - 0.2 * facing
        box(d, min(bx, bx - 0.04 * facing), max(bx, bx - 0.04 * facing), 0.45, 0.95, z - 0.2, z + 0.2, c, cd, shade(c, 0.9))
    box(d, x - 0.21, x + 0.21, 0.42, 0.47, z - 0.21, z + 0.21, shade(c, 1.1), cd, cd)
    if facing == 2: box(d, x - 0.2, x + 0.2, 0.45, 0.95, z - 0.21, z - 0.17, c, shade(c, 1.05), cd)


def table(d, x, z, rnd, cups=2):
    cyl(d, x, z, 0.25, 0, 0.03, (90, 58, 38), (80, 52, 34))
    d.line([P(x, 0.03, z), P(x, 0.72, z)], fill=A((96, 62, 40)), width=max(4, int(k(z) * 0.07)))
    cyl(d, x, z, 0.5, 0.70, 0.76, (178, 118, 74), (120, 76, 48))
    # candle in a jar, cups, a tiny plant or pastry
    p = P(x, 0.76, z); s = k(z)
    d.rounded_rectangle([p[0] - s * 0.04, p[1] - s * 0.1, p[0] + s * 0.04, p[1]], radius=3, fill=A((246, 236, 214)))
    d.ellipse([p[0] - s * 0.025, p[1] - s * 0.16, p[0] + s * 0.025, p[1] - s * 0.09], fill=A((255, 214, 120)))
    for dx in (-0.25, 0.25)[:cups]:
        q = P(x + dx, 0.76, z + 0.08)
        d.rounded_rectangle([q[0] - s * 0.045, q[1] - s * 0.08, q[0] + s * 0.045, q[1]], radius=3, fill=A((246, 240, 228)))
        d.ellipse([q[0] - s * 0.04, q[1] - s * 0.09, q[0] + s * 0.04, q[1] - s * 0.065], fill=A((120, 76, 50)))
    q = P(x - 0.05, 0.76, z - 0.22)
    d.ellipse([q[0] - s * 0.09, q[1] - s * 0.02, q[0] + s * 0.09, q[1] + s * 0.02], fill=A((240, 236, 226)))
    d.ellipse([q[0] - s * 0.05, q[1] - s * 0.06, q[0] + s * 0.05, q[1]], fill=A(rnd.choice([(200, 140, 80), (120, 80, 160), (220, 170, 90)])))


def armchair(d, x, z, facing):
    c = (164, 62, 56)
    box(d, x - 0.38, x + 0.38, 0.12, 0.48, z - 0.35, z + 0.35, shade(c, 1.12), c, shade(c, 0.8))
    if facing == -1: box(d, x + 0.26, x + 0.4, 0.48, 1.05, z - 0.35, z + 0.35, shade(c, 1.05), shade(c, 0.9), shade(c, 0.75))
    else: box(d, x - 0.4, x - 0.26, 0.48, 1.05, z - 0.35, z + 0.35, shade(c, 1.05), shade(c, 0.9), shade(c, 0.75))
    box(d, x - 0.4, x + 0.4, 0.48, 0.66, z + 0.25, z + 0.37, shade(c, 1.05), shade(c, 0.9), shade(c, 0.8))
    box(d, x - 0.4, x + 0.4, 0.48, 0.66, z - 0.37, z - 0.25, shade(c, 1.05), shade(c, 0.95), shade(c, 0.8))


def stool(d, x, z):
    d.line([P(x, 0, z), P(x, 0.7, z)], fill=A((70, 54, 46)), width=max(4, int(k(z) * 0.05)))
    cyl(d, x, z, 0.2, 0, 0.02, (70, 54, 46), (60, 46, 40))
    cyl(d, x, z, 0.21, 0.68, 0.76, (190, 64, 62), (140, 46, 46))


def counter(d, rnd):
    x0, x1, z0, z1 = 4.3, HALF, 4.2, 9.7
    box(d, x0, x1, 0, 1.05, z0, z1, (190, 132, 86), (128, 82, 52), (112, 72, 46))
    # front panels on the side that faces the room
    z = z0 + 0.15
    while z < z1 - 0.4:
        quad(d, [(x0 - 0.001, 0.12, z), (x0 - 0.001, 0.12, z + 0.5), (x0 - 0.001, 0.9, z + 0.5), (x0 - 0.001, 0.9, z)], (118, 76, 48))
        z += 0.62
    box(d, x0 - 0.08, x1, 1.05, 1.12, z0 - 0.08, z1, (206, 150, 100), (160, 108, 70), (140, 94, 60))
    # espresso machine, cake case, till, cups, tip jar
    box(d, 5.0, 5.7, 1.12, 1.62, 8.0, 8.6, (220, 220, 228), (190, 190, 200), (160, 160, 170))
    for zz in (8.15, 8.45):
        a = P(5.0, 1.32, zz); d.line([a, (a[0], a[1] + k(zz) * 0.12)], fill=A((60, 60, 66)), width=6)
    box(d, 4.5, 5.4, 1.12, 1.45, 6.2, 7.3, (230, 240, 246), (210, 230, 240), (190, 210, 222))
    for i, zz in enumerate((6.4, 6.7, 7.0)):
        p = P(4.95, 1.2, zz); s = k(zz)
        d.ellipse([p[0] - s * 0.12, p[1] - s * 0.08, p[0] + s * 0.12, p[1]], fill=A([(220, 160, 90), (120, 70, 50), (240, 200, 120)][i]))
    box(d, 4.6, 5.2, 1.12, 1.4, 5.0, 5.4, (190, 70, 64), (170, 60, 56), (140, 48, 44))
    p = P(4.55, 1.12, 4.6); s = k(4.6)
    d.rounded_rectangle([p[0] - s * 0.08, p[1] - s * 0.2, p[0] + s * 0.08, p[1]], radius=6, fill=A((220, 236, 240), 180))
    for i in range(4): d.ellipse([p[0] - s * 0.05 + i * 4, p[1] - s * 0.06 - i * 5, p[0] - s * 0.02 + i * 4, p[1] - s * 0.03 - i * 5], fill=A((236, 186, 70)))


def big_plant(d, x, z, rnd):
    cyl(d, x, z, 0.3, 0, 0.5, (210, 120, 86), (180, 98, 70))
    base = P(x, 0.5, z); s = k(z)
    for i in range(26):
        a = rnd.uniform(-2.6, -0.5); r = rnd.uniform(0.2, 0.75) * s
        cx, cy = base[0] + math.cos(a) * r * 0.9, base[1] + math.sin(a) * r * 1.3
        c = rnd.choice([(84, 140, 80), (100, 160, 90), (70, 120, 70), (120, 176, 100)])
        d.ellipse([cx - s * 0.16, cy - s * 0.09, cx + s * 0.16, cy + s * 0.09], fill=A(c))


def pendant(d, x, z, lights):
    top = P(x, CEIL, z); bulb = P(x, 2.75, z); s = k(z)
    d.line([top, bulb], fill=A((40, 30, 24)), width=max(2, int(s * 0.02)))
    d.polygon([(bulb[0] - s * 0.22, bulb[1] + s * 0.12), (bulb[0] + s * 0.22, bulb[1] + s * 0.12), (bulb[0] + s * 0.1, bulb[1] - s * 0.04), (bulb[0] - s * 0.1, bulb[1] - s * 0.04)], fill=A((60, 90, 80)))
    d.ellipse([bulb[0] - s * 0.07, bulb[1] + s * 0.06, bulb[0] + s * 0.07, bulb[1] + s * 0.18], fill=A((255, 232, 170)))
    lights.append((bulb[0], bulb[1] + s * 0.12, s))


# ---------------------------------------------------------------- seats (the same 60 as the Cozy Corner)
TABLE_X = (-2.3, 0.0, 2.2)
TABLE_Z = (9.0, 7.75, 6.5, 5.25)


def seat_list():
    seats = []
    for n, (tz, tx) in enumerate([(z, x) for z in TABLE_Z for x in TABLE_X]):
        t = f'T{n + 1}'
        seats += [{'id': f'{t}xb', 'x': tx, 'z': tz + 0.72, 'face': 0, 'area': f'table {n + 1}'},
                  {'id': f'{t}yb', 'x': tx - 0.78, 'z': tz, 'face': 1, 'area': f'table {n + 1}'},
                  {'id': f'{t}yf', 'x': tx + 0.78, 'z': tz, 'face': -1, 'area': f'table {n + 1}'},
                  {'id': f'{t}xf', 'x': tx, 'z': tz - 0.72, 'face': 2, 'area': f'table {n + 1}'}]
    for i in range(6):
        seats.append({'id': f'B{i + 1}', 'x': 3.75, 'z': 9.2 - i * 0.85, 'face': 3, 'area': 'the counter'})
    for i, (x, z) in enumerate(((-4.9, 9.55), (-3.95, 9.55), (-4.9, 8.65), (-3.95, 8.65), (-4.9, 7.75), (-3.95, 7.75))):
        seats.append({'id': f'F{i + 1}', 'x': x, 'z': z, 'face': -1, 'area': 'the fireside'})
    return seats


def render(path, people=None, seed=4, you='T11yb'):
    rnd = random.Random(seed)
    im = shell(rnd); d = ImageDraw.Draw(im)
    rug(d, -5.6, -3.45, 7.2, 9.95, (196, 160, 110), (150, 60, 56))
    rug(d, -3.4, 3.2, 4.2, 9.8, (66, 104, 116), (110, 150, 150))
    back_wall(im, rnd); left_wall(im, rnd); right_wall(im, rnd)
    d = ImageDraw.Draw(im)
    lights = fairy_lights(d, rnd)
    seats = seat_list()
    if people is None:
        pr = random.Random(9); people = {s['id']: pr.randrange(6) for s in pr.sample(seats, 24)}
        people[you] = 0
        people.pop('T11xf', None)
    # soft shadows under furniture
    sh = Image.new('RGBA', im.size, (0, 0, 0, 0)); sd = ImageDraw.Draw(sh)
    for tz in TABLE_Z:
        for tx in TABLE_X: sd.polygon(circle_pts(tx, 0.01, tz, 0.9), fill=(20, 10, 6, 90))
    sd.polygon([P(4.1, 0.01, 4.0), P(4.1, 0.01, 9.7), P(3.6, 0.01, 9.7), P(3.6, 0.01, 4.0)], fill=(20, 10, 6, 70))
    im.alpha_composite(sh.filter(ImageFilter.GaussianBlur(14))); d = ImageDraw.Draw(im)

    items = []  # (depth, drawer); far first
    items.append((9.9, lambda: (person(d, 5.5, 1.0, 7.8, 0, 1, barista=True), person(d, 5.5, 1.0, 6.0, 0, 5, barista=True))))
    items.append((9.7, lambda: counter(d, rnd)))
    for s in seats:
        def draw_seat(s=s):
            v = people.get(s['id'])
            if s['face'] == 3:
                stool(d, s['x'], s['z'])
                if v is not None: person(d, s['x'], 0.76, s['z'], 1, v, back=False)
            elif s['area'] == 'the fireside':
                armchair(d, s['x'], s['z'], -1)
                if v is not None: person(d, s['x'] - 0.05, 0.5, s['z'], -1, v)
            else:
                chair(d, s['x'], s['z'], s['face'])
                if v is not None:
                    person(d, s['x'], 0.47, s['z'], {0: 0, 1: 1, -1: -1, 2: 0}[s['face']], v, back=s['face'] == 2)
            if s['id'] == you and v is not None:
                p = P(s['x'], 1.5, s['z']); kk = k(s['z'])
                d.rounded_rectangle([p[0] - kk * 0.2, p[1] - kk * 0.13, p[0] + kk * 0.2, p[1]], radius=8, fill=A((46, 32, 25)), outline=A((230, 180, 80)), width=4)
                d.text((p[0], p[1] - kk * 0.065), 'you', font=ImageFont.truetype(FONT, int(kk * 0.09)), fill=(246, 214, 138), anchor='mm')
        depth = s['z'] + (0.05 if s['face'] == 0 else 0)
        items.append((depth, draw_seat))
    for tz in TABLE_Z:
        for tx in TABLE_X: items.append((tz - 0.01 if True else tz, (lambda tx=tx, tz=tz: table(d, tx, tz, rnd))))
    items.append((2.6, lambda: big_plant(d, -5.8, 2.6, rnd)))
    items.append((3.0, lambda: big_plant(d, 5.8, 3.0, rnd)))
    for _, f in sorted(items, key=lambda t: -t[0]): f()
    pend = []
    for tz in TABLE_Z[2:]:
        for tx in (TABLE_X[0], TABLE_X[2]): pendant(d, tx, tz, pend)

    # light: warm pools from lamps and candles, the fire, cool window light, vignette
    rgb = im.convert('RGB')
    small = rgb.resize((W // 4, H // 4), Image.LANCZOS)
    g = [(P(-HALF, 0.5, 9.0)[0] / 4, P(-HALF, 0.5, 9.0)[1] / 4, 130, (255, 140, 60), 80)]
    g += [(x / 4, y / 4, s * 0.9 / 4, (255, 200, 120), 45) for (x, y, s) in pend]
    for tz in TABLE_Z:
        for tx in TABLE_X:
            p = P(tx, 0.85, tz); g.append((p[0] / 4, p[1] / 4, k(tz) * 0.5 / 4, (255, 190, 110), 40))
    a0 = P(-2.9, 2.0, BACK); g.append((a0[0] / 4, a0[1] / 4, 140, (170, 190, 255), 25))
    g += [(x / 4, y / 4, 14, (255, 200, 130), 35) for (x, y) in lights[::2]]
    glow = Image.new('RGB', small.size, (0, 0, 0))
    for gg in g: glow = add_glow(glow, *gg)
    glow = glow.resize((W, H), Image.BICUBIC)
    from PIL import ImageChops
    rgb = ImageChops.add(rgb, glow)
    import numpy as np
    yy, xx = np.mgrid[0:H, 0:W]
    v = 1 - 0.42 * (((xx - W / 2) / (W / 1.7)) ** 2 + ((yy - H / 2.2) / (H / 1.4)) ** 2)
    rgb = Image.fromarray(np.clip(np.array(rgb, dtype=float) * np.clip(v, 0.45, 1)[..., None], 0, 255).astype('uint8'))
    # pixelate: 4 px cells → 900×500 cells, shown at 1800×1000
    cells = rgb.resize((W // 4, H // 4), Image.LANCZOS).quantize(colors=180, method=Image.Quantize.MEDIANCUT, dither=Image.Dither.NONE).convert('RGB')
    cells.resize((W // 2, H // 2), Image.NEAREST).crop((0, 90, W // 2, H // 2 - 20)).save(path)
    return seats


if __name__ == '__main__':
    render('/tmp/cafe3d.png')
