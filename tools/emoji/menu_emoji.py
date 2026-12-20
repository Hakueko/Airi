"""Airi's menu as custom emojis: one crisp pixel-art emoji per drink and sweet (50), in her flat cozy style.
Each is drawn big with simple shapes, snapped to a 32×32 pixel grid, outlined in warm dark brown, then scaled
to 128×128 (what Discord wants for emojis).
python3 menu_emoji.py → media/emoji/<name>.png, media/emoji/airi_menu_emoji.zip and /tmp/emoji_sheet.png"""
import os, sys, zipfile
from PIL import Image, ImageDraw

N = 32; K = 12; S = N * K
HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, '..', '..', 'media', 'emoji')
INK = (58, 36, 24)
C = dict(cream=(250, 240, 222), white=(255, 252, 246), shade=(222, 205, 182), cup=(246, 236, 220), cupd=(214, 196, 172),
         glass=(214, 236, 244), glassd=(176, 208, 222), ice=(236, 248, 252), straw=(232, 98, 98), coffee=(110, 66, 40),
         dark=(64, 38, 24), espresso=(72, 42, 26), crema=(196, 140, 80), latte=(206, 160, 112), milk=(244, 232, 214),
         choc=(92, 52, 34), chocl=(130, 80, 50), caramel=(220, 150, 64), caramell=(240, 186, 102), matcha=(142, 182, 92),
         matchal=(184, 212, 130), pink=(244, 168, 184), pinkl=(250, 204, 214), berry=(206, 52, 84), blue=(76, 92, 186),
         bluel=(120, 138, 214), lav=(178, 150, 214), lavl=(208, 190, 232), honey=(236, 176, 60), pumpkin=(230, 130, 58),
         gold=(240, 198, 72), goldl=(250, 222, 130), tea=(176, 106, 52), teal=(210, 150, 90), hoji=(160, 104, 70),
         peablue=(70, 90, 200), peapurple=(150, 90, 200), lemon=(250, 222, 90), lemond=(226, 188, 50), green=(110, 160, 80),
         pastry=(222, 162, 88), pastryd=(184, 118, 58), pastryl=(242, 200, 130), dough=(240, 214, 160), red=(214, 62, 62),
         apple=(208, 70, 58), cheese=(252, 226, 140), cake=(250, 236, 200), strawberry=(226, 60, 72), leaf=(96, 160, 70),
         banana=(236, 206, 90), mac1=(244, 168, 184), mac2=(178, 214, 130), mac3=(196, 170, 230), cocoa=(120, 76, 50),
         vanilla=(252, 244, 220), cinnamon=(170, 96, 52), rose=(232, 120, 150), sauce=(150, 34, 48), donut=(222, 162, 88),
         glaze=(248, 170, 196), sprinkle1=(120, 190, 230), sprinkle2=(250, 230, 120), plate=(236, 228, 214))


class E:
    """One emoji: layers of shapes in grid units (0–32), each snapped to the grid, then an outline around all."""
    def __init__(self): self.layers = []

    def _layer(self, color, fn):
        m = Image.new('L', (S, S), 0); fn(ImageDraw.Draw(m), lambda *v: [round(x * K) for x in v])
        m = m.resize((N, N), Image.BOX).point(lambda v: 255 if v >= 110 else 0)
        self.layers.append((m, C.get(color, color) if isinstance(color, str) else color)); return self

    def rect(self, c, x0, y0, x1, y1, r=0): return self._layer(c, lambda d, k: d.rounded_rectangle(k(x0, y0, x1, y1), radius=r * K, fill=255))
    def oval(self, c, x0, y0, x1, y1): return self._layer(c, lambda d, k: d.ellipse(k(x0, y0, x1, y1), fill=255))
    def poly(self, c, *pts): return self._layer(c, lambda d, k: d.polygon([tuple(k(x, y)) for x, y in pts], fill=255))
    def ring(self, c, x0, y0, x1, y1, w): return self._layer(c, lambda d, k: d.ellipse(k(x0, y0, x1, y1), outline=255, width=round(w * K)))
    def line(self, c, w, *pts): return self._layer(c, lambda d, k: d.line([tuple(k(x, y)) for x, y in pts], fill=255, width=round(w * K)))
    def pie(self, c, x0, y0, x1, y1, a0, a1): return self._layer(c, lambda d, k: d.pieslice(k(x0, y0, x1, y1), a0, a1, fill=255))
    def px(self, c, *pts):  # single pixels (grid coords), for sprinkles, seeds, chips
        m = Image.new('L', (N, N), 0)
        for x, y in pts: m.putpixel((x, y), 255)
        self.layers.append((m, C.get(c, c) if isinstance(c, str) else c)); return self

    def render(self):
        img = Image.new('RGBA', (N, N), (0, 0, 0, 0)); union = Image.new('L', (N, N), 0)
        for m, col in self.layers:
            img.paste(Image.new('RGBA', (N, N), col + (255,)), (0, 0), m); union = Image.fromarray(__import__('numpy').maximum(__import__('numpy').array(union), __import__('numpy').array(m)))
        import numpy as np
        u = np.array(union) > 0; o = np.zeros_like(u)
        o[1:, :] |= u[:-1, :]; o[:-1, :] |= u[1:, :]; o[:, 1:] |= u[:, :-1]; o[:, :-1] |= u[:, 1:]
        o &= ~u
        a = np.array(img); a[o] = INK + (255,)
        return Image.fromarray(a).resize((128, 128), Image.NEAREST)


