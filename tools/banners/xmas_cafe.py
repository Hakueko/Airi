import os
"""Airi's café at Christmas, for the Activity: real pixel art.
Drawn pixel by pixel at its final size (480×270, shown ×4), in a little 3D room, then lit by a
"shader" pass: lamps, fire, candles and moonlight add up into a light map, the light falls in
stepped bands with an ordered dither, and the lights bloom. No people: avatars sit on the seats.
"""
from PIL import Image, ImageDraw, ImageFilter
import numpy as np
import math, random, json

W, H = 480, 270
F, CX, HOR, CAM = 182, 240, 124, 1.5
HALF, CEIL, BACK = 5.0, 3.1, 6.6
rnd = random.Random(12)


def P(x, y, z):
    return (CX + F * x / z, HOR + F * (CAM - y) / z)


def k(z):
    return F / z


def C(c, a=255):
    return (int(c[0]), int(c[1]), int(c[2]), a)


def tone(c, f):
    return tuple(max(0, min(255, int(v * f))) for v in c)


class Canvas:
    """Albedo (colours), emission (things that glow) and a list of lights."""

    def __init__(self):
        self.al = Image.new('RGBA', (W, H), (40, 28, 24, 255)); self.d = ImageDraw.Draw(self.al)
        self.em = Image.new('RGB', (W, H), (0, 0, 0)); self.e = ImageDraw.Draw(self.em)
        self.lights = []  # (x, y, radius, (r,g,b), strength)
        self.shafts = []  # moonlight polygons

    def poly(self, pts, c, glow=None):
        self.d.polygon(pts, fill=C(c))
        if glow: self.e.polygon(pts, fill=glow)

    def quad3(self, pts3, c, glow=None):
        self.poly([P(*p) for p in pts3], c, glow)

    def rect(self, box, c, glow=None):
        self.d.rectangle(box, fill=C(c))
        if glow: self.e.rectangle(box, fill=glow)

    def px(self, x, y, c, glow=None):
        self.d.point((x, y), fill=C(c))
        if glow: self.e.point((x, y), fill=glow)

    def ell(self, box, c, glow=None):
        self.d.ellipse(box, fill=C(c))
        if glow: self.e.ellipse(box, fill=glow)

    def line(self, pts, c, w=1, glow=None):
        self.d.line(pts, fill=C(c), width=w)
        if glow: self.e.line(pts, fill=glow, width=w)


def box3(cv, x0, x1, y0, y1, z0, z1, top, front, side):
    if y1 < CAM: cv.quad3([(x0, y1, z0), (x1, y1, z0), (x1, y1, z1), (x0, y1, z1)], top)
    if x1 < 0: cv.quad3([(x1, y0, z0), (x1, y0, z1), (x1, y1, z1), (x1, y1, z0)], side)
    if x0 > 0: cv.quad3([(x0, y0, z0), (x0, y0, z1), (x0, y1, z1), (x0, y1, z0)], side)
    cv.quad3([(x0, y0, z0), (x1, y0, z0), (x1, y1, z0), (x0, y1, z0)], front)


def disc3(cv, x, y, z, r, c, n=28):
    cv.poly([P(x + r * math.cos(t), y, z + r * math.sin(t)) for t in [i * 2 * math.pi / n for i in range(n)]], c)


# ---------------------------------------------------------------- the room
WOOD = (122, 78, 52)
WOOD_D = (92, 58, 40)
PLANK = (80, 50, 34)


def room(cv):
    # ceiling and beams
    cv.quad3([(-HALF, CEIL, 0.9), (HALF, CEIL, 0.9), (HALF, CEIL, BACK), (-HALF, CEIL, BACK)], (84, 56, 40))
    for i in range(-14, 15):
        x = i * 0.36
        cv.line([P(x, CEIL, BACK), P(x, CEIL, 0.9)], (70, 46, 34))
    for z in (1.7, 3.0, 4.3, 5.6):
        cv.quad3([(-HALF, CEIL, z), (HALF, CEIL, z), (HALF, CEIL, z + 0.22), (-HALF, CEIL, z + 0.22)], (96, 62, 42))
        cv.quad3([(-HALF, CEIL - 0.2, z), (HALF, CEIL - 0.2, z), (HALF, CEIL, z), (-HALF, CEIL, z)], (110, 72, 48))
        # a string of lights along each beam
        pts = [P(-HALF + i * 0.25, CEIL - 0.22 - 0.06 * abs(math.sin(i * 0.8)), z) for i in range(41)]
        for i in range(40):
            cv.line([pts[i], pts[i + 1]], (36, 26, 20))
            if i % 3 == 1:
                c = rnd.choice([(255, 220, 120), (255, 160, 110), (255, 236, 170)])
                cv.px(int(pts[i][0]), int(pts[i][1]) + 1, c, glow=c); cv.lights.append((pts[i][0], pts[i][1] + 1, 9, c, 0.3))
    # side walls
    for sx, f in ((-HALF, 1.0), (HALF, 0.9)):
        cv.quad3([(sx, 0, 0.9), (sx, 0, BACK), (sx, CEIL, BACK), (sx, CEIL, 0.9)], tone(WOOD, f))
        z = 1.0
        while z < BACK:
            cv.line([P(sx, 0, z), P(sx, CEIL, z)], tone(PLANK, f)); z += 0.3
        cv.quad3([(sx, 0, 0.9), (sx, 0, BACK), (sx, 0.95, BACK), (sx, 0.95, 0.9)], tone(WOOD_D, f))
        cv.quad3([(sx, 0.95, 0.9), (sx, 0.95, BACK), (sx, 1.0, BACK), (sx, 1.0, 0.9)], tone((150, 104, 70), f))
    # back wall: vertical planks with a little grain, wainscot panels
    x0, y0 = P(-HALF, CEIL, BACK); x1, y1 = P(HALF, 0, BACK)
    x0, y0, x1, y1 = int(x0), int(y0), int(x1), int(y1)
    cv.rect([x0, y0, x1, y1], WOOD)
    for x in range(x0, x1, 6):
        cv.line([(x, y0), (x, y1)], PLANK)
        for _ in range(2):
            y = rnd.randint(y0, y1); cv.px(x + rnd.randint(2, 4), y, (136, 90, 62))
    wy = int(P(0, 0.95, BACK)[1])
    cv.rect([x0, wy, x1, y1], WOOD_D)
    for x in range(x0 + 2, x1 - 12, 14): cv.d.rectangle([x, wy + 3, x + 11, y1 - 2], outline=C((76, 48, 34)))
    cv.rect([x0, wy - 1, x1, wy], (150, 104, 70))
    # floor: planks lead to the back, alternating tones, joints
    cv.poly([(0, y1), (W, y1), (W, H), (0, H)], (150, 98, 64))
    for i in range(-30, 31):
        x = i * 0.42
        a, b = P(x, 0, BACK), P(x * 1.0, 0, 0.9)
        cv.line([a, b], (118, 76, 50))
        if i % 2: cv.poly([a, P(x + 0.42, 0, BACK), P(x + 0.42, 0, 0.9), b], (160, 106, 70))
    for z in [BACK - j * 0.6 for j in range(9)]:
        for x in [rnd.uniform(-HALF, HALF) for _ in range(10)]:
            cv.line([P(x, 0, z), P(x, 0, z - 0.04)], (118, 76, 50))
    return y1


