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

## Pets
`pets.py` draws the 9 café pets. `python3 -c "import pets; pets.gen_cards(\"../../bot/assets/pets/cards\")"` makes the /pet card backgrounds (one per pet per season); `pets.emoji_png` makes the 128px emoji in `bot/assets/pets/emoji`.
- `boards.py` draws the /wallet chalkboard picture (`python3 boards.py`); the bot writes on it with `bot/lib/boardcard.js`.
- `decor.py` draws the café decorations and personal mug parts (`python3 decor.py`); the bot places them with `bot/lib/decor.js`.