# ---------- drinks ----------
def shade(c, f=0.8): c = C.get(c, c) if isinstance(c, str) else c; return tuple(int(v * f) for v in c)


def mug(liquid, top=None, art=None, extra=None, cup='cup'):
    e = E(); cup = C.get(cup, cup) if isinstance(cup, str) else cup; cupd = shade(cup, 0.84)
    e.ring(cup, 21, 14, 29.5, 23.5, 2.4)                   # handle
    e.rect(cup, 5, 12, 25, 29, 4); e.rect(cupd, 18, 12, 25, 29, 4)   # body, shaded right side
    e.rect(cup, 5, 12, 21, 28, 4)
    e.rect('white', 8, 19, 10, 25, 1)                      # a little shine
    e.oval(cupd, 4, 7, 26, 17)                             # rim
    e.oval(liquid, 6, 8.4, 24, 15.6)                       # the drink, wide open so you see its colour
    if top: e.oval(top, 8.5, 9.2, 21.5, 14.8)
    if art == 'heart': e.oval('white', 11.6, 9.8, 15.2, 12.6).oval('white', 14.8, 9.8, 18.4, 12.6).poly('white', (11.8, 11.6), (18.2, 11.6), (15, 14))
    if art == 'leaf': e.line('white', 0.9, (11, 11.5), (19, 11.5)).px('white', (12, 10), (14, 10), (16, 10), (13, 12), (15, 12), (17, 12))
    if extra: extra(e)
    return e


def glass(liquid, layers=(), top=None, straw='straw', ice=True, extra=None):
    e = E()
    e.poly('glass', (6, 6), (24, 6), (22, 29), (8, 29))
    e.poly(liquid, (7, 11), (23, 11), (21.4, 28), (8.6, 28))
    for c, y0, y1 in layers: e.poly(c, (7 + (y0 - 11) * 0.07, y0), (23 - (y0 - 11) * 0.07, y0), (23 - (y1 - 11) * 0.07, y1), (7 + (y1 - 11) * 0.07, y1))
    if top: e.oval(top, 7, 8.5, 23, 13)
    if ice: e.rect('ice', 9, 12, 13, 16, 1).rect('ice', 15, 14, 19, 18, 1)
    e.poly('glassd', (19, 6), (24, 6), (22, 29), (19.5, 29))   # the glass's darker side
    e.poly(liquid if not layers else layers[-1][0], (19.2, 22), (21.8, 22), (21.4, 28), (19.5, 28))
    if straw: e.line(straw, 1.6, (17, 15), (21, 1.5))
    if extra: extra(e)
    return e


def small(liquid, top=None, glassy=False):
    e = E()
    if glassy:
        e.poly('glass', (8, 10), (24, 10), (22.5, 28), (9.5, 28)).poly(liquid, (8.6, 18), (23.4, 18), (22.5, 27), (9.5, 27)).poly(top or 'milk', (8.2, 12), (23.8, 12), (23.4, 18), (8.6, 18))
        e.poly('glassd', (20, 10), (24, 10), (22.5, 28), (20, 28))
        return e
    e.oval('plate', 3, 23, 29, 30)
    e.ring('cup', 20, 15, 26.5, 22, 2)
    e.rect('cup', 7, 14, 23, 26, 5).rect('cupd', 18, 14, 23, 26, 5).rect('cup', 7, 14, 20, 25, 5)
    e.oval('cup', 6, 11, 24, 17).oval(liquid, 8, 12, 22, 16)
    if top: e.oval(top, 10, 12.6, 20, 15.4)
    return e