def rug(cv, x0, x1, z0, z1):
    cv.quad3([(x0, 0, z0), (x1, 0, z0), (x1, 0, z1), (x0, 0, z1)], (120, 46, 44))
    cv.quad3([(x0 + 0.12, 0, z0 + 0.12), (x1 - 0.12, 0, z0 + 0.12), (x1 - 0.12, 0, z1 - 0.12), (x0 + 0.12, 0, z1 - 0.12)], (222, 204, 166))
    cv.quad3([(x0 + 0.22, 0, z0 + 0.22), (x1 - 0.22, 0, z0 + 0.22), (x1 - 0.22, 0, z1 - 0.22), (x0 + 0.22, 0, z1 - 0.22)], (176, 120, 86))
    for i in range(1, 9):  # stripes
        xx = x0 + 0.22 + (x1 - x0 - 0.44) * i / 9
        cv.line([P(xx, 0, z0 + 0.22), P(xx, 0, z1 - 0.22)], (150, 98, 70))
    # a simple pattern of little diamonds
    for i in range(1, 8):
        for j in range(1, 5):
            x = x0 + (x1 - x0) * i / 8; z = z0 + (z1 - z0) * j / 5
            p = P(x, 0, z); cv.px(int(p[0]), int(p[1]), (230, 200, 120))


