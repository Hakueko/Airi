"""v1.3 menu banners: python3 gen13.py [ItemId ...] [season ...]"""
import sys, os
from lib import banner
from recipes13 import SPR13, DRINKS13, COLD13
OUT = os.path.join(os.path.dirname(__file__), '..', '..', 'bot', 'assets')
SEASONS = ['winter', 'spring', 'summer', 'autumn']
args = sys.argv[1:]
only_items = [a for a in args if a in SPR13]
only_seasons = [a for a in args if a in SEASONS] or SEASONS
for season in only_seasons:
    if season != 'winter': os.makedirs(f'{OUT}/items/{season}', exist_ok=True)
    for i, (k, (fn, title, _)) in enumerate(SPR13.items()):
        if only_items and k not in only_items: continue
        drink = k in DRINKS13
        sky = 'night' if season == 'winter' else season
        b = banner([(fn(), 1000, 480 if drink else 360, drink and k not in COLD13)], title, sky=sky, seed=100 + i)
        b.save(f'{OUT}/items/{k}.png' if season == 'winter' else f'{OUT}/items/{season}/{k}.png')
        print(season, k, flush=True)