def teacup(liquid, extra=None):
    e = E()
    e.oval('plate', 2, 22, 30, 30)
    e.ring('cup', 21, 13, 28, 21, 2)
    e.pie('cup', 5, 4, 25, 26, 0, 180).pie('cupd', 15, 4, 25, 26, 0, 90)
    e.oval('cup', 5, 11, 25, 18).oval(liquid, 7, 12, 23, 17)
    e.rect('pink', 9, 19, 21, 20.4, 0.5)                   # a little band on the cup
    if extra: extra(e)
    return e


def cream_top(e, c='white', y=6):
    e.oval(c, 8, y + 3, 22, y + 9).oval(c, 10, y, 20, y + 6).oval(c, 13, y - 2.5, 17, y + 2)


def drizzle(c):
    return lambda e: e.line(c, 0.8, (10, 10.5), (13, 12.6), (16, 10.5), (19, 12.6))


DRINKS = {
    'coconut_milk_latte': mug('latte', 'milk', 'heart', cup=(168, 212, 196), extra=lambda e: e.oval('white', 22, 2, 30, 9).oval((150, 100, 60), 22, 2, 30, 9).oval('white', 23.4, 3.4, 28.6, 7.6)),
    'raspberry_white_mocha': mug('pinkl', 'white', None, cup=(240, 150, 170), extra=lambda e: (cream_top(e, 'white', 5), e.oval('berry', 13, 1, 18, 6), e.px('pink', (15, 2)))),
    'caramel_macchiato': mug('latte', 'milk', None, drizzle('caramel'), cup=(232, 176, 96)),
    'chai_tea_latte': mug('teal', 'milk', 'leaf', cup=(206, 120, 84), extra=lambda e: e.line('cinnamon', 1.6, (19, 12), (25, 2))),
    'cold_brew_coffee': glass('dark', top=None),
    'hazelnut_mocha': mug('choc', 'chocl', None, cup=(150, 104, 72), extra=lambda e: (e.oval('pastryd', 12, 3, 19, 10), e.rect('cinnamon', 14, 2, 17, 4, 1))),
    'matcha_latte': mug('matcha', 'matchal', 'heart', cup=(196, 222, 160)),
    'spiced_hot_chocolate': mug('choc', None, None, cup=(196, 64, 64), extra=lambda e: (e.rect('white', 9, 9, 13, 12.5, 0.6), e.rect('pinkl', 14, 9.5, 18, 13, 0.6), e.rect('white', 17, 8.5, 21, 12, 0.6))),
    'vanilla_bean_frappuccino': (lambda: (lambda e: (cream_top(e, 'white', 4), e.line('straw', 1.6, (17, 8), (22, 0.5)), e.px('cocoa', (13, 6), (16, 4), (18, 8))) and e)(glass('vanilla', ice=False, straw=None)))(),
    'flat_white': mug('latte', 'milk', 'heart', cup='white'),
    'cappuccino': mug('latte', 'milk', None, cup=(120, 160, 214), extra=lambda e: (e.oval('white', 9, 7.5, 21, 13), e.px('cocoa', (12, 9), (15, 8), (18, 10), (14, 11), (17, 12), (11, 11)))),
    'americano': mug('espresso', 'coffee', cup=(70, 74, 86)),
    'espresso': small('espresso', 'crema'),
    'cafe_mocha': mug('choc', None, None, cup=(120, 76, 52), extra=lambda e: (cream_top(e, 'white', 5), e.line('choc', 0.7, (11, 8), (14, 6.5), (17, 8), (19, 6.5)))),
    'iced_latte': glass('latte', layers=(('espresso', 11, 15),)),
    'iced_matcha_latte': glass('milk', layers=(('matcha', 11, 18),), straw='green'),
    'lavender_latte': mug('lavl', 'white', 'heart', cup=(176, 150, 220), extra=lambda e: (e.line('green', 0.7, (23, 9), (26, 1)), e.oval('lav', 24, 0.5, 27, 4), e.oval('lav', 23, 3, 26, 6.5))),
    'honey_oat_latte': mug('latte', 'milk', None, cup=(244, 200, 90), extra=lambda e: (e.line('honey', 1.2, (12, 11), (12, 16)), e.oval('honey', 11, 15, 13.6, 18), e.line('honey', 0.9, (10, 11), (20, 11)))),
    'pumpkin_spice_latte': mug('pumpkin', None, None, cup=(232, 128, 56), extra=lambda e: (cream_top(e, 'white', 5), e.px('cinnamon', (13, 5), (15, 7), (17, 5), (12, 9), (18, 9)))),
    'cortado': small('espresso', 'milk', glassy=True),
    'affogato': (lambda: (lambda e: e)(E().oval('plate', 3, 24, 29, 30).poly('glass', (5, 12), (27, 12), (22, 26), (10, 26)).poly('glassd', (21, 12), (27, 12), (22, 26), (20, 26))
                 .oval('vanilla', 9, 5, 23, 18).oval('espresso', 8, 14, 24, 20).oval('vanilla', 11, 7, 21, 15).px('cream', (13, 8), (14, 8)).line('choc', 0.8, (12, 15), (14, 12), (17, 15), (20, 12))))(),
    'salted_caramel_latte': mug('latte', 'milk', None, cup=(214, 150, 84), extra=lambda e: (drizzle('caramel')(e), e.px('white', (11, 9), (18, 9), (15, 14)))),
    'rose_latte': mug('pinkl', 'white', 'heart', cup=(232, 128, 160), extra=lambda e: (e.oval('rose', 22, 1, 28, 7), e.oval('pink', 23.5, 2.5, 26.5, 5.5), e.line('green', 0.8, (24, 7), (23, 10)))),
    'strawberry_milk': glass('pinkl', ice=False, straw='pink', extra=lambda e: (e.poly('strawberry', (3, 7), (10, 7), (6.5, 14)), e.rect('leaf', 4, 5.4, 9, 7, 0.5))),
    'earl_grey_tea': teacup('tea', lambda e: (e.line('white', 0.6, (12, 9), (11, 6), (12, 3)), e.line('white', 0.6, (17, 9), (18, 6), (17, 3)), e.oval('lemon', 18, 11, 24, 15), e.oval('lemond', 19.5, 12, 22.5, 14))),
    'hojicha_latte': mug('hoji', 'milk', 'leaf', cup=(150, 96, 64)),
    'butterfly_pea_lemonade': glass('peapurple', layers=(('peablue', 19, 28),), straw='lemon', extra=lambda e: (e.oval('lemon', 1, 5, 10, 14), e.oval('lemond', 3, 7, 8, 12), e.line('lemon', 0.6, (5.5, 7), (5.5, 12)))),
    'caramel_cold_foam_brew': glass('dark', top='cream', extra=lambda e: e.line('caramel', 0.8, (9, 9.5), (12, 11.5), (15, 9.5), (18, 11.5), (21, 9.5))),
    'golden_milk': mug('gold', 'goldl', None, cup=(240, 196, 70), extra=lambda e: (e.px('cinnamon', (12, 10), (16, 11), (19, 10)), e.line('cinnamon', 1.4, (20, 12), (26, 3)))),
    'vietnamese_iced_coffee': glass('espresso', layers=(('milk', 22, 28),), straw='straw'),
}

