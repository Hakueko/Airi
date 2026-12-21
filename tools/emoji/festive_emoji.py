"""Pixel emojis for the Christmas festival drinks (same style and helpers as menu_emoji.py).
python3 festive_emoji.py <out dir> → gingerbread_latte.png, peppermint_mocha.png, marshmallow_cocoa.png (128×128)"""
import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from menu_emoji import E, mug, glass, cream_top  # noqa: E402


def gingerbread_man(e, x, y):  # a cookie man waving from the cream, about 10 wide, top-left at (x, y)
    g = (186, 112, 56)
    e.rect(g, x, y + 4.5, x + 10, y + 7, 1.2)              # arms
    e.oval(g, x + 2.5, y, x + 7.5, y + 5)                  # head
    e.rect(g, x + 2, y + 4, x + 8, y + 10, 1.5)            # body
    e.px('white', (int(x + 4), int(y + 2)), (int(x + 6), int(y + 2)), (int(x + 5), int(y + 6)), (int(x + 5), int(y + 8)))


def candy_cane(e):  # standing up out of the cream: white stick and hook, three red bands
    e.rect('white', 17, 1.5, 19.5, 9, 0.4)
    e.rect('white', 17, 0, 24, 2.5, 1).rect('white', 21.5, 0, 24, 5.5, 0.6)
    e.rect('red', 17, 6, 19.5, 7.3).rect('red', 17, 3, 19.5, 4.3).rect('red', 19.8, 0, 21, 2.5).rect('red', 21.5, 3.5, 24, 4.7)


def m(e, c, x, y):  # one marshmallow: a soft cube with a shaded side, so they don't melt into one blob
    e.rect(c, x, y, x + 4, y + 4, 0.7).rect('shade' if c == 'white' else (226, 168, 182), x + 2.8, y, x + 4, y + 4, 0.4)


FESTIVE = {
    'gingerbread_latte': mug('latte', 'milk', None, cup=(196, 64, 64), extra=lambda e: (cream_top(e, 'white', 6), gingerbread_man(e, 10, -0.5), e.oval('white', 9, 8.5, 21, 12))),
    'peppermint_mocha': glass('choc', layers=(('latte', 11, 15),), top='white', straw=None, ice=False,
                              extra=lambda e: (cream_top(e, 'white', 5), e.px('red', (10, 8), (13, 4)), e.px('green', (12, 7)), candy_cane(e))),
    'marshmallow_cocoa': mug('choc', None, None, cup=(120, 150, 200), extra=lambda e: [m(e, *b) for b in (
        ('white', 8, 9), ('pinkl', 13, 6), ('white', 17, 9.5), ('pinkl', 12, 11))]),
}

if __name__ == '__main__':
    out = sys.argv[1] if len(sys.argv) > 1 else '.'
    os.makedirs(out, exist_ok=True)
    from PIL import Image
    sheet = Image.new('RGBA', (3 * 300, 300), (122, 47, 47, 255))
    for i, (name, e) in enumerate(FESTIVE.items()):
        im = e.render(); im.save(os.path.join(out, f'{name}.png'))
        sheet.paste(im.resize((256, 256), Image.NEAREST), (i * 300 + 22, 22), im.resize((256, 256), Image.NEAREST))
    sheet.save(os.path.join(out, 'sheet.png')); print('ok')
