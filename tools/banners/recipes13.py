"""v1.3 menu: 21 new drinks and 9 new sweets, drawn with the same parts as the first menu (sprites.py)."""
from sprites import *
from card import noise
from PIL import Image, ImageDraw
import math

def _im():
    im = Image.new('RGBA', (S, S), (0, 0, 0, 0)); return im, ImageDraw.Draw(im)

def cocoa_dust(d, b, c=(120, 70, 40)): sprinkle(d, (b[0] + 90, b[2] - 30, b[1] - 90, b[2] + 50), [c, shade(c, 0.8)], 70, (5, 10), 11)
def drizzle(d, b, c):
    x0, x1, y0, y1 = b
    for k in range(5):
        xs = x0 + 80 + k * 80; d.line([(xs, y0 - 10), (xs + 40, y0 + 40), (xs + 10, y0 + 90)], fill=c + (255,), width=18, joint='curve')
def lemon_slice(d, x, y, r=90):
    d.ellipse([x - r, y - r, x + r, y + r], fill=(250, 214, 60, 255)); d.ellipse([x - r + 14, y - r + 14, x + r - 14, y + r - 14], fill=(255, 240, 150, 255))
    for k in range(8):
        a = k * math.pi / 4; d.line([(x, y), (x + math.cos(a) * (r - 18), y + math.sin(a) * (r - 18))], fill=(250, 224, 100, 255), width=8)
def petals(d, b, c=(236, 120, 150)):
    for (dx, dy, r) in [(-80, -10, 30), (20, -30, 26), (100, 0, 28), (-20, 20, 24)]:
        x = (b[0] + b[1]) // 2 + dx; y = b[2] + dy; d.ellipse([x - r, y - r * 0.6, x + r, y + r * 0.6], fill=c + (255,)); d.ellipse([x - r * 0.4, y - r * 0.4, x, y], fill=shade(c, 1.25) + (255,))
def lavender_sprig(d, x, y):
    d.line([(x, y), (x + 60, y - 300)], fill=(110, 140, 90, 255), width=12)
    for k in range(9): d.ellipse([x + k * 6 - 16, y - 120 - k * 20 - 14, x + k * 6 + 16, y - 120 - k * 20 + 14], fill=(150, 110, 200, 255))
def honey_dipper(d, x, y):
    d.line([(x, y), (x + 260, y - 260)], fill=(196, 150, 96, 255), width=24)
    for k in range(4): d.ellipse([x - 50 + k * 22, y - 40 - k * 18 + 30, x + 30 + k * 22, y + 20 - k * 18 + 30], fill=(214, 160, 50, 255))
def pumpkin(d, x, y, r=110):
    for dx in (-0.5, 0, 0.5): d.ellipse([x + dx * r - r * 0.6, y - r * 0.8, x + dx * r + r * 0.6, y + r * 0.8], fill=(226, 130, 50, 255))
    d.ellipse([x - r * 0.25, y - r * 0.7, x + r * 0.1, y + r * 0.6], fill=(240, 160, 80, 255)); d.rectangle([x - 10, y - r - 40, x + 10, y - r + 10], fill=(100, 80, 40, 255))
def strawberry(d, x, y, r=70):
    d.polygon([(x - r, y - r * 0.4), (x + r, y - r * 0.4), (x, y + r * 1.1)], fill=(220, 50, 70, 255)); d.ellipse([x - r, y - r * 0.9, x + r, y + r * 0.2], fill=(220, 50, 70, 255))
    noise(d, (int(x - r * 0.7), int(y - r * 0.5), int(x + r * 0.7), int(y + r * 0.6)), [(250, 220, 120, 255)], 14, (3, 6), int(x))
    d.polygon([(x - r * 0.7, y - r * 0.75), (x, y - r * 0.45), (x + r * 0.7, y - r * 0.75), (x, y - r * 1.05)], fill=(90, 150, 70, 255))