# ---------- sweets ----------
def muffin(top, dots):
    e = E().poly('pink', (7, 17), (25, 17), (23, 29), (9, 29)).line('pinkl', 0.8, (11, 18), (12, 28)).line('pinkl', 0.8, (16, 18), (16, 28)).line('pinkl', 0.8, (21, 18), (20, 28))
    e.oval(top, 5, 6, 27, 21).oval('pastryl', 9, 8, 17, 13)
    return e.px(dots, *[(10, 13), (14, 11), (18, 14), (21, 11), (16, 16), (11, 17), (22, 16)])


SWEETS = {
    'blueberry_muffin': muffin('pastry', 'blue'),
    'apple_turnover': E().poly('pastry', (3, 26), (29, 26), (16, 6)).poly('pastryd', (16, 6), (29, 26), (20, 26)).line('pastryl', 1, (8, 22), (16, 10)).px('apple', (14, 22), (17, 21), (15, 24)).px('white', (11, 18), (19, 15), (20, 21)),
    'chocolate_brownie': E().rect('choc', 5, 10, 27, 26, 1.5).rect('dark', 5, 21, 27, 26, 1.5).rect('chocl', 7, 11, 25, 13, 1).px('white', (10, 15), (16, 16), (21, 14), (13, 18)),
    'scones': E().oval('pastry', 4, 12, 28, 29).oval('pastryl', 6, 9, 26, 22).oval('cream', 9, 7, 21, 15).oval('strawberry', 12, 4, 19, 11).px('pastryd', (8, 20), (23, 18), (12, 24), (20, 24)),
    'chocolate_chip_cookies': E().oval('pastryd', 7, 13, 29, 30).oval('pastry', 3, 4, 25, 25).oval('pastryl', 6, 6, 16, 13).px('choc', (9, 13), (14, 9), (19, 12), (12, 18), (17, 20), (21, 17), (8, 17), (15, 15)),
    'cheese_danish': E().poly('pastry', (16, 3), (29, 16), (16, 29), (3, 16)).oval('pastryl', 7, 7, 25, 25).oval('cheese', 10, 10, 22, 22).oval('white', 13, 12, 17, 16).px('pastryd', (6, 16), (16, 6), (26, 16), (16, 26)),
    'cinnamon_roll': E().oval('pastry', 3, 5, 29, 29).ring('pastryd', 7, 9, 25, 25, 1.4).ring('pastryd', 11, 13, 21, 21, 1.4).oval('cinnamon', 14, 15, 18, 19).line('white', 1.2, (7, 13), (11, 9), (15, 12), (20, 8), (24, 13)),
    'almond_croissant': E().oval('pastry', 3, 9, 29, 27).poly('pastryd', (3, 18), (8, 13), (8, 24)).poly('pastryd', (29, 18), (24, 13), (24, 24)).line('pastryd', 1, (11, 10), (11, 26)).line('pastryd', 1, (16, 9), (16, 27)).line('pastryd', 1, (21, 10), (21, 26))
        .px('white', (10, 12), (14, 11), (18, 12), (22, 11), (13, 14), (19, 14)).px('pastryl', (12, 12), (17, 13), (20, 11)),
    'lemon_poppyseed_loaf': E().rect('cake', 4, 9, 28, 28, 2).rect('pastry', 4, 9, 28, 12, 2).rect('pastryd', 4, 24, 28, 28, 2).rect('lemon', 5, 6, 27, 11, 2).px('dark', (8, 16), (13, 19), (18, 15), (22, 20), (10, 22), (24, 17), (16, 23)),
    'strawberry_shortcake': E().poly('cake', (4, 28), (28, 28), (28, 12), (4, 19)).poly('cream', (4, 19), (28, 12), (28, 15), (4, 22)).poly('strawberry', (4, 22.5), (28, 16), (28, 18), (4, 24.5)).poly('white', (4, 16), (28, 9), (28, 12), (4, 19))
        .oval('strawberry', 18, 2, 26, 11).rect('leaf', 19, 1, 25, 3, 0.6).px('pinkl', (21, 6), (23, 8)),
    'matcha_roll_cake': E().oval('matcha', 4, 4, 28, 28).ring('cream', 8, 8, 24, 24, 2.2).ring('matchal', 12, 12, 20, 20, 1.4).oval('cream', 14.5, 14.5, 17.5, 17.5).px('white', (8, 9), (22, 7)),
    'pain_au_chocolat': E().rect('pastry', 3, 9, 29, 25, 4).rect('pastryd', 3, 20, 29, 25, 4).line('pastryl', 1, (6, 12), (26, 12)).rect('choc', 8, 14, 11, 21, 0.5).rect('choc', 21, 14, 24, 21, 0.5).line('pastryd', 0.8, (6, 17), (26, 17)),
    'banana_bread': E().rect('pastry', 3, 10, 29, 28, 2).rect('cocoa', 3, 7, 29, 13, 3).rect('pastryd', 3, 23, 29, 28, 2).px('banana', (8, 16), (14, 19), (20, 15), (24, 21), (11, 21)).oval('banana', 10, 1, 24, 8).oval('pastryl', 12, 2.4, 22, 6),
    'macarons': E().rect('mac1', 6, 19, 26, 28, 4).rect('cream', 6, 22, 26, 24, 0.5).rect('mac2', 7, 11, 25, 19, 4).rect('cream', 7, 14, 25, 16, 0.5).rect('mac3', 8, 3, 24, 11, 4).rect('cream', 8, 6, 24, 8, 0.5),
    'tiramisu': E().rect('cake', 4, 10, 28, 28, 1).rect('espresso', 4, 14, 28, 17).rect('cream', 4, 17, 28, 21).rect('espresso', 4, 21, 28, 24).rect('cocoa', 4, 8, 28, 12, 1).px('choc', (8, 9), (13, 10), (18, 9), (23, 10)).oval('white', 17, 3, 24, 9).oval('strawberry', 18.5, 2, 22.5, 6),
    'berry_cheesecake': E().poly('cheese', (4, 27), (28, 27), (28, 12), (4, 18)).poly('pastryd', (4, 24), (28, 24), (28, 28), (4, 28)).poly('sauce', (4, 18), (28, 12), (28, 15), (4, 21)).oval('berry', 11, 8, 17, 14).oval('blue', 17, 6, 22, 11).oval('berry', 21, 3, 27, 9).px('white', (13, 9), (23, 5)),
    'madeleines': E().pie('pastry', 3, 5, 29, 33, 180, 360).pie('pastryd', 3, 5, 29, 33, 300, 360).rect('pastry', 13, 17, 19, 23, 2).line('pastryd', 1, (16, 18), (16, 7)).line('pastryd', 1, (16, 18), (9, 9)).line('pastryd', 1, (16, 18), (23, 9)).line('pastryd', 1, (16, 18), (5, 15)).line('pastryd', 1, (16, 18), (27, 15)),
    'lemon_tart': E().oval('pastryd', 2, 9, 30, 29).oval('pastry', 3, 8, 29, 26).oval('lemon', 6, 10, 26, 23).oval('white', 10, 12, 16, 16).oval('white', 18, 15, 23, 19).px('leaf', (17, 12), (18, 11)),
    'croissant_twist': E().pie('pastry', 3, 4, 29, 34, 180, 360).pie((0, 0, 0), 11, 15, 21, 26, 180, 360).poly('pastryd', (3, 19), (7, 12), (9, 19)).poly('pastryd', (29, 19), (25, 12), (23, 19)).line('pastryd', 1, (11, 7), (12, 15)).line('pastryd', 1, (16, 5), (16, 14)).line('pastryd', 1, (21, 7), (20, 15)).px('white', (9, 10), (14, 8), (19, 9), (23, 11), (13, 12), (18, 12)),
    'glazed_donuts': E().oval('donut', 3, 5, 29, 29).oval('glaze', 4, 5, 28, 25).oval('pastryd', 12, 12, 20, 19).oval((0, 0, 0), 13, 13, 19, 18).px('sprinkle1', (8, 10), (21, 9), (24, 16), (9, 18)).px('sprinkle2', (12, 8), (17, 7), (6, 14), (23, 20)).px('white', (15, 21), (19, 22)),
}


