from lib import *
import random, math
from PIL import Image, ImageDraw
from sprites import *

def chai():
    def top(d,b): sprinkle(d,(b[0]+80,b[2]-30,b[1]-80,b[2]+60),[(150,80,40),(120,60,30)],60,(6,12))
    def side(d,b): cinnamon_stick(d,b[1]-120,b[2]+40,-60,460); star_anise(d,b[0]-30,b[3]-10,110)
    return glass_mug([((120,72,40),1),((214,170,120),2)],(246,236,218),top,side)
def coconut_latte():
    def top(d,b): heart_art(d,b,(255,252,246)); sprinkle(d,(b[0]+60,b[2]-30,b[1]-60,b[2]+40),[(250,250,250)],30,(6,10))
    def side(d,b): coconut(d,b[1]+90,b[3]+10,140)
    return glass_mug([((130,84,52),1),((236,222,200),2.2)],(250,248,240),top,side)
def matcha():
    def top(d,b): heart_art(d,b,(246,250,236))
    def side(d,b): leaf(d,b[0]-40,b[3]-30,(110,150,80),80,-30); leaf(d,b[0]+10,b[3]-10,(130,170,96),60,200)
    return glass_mug([((120,160,80),1.3),((232,240,214),1.6)],(140,184,104),top,side)