# ---------------------------------------------------------------- the big window
def window(cv, wx0, wx1, wy0, wy1):
    a, b = P(wx0, wy1, BACK), P(wx1, wy0, BACK)
    X0, Y0, X1, Y1 = int(a[0]), int(a[1]), int(b[0]), int(b[1])
    w, h = X1 - X0, Y1 - Y0
    # night sky, a street outside with snow, lit windows across the road, a street lamp
    for y in range(Y0, Y1):
        t = (y - Y0) / h
        c = (int(26 + 30 * t), int(32 + 36 * t), int(70 + 50 * t))
        cv.line([(X0, y), (X1, y)], c)
    for _ in range(14): cv.px(rnd.randint(X0, X1), rnd.randint(Y0, Y0 + h // 3), (230, 230, 255))
    cv.ell([X1 - 22, Y0 + 6, X1 - 12, Y0 + 16], (250, 244, 214), glow=(120, 120, 110))
    # houses across the street
    hx = X0 + 4
    while hx < X1 - 6:
        hw = rnd.randint(16, 26); hh = rnd.randint(18, 30); base = Y0 + int(h * 0.72)
        col = rnd.choice([(60, 48, 70), (74, 56, 64), (56, 52, 78)])
        cv.rect([hx, base - hh, hx + hw, base], col)
        cv.poly([(hx - 2, base - hh), (hx + hw / 2, base - hh - 9), (hx + hw + 2, base - hh)], (226, 232, 244))
        for wxp in range(hx + 3, hx + hw - 4, 7):
            for wyp in (base - hh + 6, base - hh + 15):
                if wyp < base - 3:
                    lit = rnd.random() < 0.7
                    cv.rect([wxp, wyp, wxp + 3, wyp + 4], (255, 196, 110) if lit else (40, 36, 54), glow=(170, 110, 40) if lit else None)
        hx += hw + rnd.randint(3, 7)
    # snowy street, snowbanks, a lamp post
    cv.rect([X0, Y0 + int(h * 0.72), X1, Y1], (196, 206, 230))
    for x in range(X0, X1, 2): cv.px(x, Y0 + int(h * 0.72) + rnd.randint(0, 1), (236, 240, 250))
    lx = X0 + int(w * 0.64)
    cv.line([(lx, Y0 + int(h * 0.38)), (lx, Y0 + int(h * 0.78))], (40, 36, 46), 1)
    cv.rect([lx - 2, Y0 + int(h * 0.35), lx + 2, Y0 + int(h * 0.39)], (255, 230, 160), glow=(255, 200, 110))
    cv.lights.append((lx, Y0 + int(h * 0.37), 16, (255, 190, 110), 0.7))
    # pine trees with snow
    for tx in (X0 + 10, X1 - 14):
        for j in range(4):
            yb = Y0 + int(h * 0.76) - j * 6
            cv.poly([(tx - 9 + j * 2, yb), (tx + 9 - j * 2, yb), (tx, yb - 9)], (44, 76, 66))
            cv.line([(tx - 7 + j * 2, yb - 1), (tx + 7 - j * 2, yb - 1)], (230, 236, 248))
    # falling snow (the Activity animates more on top)
    for _ in range(int(w * h / 22)):
        cv.px(rnd.randint(X0, X1), rnd.randint(Y0, Y1), rnd.choice([(255, 255, 255), (220, 226, 245)]))
    # frame, mullions, a sill with snow on the outside corners
    fr, frd = (150, 100, 66), (104, 68, 46)
    cv.d.rectangle([X0 - 3, Y0 - 3, X1 + 3, Y1 + 3], outline=C(fr), width=3)
    cv.rect([X0 + w // 2 - 1, Y0, X0 + w // 2 + 1, Y1], fr)
    cv.rect([X0, Y0 + h // 2 - 1, X1, Y0 + h // 2 + 1], fr)
    for (cx, cy) in ((X0, Y1 - 1), (X0 + w // 2 + 2, Y1 - 1), (X0, Y0 + h // 2 - 2), (X0 + w // 2 + 2, Y0 + h // 2 - 2)):
        cv.poly([(cx, cy), (cx + 10, cy), (cx, cy - 4)], (236, 240, 250))
    cv.rect([X0 - 7, Y1 + 3, X1 + 7, Y1 + 6], (176, 120, 80)); cv.rect([X0 - 7, Y1 + 7, X1 + 7, Y1 + 8], frd)
    # moonlight falls in through the glass onto the floor
    fl0, fl1 = P(wx0, 0, BACK - 2.2), P(wx1, 0, BACK - 2.2)
    cv.shafts.append([(X0, Y0 + 4), (X1, Y0 + 4), (fl1[0] + 30, fl1[1] + 20), (fl0[0] + 10, fl0[1] + 20)])
    return X0, Y0, X1, Y1


def garland_swag(cv, X0, X1, y, n=3, lights=True):
    """A pine garland that hangs in swags, with red bows and little lights."""
    pts = []
    for i in range(n * 12 + 1):
        t = i / (n * 12)
        pts.append((X0 + (X1 - X0) * t, y + 7 * abs(math.sin(t * n * math.pi))))
    for (x, yy) in pts:
        for dx, dy in ((-1, 0), (1, 0), (0, -1), (0, 1), (0, 0)):
            cv.px(int(x + dx), int(yy + dy), rnd.choice([(40, 86, 58), (54, 104, 66), (34, 70, 50)]))
        if rnd.random() < 0.6: cv.px(int(x + rnd.choice([-2, 2])), int(yy + rnd.choice([-1, 1])), (64, 120, 76))
    for i in range(0, n + 1):
        x = X0 + (X1 - X0) * i / n; bow(cv, int(x), int(y))
    if lights:
        for i in range(2, len(pts) - 1, 3):
            x, yy = pts[i]; c = rnd.choice([(255, 220, 120), (255, 120, 110), (140, 200, 255), (160, 255, 170)])
            cv.px(int(x), int(yy + 2), c, glow=tone(c, 0.9)); cv.lights.append((x, yy + 2, 7, c, 0.35))


def bow(cv, x, y):
    red, dk = (206, 40, 46), (150, 26, 34)
    cv.poly([(x, y), (x - 4, y - 3), (x - 4, y + 2)], red); cv.poly([(x, y), (x + 4, y - 3), (x + 4, y + 2)], red)
    cv.px(x, y, dk); cv.line([(x - 1, y + 1), (x - 3, y + 5)], dk); cv.line([(x + 1, y + 1), (x + 3, y + 5)], dk)


def wreath(cv, x, y, r=7):
    for a in range(0, 360, 8):
        t = math.radians(a)
        for rr in (r - 2, r - 1, r):
            cv.px(int(x + rr * math.cos(t)), int(y + rr * math.sin(t)), rnd.choice([(40, 86, 58), (54, 104, 66), (34, 70, 50)]))
    for a in range(20, 360, 50):
        t = math.radians(a); cv.px(int(x + (r - 1) * math.cos(t)), int(y + (r - 1) * math.sin(t)), (220, 50, 50))
    bow(cv, x, y + r)


def chalkboard(cv, bx0, bx1, by0, by1):
    a, b = P(bx0, by1, BACK), P(bx1, by0, BACK)
    X0, Y0, X1, Y1 = int(a[0]), int(a[1]), int(b[0]), int(b[1])
    cv.board = [X0, Y0, X1, Y1]
    cv.rect([X0 - 2, Y0 - 2, X1 + 2, Y1 + 2], (120, 80, 52)); cv.rect([X0, Y0, X1, Y1], (40, 50, 44))
    for _ in range(18): cv.px(rnd.randint(X0, X1), rnd.randint(Y0, Y1), (52, 63, 56))
    # a tiny chalk font, 3×5
    font = {
        'M': ['101', '111', '101', '101', '101'], 'E': ['111', '100', '110', '100', '111'], 'R': ['110', '101', '110', '101', '101'],
        'Y': ['101', '101', '010', '010', '010'], 'X': ['101', '101', '010', '101', '101'], 'A': ['010', '101', '111', '101', '101'],
        'S': ['011', '100', '010', '001', '110'], 'C': ['011', '100', '100', '100', '011'], 'H': ['101', '101', '111', '101', '101'],
        'I': ['111', '010', '010', '010', '111'], 'T': ['111', '010', '010', '010', '010'], ' ': ['000'] * 5,
    }
    def write(text, x, y, c):
        for ch in text:
            for j, row in enumerate(font.get(ch, font[' '])):
                for i, bit in enumerate(row):
                    if bit == '1': cv.px(x + i, y + j, c)
            x += 4
    write('MERRY', X0 + (X1 - X0) // 2 - 10, Y0 + 3, (240, 220, 170))
    write('XMAS', X0 + (X1 - X0) // 2 - 8, Y0 + 10, (240, 120, 120))
    for i in range(4):
        y = Y0 + 19 + i * 4
        cv.line([(X0 + 3, y), (X0 + 3 + rnd.randint(9, 16), y)], (210, 210, 200)); cv.line([(X1 - 6, y), (X1 - 3, y)], (240, 196, 90))
    # a chalk snowflake
    cx, cy = X1 - 6, Y0 + 6
    for dx, dy in ((0, 0), (1, 0), (-1, 0), (0, 1), (0, -1), (1, 1), (-1, -1), (1, -1), (-1, 1)): cv.px(cx + dx * 2, cy + dy * 2, (220, 230, 240))
    return X0, Y0, X1, Y1


def frame(cv, x, y, w, h):
    cv.rect([x, y, x + w, y + h], (150, 104, 60)); cv.rect([x + 1, y + 1, x + w - 1, y + h - 1], (226, 200, 140))
    cv.rect([x + 2, y + 2, x + w - 2, y + h - 2], (60, 80, 110))
    cv.poly([(x + 2, y + h - 2), (x + w // 2, y + 3), (x + w - 2, y + h - 2)], (230, 236, 246))  # a snowy mountain
    cv.px(x + w - 4, y + 3, (250, 230, 160))


# ---------------------------------------------------------------- the fireplace (left wall)
def fireplace(cv):
    """A brick fireplace on the back wall, with a mantel that sticks out, stockings and a garland."""
    fx0, fx1, top = -4.4, -2.4, 2.25
    z = BACK - 0.02
    brick, brick_d = (160, 72, 56), (122, 52, 42)
    box3(cv, fx0, fx1, 0, top, z - 0.35, z, (140, 60, 48), brick, (130, 56, 44))
    a, b = P(fx0, top, z - 0.35), P(fx1, 0, z - 0.35)
    X0, Y0, X1, Y1 = int(a[0]), int(a[1]), int(b[0]), int(b[1])
    for y in range(Y0, Y1, 3):
        cv.line([(X0, y), (X1, y)], brick_d)
        for x in range(X0 + (0 if (y // 3) % 2 else 3), X1, 6): cv.px(x, y + 1, brick_d); cv.px(x, y + 2, brick_d)
    # mantel
    box3(cv, fx0 - 0.15, fx1 + 0.15, 1.2, 1.3, z - 0.55, z - 0.3, (240, 230, 210), (220, 210, 192), (200, 190, 172))
    # opening and fire
    o0, o1 = P(fx0 + 0.45, 0.85, z - 0.36), P(fx1 - 0.45, 0, z - 0.36)
    cv.rect([o0[0], o0[1], o1[0], o1[1]], (24, 14, 12))
    cv.rect([o0[0], o0[1] - 2, o1[0], o0[1]], (112, 46, 36))
    lx = [o0[0] + (o1[0] - o0[0]) * t for t in (0.25, 0.5, 0.75)]
    cv.rect([lx[0] - 3, o1[1] - 3, lx[2] + 3, o1[1] - 1], (100, 62, 40))
    for x_, c, hh in ((lx[0], (255, 120, 40), 12), (lx[1], (255, 186, 70), 17), (lx[2], (255, 130, 50), 11)):
        cv.poly([(x_ - 5, o1[1] - 2), (x_ + 5, o1[1] - 2), (x_, o1[1] - 2 - hh)], c, glow=tone(c, 0.95))
    cv.poly([(lx[1] - 3, o1[1] - 2), (lx[1] + 3, o1[1] - 2), (lx[1], o1[1] - 10)], (255, 240, 180), glow=(255, 230, 170))
    cv.lights.append((lx[1], o1[1] - 8, 110, (255, 130, 50), 1.25))
    # stockings on the mantel's front edge
    for i, xx in enumerate((-4.2, -3.7, -3.2, -2.7)):
        t = P(xx, 1.2, z - 0.55); x0, y0 = int(t[0]), int(t[1])
        col = [(200, 40, 46), (40, 110, 70), (200, 40, 46), (230, 200, 120)][i]
        cv.rect([x0 - 2, y0 + 1, x0 + 1, y0 + 9], col); cv.rect([x0 - 2, y0 + 8, x0 + 4, y0 + 11], col)
        cv.rect([x0 - 3, y0 + 1, x0 + 2, y0 + 2], (246, 246, 240))
    m0, m1 = P(fx0 - 0.15, 1.3, z - 0.55), P(fx1 + 0.15, 1.3, z - 0.55)
    garland_swag(cv, m0[0], m1[0], m0[1], n=2)
    for xx in (-4.4, -2.45):
        p = P(xx, 1.3, z - 0.45); x0, y0 = int(p[0]), int(p[1])
        cv.rect([x0, y0 - 6, x0 + 1, y0 - 1], (240, 232, 214)); cv.px(x0, y0 - 7, (255, 220, 120), glow=(255, 200, 100))
        cv.lights.append((x0, y0 - 7, 16, (255, 190, 100), 0.55))
    # a wreath above the mantel
    p = P((fx0 + fx1) / 2, 1.85, z - 0.35); wreath(cv, int(p[0]), int(p[1]), 8)


# ---------------------------------------------------------------- christmas tree
def xmas_tree(cv, x, z, height=2.5):
    """A full tree: tiers of drooping branches built from needle clumps, dark inside, lit at the edges,
    with a gold tinsel spiral, shiny ornaments, little lights, a star and presents."""
    base = P(x, 0, z); top = P(x, height, z); s = k(z)
    bx, by = base; tx, ty = top
    G = [(16, 40, 30), (24, 58, 40), (34, 78, 50), (48, 100, 60), (70, 128, 72), (104, 150, 80)]
    # pot (a wooden crate wrapped in red)
    cv.rect([bx - s * 0.26, by - s * 0.34, bx + s * 0.26, by], (150, 40, 44))
    cv.rect([bx - s * 0.26, by - s * 0.34, bx + s * 0.26, by - s * 0.3], (196, 62, 60))
    cv.rect([bx - s * 0.03, by - s * 0.34, bx + s * 0.03, by], (236, 200, 110))
    trunk_top = by - s * 0.34
    cv.rect([bx - s * 0.06, trunk_top - s * 0.15, bx + s * 0.06, trunk_top], (90, 56, 36))
    tiers = 7
    h0 = trunk_top - s * 0.1
    needles = []
    for i in range(tiers):
        t0 = i / tiers
        yb = h0 - (h0 - ty) * t0 * 0.92                 # bottom of this tier
        yt = h0 - (h0 - ty) * min(1, (i + 1.6) / tiers)   # its tip
        wdt = (1 - t0) * 0.82 * s + 2
        # a dark silhouette first, so gaps between clumps read as depth
        cv.poly([(bx - wdt, yb), (bx + wdt, yb), (bx + wdt * 0.15, yt), (bx - wdt * 0.15, yt)], G[0])
        # drooping branch tips along the bottom edge (scalloped)
        n = max(3, int(wdt / 3))
        for j in range(n + 1):
            u = -1 + 2 * j / n
            px_ = bx + u * wdt; py_ = yb - 1 + abs(u) * 2
            needles.append((px_, py_, u, 1.0))
        # needle clumps filling the tier; tone depends on side (fire on the right) and depth
        for _ in range(int(wdt * (yb - yt) * 0.22) + 6):
            v = rnd.random(); yy = yt + (yb - yt) * v
            half = wdt * (0.15 + 0.85 * v)
            u = rnd.uniform(-1, 1); xx = bx + u * half
            needles.append((xx, yy, u, v))
    for (xx, yy, u, v) in sorted(needles, key=lambda n: n[3]):
        lit = 2 + int(v * 1.6) + (1 if u > 0.25 else 0) - (1 if u < -0.55 else 0)
        c = G[max(1, min(5, lit))]
        cv.px(int(xx), int(yy), c); cv.px(int(xx) + 1, int(yy), c)
        cv.px(int(xx), int(yy) + 1, G[max(1, lit - 1)])
        if v > 0.85 and rnd.random() < 0.5: cv.px(int(xx) + (1 if u > 0 else -1), int(yy) + 2, G[max(1, lit - 1)])  # hanging needles
    # gold tinsel spiral
    for i in range(160):
        t = i / 160
        yy = h0 - (h0 - ty) * t * 0.9
        wdt = (1 - t * 0.95) * 0.78 * s
        xx = bx + math.sin(t * math.pi * 7) * wdt
        if math.cos(t * math.pi * 7) > -0.2:  # only the front of the spiral
            cv.px(int(xx), int(yy), (230, 190, 80) if i % 3 else (255, 232, 150))
    # ornaments (with a shine) and little lights
    for _ in range(26):
        t = rnd.uniform(0.05, 0.85); yy = h0 - (h0 - ty) * t
        wdt = (1 - t) * 0.7 * s; xx = bx + rnd.uniform(-wdt, wdt)
        c = rnd.choice([(210, 34, 44), (236, 190, 70), (70, 120, 210), (220, 220, 232), (150, 40, 120)])
        cv.rect([xx - 1, yy - 1, xx + 1, yy + 1], c); cv.px(int(xx) - 1, int(yy) - 1, tone(c, 1.5)); cv.px(int(xx) + 1, int(yy) + 1, tone(c, 0.6))
    for _ in range(44):
        t = rnd.uniform(0.04, 0.92); yy = h0 - (h0 - ty) * t
        wdt = (1 - t) * 0.8 * s; xx = bx + rnd.uniform(-wdt, wdt)
        c = rnd.choice([(255, 220, 120), (255, 140, 120), (150, 210, 255), (170, 255, 180)])
        cv.px(int(xx), int(yy), c, glow=c); cv.lights.append((xx, yy, 6, c, 0.22))
    # star
    for dx, dy in ((0, 0), (1, 0), (-1, 0), (0, 1), (0, -1), (0, -2), (2, 0), (-2, 0), (1, 1), (-1, 1), (0, 2)):
        cv.px(int(tx) + dx, int(ty) + dy - 3, (255, 226, 120), glow=(255, 220, 110))
    cv.px(int(tx), int(ty) - 3, (255, 250, 220), glow=(255, 250, 200))
    cv.lights.append((tx, ty - 3, 30, (255, 210, 110), 0.7))
    cv.lights.append((bx, (by + ty) / 2, 70, (255, 200, 150), 0.38))
    # presents
    for (dx, w_, h_, c, rib) in ((-0.62, 0.36, 0.26, (200, 50, 56), (246, 214, 120)), (0.12, 0.42, 0.34, (70, 130, 90), (220, 60, 60)),
                                 (0.6, 0.3, 0.22, (240, 220, 180), (200, 50, 56)), (-0.22, 0.26, 0.18, (90, 120, 200), (246, 246, 246))):
        box3(cv, x + dx - w_ / 2, x + dx + w_ / 2, 0, h_, z - 0.55, z - 0.55 + w_, tone(c, 1.15), c, tone(c, 0.78))
        p0, p1 = P(x + dx, 0, z - 0.55), P(x + dx, h_, z - 0.55)
        cv.line([p0, p1], rib); cv.line([(p0[0] + 1, p0[1]), (p1[0] + 1, p1[1])], tone(rib, 0.8))
        q0, q1 = P(x + dx - w_ / 2, h_ * 0.5, z - 0.55), P(x + dx + w_ / 2, h_ * 0.5, z - 0.55)
        cv.line([q0, q1], rib)
        pt = P(x + dx, h_, z - 0.55 + w_ / 2)
        bow(cv, int(pt[0]), int(pt[1]) - 1)


# ---------------------------------------------------------------- furniture
def table(cv, x, z, candle=True):
    s = k(z)
    # a cross-shaped iron foot, a thick pedestal, and a round top with a darker rim and a varnish shine
    box3(cv, x - 0.32, x + 0.32, 0, 0.04, z - 0.04, z + 0.04, (70, 56, 50), (54, 44, 40), (46, 38, 34))
    box3(cv, x - 0.04, x + 0.04, 0, 0.04, z - 0.32, z + 0.32, (70, 56, 50), (54, 44, 40), (46, 38, 34))
    box3(cv, x - 0.05, x + 0.05, 0.04, 0.7, z - 0.05, z + 0.05, (70, 56, 50), (60, 48, 44), (48, 40, 36))
    disc3(cv, x, 0.68, z, 0.5, (100, 62, 40))
    disc3(cv, x, 0.735, z, 0.49, (132, 84, 54))
    disc3(cv, x, 0.745, z, 0.47, (178, 118, 74))
    p = P(x, 0.745, z)
    cv.line([(p[0] - s * 0.34, p[1] - s * 0.05), (p[0] + s * 0.06, p[1] - s * 0.07)], (206, 146, 96))
    # a candle in a jar with holly, two mugs, a plate with a cookie
    cx, cy = int(p[0]), int(p[1])
    if candle:
        cv.rect([cx - 1, cy - 4, cx + 1, cy - 1], (236, 226, 206)); cv.px(cx, cy - 5, (255, 220, 120), glow=(255, 200, 100))
        cv.px(cx - 2, cy - 1, (40, 100, 60)); cv.px(cx + 2, cy - 1, (40, 100, 60)); cv.px(cx + 2, cy - 2, (210, 40, 40))
        cv.lights.append((cx, cy - 5, 18 + s * 0.3, (255, 180, 100), 0.55))
    for dx, mc in ((-0.24, (230, 226, 214)), (0.26, (196, 70, 66))):
        q = P(x + dx, 0.74, z + 0.05); qx, qy = int(q[0]), int(q[1]); m = max(2, int(s * 0.06))
        cv.rect([qx - m, qy - m - 1, qx + m, qy], mc); cv.rect([qx - m + 1, qy - m - 1, qx + m - 1, qy - m], (110, 70, 46))
        cv.px(qx + m + 1, qy - m // 2 - 1, mc)
    q = P(x - 0.02, 0.74, z - 0.22); qx, qy = int(q[0]), int(q[1])
    cv.rect([qx - 3, qy, qx + 3, qy + 1], (240, 236, 226)); cv.rect([qx - 1, qy - 1, qx + 1, qy], (200, 140, 80))


def chair(cv, x, z, facing):
    """A sturdy café chair: square legs, a seat with a red cushion, two back posts, a top rail and a slat.
    facing: +1 looks right (back on the left), -1 looks left, 0 looks at us (back behind), 2 back to us."""
    wood, wd, wl = (150, 94, 58), (104, 64, 40), (190, 128, 82)
    cush, cushd = (176, 46, 50), (130, 32, 38)
    L, T = 0.05, 0.2  # leg thickness, half seat size
    def back():
        if facing in (0, 2):
            bz = z + T - L if facing == 0 else z - T
            for bx in (x - T, x + T - L):
                box3(cv, bx, bx + L, 0.46, 0.98, bz, bz + L, wl, wood, wd)
            box3(cv, x - T, x + T, 0.84, 0.98, bz, bz + L, wl, wood, wd)
            box3(cv, x - T, x + T, 0.62, 0.68, bz, bz + L, wl, tone(wood, 0.95), wd)
        else:
            bx = x - T if facing == 1 else x + T - L
            for bz in (z - T, z + T - L):
                box3(cv, bx, bx + L, 0.46, 0.98, bz, bz + L, wl, wood, wd)
            box3(cv, bx, bx + L, 0.84, 0.98, z - T, z + T, wl, wood, wd)
            box3(cv, bx, bx + L, 0.62, 0.68, z - T, z + T, wl, tone(wood, 0.95), wd)
    back_far = facing == 0 or (facing == 1 and x - T < 0 and abs(x - T) > abs(x)) or (facing == -1 and x + T > 0 and abs(x + T) > abs(x))
    # legs (the back ones first)
    for (lx, lz) in sorted(((x - T, z + T - L), (x + T - L, z + T - L), (x - T, z - T), (x + T - L, z - T)), key=lambda q: -q[1]):
        box3(cv, lx, lx + L, 0, 0.42, lz, lz + L, wl, wood, wd)
    if back_far: back()
    box3(cv, x - T, x + T, 0.42, 0.47, z - T, z + T, wl, wood, wd)
    box3(cv, x - T + 0.02, x + T - 0.02, 0.47, 0.52, z - T + 0.02, z + T - 0.02, cush, cushd, cushd)
    if not back_far: back()


def armchair(cv, x, z, facing=-1):
    c = (150, 52, 50)
    box3(cv, x - 0.36, x + 0.36, 0.1, 0.46, z - 0.34, z + 0.34, tone(c, 1.15), c, tone(c, 0.78))
    if facing == 2:
        box3(cv, x - 0.38, x + 0.38, 0.46, 1.0, z - 0.38, z - 0.24, tone(c, 1.1), tone(c, 0.95), tone(c, 0.8))
    else:
        side = x + 0.24 if facing == -1 else x - 0.38
        box3(cv, side, side + 0.14, 0.46, 1.0, z - 0.34, z + 0.34, tone(c, 1.1), tone(c, 0.9), tone(c, 0.75))
    box3(cv, x - 0.38, x + 0.38, 0.46, 0.62, z + 0.24, z + 0.36, tone(c, 1.1), tone(c, 0.92), tone(c, 0.8))
    box3(cv, x - 0.38, x + 0.38, 0.46, 0.62, z - 0.36, z - 0.24, tone(c, 1.1), tone(c, 0.96), tone(c, 0.8))
    # a knitted blanket over the arm
    box3(cv, x - 0.38, x - 0.06, 0.6, 0.66, z - 0.37, z - 0.2, (236, 226, 206), (220, 210, 190), (206, 196, 176))


def stool(cv, x, z):
    a, b = P(x, 0, z), P(x, 0.72, z)
    cv.line([a, b], (66, 50, 44)); disc3(cv, x, 0.0, z, 0.18, (66, 50, 44))
    disc3(cv, x, 0.70, z, 0.2, (140, 40, 44)); disc3(cv, x, 0.75, z, 0.19, (186, 58, 58))


def counter(cv):
    x0, x1, z0, z1 = 3.3, HALF, 2.6, 6.4
    box3(cv, x0, x1, 0, 1.02, z0, z1, (186, 128, 84), (126, 80, 52), (112, 72, 46))
    z = z0 + 0.12
    while z < z1 - 0.4:
        cv.quad3([(x0, 0.1, z), (x0, 0.1, z + 0.45), (x0, 0.88, z + 0.45), (x0, 0.88, z)], (114, 72, 46)); z += 0.58
    box3(cv, x0 - 0.06, x1, 1.02, 1.08, z0 - 0.06, z1, (208, 150, 100), (160, 108, 70), (140, 94, 60))
    # garland on the counter front with bows
    a, b = P(x0, 0.95, z0), P(x0, 0.95, z1 - 0.3)
    garland_swag(cv, b[0], a[0], b[1], n=3)
    # espresso machine (chrome with a red light), cake stand with a gingerbread house, till, poinsettia
    box3(cv, 3.9, 4.6, 1.08, 1.55, 5.4, 6.0, (220, 220, 228), (200, 200, 208), (150, 150, 160))
    p = P(3.9, 1.45, 5.5); cv.px(int(p[0]), int(p[1]), (255, 80, 70), glow=(200, 40, 30))
    for zz in (5.55, 5.8):
        q = P(3.9, 1.3, zz); cv.line([q, (q[0], q[1] + 3)], (60, 60, 66))
    box3(cv, 3.6, 4.4, 1.08, 1.12, 4.0, 4.9, (240, 240, 246), (220, 220, 230), (200, 200, 210))
    # gingerbread house on the stand
    gx0, gx1, gz0, gz1 = 3.75, 4.25, 4.2, 4.7
    box3(cv, gx0, gx1, 1.12, 1.34, gz0, gz1, (170, 104, 56), (190, 120, 64), (160, 96, 50))
    r0, r1, r2 = P(gx0 - 0.04, 1.34, gz0), P(gx0 - 0.04, 1.34, gz1), P((gx0 + gx1) / 2, 1.52, (gz0 + gz1) / 2)
    cv.poly([r0, r1, r2], (246, 246, 250))
    q = P(gx0, 1.2, gz0 + 0.15); cv.rect([q[0], q[1] - 2, q[0] + 1, q[1]], (255, 210, 120), glow=(160, 110, 40))
    for zz in (4.3, 4.5): q = P(gx0, 1.3, zz); cv.px(int(q[0]), int(q[1]), (220, 50, 60))
    box3(cv, 3.8, 4.25, 1.08, 1.3, 3.2, 3.6, (196, 70, 64), (176, 60, 56), (140, 48, 44))  # till
    # a poinsettia in a pot at the near end
    pp = P(3.6, 1.08, 2.85); s = k(2.85)
    cv.rect([pp[0] - s * 0.08, pp[1] - s * 0.12, pp[0] + s * 0.08, pp[1]], (230, 220, 200))
    for _ in range(26):
        a_ = rnd.uniform(0, 2 * math.pi); r_ = rnd.uniform(0, s * 0.16)
        cv.px(int(pp[0] + math.cos(a_) * r_), int(pp[1] - s * 0.18 + math.sin(a_) * r_ * 0.6), rnd.choice([(200, 30, 40), (230, 50, 56), (40, 90, 60)]))
    cv.px(int(pp[0]), int(pp[1] - s * 0.18), (250, 210, 90))
    # baristas' shelves on the right wall: jars and mugs
    for yy in (1.6, 2.15):
        cv.quad3([(HALF, yy, 6.5), (HALF, yy, 2.7), (HALF - 0.28, yy, 2.7), (HALF - 0.28, yy, 6.5)], (136, 92, 60))
        zz = 2.9
        while zz < 6.4:
            q = P(HALF - 0.14, yy, zz); qx, qy = int(q[0]), int(q[1]); hh = max(3, int(k(zz) * 0.16))
            c = rnd.choice([(110, 70, 40), (236, 220, 190), (90, 120, 70), (200, 150, 90), (176, 60, 50)])
            cv.rect([qx - 2, qy - hh, qx + 1, qy - 1], (200, 214, 220)); cv.rect([qx - 2, qy - hh + 2, qx + 1, qy - 1], c)
            cv.rect([qx - 2, qy - hh - 1, qx + 1, qy - hh], (176, 120, 76))
            zz += 0.3


def pendant(cv, x, z, y=2.55):
    top, bulb = P(x, CEIL, z), P(x, y, z); s = k(z)
    cv.line([top, bulb], (30, 22, 18))
    w = max(3, s * 0.2)
    cv.poly([(bulb[0] - w, bulb[1] + w * 0.6), (bulb[0] + w, bulb[1] + w * 0.6), (bulb[0] + w * 0.45, bulb[1] - w * 0.15), (bulb[0] - w * 0.45, bulb[1] - w * 0.15)], (54, 86, 74))
    cv.line([(bulb[0] - w * 0.45, bulb[1] - w * 0.15), (bulb[0] + w * 0.45, bulb[1] - w * 0.15)], (80, 120, 104))
    cv.ell([bulb[0] - w * 0.35, bulb[1] + w * 0.35, bulb[0] + w * 0.35, bulb[1] + w * 0.95], (255, 236, 180), glow=(255, 220, 150))
    cv.lights.append((bulb[0], bulb[1] + w * 0.7, 30 + s * 1.2, (255, 196, 120), 1.0))
    # the lamp lights the floor below it
    fl = P(x, 0, z); cv.lights.append((fl[0], fl[1] - 4, 18 + s * 0.9, (255, 186, 110), 0.55))


def big_plant(cv, x, z, side):
    """A lush leafy plant in the front corner, framing the picture: many small leaves in 4 greens."""
    base = P(x, 0, z); s = k(z)
    px0, py0 = base[0], base[1]
    cv.poly([(px0 - s * 0.24, py0 - s * 0.42), (px0 + s * 0.24, py0 - s * 0.42), (px0 + s * 0.19, py0), (px0 - s * 0.19, py0)], (176, 100, 66))
    cv.rect([px0 - s * 0.26, py0 - s * 0.46, px0 + s * 0.26, py0 - s * 0.4], (206, 128, 88))
    cv.line([(px0 - s * 0.2, py0 - s * 0.3), (px0 + s * 0.2, py0 - s * 0.3)], (150, 84, 56))
    greens = [(30, 70, 46), (44, 92, 56), (62, 118, 68), (88, 146, 84)]
    stems = []
    for i in range(34):
        a = rnd.uniform(-2.9, -0.3); ln = rnd.uniform(0.35, 1.15) * s
        stems.append((a, ln))
    for (a, ln) in sorted(stems, key=lambda t: t[1], reverse=True):
        x0, y0 = px0, py0 - s * 0.44
        x1, y1 = x0 + math.cos(a) * ln * 0.7, y0 + math.sin(a) * ln
        cv.line([(x0, y0), (x1, y1)], (52, 96, 56))
        # a leaf: an elongated diamond, darker underside, a light midrib, and a highlight edge
        L = rnd.uniform(0.13, 0.22) * s; ang = a + rnd.uniform(-0.6, 0.6)
        tipx, tipy = x1 + math.cos(ang) * L, y1 + math.sin(ang) * L * 0.8
        nx, ny = -math.sin(ang) * L * 0.36, math.cos(ang) * L * 0.36
        mx, my = (x1 + tipx) / 2, (y1 + tipy) / 2
        g = rnd.randrange(1, 4)
        cv.poly([(x1, y1), (mx + nx, my + ny), (tipx, tipy), (mx - nx, my - ny)], greens[g])
        cv.poly([(x1, y1), (mx + nx, my + ny), (tipx, tipy)], greens[g - 1])
        cv.line([(x1, y1), (tipx, tipy)], greens[min(3, g + 1)])
        cv.line([(x1, y1), (mx - nx, my - ny)], greens[min(3, g + 1)])


def hanging_plant(cv, x, z):
    top, pot = P(x, CEIL, z), P(x, 2.45, z); s = k(z)
    cv.line([top, pot], (60, 46, 36))
    cv.poly([(pot[0] - s * 0.16, pot[1]), (pot[0] + s * 0.16, pot[1]), (pot[0] + s * 0.11, pot[1] + s * 0.16), (pot[0] - s * 0.11, pot[1] + s * 0.16)], (196, 118, 84))
    for vx in (-0.13, -0.04, 0.05, 0.13):
        n = rnd.randint(4, 8)
        for j in range(n):
            q = (pot[0] + vx * s + math.sin(j) * 1.5, pot[1] + s * 0.14 + j * 2)
            cv.px(int(q[0]), int(q[1]), rnd.choice([(54, 110, 66), (70, 136, 78), (40, 90, 56)]))


# ---------------------------------------------------------------- seats
TABLES = [(-0.9, 5.3), (1.5, 5.3), (-1.6, 3.6), (1.0, 3.6)]


def seats():
    out = []
    for n, (tx, tz) in enumerate(TABLES):
        t = f'T{n + 1}'
        out += [{'id': f'{t}b', 'x': tx, 'z': tz + 0.62, 'face': 0, 'area': f'table {n + 1}'},
                {'id': f'{t}l', 'x': tx - 0.68, 'z': tz, 'face': 1, 'area': f'table {n + 1}'},
                {'id': f'{t}r', 'x': tx + 0.68, 'z': tz, 'face': -1, 'area': f'table {n + 1}'},
                {'id': f'{t}f', 'x': tx, 'z': tz - 0.62, 'face': 2, 'area': f'table {n + 1}'}]
    for i in range(5):
        out.append({'id': f'B{i + 1}', 'x': 2.9, 'z': 5.9 - i * 0.78, 'face': 3, 'area': 'the counter'})
    for i, (x, z, f) in enumerate(((-4.3, 5.3, 1), (-2.5, 5.3, -1), (-3.4, 4.7, 2))):
        out.append({'id': f'F{i + 1}', 'x': x, 'z': z, 'face': f, 'area': 'the fireside'})
    return out


def seat_screen(s, scale=4):
    """Centre and size of an avatar on a seat, in display pixels (×scale)."""
    y = 0.95 if s['area'] == 'the fireside' else 1.12 if s['face'] == 3 else 1.0
    x, yy = P(s['x'], y, s['z'])
    return x * scale, yy * scale, k(s['z']) * 0.34 * scale


# ---------------------------------------------------------------- the shader
BAYER = (np.array([[0, 8, 2, 10], [12, 4, 14, 6], [3, 11, 1, 9], [15, 7, 13, 5]]) + 0.5) / 16 - 0.5


def shade_pass(cv):
    al = np.asarray(cv.al.convert('RGB'), dtype=float) / 255
    yy, xx = np.mgrid[0:H, 0:W]
    light = np.zeros((H, W, 3))
    light += np.array([0.34, 0.30, 0.36])  # dim ambient (night inside a warm room)
    for (lx, ly, r, c, st) in cv.lights:
        dist = np.sqrt((xx - lx) ** 2 + ((yy - ly) * 1.15) ** 2)
        f = np.clip(1 - dist / r, 0, 1) ** 1.6
        light += f[..., None] * (np.array(c) / 255 * st)
    # moonlight shafts: cool and soft
    sh = Image.new('L', (W, H), 0); sd = ImageDraw.Draw(sh)
    for poly in cv.shafts: sd.polygon(poly, fill=60)
    sh = np.asarray(sh.filter(ImageFilter.GaussianBlur(6)), dtype=float) / 255
    light += sh[..., None] * np.array([0.35, 0.45, 0.75])
    # stepped light bands with an ordered dither (the pixel-art shader look)
    steps = 7
    dith = BAYER[yy % 4, xx % 4][..., None]
    light = np.floor(light * steps + dith * 0.9 + 0.5) / steps
    col = al * np.clip(light, 0, 1.9)
    # emission + bloom
    em = np.asarray(cv.em, dtype=float) / 255
    bloom = np.asarray(cv.em.filter(ImageFilter.GaussianBlur(5)), dtype=float) / 255
    bloom2 = np.asarray(cv.em.filter(ImageFilter.GaussianBlur(14)), dtype=float) / 255
    col = col + em * 0.9 + bloom * 0.55 + bloom2 * 0.35
    # vignette, then quantise the glow into steps too
    v = 1 - 0.38 * (((xx - W / 2) / (W / 1.6)) ** 2 + ((yy - H / 2.1) / (H / 1.3)) ** 2)
    col = col * np.clip(v, 0.5, 1)[..., None]
    col = np.floor(col * 255 / 6 + dith * 0.8 + 0.5) * 6 / 255
    return Image.fromarray((np.clip(col, 0, 1) * 255).astype('uint8'))


def render(path, preview_avatars=False):
    cv = Canvas()
    room(cv)
    rug(cv, -2.6, 2.0, 3.0, 6.0)
    X0, Y0, X1, Y1 = window(cv, -1.7, 1.4, 1.05, 2.55)
    win = [X0, Y0, X1, Y1]
    garland_swag(cv, X0 - 6, X1 + 6, Y0 - 6, n=3)
    chalkboard(cv, 2.0, 3.6, 1.35, 2.4)
    frame(cv, int(P(-2.05, 2.75, BACK)[0]), int(P(-2.05, 2.75, BACK)[1]), 10, 8)
    fireplace(cv)
    # fairy lights along the top of the back wall
    a, b = P(-HALF, 2.95, BACK), P(HALF, 2.95, BACK)
    pts = [(a[0] + (b[0] - a[0]) * i / 80, a[1] + 4 * abs(math.sin(i / 80 * math.pi * 8))) for i in range(81)]
    for i in range(80):
        cv.line([pts[i], pts[i + 1]], (40, 30, 24))
        if i % 3 == 1:
            c = rnd.choice([(255, 220, 120), (255, 130, 120), (140, 200, 255), (170, 255, 180)])
            cv.px(int(pts[i][0]), int(pts[i][1]) + 1, c, glow=c); cv.lights.append((pts[i][0], pts[i][1] + 1, 8, c, 0.3))
    # an id map: which seat owns each pixel you can actually see (nearer things drawn later cover it)
    ids = np.zeros((H, W), dtype=np.uint8)
    depth = np.zeros((H, W), dtype=np.uint8)  # how far the furniture seen at each pixel is (metres × 30, 0 = only room behind)
    def run(f, sid, z=None):
        before = np.asarray(cv.al).copy(); f(); after = np.asarray(cv.al)
        changed = np.any(before != after, axis=2)
        ids[changed] = sid
        depth[changed] = 0 if z is None else max(1, min(255, round(z * 30)))
    run(lambda: counter(cv), 200)  # the counter: click it to order
    yy_, xx_ = np.mgrid[0:H, 0:W]
    ids[(ids == 200) & ((yy_ < 128) | (xx_ > 418))] = 0  # only the counter itself, not the shelves and plant behind it
    items = []
    items.append((3.4, lambda: xmas_tree(cv, -3.75, 3.4, 2.55), 0))
    for n, st in enumerate(seats()):
        sid = n + 1
        if st['area'] == 'the counter': items.append((st['z'], lambda st=st: stool(cv, st['x'], st['z']), sid))
        elif st['area'] == 'the fireside': items.append((st['z'], lambda st=st: armchair(cv, st['x'], st['z'], st['face']), sid))
        else: items.append((st['z'] + (0.05 if st['face'] == 0 else 0), lambda st=st: chair(cv, st['x'], st['z'], st['face']), sid))
    for (tx, tz) in TABLES: items.append((tz - 0.01, lambda tx=tx, tz=tz: table(cv, tx, tz), 0))
    for z, f, sid in sorted(items, key=lambda t: -t[0]): run(f, sid, z)
    def above():
        for (tx, tz) in TABLES: pendant(cv, tx, tz, y=2.45 if tz > 5 else 2.7)
        pendant(cv, 3.9, 4.6, y=2.3); pendant(cv, 3.9, 3.2, y=2.5)
        hanging_plant(cv, 0.3, 6.1); hanging_plant(cv, -2.7, 4.4)
    run(above, 0)  # up near the ceiling: never in front of a pet
    run(lambda: big_plant(cv, 2.35, 1.9, 1), 0, 1.9)
    m = np.zeros((H, W, 4), dtype=np.uint8); m[..., 0] = ids; m[..., 1] = depth; m[..., 3] = 255  # red: seat or counter, green: furniture depth
    Image.fromarray(m, 'RGBA').save(os.path.join(ROOT, 'activity', 'assets', 'seats-xmas-3.png'))
    img = shade_pass(cv)
    img.save(path.replace('.png', '_small.png'))
    export(cv, win)
    big = img.resize((W * 4, H * 4), Image.NEAREST)
    big.save(path)
    return big


def export(cv, win):
    """What the Activity needs: seat spots, the window (snow), the fire and candles (flicker) and the little lights (twinkle)."""
    import json
    AREA_NAME = {'the fireside': 'the fireside', 'the counter': 'the counter'}
    out_seats = []
    for st in seats():
        x, y, r = seat_screen(st, scale=1)
        out_seats.append({'id': st['id'], 'area': st['area'], 'x': round(x, 1), 'y': round(y, 1), 'r': round(max(r, 4.5), 1), 'z': st['z']})
    tw = [[round(l[0], 1), round(l[1], 1), '#%02x%02x%02x' % tuple(l[3])] for l in cv.lights if l[2] <= 9]
    fire = [[round(l[0], 1), round(l[1], 1)] for l in cv.lights if l[2] >= 100][:1]
    candles = [[round(l[0], 1), round(l[1], 1)] for l in cv.lights if 15 <= l[2] <= 26 and l[3][1] < 200]
    scene = {'size': [W, H], 'board': cv.board, 'seats': out_seats, 'window': win, 'fire': fire, 'candles': candles, 'twinkles': tw}
    json.dump({'seats': [{'id': s_['id'], 'area': s_['area']} for s_ in out_seats]}, open(OUT_BOT, 'w'), indent=1)
    open(OUT_JS, 'w').write('// Made by tools/banners/xmas_cafe.py: seat spots, window, fire, candles and fairy lights\nexport const SCENE = ' + json.dumps(scene) + ';\n')


ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..')
OUT_BOT = os.path.join(ROOT, 'bot', 'lib', 'scene.json')
OUT_JS = os.path.join(ROOT, 'activity', 'src', 'scene.js')

if __name__ == '__main__':
    render('/tmp/xmas.png')
    import shutil; shutil.copy('/tmp/xmas_small.png', os.path.join(ROOT, 'activity', 'assets', 'cafe-xmas.png'))