def scoop(d, x, y, r=170, c=(250, 244, 230)):
    d.ellipse([x - r, y - r * 0.9, x + r, y + r * 0.8], fill=c + (255,))
    for k in range(7): d.ellipse([x - r + k * r * 0.3 - 30, y + r * 0.45, x - r + k * r * 0.3 + 30, y + r * 0.85], fill=c + (255,))
    d.ellipse([x - r * 0.5, y - r * 0.7, x, y - r * 0.3], fill=(255, 255, 255, 200))

# ---------- drinks ----------
def flat_white():
    return ceramic_mug((236, 232, 222), (176, 120, 74), lambda d, b: heart_art(d, b, (246, 236, 216)))
def cappuccino():
    def art(d, b):
        x0, x1, y0, y1 = b; d.ellipse([x0 + 26, y0 - 50, x1 - 26, y0 + 52], fill=(244, 234, 216, 255)); cocoa_dust(d, b)
    return ceramic_mug((214, 120, 96), (176, 120, 74), art)
def americano():
    def side(d, b): sprinkle(d, (b[1] + 60, b[3] - 40, b[1] + 220, b[3] + 20), [(70, 40, 26)], 14, (14, 20), 4)
    return ceramic_mug((80, 110, 130), (60, 34, 22), None, side)
def espresso():
    def art(d, b):
        x0, x1, y0, y1 = b; d.ellipse([x0 + 26, y0 - 50, x1 - 26, y0 + 52], fill=(150, 90, 48, 255)); d.ellipse([x0 + 120, y0 - 30, x1 - 200, y0 + 10], fill=(196, 140, 80, 255))
    def side(d, b): d.rounded_rectangle([b[1] + 70, b[3] - 70, b[1] + 160, b[3] - 10], radius=12, fill=(250, 248, 244, 255))
    return ceramic_mug((240, 238, 232), (90, 54, 30), art, side)
def mocha():
    def top(d, b): drizzle(d, b, (80, 44, 28)); cocoa_dust(d, b, (90, 50, 30))
    return glass_mug([((80, 46, 30), 1), ((150, 96, 60), 1.2), ((200, 160, 120), 0.6)], (250, 246, 238), top)
def iced_latte():
    return iced_cup([((236, 226, 206), 1.6), ((150, 96, 60), 1)], (150, 96, 60), ice=True, straw=(200, 120, 100))
def iced_matcha():
    return iced_cup([((240, 236, 222), 1.2), ((140, 180, 100), 1.3)], (150, 190, 110), ice=True, straw=(90, 130, 80))
def lavender_latte():
    def top(d, b): sprinkle(d, (b[0] + 100, b[2] - 20, b[1] - 100, b[2] + 40), [(160, 120, 210)], 30, (6, 10), 8)
    def side(d, b): lavender_sprig(d, b[1] + 140, b[3] + 10)
    return glass_mug([((140, 100, 170), 0.6), ((214, 196, 230), 2)], (246, 240, 250), top, side)
def honey_oat():
    def art(d, b): heart_art(d, b, (250, 236, 200)); drizzle(d, (b[0] + 60, b[1] - 60, b[2], b[3]), (214, 160, 50))
    def side(d, b): honey_dipper(d, b[1] + 90, b[3] - 30)
    return ceramic_mug((226, 196, 140), (196, 150, 96), art, side)
def pumpkin_spice():
    def top(d, b): sprinkle(d, (b[0] + 80, b[2] - 40, b[1] - 80, b[2] + 50), [(170, 90, 40), (140, 70, 30)], 60, (6, 12), 3)
    def side(d, b): pumpkin(d, b[1] + 160, b[3] - 40); cinnamon_stick(d, b[0] - 60, b[3] + 10, -20, 260)
    return glass_mug([((200, 110, 50), 1), ((230, 170, 110), 1.6)], (252, 246, 236), top, side)
def cortado():
    def top(d, b): heart_art(d, b, (240, 226, 200))
    return glass_mug([((90, 54, 30), 1), ((196, 150, 104), 1)], (226, 200, 170), top, tint=(226, 232, 236))
