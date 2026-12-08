import sys
from PIL import Image
from sprites import *
from card import card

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
import os
os.makedirs('out',exist_ok=True)
which=sys.argv[1:] or list(SPR)
for i,k in enumerate(which):
    fn,title,lines=SPR[k]
    sp=finish(fn(),size=320,px=6,colors=40)
    card(sp,title,lines+['Freshly made at the café'],seed=i,out=f'out/{k}.png')
print('done')
