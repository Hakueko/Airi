# Banner generator

Draws every café banner (menu items, welcome, birthday, grand opening, study) as a smooth, lit scene and turns it into pixel art.

```
pip install pillow numpy
python tools/banners/gen_all.py                 # everything
python tools/banners/gen_all.py ChaiTeaLatte    # just one
```

Output goes to `bot/assets`. `recipes.py` has the drinks and sweets, `lib.py` the room and the lighting.

## Seasons
Item banners come in four windows. Winter (snowy night) is `bot/assets/items/`, the others are `items/spring|summer|autumn/`. The bot picks by month (`lib/cafe.js` → `itemBanner`). Run `python3 gen_all.py spring summer autumn` to redraw them.
