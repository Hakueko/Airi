"""The café room behind every scene banner, in the Activity's style: real pixel art drawn at the banner's own
grid (400 cells wide, shown ×2.5), then lit by the same kind of shader (lamps add up into a light map, light falls
in stepped bands with an ordered dither, glowing things bloom). Winter is Christmas.

Layout (cells, banner 400×160; the tall card adds 60 rows of wall on top):
  window x 24..164, y 18..112 · shelf x 276..388 at y 50 · menu board x 292..376, y 66..112 · counter top y 120
The drinks, food and pets are drawn smooth at 2000×800 by the other scripts and laid on top before the light pass.
"""
from PIL import Image, ImageDraw, ImageFilter
import numpy as np
import math, random

GW = 400
BAYER = (np.array([[0, 8, 2, 10], [12, 4, 14, 6], [3, 11, 1, 9], [15, 7, 13, 5]]) + 0.5) / 16 - 0.5


def tone(c, f):
    return tuple(max(0, min(255, int(v * f))) for v in c)


class Scene:
    """kind: 'banner' (menu board + shelf), 'board' (big chalkboard for the bot), 'tall' (taller /cafe card)."""

    def __init__(self, sky='night', seed=7, kind='banner', xmas=None, place=None):
        self.sky, self.kind, self.place = sky, kind, place
        self.season = {'night': 'winter', 'day': 'winter-day'}.get(sky, sky)
        self.xmas = self.season.startswith('winter') if xmas is None else xmas
        self.night = self.season == 'winter'
        self.off = 60 if kind == 'tall' else 0
        self.H = 160 + self.off
        self.rnd = random.Random(seed)
        self.al = Image.new('RGB', (GW, self.H), (60, 40, 30)); self.d = ImageDraw.Draw(self.al)
        self.em = Image.new('RGB', (GW, self.H), (0, 0, 0)); self.e = ImageDraw.Draw(self.em)
        self.fixed = Image.new('L', (GW, self.H), 0); self.f = ImageDraw.Draw(self.fixed)  # >0: lit at that level, no shading
        self.lights = []   # (x, y, radius, rgb, strength)
        self.shafts = []   # light through the window: (polygon, rgb)
        self.post = []     # things drawn after the light pass (chalkboards)
        self.room()

    # ------------------------------------------------------------ small helpers
    def rect(self, x0, y0, x1, y1, c, glow=None):
        self.d.rectangle([x0, y0, x1, y1], fill=c)
        if glow: self.e.rectangle([x0, y0, x1, y1], fill=glow)

    def px(self, x, y, c, glow=None):
        if 0 <= x < GW and 0 <= y < self.H:
            self.d.point((x, y), fill=c)
            if glow: self.e.point((x, y), fill=glow)

    def bulb(self, x, y, c, r=12, st=0.34):
        self.px(x, y, c, glow=c); self.lights.append((x, y, r, c, st))

    # ------------------------------------------------------------ the room
    def room(self):
        o, rnd = self.off, self.rnd
        # wall: vertical planks with grooves, knots and grain
        PL = [(134, 86, 54), (124, 78, 50), (140, 92, 58), (120, 76, 48)]
        for i, x in enumerate(range(0, GW, 14)):
            c = PL[i % 4]
            self.rect(x, 0, x + 13, 120 + o, c)
            self.rect(x, 0, x, 120 + o, tone(c, 0.62))
            self.rect(x + 1, 0, x + 1, 120 + o, tone(c, 1.12))
            for _ in range(7):
                y = rnd.randint(0, 118 + o); gx = x + rnd.randint(3, 11)
                self.rect(gx, y, gx, y + rnd.randint(3, 9), tone(c, 0.9))
            if rnd.random() < 0.35:
                kx, ky = x + rnd.randint(4, 9), rnd.randint(10, 110 + o)
                self.rect(kx, ky, kx + 2, ky + 1, tone(c, 0.75))
        # skirting shadow just above the counter
        self.rect(0, 117 + o, GW, 119 + o, (70, 44, 30))
        # ceiling beam and a string of fairy lights in swags
        self.rect(0, 0, GW, 4, (66, 42, 30)); self.rect(0, 5, GW, 5, (44, 28, 20))
        cols = [(255, 214, 120), (255, 140, 120), (150, 210, 255), (170, 255, 180)] if self.xmas else [(255, 214, 140)]
        n = 0
        for x in range(0, GW):
            y = 7 + int(5 * abs(math.sin(x / 40 * math.pi)))
            self.px(x, y, (40, 28, 22))
            if x % 9 == 4:
                self.bulb(x, y + 1, cols[n % len(cols)]); n += 1
        if self.kind == 'tall': self.tall_shelf()
        self.window(24, 18 + o, 164, 112 + o)
        if self.kind == 'banner':
            self.shelf()
            self.post.append(lambda: self.chalkboard(292, 66, 376, 112, smudges=10, ledge=False))
        else:
            y1 = 117 + o
            self.post.append(lambda: self.chalkboard(208, 18, 392, y1, smudges=22, ledge=True))
        self.counter(120 + o)

    def window(self, x0, y0, x1, y1):
        w, h = x1 - x0, y1 - y0
        out = Image.new('RGB', (w, h)); od = ImageDraw.Draw(out); rnd = self.rnd; self.glows_out = []
        se = self.season
        SKY = {'winter': ((18, 24, 56), (60, 74, 120)), 'winter-day': ((140, 186, 230), (210, 226, 244)),
               'spring': ((130, 186, 236), (222, 234, 248)), 'summer': ((70, 150, 230), (180, 222, 250)),
               'autumn': ((206, 118, 84), (248, 204, 140))}[se]
        for y in range(h):
            t = y / h; od.line([(0, y), (w, y)], fill=tuple(int(SKY[0][i] * (1 - t) + SKY[1][i] * t) for i in range(3)))
        if self.night:
            for _ in range(40): od.point((rnd.randint(0, w), rnd.randint(0, h // 2)), fill=(230, 230, 255))
            od.ellipse([w - 34, 8, w - 20, 22], fill=(250, 244, 214)); od.ellipse([w - 30, 8, w - 18, 20], fill=SKY[0])
        elif se == 'autumn':
            od.ellipse([w - 52, 26, w - 30, 48], fill=(255, 222, 160))
        else:
            od.ellipse([w - 36, 8, w - 18, 26], fill=(255, 246, 200))
            for cx, cy in ((26, 14), (60, 22)):
                for dx in (-8, 0, 8): od.ellipse([cx + dx - 7, cy - 4, cx + dx + 7, cy + 4], fill=(255, 255, 255))
        hill = {'winter': (196, 208, 230), 'winter-day': (240, 244, 250), 'spring': (140, 194, 112),
                'summer': (100, 172, 84), 'autumn': (170, 130, 76)}[se]
        od.polygon([(0, 54), (30, 46), (64, 52), (100, 44), (w, 50), (w, h), (0, h)], fill=hill)
        snowy = self.season.startswith('winter')
        town = not self.place or self.place == 'kiosk'
        if not town: self.place_view(od, w, h, se, hill)
        # trees on the hill
        for tx in ((12, 58, 120) if town else ()):
            if snowy:
                for k in range(4):
                    yy = 34 + k * 5; ww = 2 + k * 2
                    od.polygon([(tx - ww, yy + 6), (tx + ww, yy + 6), (tx, yy - 2)], fill=(30, 60, 50) if self.night else (50, 96, 76))
                    od.line([(tx - ww + 1, yy + 5), (tx, yy - 1)], fill=(236, 240, 250))
            else:
                leaf = {'spring': (244, 178, 200), 'summer': (70, 140, 64), 'autumn': (220, 118, 48)}[se]
                od.rectangle([tx - 1, 38, tx + 1, 50], fill=(100, 70, 48))
                for (dx, dy, r) in ((0, -2, 8), (-6, 3, 6), (6, 3, 6)):
                    od.ellipse([tx + dx - r, 34 + dy - r, tx + dx + r, 34 + dy + r], fill=leaf)
                    od.ellipse([tx + dx - r + 2, 34 + dy - r + 1, tx + dx + 1, 34 + dy - 1], fill=tone(leaf, 1.15))
        # houses across the street, with lit windows
        for hx in ((8, 36, 78, 104) if town else ()):
            hh = rnd.randint(16, 24); top = 66 - hh
            wall = (54, 44, 62) if self.night else (156, 104, 84) if se != 'winter-day' else (170, 120, 96)
            od.rectangle([hx, top, hx + 20, 66], fill=wall)
            roof = (234, 240, 250) if snowy else {'spring': (190, 90, 90), 'summer': (170, 80, 70), 'autumn': (120, 70, 50)}[se]
            od.rectangle([hx + 15, top - 9, hx + 17, top - 3], fill=tone(wall, 0.8))
            od.polygon([(hx - 3, top), (hx + 10, top - 10), (hx + 23, top)], fill=roof)
            od.line([(hx - 3, top), (hx + 10, top - 10)], fill=tone(roof, 0.85))
            lit = self.night or se == 'autumn'
            for kx in (hx + 3, hx + 13):
                od.rectangle([kx, top + 5, kx + 4, top + 10], fill=(255, 210, 120) if lit else (120, 150, 190))
                if self.night: self.glows_out.append((kx + 2, top + 7))
            od.rectangle([hx + 8, 59, hx + 12, 66], fill=tone(wall, 0.6))
            if self.night and rnd.random() < 0.5:
                for k in range(4): od.point((hx + 16 + k % 2, top - 11 - k * 2), fill=(150, 150, 170))
        ground = (226, 232, 246) if snowy else {'spring': (122, 180, 96), 'summer': (90, 160, 74), 'autumn': (146, 112, 66)}[se]
        if town or self.place in ('maple', 'castle', 'station', 'night'):
            od.rectangle([0, 66, w, h], fill=ground)
            od.rectangle([0, 70, w, 72], fill=tone(ground, 0.88))
        if not town: self.place_front(od, w, h, se, ground)
        # street lamp
        if town or self.place in ('station', 'castle'):
            od.rectangle([94, 44, 95, 70], fill=(40, 40, 50)); od.rectangle([91, 42, 98, 45], fill=(40, 40, 50))
            od.rectangle([92, 45, 97, 47], fill=(255, 220, 140) if self.night else (200, 200, 190))
        # falling things
        if snowy:
            for _ in range(160 if self.night else 70):
                od.point((rnd.randint(0, w), rnd.randint(0, h)), fill=(250, 252, 255))
        elif se == 'spring':
            for _ in range(60): od.point((rnd.randint(0, w), rnd.randint(0, h)), fill=(250, 196, 214))
        elif se == 'autumn':
            for _ in range(36): od.point((rnd.randint(0, w), rnd.randint(0, h)), fill=rnd.choice([(220, 120, 50), (200, 80, 40), (236, 170, 60)]))
        else:
            for _ in range(5):
                bx, by = rnd.randint(8, w - 8), rnd.randint(30, 60)
                od.point((bx - 1, by), fill=(250, 220, 120)); od.point((bx + 1, by), fill=(250, 220, 120))
        self.al.paste(out, (x0, y0)); self.f.rectangle([x0, y0, x1 - 1, y1 - 1], fill=235)
        if self.night:
            self.e.rectangle([92 + x0, 45 + y0, 97 + x0, 47 + y0], fill=(255, 200, 120))
            for (gx, gy) in self.glows_out: self.e.point((gx + x0, gy + y0), fill=(160, 110, 50))
        # frame, mullions, sill
        FR, FRD, FRL = (96, 60, 40), (66, 42, 28), (140, 94, 62)
        mx, my = (x0 + x1) // 2, y0 + int(h * 0.42)
        for (a, b, c, dd) in ((x0 - 5, y0 - 5, x1 + 4, y0 - 1), (x0 - 5, y1, x1 + 4, y1 + 3), (x0 - 5, y0 - 5, x0 - 1, y1 + 3), (x1, y0 - 5, x1 + 4, y1 + 3)):
            self.rect(a, b, c, dd, FR); self.f.rectangle([a, b, c, dd], fill=0)
        self.rect(x0 - 5, y0 - 5, x1 + 4, y0 - 5, FRL); self.rect(x0 - 1, y0, x0 - 1, y1, FRD)
        self.rect(mx - 2, y0, mx + 1, y1, FR); self.rect(mx + 1, y0, mx + 1, y1, FRD); self.f.rectangle([mx - 2, y0, mx + 1, y1], fill=0)
        self.rect(x0, my - 1, x1, my + 1, FR); self.rect(x0, my + 1, x1, my + 1, FRD); self.f.rectangle([x0, my - 1, x1, my + 1], fill=0)
        self.rect(x0 - 9, y1 + 3, x1 + 8, y1 + 6, (130, 88, 60)); self.rect(x0 - 9, y1 + 3, x1 + 8, y1 + 3, (166, 116, 80))
        self.rect(x0 - 9, y1 + 7, x1 + 8, y1 + 7, (70, 44, 30))
        if snowy:  # snow piled in the corners of each pane
            for (px_, py_) in ((x0, my - 2), (mx + 2, my - 2), (x0, y1 - 1), (mx + 2, y1 - 1)):
                for i in range(9):
                    self.rect(px_ + i, py_ - max(0, 3 - i // 2), px_ + i, py_, (236, 240, 250))
                for i in range(9):
                    xx = (mx - 3 if px_ == x0 else x1 - 1) - i
                    self.rect(xx, py_ - max(0, 3 - i // 2), xx, py_, (236, 240, 250))
        # light coming in: moonlight at night, a sunny shaft in the day
        sc = (110, 140, 220) if self.night else (255, 236, 196) if se != 'autumn' else (255, 196, 140)
        self.shafts.append(([(x0, y0), (x1, y0), (x1 + 50, y1 + 20 + self.off * 0), (x0 + 40, y1 + 20)], sc, 0.2 if self.night else 0.22))
        if self.xmas: self.window_xmas(x0, y0, x1, y1)

    # ---- v1.3 (#97): the view changes with the café's place on the Café Road ----
    def place_view(self, od, w, h, se, hill):
        rnd = self.rnd; night = self.night; snowy = se.startswith('winter')
        dark = lambda c: tone(c, 0.55) if night else c
        lit = (255, 210, 120)
        P = self.place
        if P == 'river':  # a river, the old mill with its wheel, a lantern bridge
            od.rectangle([0, 58, w, h], fill=dark((90, 150, 200) if not snowy else (150, 180, 210)))
            for k in range(14): od.line([(rnd.randint(0, w), rnd.randint(60, h)), (rnd.randint(0, w), rnd.randint(60, h))], fill=dark((150, 196, 230)))
            od.rectangle([14, 34, 44, 60], fill=dark((150, 110, 80))); od.polygon([(10, 34), (29, 20), (48, 34)], fill=dark((120, 70, 50)) if not snowy else (236, 240, 250))
            od.ellipse([38, 36, 60, 58], outline=dark((90, 60, 40)), width=2); od.line([(49, 36), (49, 58)], fill=dark((90, 60, 40))); od.line([(38, 47), (60, 47)], fill=dark((90, 60, 40)))
            od.rectangle([22, 42, 27, 48], fill=lit if night else (130, 160, 200))
            od.arc([70, 46, 138, 80], 180, 360, fill=dark((130, 90, 60)), width=4)
            for lx in (82, 104, 126): od.rectangle([lx, 44, lx + 3, 49], fill=lit if night else (230, 120, 80))
        elif P == 'sakura':  # a pagoda tea house among blossom trees, a koi pond
            for (tx, r) in ((16, 14), (122, 16)):
                od.rectangle([tx - 1, 36, tx + 1, 60], fill=dark((100, 70, 50)))
                od.ellipse([tx - r, 24 - r // 2, tx + r, 24 + r], fill=dark((244, 180, 204) if not snowy else (236, 240, 250)))
            for k in range(3):
                y = 26 + k * 10; ww = 20 - k * 4
                od.polygon([(70 - ww - 6, y + 8), (70 + ww + 6, y + 8), (70, y)], fill=dark((150, 50, 50)) if not snowy else (236, 240, 250))
                od.rectangle([70 - ww + 2, y + 8, 70 + ww - 2, y + 12], fill=dark((220, 200, 170)))
            od.rectangle([66, 58, 74, 62], fill=lit if night else (180, 120, 80))
            od.ellipse([88, 60, 132, 72], fill=dark((80, 150, 180)))
            for fx in (100, 116): od.ellipse([fx, 64, fx + 5, 67], fill=(240, 130, 60))
        elif P == 'sea':  # the sea, a lighthouse on the rocks, a little pier
            od.rectangle([0, 52, w, h], fill=dark((60, 130, 200)))
            for k in range(20): od.line([(rnd.randint(0, w), rnd.randint(54, h)), (rnd.randint(0, w), rnd.randint(54, h))], fill=dark((140, 196, 236)))
            od.polygon([(96, 60), (140, 54), (140, h), (90, h)], fill=dark((110, 100, 96)))
            od.rectangle([112, 18, 122, 56], fill=(240, 240, 240) if not night else (170, 170, 180)); od.rectangle([112, 28, 122, 32], fill=(210, 60, 60)); od.rectangle([112, 40, 122, 44], fill=(210, 60, 60))
            od.rectangle([110, 12, 124, 18], fill=(60, 60, 70)); od.rectangle([113, 13, 121, 17], fill=lit if night else (250, 240, 180))
            if night: od.polygon([(117, 15), (40, 6), (40, 24)], fill=(90, 100, 150))
            od.rectangle([0, 60, 60, 63], fill=dark((150, 110, 80)))
            for px in (6, 24, 42, 58): od.rectangle([px, 63, px + 2, 74], fill=dark((110, 80, 60)))
        elif P == 'maple':  # a wood of maple trees and a little cabin
            leaf = (236, 240, 250) if snowy else {'spring': (120, 180, 90), 'summer': (70, 140, 64), 'autumn': (220, 100, 40)}[se]
            for tx in range(4, w, 16):
                ty = 30 + (tx * 7) % 12
                od.rectangle([tx - 1, ty, tx + 1, 66], fill=dark((90, 60, 40)))
                od.ellipse([tx - 10, ty - 12, tx + 10, ty + 8], fill=dark(leaf)); od.ellipse([tx - 6, ty - 10, tx + 4, ty], fill=dark(tone(leaf, 1.15)))
            od.rectangle([56, 46, 86, 66], fill=dark((140, 90, 60))); od.polygon([(52, 46), (71, 32), (90, 46)], fill=dark((90, 50, 40)) if not snowy else (236, 240, 250))
            for k in range(4): od.line([(56, 50 + k * 4), (86, 50 + k * 4)], fill=dark((110, 70, 48)))
            od.rectangle([61, 52, 67, 58], fill=lit if night or se == 'autumn' else (130, 160, 200))
        elif P == 'snow':  # mountains, a lodge and a little train on a bridge
            for (mx, mh, c) in ((20, 46, (160, 170, 200)), (70, 58, (140, 150, 190)), (120, 50, (170, 180, 210))):
                od.polygon([(mx - 50, 66), (mx, 66 - mh), (mx + 50, 66)], fill=dark(c)); od.polygon([(mx - 12, 66 - mh + 12), (mx, 66 - mh), (mx + 12, 66 - mh + 12)], fill=(250, 252, 255))
            od.rectangle([0, 60, w, h], fill=(236, 240, 250) if snowy or se == 'spring' else dark(hill))
            od.rectangle([20, 44, 50, 60], fill=dark((150, 100, 70))); od.polygon([(16, 44), (35, 32), (54, 44)], fill=(240, 244, 252))
            od.rectangle([26, 50, 31, 55], fill=lit if night else (130, 160, 200)); od.rectangle([38, 50, 43, 55], fill=lit if night else (130, 160, 200))
            od.rectangle([70, 54, 140, 56], fill=dark((110, 80, 60)))
            for k, c in enumerate(((180, 50, 50), (60, 100, 160), (60, 100, 160))): od.rectangle([84 + k * 16, 44, 98 + k * 16, 54], fill=dark(c))
            od.rectangle([86, 46, 90, 50], fill=lit if night else (220, 230, 250))
        elif P == 'night':  # the night market: stalls with striped roofs and strings of lanterns
            for k, sx in enumerate((6, 50, 94)):
                c = ((200, 70, 70), (70, 120, 190), (200, 150, 60))[k]
                od.rectangle([sx, 48, sx + 38, 66], fill=dark((120, 80, 60)))
                for j in range(6): od.rectangle([sx - 2 + j * 7, 40, sx + 4 + j * 7, 48], fill=dark(c) if j % 2 else (240, 236, 226) if not night else (150, 140, 130))
                od.rectangle([sx + 6, 52, sx + 32, 58], fill=lit)
            for x in range(0, w, 9):
                y = 18 + int(6 * math.sin(x / 22)); od.ellipse([x, y, x + 5, y + 6], fill=(240, 110, 70) if night else (220, 90, 60))
                if night: self.glows_out.append((x + 2, y + 3))
        elif P == 'station':  # the grand station with its round window and clock, a waiting train
            od.rectangle([10, 20, 130, 66], fill=dark((170, 140, 120)))
            od.polygon([(4, 20), (70, 4), (136, 20)], fill=dark((110, 80, 70)) if not snowy else (236, 240, 250))
            od.ellipse([58, 8, 82, 32], fill=dark((240, 230, 200))); od.line([(70, 20), (70, 12)], fill=(40, 40, 40)); od.line([(70, 20), (76, 20)], fill=(40, 40, 40))
            for ax in (18, 42, 98, 122): od.arc([ax - 10, 34, ax + 10, 66], 180, 360, fill=dark((120, 90, 80)), width=3); od.rectangle([ax - 8, 46, ax + 8, 66], fill=lit if night else (140, 170, 200))
            od.rectangle([30, 58, 112, 66], fill=dark((60, 110, 80))); od.rectangle([30, 56, 112, 58], fill=dark((200, 170, 60)))
        elif P == 'castle':  # an old castle on the hill with flags, the clock tower
            od.polygon([(0, 60), (40, 40), (100, 44), (w, 56), (w, 66), (0, 66)], fill=dark(hill))
            od.rectangle([40, 24, 100, 52], fill=dark((150, 150, 160)))
            for tx in (36, 64, 96):
                od.rectangle([tx, 12, tx + 12, 52], fill=dark((160, 160, 170))); od.polygon([(tx - 2, 12), (tx + 6, 0), (tx + 14, 12)], fill=dark((80, 70, 120)))
                od.line([(tx + 6, 0), (tx + 6, -6)], fill=(60, 60, 60)); od.rectangle([tx + 6, -6, tx + 12, -3], fill=(210, 60, 60))
                od.rectangle([tx + 4, 24, tx + 8, 30], fill=lit if night else (60, 60, 80))
            for k in range(8): od.rectangle([40 + k * 8, 22, 44 + k * 8, 26], fill=dark((150, 150, 160)))
            od.rectangle([62, 40, 78, 52], fill=dark((90, 60, 40)))
        elif P == 'sky':  # above the clouds: floating islands and a little sky café
            for k in range(7):
                cx, cy = rnd.randint(0, w), rnd.randint(40, h)
                for dx in (-12, 0, 12): od.ellipse([cx + dx - 14, cy - 6, cx + dx + 14, cy + 6], fill=(250, 250, 255) if not night else (120, 130, 170))
            od.ellipse([40, 30, 100, 44], fill=dark((140, 190, 110))); od.polygon([(46, 38), (94, 38), (70, 62)], fill=dark((130, 100, 80)))
            od.rectangle([58, 22, 82, 36], fill=dark((240, 220, 200))); od.polygon([(54, 22), (70, 12), (86, 22)], fill=dark((200, 90, 90)))
            od.rectangle([66, 26, 72, 32], fill=lit if night else (130, 160, 200))
            od.ellipse([110, 50, 130, 58], fill=dark((140, 190, 110))); od.polygon([(112, 54), (128, 54), (120, 64)], fill=dark((130, 100, 80)))

    def place_front(self, od, w, h, se, ground):
        pass

    def window_xmas(self, x0, y0, x1, y1):
        """A garland swag along the top of the window with red bows and little lights."""
        G = [(30, 70, 46), (44, 94, 58), (62, 120, 70)]
        for x in range(x0 - 8, x1 + 8):
            t = (x - x0 + 8) / (x1 - x0 + 16)
            y = y0 - 4 + int(9 * abs(math.sin(t * math.pi * 3)))
            for dy in range(-2, 3):
                self.px(x, y + dy, G[(x * 7 + dy * 3) % 3])
            if x % 7 == 0: self.bulb(x, y + 1, self.rnd.choice([(255, 214, 120), (255, 130, 120), (150, 210, 255)]), 8, 0.25)
        for t in (0.0, 1 / 3, 2 / 3, 1.0):
            bx = int(x0 - 8 + t * (x1 - x0 + 16)); self.bow(bx, y0 - 5)

    def bow(self, x, y):
        R, RD = (206, 40, 48), (150, 26, 34)
        for (dx, dy) in ((-3, -1), (-2, -2), (-2, -1), (-2, 0), (-1, -1), (1, -1), (2, -2), (2, -1), (2, 0), (3, -1)):
            self.px(x + dx, y + dy, R)
        self.px(x, y - 1, (240, 90, 90)); self.px(x - 1, y + 1, RD); self.px(x - 2, y + 2, RD); self.px(x + 1, y + 1, RD); self.px(x + 2, y + 2, RD)

    def wreath(self, cx, cy):
        G = [(30, 70, 46), (44, 94, 58), (70, 128, 74)]
        for a in range(0, 360, 6):
            r = math.radians(a)
            for rr in (8, 9, 10, 11):
                self.px(int(cx + math.cos(r) * rr), int(cy + math.sin(r) * rr), G[(a // 6 + rr) % 3])
        for a in range(0, 360, 40):
            r = math.radians(a + 15); self.px(int(cx + math.cos(r) * 10), int(cy + math.sin(r) * 10), (210, 40, 50))
        for a in range(20, 360, 60):
            r = math.radians(a); self.bulb(int(cx + math.cos(r) * 9), int(cy + math.sin(r) * 9), (255, 214, 120), 6, 0.2)
        self.bow(cx, cy + 11)

    def shelf(self):
        y = 50; rnd = self.rnd
        self.rect(276, y, 388, y + 3, (120, 80, 54)); self.rect(276, y, 388, y, (160, 112, 76)); self.rect(276, y + 4, 388, y + 4, (60, 38, 26))
        for bx in (284, 376):
            self.rect(bx, y + 4, bx + 1, y + 9, (90, 58, 40))
        x = 280
        for (w, h, c) in ((6, 22, (150, 62, 60)), (5, 19, (78, 98, 140)), (7, 24, (196, 160, 92)), (5, 20, (96, 128, 88))):
            self.rect(x, y - h, x + w - 1, y - 1, c); self.rect(x, y - h, x, y - 1, tone(c, 1.25)); self.rect(x + w - 1, y - h, x + w - 1, y - 1, tone(c, 0.7))
            self.rect(x + 1, y - h + 3, x + w - 2, y - h + 4, tone(c, 1.5)); x += w + 1
        for (jx, c) in ((318, (120, 72, 40)), (334, (214, 170, 90)), (350, (70, 44, 30))):
            self.rect(jx, y - 18, jx + 11, y - 1, (190, 204, 210)); self.rect(jx + 1, y - 13, jx + 10, y - 2, c)
            self.rect(jx + 1, y - 17, jx + 2, y - 3, (236, 244, 248)); self.rect(jx - 1, y - 21, jx + 12, y - 19, (150, 106, 72))
        if self.xmas:  # a tiny tree on the shelf
            tx = 375
            self.rect(tx - 3, y - 5, tx + 3, y - 1, (170, 50, 50))
            for k in range(5):
                ww = 1 + k; yy = y - 22 + k * 3
                self.rect(tx - ww, yy, tx + ww, yy + 2, (34, 84, 54)); self.rect(tx - ww, yy + 2, tx + ww, yy + 2, (24, 62, 42))
            for (dx, dy) in ((-2, -14), (2, -11), (-3, -8), (1, -17), (3, -7)):
                self.bulb(tx + dx, y + dy, rnd.choice([(255, 214, 120), (255, 130, 120), (150, 210, 255)]), 6, 0.22)
            self.px(tx, y - 24, (255, 226, 120), glow=(255, 220, 110)); self.lights.append((tx, y - 24, 12, (255, 210, 110), 0.4))
        else:
            px_ = 375; self.rect(px_ - 4, y - 8, px_ + 4, y - 1, (190, 110, 76))
            leaf = {'spring': (110, 170, 90), 'summer': (80, 150, 70), 'autumn': (180, 120, 60)}.get(self.season, (90, 150, 80))
            for (dx, dy) in ((-6, -11), (-3, -14), (0, -16), (3, -14), (6, -11), (-4, -9), (4, -9)):
                self.rect(px_ + dx - 1, y + dy - 1, px_ + dx + 1, y + dy + 1, leaf)

    def tall_shelf(self):
        """The tall /cafe card: a shelf above the window with jars and a trailing plant (and Christmas bits)."""
        y = 68
        self.rect(28, y, 160, y + 3, (120, 80, 54)); self.rect(28, y, 160, y, (160, 112, 76)); self.rect(28, y + 4, 160, y + 4, (60, 38, 26))
        for (x, c) in ((38, (110, 70, 40)), (56, (236, 220, 190)), (74, (90, 120, 70))):
            self.rect(x - 6, y - 20, x + 6, y - 1, (190, 204, 210)); self.rect(x - 5, y - 15, x + 5, y - 2, c)
            self.rect(x - 7, y - 23, x + 7, y - 21, (150, 106, 72)); self.rect(x - 5, y - 19, x - 4, y - 3, (236, 244, 248))
        self.rect(120, y - 16, 138, y - 1, (190, 110, 76))
        for k in range(14):
            a = math.radians(190 + k * 12); self.rect(int(129 + math.cos(a) * 13), int(y - 17 + math.sin(a) * 8), int(129 + math.cos(a) * 13) + 2, int(y - 17 + math.sin(a) * 8) + 2, (86, 146, 84))
        for k in range(7):
            self.rect(138 + k, y + 2 + k * 5, 140 + k, y + 4 + k * 5, (100, 160, 96))
        if self.xmas:
            for x in range(92, 112, 5):  # candy canes in a jar
                self.rect(x, y - 22, x, y - 1, (240, 240, 240))
                for yy in range(y - 22, y, 3): self.px(x, yy, (210, 40, 50))
            self.rect(89, y - 12, 113, y - 1, (190, 204, 210))
            self.bow(100, y - 13)

    def chalkboard(self, x0, y0, x1, y1, smudges=10, ledge=False):
        """Drawn after the light pass, so the bot's chalk text sits on a clean board."""
        d = ImageDraw.Draw(self.out)
        rnd = random.Random(5)
        d.rectangle([x0, y0, x1, y1], fill=(96, 62, 40)); d.rectangle([x0, y0, x1, y0 + 1], fill=(140, 96, 64))
        d.rectangle([x0, y1, x1, y1], fill=(64, 40, 28)); d.rectangle([x1, y0, x1, y1], fill=(70, 44, 30))
        d.rectangle([x0 + 4, y0 + 4, x1 - 4, y1 - 4], fill=(40, 50, 45))
        d.rectangle([x0 + 4, y0 + 4, x1 - 4, y0 + 4], fill=(30, 38, 34))
        for _ in range(smudges):
            sx, sy = rnd.randint(x0 + 8, x1 - 20), rnd.randint(y0 + 8, y1 - 10)
            d.rectangle([sx, sy, sx + rnd.randint(8, 18), sy + 1], fill=(46, 56, 51))
        if ledge:
            d.rectangle([x0 + 12, y1 + 1, x1 - 12, y1 + 3], fill=(120, 82, 56)); d.rectangle([x0 + 12, y1 + 1, x1 - 12, y1 + 1], fill=(160, 112, 76))
            d.rectangle([x1 - 60, y1 - 2, x1 - 49, y1], fill=(240, 236, 226)); d.rectangle([x1 - 44, y1 - 2, x1 - 35, y1], fill=(240, 170, 180))
        if self.xmas:  # a sprig of holly on the corner
            for (dx, dy) in ((0, 0), (1, 0), (2, 1), (-1, 1), (3, 1), (-2, 2), (1, 2), (2, 2)):
                d.point((x0 + 6 + dx, y0 + 2 + dy), fill=(44, 110, 60))
            for (dx, dy) in ((0, 1), (1, 1), (0, 2)):
                d.point((x0 + 6 + dx, y0 + 4 + dy), fill=(214, 40, 50))

    def counter(self, y):
        self.rect(0, y, GW, y + 4, (176, 120, 78)); self.rect(0, y, GW, y, (214, 160, 108)); self.rect(0, y + 1, GW, y + 1, (196, 140, 94))
        self.rect(0, y + 5, GW, y + 6, (62, 38, 26))
        for i, x in enumerate(range(0, GW, 22)):
            c = (118, 78, 52) if i % 2 else (110, 72, 48)
            self.rect(x, y + 7, x + 21, self.H, c); self.rect(x, y + 7, x, self.H, (80, 52, 34)); self.rect(x + 1, y + 7, x + 1, self.H, tone(c, 1.15))
        for _ in range(60):
            x, yy = self.rnd.randint(0, GW), self.rnd.randint(y + 10, self.H)
            self.rect(x, yy, x + self.rnd.randint(4, 14), yy, (128, 86, 58))
        if self.xmas:  # garland along the front of the counter, with bows and lights
            G = [(30, 70, 46), (44, 94, 58), (62, 120, 70)]
            for x in range(GW):
                yy = y + 7 + int(5 * abs(math.sin(x / 50 * math.pi)))
                for dy in range(-1, 2): self.px(x, yy + dy, G[(x * 5 + dy) % 3])
                if x % 8 == 3: self.bulb(x, yy + 1, self.rnd.choice([(255, 214, 120), (255, 130, 120), (150, 210, 255), (170, 255, 180)]), 7, 0.22)
            for x in range(0, GW, 50): self.bow(x, y + 7)

    # ------------------------------------------------------------ drinks, food, pets (drawn smooth at 2000 wide)
    def add_layer(self, layer, y=0):
        """Shrink a smooth 2000-wide layer to the grid and lay it on the room (before the lights, so they light it too)."""
        k = GW / layer.width
        small = layer.resize((GW, round(layer.height * k)), Image.LANCZOS)
        a = np.asarray(small).copy()
        a[..., 3] = np.where(a[..., 3] < 28, 0, a[..., 3])  # crisp edges
        base = self.al.convert('RGBA'); base.alpha_composite(Image.fromarray(a, 'RGBA'), (0, y)); self.al = base.convert('RGB')
        self.d = ImageDraw.Draw(self.al)
        # anything laid on top is lit normally, even over the window
        m = Image.fromarray(np.where(a[..., 3] > 120, 255, 0).astype('uint8'), 'L')
        self.fixed.paste(0, (0, y), m)

    def glow_at(self, x, y, r, rgb, strength):
        self.lights.append((x, y, r, rgb, strength))

    # ------------------------------------------------------------ the light pass
    def render(self, text=None, out_w=2000):
        H = self.H
        al = np.asarray(self.al, dtype=float) / 255
        yy, xx = np.mgrid[0:H, 0:GW]
        amb = np.array([0.42, 0.36, 0.37]) if self.night else np.array([0.60, 0.56, 0.53])
        light = np.zeros((H, GW, 3)) + amb
        for (lx, ly, r, c, st) in self.lights:
            dist = np.sqrt((xx - lx) ** 2 + ((yy - ly) * 1.15) ** 2)
            light += (np.clip(1 - dist / r, 0, 1) ** 1.6)[..., None] * (np.array(c) / 255 * st)
        for poly, c, st in self.shafts:
            sh = Image.new('L', (GW, H), 0); ImageDraw.Draw(sh).polygon(poly, fill=255)
            sh = np.asarray(sh.filter(ImageFilter.GaussianBlur(5)), dtype=float) / 255
            light += sh[..., None] * (np.array(c) / 255 * st)
        dith = BAYER[yy % 4, xx % 4][..., None]
        light = np.floor(light * 7 + dith * 0.9 + 0.5) / 7
        col = al * np.clip(light, 0, 1.9)
        fx = np.asarray(self.fixed, dtype=float)[..., None] / 255
        col = np.where(fx > 0, al * fx, col)
        em = np.asarray(self.em, dtype=float) / 255
        b1 = np.asarray(self.em.filter(ImageFilter.GaussianBlur(4)), dtype=float) / 255
        b2 = np.asarray(self.em.filter(ImageFilter.GaussianBlur(12)), dtype=float) / 255
        col = col + em * 0.9 + b1 * 0.6 + b2 * 0.4
        v = 1 - 0.32 * (((xx - GW / 2) / (GW / 1.5)) ** 2 + ((yy - H / 2) / (H / 1.2)) ** 2)
        col = col * np.clip(v, 0.55, 1)[..., None]
        col = np.floor(col * 255 / 6 + dith * 0.8 + 0.5) * 6 / 255
        self.out = Image.fromarray((np.clip(col, 0, 1) * 255).astype('uint8'))
        for f in self.post: f()
        big = self.out.resize((out_w, round(H * out_w / GW)), Image.NEAREST)  # 5px per cell at 2000 wide
        if text is not None:  # chalk text, laid on at full size so it stays sharp
            t = text if text.width == out_w else text.resize((out_w, round(text.height * out_w / text.width)), Image.LANCZOS)
            o = big.convert('RGBA'); o.alpha_composite(t, (0, 0)); big = o.convert('RGB')
        return big