def raspberry_mocha():
    def top(d,b): raspberry(d,(b[0]+b[1])//2-60,b[2]-10,60); sprinkle(d,(b[0]+80,b[2]-20,b[1]-80,b[2]+50),[(255,255,255)],30,(6,10))
    def side(d,b): raspberry(d,b[1]+60,b[3]-10,70); raspberry(d,b[1]+170,b[3]+10,60)
    return glass_mug([((116,64,52),1),((236,180,190),2)],(252,240,242),top,side)
def caramel():
    def top(d,b): caramel_drizzle(d,b)
    return glass_mug([((236,226,206),1.4),((176,110,56),0.6),((246,236,216),1.2)],(250,246,236),top)
def hazelnut_mocha():
    def top(d,b): heart_art(d,b,(238,214,186))
    def side(d,b): hazelnut(d,b[1]+80,b[3]-30,70); hazelnut(d,b[1]+190,b[3]-10,60)
    return ceramic_mug((214,190,160),(150,96,60),lambda d,b: heart_art(d,b,(238,214,186)),side)
def hot_choc():
    def art(d,b):
        for (x,y) in [(-150,-40),(-40,-60),(60,-30),(-90,10),(20,0)]: marshmallow(d,(b[0]+b[1])//2+x,b[2]+y,80)
    def side(d,b): cinnamon_stick(d,b[1]+60,b[3]+20,-15,300); star_anise(d,b[0]-40,b[3]-10,90)
    return ceramic_mug((176,52,48),(96,52,34),art,side)
def cold_brew():
    return iced_cup([((54,32,22),1)],(90,58,40),ice=True,straw=(40,40,44))
def frappe():
    def side(d,b):
        for k in range(4): d.ellipse([b[0]+40+k*30,b[2]+200+k*120,b[0]+60+k*30,b[2]+220+k*120],fill=(60,40,30,255))
    return iced_cup([((238,226,200),1)],(246,240,226),ice=False,cream=True,straw=(110,170,120),side=side)


SPR={
 'ChaiTeaLatte':(chai,'Chai Tea Latte',['Black tea, warm spices and steamed milk.','A hug in a glass, made just for you.']),
 'CoconutMilkLatte':(coconut_latte,'Coconut Milk Latte',['Smooth espresso with creamy coconut milk.','A little taste of the tropics.']),
 'MatchaLatte':(matcha,'Matcha Latte',['Whisked green tea with velvety milk.','Calm, cozy and a little bit green.']),
 'RaspberryWhiteMocha':(raspberry_mocha,'Raspberry White Mocha',['White chocolate, espresso and raspberry.','Sweet, pink and a little bit fancy.']),
 'CaramelMacchiato':(caramel,'Caramel Macchiato',['Vanilla milk, espresso and caramel drizzle.','Layered with love, sip by sip.']),
 'HazelnutMocha':(hazelnut_mocha,'Hazelnut Mocha',['Chocolate, espresso and toasted hazelnut.','Nutty, rich and oh so warm.']),
 'SpicedHotChocolate':(hot_choc,'Spiced Hot Chocolate',['Dark chocolate with a pinch of spice.','Marshmallows included, of course.']),
 'ColdBrewCoffee':(cold_brew,'Cold Brew Coffee',['Slow-steeped for hours, poured over ice.','Smooth, bold and refreshing.']),
 'VanillaBeanFrappuccino':(frappe,'Vanilla Bean Frappuccino',['Blended vanilla cream with real bean specks.','Topped with a cloud of whipped cream.']),
 'BlueberryMuffins':(muffin,'Blueberry Muffin',['Fluffy, golden and full of blueberries.','Still warm from the oven.']),
 'AppleTurnovers':(turnover,'Apple Turnover',['Flaky pastry with cinnamon apples.','Crunchy outside, gooey inside.']),
 'ChocolateBrownie':(brownie,'Chocolate Brownie',['Fudgy, dark and crackly on top.','The best kind of chocolate mess.']),
 'Scones':(scones,'Scones',['Buttery scones with clotted cream.','Perfect with a cup of tea.']),
 'ChocolateChipCookies':(cookies,'Chocolate Chip Cookies',['Soft centres and melty chocolate chips.','One is never enough.']),
 'CheeseDanish':(danish,'Cheese Danish',['Golden pastry with sweet cream cheese.','A little piece of Copenhagen.']),
 'CinnamonRolls':(cinnamon_roll,'Cinnamon Roll',['Swirled with cinnamon sugar and icing.','Soft, sticky and so cozy.']),
 'AlmondCroissant':(croissant,'Almond Croissant',['Buttery layers with toasted almonds.','Flaky crumbs everywhere, worth it.']),
 'LemonPoppyseedLoaf':(loaf,'Lemon Poppyseed Loaf',['Zesty lemon cake with a sugar glaze.','Bright and sunny, like a good morning.']),
}

# ---------- extra heroes for the other banners ----------
S = 1200
def cake():
    im = Image.new('RGBA', (S, S), (0, 0, 0, 0)); d = ImageDraw.Draw(im)
    plate(d, 600, 1040, 520)
    d.rounded_rectangle([200, 700, 1000, 1030], radius=40, fill=(246, 222, 214, 255))
    d.rounded_rectangle([200, 700, 1000, 760], radius=30, fill=(240, 150, 170, 255))
    for x in range(230, 1000, 70): d.ellipse([x - 30, 730, x + 30, 800], fill=(240, 150, 170, 255))
    d.rounded_rectangle([330, 470, 870, 720], radius=34, fill=(252, 238, 230, 255))
    d.rounded_rectangle([330, 470, 870, 520], radius=26, fill=(240, 150, 170, 255))
    for x in range(355, 870, 60): d.ellipse([x - 26, 500, x + 26, 556], fill=(240, 150, 170, 255))
    for (x, y) in [(260, 900), (420, 960), (600, 900), (780, 960), (940, 900), (400, 640), (600, 660), (800, 640)]:
        d.ellipse([x - 18, y - 18, x + 18, y + 18], fill=(200, 40, 70, 255)); d.ellipse([x - 8, y - 12, x + 2, y - 2], fill=(255, 160, 180, 255))
    for i, x in enumerate((440, 520, 600, 680, 760)):
        c = [(140, 180, 220), (240, 190, 80), (160, 210, 140), (230, 120, 140), (200, 170, 230)][i]
        d.rectangle([x - 12, 330, x + 12, 470], fill=c + (255,))
        for k in range(4): d.line([(x - 12, 350 + k * 32), (x + 12, 340 + k * 32)], fill=(255, 255, 255, 200), width=6)
        d.ellipse([x - 16, 270, x + 16, 330], fill=(255, 190, 80, 255)); d.ellipse([x - 7, 286, x + 7, 320], fill=(255, 246, 200, 255))
    return im

def study_desk():
    im = Image.new('RGBA', (S, S), (0, 0, 0, 0)); d = ImageDraw.Draw(im)
    for i, (c, w) in enumerate([((150, 80, 70), 560), ((80, 110, 150), 520), ((200, 170, 100), 580), ((110, 140, 90), 500)]):
        y = 1040 - i * 70; x = 600 - w // 2 + (i % 2) * 30
        d.rounded_rectangle([x, y - 64, x + w, y], radius=10, fill=c + (255,)); d.rectangle([x + 10, y - 54, x + w - 10, y - 46], fill=(240, 232, 218, 255))
        d.rectangle([x + w - 60, y - 64, x + w - 40, y], fill=shade(c, 1.3) + (255,))
    # open notebook on top
    d.polygon([(330, 760), (600, 720), (600, 790), (330, 830)], fill=(250, 246, 236, 255))
    d.polygon([(600, 720), (870, 760), (870, 830), (600, 790)], fill=(244, 238, 226, 255))
    for k in range(5):
        d.line([(360, 770 + k * 12), (580, 736 + k * 12)], fill=(170, 170, 190, 255), width=4)
        d.line([(620, 736 + k * 12), (850, 770 + k * 12)], fill=(170, 170, 190, 255), width=4)
    d.line([(700, 700), (930, 600)], fill=(240, 190, 70, 255), width=22); d.polygon([(930, 600), (960, 584), (944, 614)], fill=(60, 60, 60, 255))
    return im

def latte_cup(body=(236, 228, 214), drink=(196, 150, 104)):
    return ceramic_mug(body, drink, lambda d, b: heart_art(d, b, (250, 244, 232)))