def affogato():
    im, d = _im(); plate(d)
    x0, x1, y0, y1 = 360, 840, 520, 1000
    d.rounded_rectangle([x0, y0, x1, y1], radius=60, outline=(235, 242, 245, 235), width=22)
    vgrad(d, (x0 + 26, y0 + 260, x1 - 26, y1 - 26), (110, 66, 36), (70, 40, 24))
    scoop(d, 600, 520, 190); d.line([(520, 560), (500, 760)], fill=(110, 66, 36, 255), width=26); d.line([(660, 560), (690, 720)], fill=(110, 66, 36, 255), width=22)
    d.line([(800, 300), (860, 700)], fill=(200, 200, 205, 255), width=26); d.ellipse([760, 250, 840, 330], fill=(200, 200, 205, 255))
    return im
def salted_caramel():
    def top(d, b): drizzle(d, b, (196, 118, 40)); sprinkle(d, (b[0] + 100, b[2] - 20, b[1] - 100, b[2] + 30), [(255, 255, 255)], 30, (4, 7), 5)
    return glass_mug([((196, 130, 60), 0.8), ((230, 196, 150), 1.6)], (250, 244, 230), top)
def rose_latte():
    def top(d, b): petals(d, b)
    return glass_mug([((230, 160, 170), 1), ((246, 214, 214), 1.6)], (252, 242, 244), top)
def strawberry_milk():
    def side(d, b): strawberry(d, b[1] + 100, b[3] - 40, 80); strawberry(d, b[1] + 230, b[3] - 20, 64)
    return iced_cup([((246, 190, 200), 1)], (250, 220, 226), ice=False, cream=True, straw=(230, 100, 120), side=side)
def earl_grey():
    def art(d, b): pass
    def side(d, b): lemon_slice(d, b[1] + 130, b[3] - 20, 80)
    return ceramic_mug((150, 170, 196), (170, 100, 50), art, side)
def hojicha():
    return ceramic_mug((120, 90, 70), (168, 120, 84), lambda d, b: heart_art(d, b, (240, 222, 196)))
def blue_lemonade():
    def side(d, b): lemon_slice(d, b[1] + 120, b[3] - 40, 90)
    return iced_cup([((120, 90, 190), 1), ((90, 140, 220), 1.2)], (180, 200, 240), ice=True, straw=(250, 214, 60), side=side)
def caramel_foam_brew():
    def top(d, b): drizzle(d, b, (196, 118, 40))
    return iced_cup([((54, 32, 22), 1.6), ((236, 214, 180), 0.5)], (246, 232, 206), ice=True, straw=(40, 40, 44), toppings=None)
def golden_milk():
    def art(d, b): sprinkle(d, (b[0] + 100, b[2] - 30, b[1] - 100, b[2] + 40), [(170, 100, 40)], 40, (5, 9), 6)
    def side(d, b): cinnamon_stick(d, b[1] + 80, b[3] + 20, -30, 300)
    return ceramic_mug((236, 232, 222), (236, 186, 70), art, side)
def viet_iced():
    return iced_cup([((240, 230, 200), 0.6), ((70, 40, 24), 1.6)], (90, 54, 30), ice=True, straw=(60, 120, 80))

# ---------- sweets ----------
def shortcake():
    im, d = _im(); plate(d)
    d.polygon([(300, 620), (900, 560), (900, 960), (300, 990)], fill=(250, 240, 222, 255))
    for y in (700, 820): d.polygon([(300, y), (900, y - 50), (900, y - 20), (300, y + 30)], fill=(240, 160, 170, 255))
    d.polygon([(300, 620), (900, 560), (840, 520), (260, 590)], fill=(255, 250, 244, 255))
    strawberry(d, 560, 480, 90); strawberry(d, 720, 470, 70)
    return im
def roll_cake():
    im, d = _im(); plate(d)
    for (x, y) in [(420, 760), (760, 780)]:
        d.ellipse([x - 190, y - 190, x + 190, y + 190], fill=(130, 170, 90, 255))
        for r in range(150, 10, -45): d.arc([x - r, y - r, x + r, y + r], 0, 330, fill=(250, 246, 236, 255), width=26)
    return im