def build():
    import numpy as np  # noqa: F401
    os.makedirs(OUT, exist_ok=True)
    allx = {**DRINKS, **SWEETS}
    imgs = []
    for name, e in allx.items():
        im = e.render()
        if name in ('glazed_donuts', 'croissant_twist'):  # holes and cut-outs: clear them
            a = np.array(im); hole = (a[..., 0] == 0) & (a[..., 1] == 0) & (a[..., 2] == 0) & (a[..., 3] == 255); a[hole] = (0, 0, 0, 0); im = Image.fromarray(a)
        im.save(os.path.join(OUT, f'{name}.png')); imgs.append((name, im))
    with zipfile.ZipFile(os.path.join(OUT, 'airi_menu_emoji.zip'), 'w', zipfile.ZIP_DEFLATED) as z:
        for name, _ in imgs: z.write(os.path.join(OUT, f'{name}.png'), f'{name}.png')
    cols = 10; rows = (len(imgs) + cols - 1) // cols
    sheet = Image.new('RGBA', (cols * 140, rows * 140), (54, 57, 63, 255))
    for i, (_, im) in enumerate(imgs): sheet.paste(im, ((i % cols) * 140 + 6, (i // cols) * 140 + 6), im)
    sheet.save('/tmp/emoji_sheet.png'); print(len(imgs), 'emojis')


if __name__ == '__main__':
    import numpy as np
    build()
