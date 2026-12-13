import sys, os
from recipes import *
from PIL import Image
OUT = __import__('os').path.join(__import__('os').path.dirname(__file__), '..', '..', 'bot', 'assets')
DRINKS = {'CoconutMilkLatte','RaspberryWhiteMocha','CaramelMacchiato','ChaiTeaLatte','ColdBrewCoffee','HazelnutMocha','MatchaLatte','SpicedHotChocolate','VanillaBeanFrappuccino'}
HOT = DRINKS - {'ColdBrewCoffee','VanillaBeanFrappuccino'}
only = sys.argv[1:]

def want(k): return not only or k in only

SEASONS = ['winter', 'spring', 'summer', 'autumn']  # winter = items/, others = items/<season>/
for season in SEASONS:
    if only and season not in only and not any(k in only for k in SPR): continue
    os.makedirs(f'{OUT}/items/{season}', exist_ok=True) if season != 'winter' else None
    for i, (k, (fn, title, _)) in enumerate(SPR.items()):
        if only and k not in only and season not in only: continue
        drink = k in DRINKS
        sky = 'night' if season == 'winter' else season
        b = banner([(fn(), 1000, 480 if drink else 360, k in HOT)], title, sky=sky, seed=i + 3)
        b.save(f'{OUT}/items/{k}.png' if season == 'winter' else f'{OUT}/items/{season}/{k}.png')

if want('birthday'):
    b = banner([(cake(), 1000, 470, False)], 'Happy birthday', sub='~ make a wish ~', seed=21, extras=('bunting', 'confetti'), cookie=False)
    b.save(f'{OUT}/birthday.png')
    b.crop((370, 30, 650, 300)).resize((280, 270), Image.NEAREST).save(f'{OUT}/cake.png')
if want('welcome'):
    b = banner([(latte_cup(), 850, 330, True), (matcha(), 1130, 430, True)], 'Welcome', sub='~ pull up a chair ~', seed=31, extras=('bunting',), candle=False)
    b.save(f'{OUT}/welcome.png')
if want('grand_opening'):
    b = banner([(chai(), 900, 460, True), (croissant(), 1160, 190, False)], 'Grand opening', sub='~ now brewing ~', seed=41, extras=('confetti', 'bunting'), candle=False, cookie=False)
    b.save(f'{OUT}/grand_opening.png')
if want('study_focus'):
    b = banner([(study_desk(), 960, 380, False), (latte_cup((70, 90, 120), (150, 100, 64)), 1170, 260, True)], 'Focus time', sub='~ phones down ~', seed=51, cookie=False, candle=False)
    b.save(f'{OUT}/study_focus.png')
if want('study_break'):
    b = banner([(latte_cup(), 930, 340, True), (cookies(), 1130, 260, False)], 'Break time', sub='~ stretch & sip ~', sky='day', seed=61, candle=False, cookie=False)
    b.save(f'{OUT}/study_break.png')
if want('study_done'):
    b = banner([(study_desk(), 940, 360, False), (hot_choc(), 1160, 330, True)], 'All done!', sub='~ great work ~', seed=71, extras=('confetti', 'bunting'), cookie=False, candle=False)
    b.save(f'{OUT}/study_done.png')
# Versions with an empty line on the chalkboard: the bot writes the person's name there
if want('named'):
    banner([(cake(), 1000, 470, False)], 'Happy birthday', seed=21, extras=('bunting', 'confetti'), cookie=False, name_slot=True).save(f'{OUT}/birthday_named.png')
    banner([(latte_cup(), 850, 330, True), (matcha(), 1130, 430, True)], 'Welcome', seed=31, extras=('bunting',), candle=False, name_slot=True).save(f'{OUT}/welcome_named.png')
print('done')
if want('drinks_bg'):  # behind house drinks: the bot draws the drink on the counter and its name on the board
    for season in SEASONS:
        sky = 'night' if season == 'winter' else season
        d = f'{OUT}/drinks' if season == 'winter' else f'{OUT}/drinks/{season}'
        banner([], 'House drink', sky=sky, seed=17, name_slot=True).save(f'{d}/bg.png')

if want('festival_bg'):  # behind festival drinks: the festival's name on the board, the drink's name under it
    os.makedirs(f'{OUT}/drinks/festival', exist_ok=True)
    for (fid, title, sky, xmas, extras) in (('christmas', 'Christmas', 'night', True, ()), ('valentine', "Valentine's", 'day', False, ('hearts',)),
                                           ('blossom', 'Blossom', 'spring', None, ('bunting',)), ('summer', 'Summer', 'summer', None, ('bunting',)),
                                           ('halloween', 'Halloween', 'autumn', None, ('pumpkins',))):
        banner([], title, sky=sky, seed=23, name_slot=True, xmas=xmas, extras=extras).save(f'{OUT}/drinks/festival/{fid}.png')