def pain_choc():
    im, d = _im(); plate(d)
    d.rounded_rectangle([260, 620, 940, 960], radius=90, fill=(190, 116, 50, 255)); d.rounded_rectangle([290, 640, 910, 860], radius=80, fill=(226, 160, 84, 255))
    for x in (380, 520, 660, 800): d.line([(x, 650), (x - 30, 940)], fill=(176, 104, 44, 255), width=14)
    for y in (760, 860): d.rounded_rectangle([230, y - 24, 300, y + 24], radius=12, fill=(70, 40, 26, 255)); d.rounded_rectangle([900, y - 24, 970, y + 24], radius=12, fill=(70, 40, 26, 255))
    return im
def banana_bread():
    im, d = _im(); plate(d)
    for (x, y) in [(280, 600), (620, 620)]:
        d.rectangle([x, y, x + 300, y + 350], fill=(196, 140, 80, 255)); d.rectangle([x + 16, y + 60, x + 284, y + 340], fill=(226, 186, 120, 255))
        d.rectangle([x, y, x + 300, y + 60], fill=(140, 86, 40, 255)); noise(d, (x + 20, y + 80, x + 280, y + 330), [(110, 70, 40, 255)], 30, (5, 9), x)
    d.ellipse([880, 860, 1080, 960], fill=(250, 214, 60, 255))
    return im
def macarons():
    im, d = _im(); plate(d)
    for i, (x, y, c) in enumerate([(380, 840, (240, 170, 190)), (600, 860, (170, 210, 140)), (820, 840, (200, 170, 230)), (490, 660, (250, 214, 120)), (710, 660, (150, 200, 230))]):
        d.ellipse([x - 120, y - 70, x + 120, y + 10], fill=c + (255,)); d.rectangle([x - 110, y - 10, x + 110, y + 20], fill=(250, 244, 232, 255))
        d.ellipse([x - 120, y + 5, x + 120, y + 85], fill=shade(c, 0.95) + (255,)); d.ellipse([x - 70, y - 60, x - 10, y - 36], fill=(255, 255, 255, 120))
    return im
def tiramisu():
    im, d = _im(); plate(d)
    d.polygon([(280, 600), (920, 600), (920, 980), (280, 980)], fill=(250, 238, 214, 255))
    for y in (700, 840): d.rectangle([280, y, 920, y + 50], fill=(150, 96, 56, 255))
    d.rectangle([280, 590, 920, 620], fill=(110, 66, 40, 255)); noise(d, (290, 592, 910, 618), [(80, 46, 28, 255)], 50, (4, 8), 2)
    return im
def cheesecake():
    im, d = _im(); plate(d)
    d.polygon([(260, 920), (940, 920), (900, 600)], fill=(252, 236, 196, 255)); d.polygon([(250, 920), (950, 920), (950, 980), (250, 980)], fill=(196, 140, 80, 255))
    d.polygon([(900, 600), (940, 920), (970, 900), (930, 590)], fill=(240, 220, 176, 255))
    for (x, y) in [(760, 660), (840, 700), (700, 720)]: d.ellipse([x - 36, y - 36, x + 36, y + 36], fill=(150, 40, 90, 255))
    d.polygon([(600, 650), (910, 600), (920, 650), (620, 720)], fill=(180, 50, 100, 255))
    return im
def madeleines():
    im, d = _im(); plate(d)
    for (x, y, a) in [(400, 800, -10), (700, 820, 8), (560, 650, -4)]:
        d.ellipse([x - 200, y - 110, x + 200, y + 110], fill=(206, 150, 70, 255)); d.ellipse([x - 170, y - 90, x + 160, y + 80], fill=(236, 190, 110, 255))
        for k in range(5): d.arc([x - 160 + k * 10, y - 70, x + 120 - k * 10, y + 70], 200, 340, fill=(206, 150, 70, 255), width=8)
    sprinkle(d, (300, 620, 900, 900), [(255, 255, 255)], 60, (4, 8), 7)
    return im
def donut():
    im, d = _im(); plate(d)
    for (x, y, r, c) in [(450, 800, 230, (240, 160, 180)), (760, 760, 210, (110, 70, 50))]:
        d.ellipse([x - r, y - r * 0.75, x + r, y + r * 0.75], fill=(214, 150, 80, 255)); d.ellipse([x - r + 20, y - r * 0.75 + 10, x + r - 20, y + r * 0.6], fill=c + (255,))
        sprinkle(d, (x - r + 60, int(y - r * 0.6), x + r - 60, int(y + r * 0.4)), [(250, 240, 120), (140, 200, 240), (255, 255, 255), (150, 220, 150)], 40, (5, 8), x)
        d.ellipse([x - r * 0.28, y - r * 0.2, x + r * 0.28, y + r * 0.2], fill=(220, 214, 204, 255))
    return im

def lemon_tart():
    base, bd = _im(); plate(bd); im, d = _im()
    d.ellipse([240, 640, 960, 960], fill=(196, 140, 80, 255)); d.ellipse([270, 650, 930, 920], fill=(226, 176, 110, 255))
    d.ellipse([300, 660, 900, 890], fill=(250, 214, 80, 255)); d.ellipse([360, 680, 840, 860], fill=(252, 226, 110, 255))
    for k in range(14):
        a = k * math.pi / 7; x = 600 + math.cos(a) * 300; y = 775 + math.sin(a) * 120; d.ellipse([x - 26, y - 18, x + 26, y + 18], fill=(206, 150, 90, 255))
    lemon_slice(d, 520, 740, 70); d.ellipse([650, 700, 730, 760], fill=(255, 255, 250, 255)); d.ellipse([675, 690, 715, 720], fill=(120, 170, 80, 255))
    base.alpha_composite(im, (0, 70)); return base
def croissant_twist():
    base, bd = _im(); plate(bd); im, d = _im()
    for k in range(-4, 5):
        h = 180 - abs(k) * 26; x = 600 + k * 64; y = 800 - abs(k) * 6
        d.ellipse([x - 70, y - h, x + 70, y + h * 0.5], fill=(206, 140, 70, 255)); d.ellipse([x - 54, y - h + 16, x + 48, y], fill=(232, 176, 100, 255))
        d.arc([x - 60, y - h + 20, x + 60, y + 30], 200, 340, fill=(180, 110, 50, 255), width=10)
    for k in range(6): d.line([(380 + k * 80, 640), (430 + k * 80, 700)], fill=(110, 66, 40, 255), width=16)
    sprinkle(d, (360, 600, 840, 760), [(255, 255, 255)], 40, (4, 7), 9)
    base.alpha_composite(im, (0, 120)); return base

SPR13 = {
 'FlatWhite': (flat_white, 'Flat White', ['Velvety microfoam over a double ristretto.', 'Small, strong and silky.']),
 'Cappuccino': (cappuccino, 'Cappuccino', ['Equal parts espresso, milk and foam.', 'Dusted with cocoa, Italian style.']),
 'Americano': (americano, 'Americano', ['Espresso stretched with hot water.', 'Simple, honest and warming.']),
 'Espresso': (espresso, 'Espresso', ['A short, dark shot with golden crema.', 'Tiny cup, big personality.']),
 'CafeMocha': (mocha, 'Café Mocha', ['Espresso, dark chocolate and milk.', 'Chocolate drizzle on a cloud.']),
 'IcedLatte': (iced_latte, 'Iced Latte', ['Espresso poured over cold milk and ice.', 'Watch the layers swirl.']),
 'IcedMatchaLatte': (iced_matcha, 'Iced Matcha Latte', ['Whisked matcha floating on cold milk.', 'Green, cool and calm.']),
 'LavenderLatte': (lavender_latte, 'Lavender Latte', ['Espresso with house lavender syrup.', 'Smells like a summer garden.']),
 'HoneyOatLatte': (honey_oat, 'Honey Oat Latte', ['Oat milk, espresso and wildflower honey.', 'Soft, golden and kind.']),
 'PumpkinSpiceLatte': (pumpkin_spice, 'Pumpkin Spice Latte', ['Pumpkin, cinnamon and nutmeg with espresso.', 'Autumn in a glass.']),
 'Cortado': (cortado, 'Cortado', ['Espresso cut with a splash of warm milk.', 'Half and half, perfectly balanced.']),
 'Affogato': (affogato, 'Affogato', ['A scoop of vanilla drowned in espresso.', 'Dessert or coffee? Yes.']),
 'SaltedCaramelLatte': (salted_caramel, 'Salted Caramel Latte', ['Caramel, a pinch of sea salt and espresso.', 'Sweet with a little sparkle.']),
 'RoseLatte': (rose_latte, 'Rose Latte', ['Rose syrup and steamed milk with espresso.', 'Petals on top, of course.']),
 'StrawberryMilk': (strawberry_milk, 'Strawberry Milk', ['Fresh strawberries blended with cold milk.', 'Pink, sweet and fun.']),
 'EarlGrey': (earl_grey, 'Earl Grey Tea', ['Black tea with bergamot and a slice of lemon.', 'A classic, served properly.']),
 'HojichaLatte': (hojicha, 'Hojicha Latte', ['Roasted green tea with steamed milk.', 'Toasty, nutty and gentle.']),
 'BlueLemonade': (blue_lemonade, 'Butterfly Pea Lemonade', ['Blue tea that turns purple with lemon.', 'A little bit of magic.']),
 'CaramelColdFoam': (caramel_foam_brew, 'Caramel Cold Foam Brew', ['Cold brew under a cap of caramel foam.', 'Smooth to the last sip.']),
 'GoldenMilk': (golden_milk, 'Golden Milk', ['Turmeric, ginger and cinnamon in warm milk.', 'Sunshine in a mug.']),
 'VietIcedCoffee': (viet_iced, 'Vietnamese Iced Coffee', ['Strong drip coffee over sweet condensed milk.', 'Bold, sweet and icy.']),
 'StrawberryShortcake': (shortcake, 'Strawberry Shortcake', ['Sponge, cream and fresh strawberries.', 'Light as a cloud.']),
 'MatchaRollCake': (roll_cake, 'Matcha Roll Cake', ['Green tea sponge rolled with cream.', 'Pretty swirls in every slice.']),
 'PainAuChocolat': (pain_choc, 'Pain au Chocolat', ['Flaky layers with two bars of chocolate.', 'Best while still warm.']),
 'BananaBread': (banana_bread, 'Banana Bread', ['Moist, sweet and full of banana.', 'Like grandma used to bake.']),
 'Macarons': (macarons, 'Macarons', ['Five colours, five flavours.', 'Crisp shells, chewy hearts.']),
 'Tiramisu': (tiramisu, 'Tiramisu', ['Coffee-soaked ladyfingers and mascarpone.', 'A little pick-me-up.']),
 'Cheesecake': (cheesecake, 'Berry Cheesecake', ['Creamy cheesecake with a berry swirl.', 'Rich, tangy and smooth.']),
 'Madeleines': (madeleines, 'Madeleines', ['Little shell-shaped butter cakes.', 'With a dusting of sugar.']),
 'Donuts': (donut, 'Glazed Donuts', ['Soft donuts with glaze and sprinkles.', 'Pink and chocolate, one of each.']),
 'LemonTart': (lemon_tart, 'Lemon Tart', ['Buttery crust filled with bright lemon curd.', 'Sunny, tart and sweet.']),
 'CroissantTwist': (croissant_twist, 'Croissant Twist', ['A twisted croissant with dark chocolate stripes.', 'Flaky, golden, still warm.']),
}
DRINKS13 = {k for k in SPR13 if k not in ('StrawberryShortcake', 'MatchaRollCake', 'PainAuChocolat', 'BananaBread', 'Macarons', 'Tiramisu', 'Cheesecake', 'Madeleines', 'Donuts', 'LemonTart', 'CroissantTwist')}
COLD13 = {'IcedLatte', 'IcedMatchaLatte', 'StrawberryMilk', 'BlueLemonade', 'CaramelColdFoam', 'VietIcedCoffee', 'Affogato'}
